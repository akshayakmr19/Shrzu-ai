import { useCallback, useEffect, useRef, useState } from 'react';
import { VoiceState } from '../types';

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface UseVoiceEngineOptions {
  voice: string;
  language: string;
  liveMode: boolean;
  autoSpeak: boolean;
  onTranscriptFinal: (text: string) => void;
  onInterimTranscript: (text: string) => void;
  onLiveOutputTranscript: (text: string) => void;
  onLiveToolCall: (name: string, args: Record<string, unknown>) => void;
  onVoiceStateChange: (state: VoiceState) => void;
  onError: (message: string) => void;
}

function pcmFloatToInt16Base64(float32: Float32Array): string {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i += 1) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToFloat32Pcm(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const samples = Math.floor(bytes.byteLength / 2);
  const out = new Float32Array(samples);
  for (let i = 0; i < samples; i += 1) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
}

export function useVoiceEngine(options: UseVoiceEngineOptions) {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const [isMicActive, setIsMicActive] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const amplitudeRef = useRef(0);
  const synthSpeakingRef = useRef(false);

  const micStreamRef = useRef<MediaStream | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const micProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const outCtxRef = useRef<AudioContext | null>(null);
  const outAnalyserRef = useRef<AnalyserNode | null>(null);
  const nextStartTimeRef = useRef(0);
  const currentSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const htmlAudioRef = useRef<HTMLAudioElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const rafRef = useRef<number>(0);

  // Preload browser SpeechSynthesis voices early so fallback is immediate
  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
      const onVoices = () => window.speechSynthesis.getVoices();
      window.speechSynthesis.addEventListener?.('voiceschanged', onVoices);
      return () => {
        window.speechSynthesis.removeEventListener?.('voiceschanged', onVoices);
      };
    }
    return undefined;
  }, []);

  // Sample audio amplitude cleanly from active analyser node or speech envelope
  useEffect(() => {
    const dataBuf = new Uint8Array(64);
    let synthPhase = 0;
    const loop = () => {
      let level = 0;
      const outAnalyser = outAnalyserRef.current;
      const micAnalyser = micAnalyserRef.current;

      if (outAnalyser && isSpeaking && !synthSpeakingRef.current) {
        outAnalyser.getByteFrequencyData(dataBuf);
        let sum = 0;
        for (let i = 0; i < dataBuf.length; i += 1) sum += dataBuf[i];
        level = Math.min(1, sum / (dataBuf.length * 120));
      } else if (synthSpeakingRef.current) {
        synthPhase += 0.22;
        level = 0.32 + Math.abs(Math.sin(synthPhase)) * 0.42;
      } else if (micAnalyser && isMicActive) {
        micAnalyser.getByteFrequencyData(dataBuf);
        let sum = 0;
        for (let i = 0; i < dataBuf.length; i += 1) sum += dataBuf[i];
        level = Math.min(1, sum / (dataBuf.length * 125));
      }
      amplitudeRef.current = amplitudeRef.current * 0.7 + level * 0.3;
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [isMicActive, isSpeaking]);

  const ensureOutputAudio = useCallback((sampleRate = 24000) => {
    if (!outCtxRef.current || outCtxRef.current.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx({ sampleRate });
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.connect(ctx.destination);
      outCtxRef.current = ctx;
      outAnalyserRef.current = analyser;
    }
    if (outCtxRef.current.state === 'suspended') {
      outCtxRef.current.resume().catch(() => {});
    }
    return { ctx: outCtxRef.current, analyser: outAnalyserRef.current! };
  }, []);

  /**
   * Call synchronously inside click/tap handlers so Chrome/Safari/iOS allow
   * Shrzu to speak immediately when Gemini replies asynchronously.
   */
  const unlockAudio = useCallback(() => {
    try {
      const { ctx } = ensureOutputAudio(24000);
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      // Play 1-sample silent buffer to firmly unlock hardware output
      const silent = ctx.createBuffer(1, 1, ctx.sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = silent;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // Ignore if AudioContext unavailable
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.getVoices();
      } catch {
        // Ignore
      }
    }
  }, [ensureOutputAudio]);

  const stopPlayback = useCallback(() => {
    try {
      currentSourceRef.current?.stop();
    } catch {
      // Ignore
    }
    currentSourceRef.current = null;

    if (htmlAudioRef.current) {
      htmlAudioRef.current.pause();
      htmlAudioRef.current.currentTime = 0;
      htmlAudioRef.current = null;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    synthSpeakingRef.current = false;
    nextStartTimeRef.current = 0;
    setIsSpeaking(false);
  }, []);

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore
    }
    recognitionRef.current = null;

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }

    if (micProcessorRef.current) {
      micProcessorRef.current.disconnect();
      micProcessorRef.current.onaudioprocess = null;
      micProcessorRef.current = null;
    }

    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }

    if (micCtxRef.current) {
      micCtxRef.current.close().catch(() => {});
      micCtxRef.current = null;
    }
    micAnalyserRef.current = null;

    setIsMicActive(false);
    setIsLiveConnected(false);
    optionsRef.current.onVoiceStateChange('standby');
  }, []);

  const speakWithBrowserFallback = useCallback(
    (text: string, reason?: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setIsSpeaking(false);
        synthSpeakingRef.current = false;
        optionsRef.current.onVoiceStateChange('standby');
        optionsRef.current.onError(
          reason || 'Audio playback is unavailable in this browser.'
        );
        return;
      }

      const clean = text
        .replace(/```[\s\S]*?```/g, 'I have prepared the code for you in the sandbox.')
        .replace(/[#*_`~]/g, '')
        .trim()
        .slice(0, 420);

      if (!clean) return;

      try {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(clean);
        const voices = window.speechSynthesis.getVoices();
        const isDevanagari = /[\u0900-\u097F]/.test(clean);
        const preferLang =
          optionsRef.current.language === 'Hindi' || isDevanagari
            ? 'hi-IN'
            : optionsRef.current.language === 'Nepali'
              ? 'ne-NP'
              : 'en-IN';
        utt.lang = preferLang;
        utt.rate = 0.95;
        utt.pitch = 1.1;

        const chosen =
          voices.find(
            (v) =>
              v.lang.toLowerCase().startsWith(preferLang.slice(0, 2)) &&
              /female|lekha|heera|kalpana|swara|neerja|veena|google हिन्दी|samantha|aria|zira/i.test(
                v.name
              )
          ) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('hi')) ||
          voices.find((v) => v.lang.toLowerCase().includes('in')) ||
          voices.find((v) =>
            /female|samantha|aria|zira|karen|moira|tessa/i.test(v.name)
          );
        if (chosen) utt.voice = chosen;

        synthSpeakingRef.current = true;
        setIsSpeaking(true);
        optionsRef.current.onVoiceStateChange('speaking');

        utt.onend = () => {
          synthSpeakingRef.current = false;
          setIsSpeaking(false);
          optionsRef.current.onVoiceStateChange('standby');
        };
        utt.onerror = (evt) => {
          synthSpeakingRef.current = false;
          setIsSpeaking(false);
          optionsRef.current.onVoiceStateChange('standby');
          optionsRef.current.onError(
            `Browser speech error: ${evt.error || 'blocked'}. Tap "Test Voice" in Settings.`
          );
        };

        window.speechSynthesis.speak(utt);
      } catch (err) {
        synthSpeakingRef.current = false;
        setIsSpeaking(false);
        optionsRef.current.onVoiceStateChange('standby');
        optionsRef.current.onError(
          err instanceof Error ? err.message : 'Speech synthesis failed.'
        );
      }
    },
    []
  );

  const playPcmChunk = useCallback(
    (base64Pcm: string) => {
      try {
        const { ctx, analyser } = ensureOutputAudio(24000);
        const floatData = base64ToFloat32Pcm(base64Pcm);
        if (floatData.length === 0) return;
        const audioBuffer = ctx.createBuffer(1, floatData.length, 24000);
        audioBuffer.copyToChannel(new Float32Array(floatData), 0);

        const src = ctx.createBufferSource();
        src.buffer = audioBuffer;
        src.connect(analyser);

        const startAt = Math.max(ctx.currentTime, nextStartTimeRef.current);
        src.start(startAt);
        nextStartTimeRef.current = startAt + audioBuffer.duration;
        currentSourceRef.current = src;

        synthSpeakingRef.current = false;
        setIsSpeaking(true);
        optionsRef.current.onVoiceStateChange('speaking');

        src.onended = () => {
          if (ctx.currentTime >= nextStartTimeRef.current - 0.05) {
            setIsSpeaking(false);
            optionsRef.current.onVoiceStateChange(isMicActive ? 'live' : 'standby');
          }
        };
      } catch {
        // Ignore single chunk error
      }
    },
    [ensureOutputAudio, isMicActive]
  );

  const speakText = useCallback(
    async (text: string, forceSpeak = false): Promise<{ engine: string; ok: boolean; error?: string }> => {
      if ((!forceSpeak && !optionsRef.current.autoSpeak) || !text.trim()) {
        return { engine: 'none', ok: true };
      }

      stopPlayback();
      setIsSpeaking(true);
      optionsRef.current.onVoiceStateChange('speaking');

      try {
        const res = await fetch('/api/shrzu/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            voice: optionsRef.current.voice,
            language: optionsRef.current.language,
          }),
        });

        const data = (await res.json()) as {
          audioBase64?: string;
          mimeType?: string;
          error?: string;
        };

        if (!res.ok || !data.audioBase64) {
          const reason = data.error || `TTS HTTP ${res.status}`;
          speakWithBrowserFallback(text, reason);
          return { engine: 'browser_fallback', ok: true, error: reason };
        }

        // Primary path: Web Audio API decoded buffer routed to AnalyserNode
        try {
          const binary = atob(data.audioBase64);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i += 1) {
            bytes[i] = binary.charCodeAt(i);
          }

          const { ctx, analyser } = ensureOutputAudio(24000);
          if (ctx.state === 'suspended') {
            await ctx.resume();
          }

          const audioBuffer = await ctx.decodeAudioData(bytes.buffer.slice(0));
          const src = ctx.createBufferSource();
          src.buffer = audioBuffer;
          src.connect(analyser);
          currentSourceRef.current = src;
          synthSpeakingRef.current = false;

          src.onended = () => {
            setIsSpeaking(false);
            optionsRef.current.onVoiceStateChange('standby');
          };
          src.start(0);
          return { engine: 'gemini_tts', ok: true };
        } catch {
          // Secondary path: HTML5 Audio element
          const mime = data.mimeType || 'audio/wav';
          const audioEl = new Audio(`data:${mime};base64,${data.audioBase64}`);
          htmlAudioRef.current = audioEl;
          synthSpeakingRef.current = true;
          audioEl.onended = () => {
            synthSpeakingRef.current = false;
            setIsSpeaking(false);
            optionsRef.current.onVoiceStateChange('standby');
          };
          audioEl.onerror = () => {
            speakWithBrowserFallback(text, 'HTML5 audio playback failed.');
          };
          await audioEl.play();
          return { engine: 'gemini_tts_html_audio', ok: true };
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'TTS request failed';
        speakWithBrowserFallback(text, msg);
        return { engine: 'browser_fallback', ok: true, error: msg };
      }
    },
    [ensureOutputAudio, speakWithBrowserFallback, stopPlayback]
  );

  const testVoice = useCallback(async () => {
    unlockAudio();
    return speakText('Ji, main sun rahi hoon, bataiye kya help karun?', true);
  }, [speakText, unlockAudio]);

  const startLiveSession = useCallback(async () => {
    unlockAudio();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const inputCtx = new AudioContext({ sampleRate: 16000 });
      micCtxRef.current = inputCtx;

      const source = inputCtx.createMediaStreamSource(stream);
      const analyser = inputCtx.createAnalyser();
      analyser.fftSize = 128;
      source.connect(analyser);
      micAnalyserRef.current = analyser;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = new URLSearchParams({
        voice: optionsRef.current.voice,
        language: optionsRef.current.language,
      });
      const ws = new WebSocket(`${protocol}//${window.location.host}/live?${qs.toString()}`);
      wsRef.current = ws;

      setIsMicActive(true);
      optionsRef.current.onVoiceStateChange('live');

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            type: string;
            data?: string;
            text?: string;
            message?: string;
            name?: string;
            args?: Record<string, unknown>;
          };
          if (msg.type === 'ready') {
            setIsLiveConnected(true);
          } else if (msg.type === 'audio' && msg.data) {
            playPcmChunk(msg.data);
          } else if (msg.type === 'interrupted') {
            stopPlayback();
          } else if (msg.type === 'inputTranscript' && msg.text) {
            optionsRef.current.onInterimTranscript(msg.text);
          } else if (msg.type === 'outputTranscript' && msg.text) {
            optionsRef.current.onLiveOutputTranscript(msg.text);
          } else if (msg.type === 'toolCall' && msg.name) {
            optionsRef.current.onLiveToolCall(msg.name, msg.args || {});
          } else if (msg.type === 'error') {
            optionsRef.current.onError(msg.message || 'Live voice connection error.');
            stopListening();
          }
        } catch {
          // Ignore malformed message
        }
      };

      ws.onclose = () => {
        setIsLiveConnected(false);
        setIsMicActive(false);
        optionsRef.current.onVoiceStateChange('standby');
      };

      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      micProcessorRef.current = processor;
      source.connect(processor);
      processor.connect(inputCtx.destination);
      processor.onaudioprocess = (e) => {
        if (ws.readyState === WebSocket.OPEN) {
          const b64 = pcmFloatToInt16Base64(e.inputBuffer.getChannelData(0));
          ws.send(JSON.stringify({ audio: b64 }));
        }
      };
    } catch (err) {
      const msg =
        err instanceof Error && /denied|permission|NotAllowed/i.test(err.message)
          ? 'Microphone permission denied. Please allow microphone access in your browser.'
          : 'Could not start microphone for Live Voice.';
      optionsRef.current.onError(msg);
      stopListening();
    }
  }, [playPcmChunk, stopListening, stopPlayback, unlockAudio]);

  const startStandardListening = useCallback(async () => {
    unlockAudio();
    stopPlayback();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const ctx = new AudioContext();
      micCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      source.connect(analyser);
      micAnalyserRef.current = analyser;
    } catch {
      optionsRef.current.onError(
        'Microphone permission denied. Allow mic access in browser settings or type below.'
      );
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!Rec) {
      optionsRef.current.onError(
        'Speech recognition is unavailable in this browser. Type your message below or use Live Voice Mode in Settings.'
      );
      stopListening();
      return;
    }

    const recognition = new Rec();
    recognition.continuous = false;
    recognition.interimResults = true;
    const langMap: Record<string, string> = {
      'Auto / Hinglish': 'en-IN',
      Hindi: 'hi-IN',
      English: 'en-US',
      Nepali: 'ne-NP',
    };
    recognition.lang = langMap[optionsRef.current.language] || 'en-IN';

    let capturedFinal = '';
    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        if (res.isFinal) {
          capturedFinal += res[0].transcript;
        } else {
          interim += res[0].transcript;
        }
      }
      if (interim) optionsRef.current.onInterimTranscript(interim);
      if (capturedFinal.trim()) {
        optionsRef.current.onInterimTranscript(capturedFinal.trim());
      }
    };

    recognition.onerror = (evt) => {
      if (evt.error && evt.error !== 'no-speech' && evt.error !== 'aborted') {
        optionsRef.current.onError(`Voice input error: ${evt.error}`);
      }
      stopListening();
    };

    recognition.onend = () => {
      const text = capturedFinal.trim();
      stopListening();
      if (text) {
        optionsRef.current.onTranscriptFinal(text);
      }
    };

    recognitionRef.current = recognition;
    setIsMicActive(true);
    optionsRef.current.onVoiceStateChange('listening');
    try {
      recognition.start();
    } catch (err) {
      optionsRef.current.onError(
        err instanceof Error ? `Mic start error: ${err.message}` : 'Could not start speech recognition.'
      );
      stopListening();
    }
  }, [stopListening, stopPlayback, unlockAudio]);

  const toggleMic = useCallback(() => {
    unlockAudio();
    if (isMicActive) {
      stopListening();
    } else if (optionsRef.current.liveMode) {
      void startLiveSession();
    } else {
      void startStandardListening();
    }
  }, [isMicActive, startLiveSession, startStandardListening, stopListening, unlockAudio]);

  useEffect(() => {
    return () => {
      stopListening();
      stopPlayback();
      outCtxRef.current?.close().catch(() => {});
    };
  }, [stopListening, stopPlayback]);

  return {
    isMicActive,
    isSpeaking,
    isLiveConnected,
    amplitudeRef,
    unlockAudio,
    toggleMic,
    speakText,
    testVoice,
    stopPlayback,
    stopListening,
  };
}
