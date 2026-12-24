import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mic,
  ShieldCheck,
  Smartphone,
  Square,
  Trash2,
  X,
  AlertCircle,
} from 'lucide-react';
import { ShrzuSettings } from '../types';

interface VoiceprintSetupModalProps {
  open: boolean;
  settings: ShrzuSettings;
  onUpdate: (patch: Partial<ShrzuSettings>) => void;
  onEnrolled: () => void;
  onClose: () => void;
}

const ENROLL_DURATION_SEC = 15;

export const VoiceprintSetupModal: React.FC<VoiceprintSetupModalProps> = ({
  open,
  settings,
  onUpdate,
  onEnrolled,
  onClose,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [showKey, setShowKey] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sampleUrl, setSampleUrl] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number>(0);

  const cleanupRecording = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (ctxRef.current) {
      ctxRef.current.close().catch(() => {});
      ctxRef.current = null;
    }
    setIsRecording(false);
    setMicLevel(0);
  };

  useEffect(() => {
    if (!open) {
      cleanupRecording();
    }
    return () => cleanupRecording();
  }, [open]);

  if (!open) return null;

  const startEnrollment = async () => {
    setErrorMsg(null);
    setElapsedSec(0);
    chunksRef.current = [];
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const ctx = new AudioContext();
      ctxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      src.connect(analyser);

      const freq = new Uint8Array(analyser.frequencyBinCount);
      const meterLoop = () => {
        analyser.getByteFrequencyData(freq);
        let sum = 0;
        for (let i = 0; i < freq.length; i += 1) sum += freq[i];
        setMicLevel(Math.min(1, sum / (freq.length * 135)));
        rafRef.current = requestAnimationFrame(meterLoop);
      };
      rafRef.current = requestAnimationFrame(meterLoop);

      if (typeof MediaRecorder !== 'undefined') {
        const recorder = new MediaRecorder(stream);
        recorderRef.current = recorder;
        recorder.ondataavailable = (evt) => {
          if (evt.data.size > 0) chunksRef.current.push(evt.data);
        };
        recorder.onstop = () => {
          if (chunksRef.current.length > 0) {
            const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
            setSampleUrl((prev) => {
              if (prev) URL.revokeObjectURL(prev);
              return URL.createObjectURL(blob);
            });
          }
        };
        recorder.start();
      }

      setIsRecording(true);
      const startedAt = Date.now();
      timerRef.current = window.setInterval(() => {
        const sec = (Date.now() - startedAt) / 1000;
        if (sec >= ENROLL_DURATION_SEC) {
          setElapsedSec(ENROLL_DURATION_SEC);
          cleanupRecording();
          const enrolledAt = new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          });
          onUpdate({
            voiceprintEnrolled: true,
            voiceprintEnrolledAt: enrolledAt,
            ownerLock: true,
          });
          onEnrolled();
        } else {
          setElapsedSec(sec);
        }
      }, 100);
    } catch {
      setErrorMsg('Microphone permission is required to record your 15-second voice sample.');
      cleanupRecording();
    }
  };

  const progress = Math.min(1, elapsedSec / ENROLL_DURATION_SEC);
  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - (settings.voiceprintEnrolled && !isRecording ? 1 : progress));
  const remainingSec = Math.max(0, Math.ceil(ENROLL_DURATION_SEC - elapsedSec));
  const hasPicovoiceKey = settings.picovoiceAccessKey.trim().length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Voiceprint Setup"
    >
      <div
        className="w-full max-w-xl rounded-t-[28px] sm:rounded-[28px] border border-white/15 bg-[#120d22]/96 p-5 shadow-2xl max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-white/20 sm:hidden" />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-300 border border-cyan-400/25">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Voiceprint Setup</h2>
              <p className="text-xs text-purple-200/70">
                Owner enrollment · Porcupine &amp; Eagle hooks
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Voiceprint Setup"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/5 text-purple-100 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {errorMsg && (
            <div className="flex items-center gap-2 rounded-2xl border border-rose-400/35 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-100">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-300" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Step 1: 15-Second Enrollment */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-white">
                1. 15-Second Voice Enrollment
              </h3>
              <span className="text-[11px] font-medium text-cyan-200">
                {settings.voiceprintEnrolled
                  ? `Enrolled · ${settings.voiceprintEnrolledAt || 'Saved'}`
                  : isRecording
                    ? `${remainingSec}s left`
                    : 'Not enrolled'}
              </span>
            </div>

            <p className="mt-1 text-xs text-purple-200/70">
              Read naturally: &ldquo;Hey Shrzu, turn on Living Room TV, check today&rsquo;s weather, and verify my voice.&rdquo;
            </p>

            <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row">
              <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
                <svg className="h-28 w-28 -rotate-90" viewBox="0 0 112 112">
                  <circle
                    cx="56"
                    cy="56"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth="6"
                  />
                  <circle
                    cx="56"
                    cy="56"
                    r={ringRadius}
                    fill="none"
                    stroke={settings.voiceprintEnrolled && !isRecording ? '#34D399' : '#F472B6'}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="transition-all duration-100"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  {settings.voiceprintEnrolled && !isRecording ? (
                    <CheckCircle2 className="h-7 w-7 text-emerald-300" />
                  ) : (
                    <span className="text-lg font-semibold text-white tabular-nums">
                      {isRecording ? `${remainingSec}s` : '15s'}
                    </span>
                  )}
                  <span className="text-[10px] text-purple-200/70">
                    {isRecording ? 'Recording' : settings.voiceprintEnrolled ? 'Ready' : 'Sample'}
                  </span>
                </div>
              </div>

              <div className="flex w-full flex-1 flex-col gap-2.5">
                {/* Live input level bar */}
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-pink-400 transition-all duration-75"
                    style={{ width: `${Math.round(micLevel * 100)}%` }}
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={isRecording ? cleanupRecording : () => void startEnrollment()}
                    className={`flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-xs font-semibold transition active:scale-[0.98] ${
                      isRecording
                        ? 'bg-rose-500/85 text-white'
                        : 'bg-gradient-to-r from-pink-500 to-cyan-500 text-white shadow-lg shadow-pink-500/20'
                    }`}
                  >
                    {isRecording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-4 w-4" />}
                    {isRecording
                      ? 'Stop Recording'
                      : settings.voiceprintEnrolled
                        ? 'Re-record 15s Sample'
                        : 'Start 15s Enrollment'}
                  </button>

                  {settings.voiceprintEnrolled && !isRecording && (
                    <button
                      type="button"
                      onClick={() => {
                        onUpdate({ voiceprintEnrolled: false, voiceprintEnrolledAt: null });
                        setSampleUrl((prev) => {
                          if (prev) URL.revokeObjectURL(prev);
                          return null;
                        });
                      }}
                      aria-label="Clear voiceprint sample"
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/12 bg-white/5 text-purple-200 hover:bg-rose-500/20 hover:text-rose-200"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {sampleUrl && (
                  <audio controls src={sampleUrl} className="h-9 w-full opacity-90" />
                )}
              </div>
            </div>
          </section>

          {/* Step 2: Picovoice Porcupine + Eagle Config */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                <KeyRound className="h-4 w-4 text-pink-300" />
                2. Picovoice Porcupine &amp; Eagle
              </h3>
              <span
                className={`text-[11px] font-medium ${
                  hasPicovoiceKey ? 'text-emerald-300' : 'text-purple-200/65'
                }`}
              >
                {hasPicovoiceKey ? 'Key Saved' : 'Stub Mode'}
              </span>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="picovoice-key" className="text-xs text-purple-200/80">
                Picovoice AccessKey (for Android Porcupine &amp; Eagle SDK)
              </label>
              <div className="flex gap-2">
                <input
                  id="picovoice-key"
                  type={showKey ? 'text' : 'password'}
                  value={settings.picovoiceAccessKey}
                  onChange={(e) => onUpdate({ picovoiceAccessKey: e.target.value })}
                  placeholder="Enter Picovoice AccessKey..."
                  className="h-11 min-w-0 flex-1 rounded-xl border border-white/12 bg-[#0b0813]/80 px-3.5 text-xs text-white placeholder:text-purple-200/35 focus:border-cyan-400/50 focus:outline-none font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  aria-label={showKey ? 'Hide AccessKey' : 'Show AccessKey'}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-white/5 text-purple-100 hover:bg-white/10"
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="wake-keyword" className="text-xs text-purple-200/80">
                  Wake Phrase (.ppn)
                </label>
                <input
                  id="wake-keyword"
                  type="text"
                  value={settings.picovoiceKeyword}
                  onChange={(e) => onUpdate({ picovoiceKeyword: e.target.value })}
                  className="mt-1 h-10 w-full rounded-xl border border-white/12 bg-[#0b0813]/80 px-3 text-xs text-white focus:border-pink-400/50 focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs text-purple-200/80">
                  <label htmlFor="eagle-threshold">Eagle Match Threshold</label>
                  <span className="tabular-nums text-cyan-200">
                    {Math.round(settings.voiceprintThreshold * 100)}%
                  </span>
                </div>
                <input
                  id="eagle-threshold"
                  type="range"
                  min={0.4}
                  max={0.95}
                  step={0.01}
                  value={settings.voiceprintThreshold}
                  onChange={(e) => onUpdate({ voiceprintThreshold: Number(e.target.value) })}
                  className="mt-3 w-full accent-pink-400"
                />
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-purple-200/60">
              Wired to <span className="font-mono text-cyan-200/90">PicovoiceHooks.kt</span> (`WakeWordEngine` + `SpeakerVerificationEngine` stubs). Compile ready in Android Studio — enter your Picovoice AccessKey to activate owner-only filtering.
            </p>
          </section>

          {/* Step 3: Hands-Free Lock Screen & Extend Unlock Guide */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Lock className="h-4 w-4 shrink-0 text-cyan-300" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-white">
                    Extend Unlock / Lock Screen Assistant
                  </p>
                  <p className="text-[11px] text-purple-200/60">
                    Android Smart Lock integration guide
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.extendUnlockEnabled}
                aria-label="Toggle Extend Unlock guide"
                onClick={() => onUpdate({ extendUnlockEnabled: !settings.extendUnlockEnabled })}
                className={`relative h-7 w-12 shrink-0 rounded-full transition ${
                  settings.extendUnlockEnabled ? 'bg-cyan-500/80' : 'bg-white/15'
                }`}
              >
                <span
                  className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    settings.extendUnlockEnabled ? 'left-6' : 'left-1'
                  }`}
                />
              </button>
            </div>

            {settings.extendUnlockEnabled && (
              <div className="space-y-2 rounded-xl border border-cyan-400/20 bg-cyan-500/8 p-3 text-xs leading-relaxed text-purple-100/90">
                <p className="flex items-center gap-1.5 font-medium text-cyan-200">
                  <Smartphone className="h-3.5 w-3.5" />
                  How to enable hands-free unlock safely on Android
                </p>
                <ol className="list-decimal space-y-1 pl-4 text-[11px] text-purple-100/80">
                  <li>Open <strong>Settings → Security &amp; privacy → More security settings → Extend Unlock</strong> (formerly Smart Lock).</li>
                  <li>Enable <strong>Trusted Places</strong> (Home Wi-Fi / location) or <strong>Trusted Devices</strong> (your earbuds or watch).</li>
                  <li>Shrzu&rsquo;s <span className="font-mono text-cyan-200">MainActivity</span> uses <span className="font-mono text-cyan-200">setShowWhenLocked(true)</span> and <span className="font-mono text-cyan-200">setTurnScreenOn(true)</span> paired with <span className="font-mono text-cyan-200">ShrzuVoiceForegroundService</span> (<span className="font-mono text-cyan-200">microphone</span> type) to wake instantly on your verified voice.</li>
                </ol>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
