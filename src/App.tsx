import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Bluetooth,
  Brain,
  Code2,
  ExternalLink,
  Eye,
  FolderCheck,
  Heart,
  Image as ImageIcon,
  Instagram,
  Lock,
  MessageCircle,
  Mic,
  Monitor,
  Phone,
  PlayCircle,
  Plus,
  Minus,
  Power,
  Search,
  Send,
  Settings,
  Share2,
  Smartphone,
  Tv,
  Volume2,
  Wifi,
  AlertCircle,
  X,
  Download,
} from 'lucide-react';
import {
  ActiveModal,
  ActivityLogItem,
  AppMonitorItem,
  ChatMessage,
  DeviceControlsState,
  MemoryItem,
  ProjectFile,
  SearchSource,
  ShrzuSettings,
  SmartTvState,
  VoiceState,
} from './types';
import {
  DEFAULT_APPS,
  DEFAULT_DEVICE_STATE,
  DEFAULT_MEMORIES,
  DEFAULT_SETTINGS,
  DEFAULT_TV_STATE,
  SAMPLE_PROJECT_FILE,
} from './data/defaults';
import { useVoiceEngine } from './hooks/useVoiceEngine';
import { ShrzuPortrait } from './components/ShrzuPortrait';
import { SmartTvRemoteModal } from './components/SmartTvRemoteModal';
import { CodePreviewModal } from './components/CodePreviewModal';
import { WallpaperPreviewModal } from './components/WallpaperPreviewModal';
import { BrainMemoryDrawer } from './components/BrainMemoryDrawer';
import { AppAutomationModal } from './components/AppAutomationModal';
import { SettingsDrawer } from './components/SettingsDrawer';
import { VoiceprintSetupModal } from './components/VoiceprintSetupModal';

const WALLPAPER_BG = '/src/assets/images/shrzu_wallpaper_bg_1798133480067.jpg';

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function nowTime(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function App() {
  const [tv, setTv] = useState<SmartTvState>(() => ({
    ...DEFAULT_TV_STATE,
    ...loadStored<Partial<SmartTvState>>('shrzu_tv', {}),
  }));
  const [device, setDevice] = useState<DeviceControlsState>(() =>
    loadStored('shrzu_device', DEFAULT_DEVICE_STATE)
  );
  const [apps, setApps] = useState<AppMonitorItem[]>(() => loadStored('shrzu_apps', DEFAULT_APPS));
  const [settings, setSettings] = useState<ShrzuSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...loadStored<Partial<ShrzuSettings>>('shrzu_settings', {}),
  }));
  const [memories, setMemories] = useState<MemoryItem[]>(() =>
    loadStored('shrzu_memories', DEFAULT_MEMORIES)
  );
  const [projects, setProjects] = useState<ProjectFile[]>(() =>
    loadStored('shrzu_projects', [SAMPLE_PROJECT_FILE])
  );
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    SAMPLE_PROJECT_FILE.id
  );
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadStored('shrzu_messages', []));
  const [activityLog, setActivityLog] = useState<ActivityLogItem[]>(() =>
    loadStored('shrzu_activity', [])
  );
  const [latestSources, setLatestSources] = useState<SearchSource[]>([]);
  const [subtitle, setSubtitle] = useState(
    'Namaste Ji! Main Shrzu hoon — boliye ya likhiye, TV control, live search ya code mein aapki madad karne ke liye ready hoon.'
  );
  const [interimText, setInterimText] = useState('');
  const [inputText, setInputText] = useState('');
  const [voiceState, setVoiceState] = useState<VoiceState>('standby');
  const [isSending, setIsSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [geminiStatus, setGeminiStatus] = useState<{
    state: 'unknown' | 'connected' | 'error';
    detail: string;
  }>({ state: 'unknown', detail: '' });

  const interactionIdRef = useRef<string | undefined>(undefined);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Check server-side Gemini configuration on launch
  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((res) => res.json() as Promise<{ ok?: boolean; hasKey?: boolean }>)
      .then((data) => {
        if (!active) return;
        if (data.hasKey) {
          setGeminiStatus({
            state: 'connected',
            detail: 'Connected to server Gemini API via Settings > Secrets.',
          });
        } else {
          const msg = 'GEMINI_API_KEY is not configured in Settings > Secrets.';
          setGeminiStatus({ state: 'error', detail: msg });
          setErrorBanner(msg);
          setActiveModal('settings');
        }
      })
      .catch(() => {
        if (!active) return;
        setGeminiStatus({
          state: 'error',
          detail: 'Could not reach Shrzu server health endpoint.',
        });
      });
    return () => {
      active = false;
    };
  }, []);

  // Persist key state cleanly to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('shrzu_tv', JSON.stringify(tv));
      localStorage.setItem('shrzu_device', JSON.stringify(device));
      localStorage.setItem('shrzu_apps', JSON.stringify(apps));
      localStorage.setItem('shrzu_settings', JSON.stringify(settings));
      localStorage.setItem('shrzu_memories', JSON.stringify(memories));
      localStorage.setItem('shrzu_projects', JSON.stringify(projects));
      localStorage.setItem('shrzu_messages', JSON.stringify(messages.slice(-40)));
      localStorage.setItem('shrzu_activity', JSON.stringify(activityLog.slice(0, 40)));
    } catch {
      // Ignore storage quota errors
    }
  }, [tv, device, apps, settings, memories, projects, messages, activityLog]);

  const showToast = useCallback((text: string) => {
    setToast(text);
    setTimeout(() => {
      setToast((prev) => (prev === text ? null : prev));
    }, 2800);
  }, []);

  const addActivity = useCallback(
    (title: string, detail: string, kind: ActivityLogItem['kind']) => {
      setActivityLog((prev) => [
        {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title,
          detail,
          timestamp: nowTime(),
          kind,
        },
        ...prev.slice(0, 39),
      ]);
    },
    []
  );

  const dispatchTvNetwork = useCallback(
    async (targetTv: SmartTvState, command: string, appName?: string): Promise<string> => {
      if (!targetTv.ip.trim()) {
        return 'Add your local TV IP address in Settings → Smart TV Wi-Fi Setup.';
      }
      try {
        const res = await fetch('/api/tv/command', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ip: targetTv.ip,
            tvType: targetTv.tvType,
            port: targetTv.port,
            command,
            appName,
            token: targetTv.tizenToken || undefined,
          }),
        });
        const data = (await res.json()) as {
          delivered?: boolean;
          message?: string;
          error?: string;
          protocol?: string;
        };
        if (!res.ok) {
          setTv((prev) => ({ ...prev, connectionStatus: 'unreachable' }));
          return data.error || 'Invalid TV network configuration.';
        }
        setTv((prev) => ({
          ...prev,
          connectionStatus: data.delivered ? 'connected' : 'unreachable',
        }));
        return data.message || `${data.protocol || 'TV'}: ${command}`;
      } catch {
        setTv((prev) => ({ ...prev, connectionStatus: 'unreachable' }));
        return 'Network request failed while contacting TV relay.';
      }
    },
    []
  );

  const applySmartTvCommand = useCallback(
    (command: string, appName?: string) => {
      const cmd = command.toLowerCase();
      setTv((prev) => {
        let next = { ...prev };
        if (cmd === 'power_on') next.power = true;
        else if (cmd === 'power_off') next.power = false;
        else if (cmd === 'power_toggle') next.power = !prev.power;
        else if (cmd === 'vol_up') {
          next.volume = Math.min(100, prev.volume + 5);
          next.muted = false;
        } else if (cmd === 'vol_down') {
          next.volume = Math.max(0, prev.volume - 5);
        } else if (cmd === 'mute') {
          next.muted = !prev.muted;
        } else if (cmd === 'unmute') {
          next.muted = false;
        } else if (cmd === 'ch_up') {
          next.channel = prev.channel + 1;
        } else if (cmd === 'ch_down') {
          next.channel = Math.max(1, prev.channel - 1);
        } else if (cmd === 'launch_app' && appName) {
          next.power = true;
          next.activeApp = appName;
        } else if (cmd === 'home') {
          next.power = true;
          next.activeApp = 'Home';
        }
        next.lastCommand = appName ? `Opened ${appName}` : command.replace(/_/g, ' ');
        return next;
      });
      const label = appName ? `Launched ${appName}` : command.replace(/_/g, ' ');
      addActivity(
        'Smart TV',
        `${tv.name}${tv.ip ? ` (${tv.ip})` : ''}: ${label}`,
        'tv'
      );
      showToast(`TV: ${label}`);
      if (tv.ip.trim()) {
        void dispatchTvNetwork(tv, cmd, appName).then((msg) => {
          addActivity('TV Network', msg, 'tv');
        });
      }
    },
    [addActivity, dispatchTvNetwork, showToast, tv]
  );

  const applyPhoneAction = useCallback(
    (actionType: string, targetRaw: string) => {
      const target = targetRaw.toLowerCase().replace(/\s+/g, '_');
      const action = actionType.toLowerCase();

      const settingMap: Record<string, keyof DeviceControlsState> = {
        wifi: 'wifi',
        wi_fi: 'wifi',
        bluetooth: 'bluetooth',
        screen_monitor: 'screenMonitor',
        screen: 'screenMonitor',
        files_access: 'filesAccess',
        files: 'filesAccess',
        notifications: 'notifications',
        notification: 'notifications',
      };

      const deviceKey = settingMap[target];
      if (deviceKey) {
        setDevice((prev) => {
          const nextVal =
            action === 'enable' || action === 'on'
              ? true
              : action === 'disable' || action === 'off'
                ? false
                : !prev[deviceKey];
          return { ...prev, [deviceKey]: nextVal };
        });
        addActivity('Device Control', `${target.replace(/_/g, ' ')} (${action})`, 'phone');
        showToast(`Phone: ${target.replace(/_/g, ' ')} updated`);
        return;
      }

      // Check app monitoring shortcuts
      const matchedApp = apps.find(
        (a) =>
          a.id === target ||
          a.name.toLowerCase().replace(/\s+/g, '_') === target ||
          target.includes(a.id.split('_')[0])
      );
      if (matchedApp) {
        setApps((prev) =>
          prev.map((a) =>
            a.id === matchedApp.id
              ? { ...a, monitored: true, lastEvent: `${action.replace(/_/g, ' ')} · ${nowTime()}` }
              : a
          )
        );
        addActivity('App Action', `${matchedApp.name}: ${action.replace(/_/g, ' ')}`, 'app');
        showToast(`${matchedApp.name}: ${action.replace(/_/g, ' ')}`);
        return;
      }

      addActivity('Phone Action', `${action} → ${targetRaw}`, 'phone');
      showToast(`Action: ${targetRaw}`);
    },
    [addActivity, apps, showToast]
  );

  const saveGeneratedFile = useCallback(
    (filename: string, language: string, code: string) => {
      const id = `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const file: ProjectFile = {
        id,
        filename,
        language,
        code,
        updatedAt: nowTime(),
      };
      setProjects((prev) => [file, ...prev]);
      setSelectedProjectId(id);
      addActivity('Code Saved', `ShrzuProjects/${filename}`, 'code');
      showToast(`Saved ${filename}`);
      if (/\.html?$/i.test(filename) || language.toLowerCase() === 'html') {
        setActiveModal('code');
      }
    },
    [addActivity, showToast]
  );

  const addMemoryItem = useCallback(
    (fact: string, category = 'Preference') => {
      setMemories((prev) => [
        {
          id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          fact,
          category,
          createdAt: nowTime(),
        },
        ...prev,
      ]);
      addActivity('Memory Saved', fact, 'memory');
    },
    [addActivity]
  );

  const handleToolAction = useCallback(
    (name: string, args: Record<string, unknown>) => {
      if (name === 'control_smart_tv') {
        applySmartTvCommand(
          String(args.command || 'home'),
          args.app_name ? String(args.app_name) : undefined
        );
      } else if (name === 'control_phone_action') {
        applyPhoneAction(String(args.action_type || 'toggle'), String(args.target || 'device'));
      } else if (name === 'generate_and_save_code') {
        saveGeneratedFile(
          String(args.filename || 'index.html'),
          String(args.language || 'html'),
          String(args.code || '')
        );
      } else if (name === 'save_memory') {
        if (args.fact) addMemoryItem(String(args.fact), String(args.category || 'Personal'));
      }
    },
    [addMemoryItem, applyPhoneAction, applySmartTvCommand, saveGeneratedFile]
  );

  const sendMessageRef = useRef<(text: string) => void>(() => {});

  const voiceEngine = useVoiceEngine({
    voice: settings.voice,
    language: settings.language,
    liveMode: settings.liveMode,
    autoSpeak: settings.autoSpeak,
    onTranscriptFinal: (text) => {
      setInterimText('');
      sendMessageRef.current(text);
    },
    onInterimTranscript: (text) => {
      setInterimText(text);
    },
    onLiveOutputTranscript: (text) => {
      setSubtitle(text);
    },
    onLiveToolCall: (name, args) => {
      handleToolAction(name, args);
    },
    onVoiceStateChange: (state) => {
      setVoiceState(state);
    },
    onError: (msg) => {
      setErrorBanner(msg);
    },
  });

  const handleSendMessage = useCallback(
    async (rawText: string, mode: 'chat' | 'code' = 'chat') => {
      const text = rawText.trim();
      if (!text || isSending) return;

      // Unlock Web Audio synchronously inside the user gesture so replies speak aloud
      voiceEngine.unlockAudio();

      setErrorBanner(null);
      setInputText('');
      setInterimText('');
      setIsSending(true);
      setVoiceState('thinking');

      const userMsg: ChatMessage = {
        id: `msg-u-${Date.now()}`,
        role: 'user',
        text,
        timestamp: nowTime(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setSubtitle(`You: "${text}"`);

      try {
        const res = await fetch('/api/shrzu/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            history: messages.slice(-8).map((m) => ({ role: m.role, text: m.text })),
            memories: memories.map((m) => ({ fact: m.fact, category: m.category })),
            language: settings.language,
            mode,
            previousInteractionId: interactionIdRef.current,
          }),
        });

        const data = (await res.json()) as {
          error?: string;
          notice?: string;
          reply?: string;
          modelUsed?: string;
          interactionId?: string;
          toolActions?: Array<{ name: string; args: Record<string, unknown>; result: string }>;
          sources?: SearchSource[];
          generatedFiles?: Array<{ filename: string; language: string; code: string }>;
          memoriesAdded?: Array<{ fact: string; category: string }>;
        };

        if (!res.ok) {
          throw new Error(data.error || 'Could not reach Shrzu right now.');
        }

        if (data.notice) {
          showToast(data.notice);
        }

        if (data.interactionId) {
          interactionIdRef.current = data.interactionId;
        }

        // Apply client-side device/TV/code/memory side effects
        for (const action of data.toolActions ?? []) {
          handleToolAction(action.name, action.args);
        }

        if (data.sources && data.sources.length > 0) {
          setLatestSources(data.sources);
          addActivity('Search Grounding', `${data.sources.length} live sources cited`, 'search');
        }

        const replyText = data.reply || 'Ji, main aapki sun rahi hoon.';
        setSubtitle(replyText);

        const assistantMsg: ChatMessage = {
          id: `msg-a-${Date.now()}`,
          role: 'assistant',
          text: replyText,
          timestamp: nowTime(),
          modelUsed: data.modelUsed,
          sources: data.sources,
          toolActions: data.toolActions,
        };
        setMessages((prev) => [...prev, assistantMsg]);

        if (settings.autoSpeak) {
          await voiceEngine.speakText(replyText);
        } else {
          setVoiceState('standby');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Something went wrong.';
        setErrorBanner(msg);
        setSubtitle('Ji, connection mein chhoti dikkat aa gayi. Neeche message dekhiye.');
        setVoiceState('standby');
      } finally {
        setIsSending(false);
      }
    },
    [
      addActivity,
      handleToolAction,
      isSending,
      memories,
      messages,
      settings.autoSpeak,
      settings.language,
      voiceEngine,
    ]
  );

  sendMessageRef.current = (t: string) => {
    void handleSendMessage(t);
  };

  const activeProject =
    projects.find((p) => p.id === selectedProjectId) || projects[0] || SAMPLE_PROJECT_FILE;

  const badgeLabel =
    voiceState === 'speaking'
      ? 'SPEAKING'
      : voiceState === 'thinking'
        ? 'THINKING'
        : voiceState === 'live'
          ? 'LIVE VOICE'
          : voiceState === 'listening'
            ? 'LISTENING'
            : 'LIVE & LISTENING';

  const quickToggleDevice = (key: keyof DeviceControlsState, label: string) => {
    setDevice((prev) => {
      const nextVal = !prev[key];
      addActivity('Device Control', `${label} turned ${nextVal ? 'on' : 'off'}`, 'phone');
      showToast(`${label}: ${nextVal ? 'On' : 'Off'}`);
      return { ...prev, [key]: nextVal };
    });
  };

  const handleDownloadActive = () => {
    const blob = new Blob([activeProject.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeProject.filename;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Saved ${activeProject.filename}`);
  };

  const appIconFor = (id: string) => {
    switch (id) {
      case 'facebook':
        return Share2;
      case 'instagram':
        return Instagram;
      case 'youtube':
        return PlayCircle;
      case 'whatsapp':
        return MessageCircle;
      default:
        return Phone;
    }
  };

  return (
    <div className="shrzu-bg relative min-h-dvh w-full overflow-x-clip text-[#F8F5FF]">
      {/* Optional Live Wallpaper Layer */}
      {settings.wallpaperActive && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 opacity-35">
          <img
            src={WALLPAPER_BG}
            alt=""
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover animate-shrzu-breathe"
          />
          <div className="absolute inset-0 bg-[#0B0813]/55" />
        </div>
      )}

      <div className="relative z-10 mx-auto flex min-h-dvh max-w-7xl flex-col px-4 pb-28 pt-4 sm:px-6 lg:px-8 lg:pb-28">
        {/* TOP BAR */}
        <header className="flex flex-col gap-2.5 pb-4 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
          <div className="flex items-center justify-between gap-4">
            {/* Brand Zone */}
            <div className="flex items-center gap-2.5 shrink-0">
              <div className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-500/30 to-rose-600/20 border border-pink-400/35 shadow-lg shadow-pink-500/25">
                <Heart className="h-5 w-5 text-pink-300 fill-pink-400/80" />
              </div>
              <span className="text-xl font-semibold tracking-tight text-white whitespace-nowrap">
                Shrzu
              </span>
            </div>

            {/* Live Badge on right (mobile) */}
            <button
              type="button"
              onClick={voiceEngine.toggleMic}
              className="lg:hidden flex items-center gap-2 rounded-full border border-pink-400/35 bg-pink-500/12 px-3.5 py-1.5 text-[11px] font-semibold tracking-wide text-pink-100 whitespace-nowrap shrink-0 backdrop-blur-md transition hover:bg-pink-500/20"
            >
              <span className="h-2 w-2 rounded-full bg-pink-400 animate-live-dot" />
              {badgeLabel}
            </button>
          </div>

          {/* Security Pill */}
          <button
            type="button"
            onClick={() => setActiveModal('voiceprint')}
            className="flex w-fit items-center gap-2 rounded-full border border-cyan-400/25 bg-cyan-500/10 px-3.5 py-1.5 text-xs font-medium text-cyan-100/95 backdrop-blur-md transition hover:border-cyan-400/45 whitespace-nowrap"
          >
            <Lock className="h-3.5 w-3.5 text-cyan-300 shrink-0" />
            <span>
              {settings.voiceprintEnrolled
                ? 'Voiceprint: Owner Verified (15s Enrolled)'
                : settings.ownerLock
                  ? 'Voiceprint: Owner Verified (Only Your Voice)'
                  : 'Voiceprint: Setup 15s Owner Sample'}
            </span>
          </button>

          {/* Live Badge (desktop) */}
          <button
            type="button"
            onClick={voiceEngine.toggleMic}
            className="hidden lg:flex items-center gap-2 rounded-full border border-pink-400/35 bg-pink-500/12 px-4 py-2 text-xs font-semibold tracking-wide text-pink-100 whitespace-nowrap shrink-0 backdrop-blur-md transition hover:bg-pink-500/20"
          >
            <span className="h-2 w-2 rounded-full bg-pink-400 animate-live-dot" />
            {badgeLabel}
          </button>
        </header>

        {/* Error Banner */}
        {errorBanner && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-rose-400/35 bg-rose-500/15 px-4 py-3 text-xs text-rose-100 backdrop-blur-md">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-300" />
              <span className="truncate sm:whitespace-normal">{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              aria-label="Dismiss error"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* MAIN LAYOUT: Responsive 1-col mobile -> balanced 12-col desktop */}
        <main className="grid flex-1 grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start lg:gap-6">
          {/* LEFT / HERO COLUMN */}
          <section className="flex flex-col gap-4 lg:col-span-5">
            <ShrzuPortrait
              voiceState={voiceState}
              amplitudeRef={voiceEngine.amplitudeRef}
              isSpeaking={voiceEngine.isSpeaking}
              onStopSpeaking={voiceEngine.stopPlayback}
              onToggleMic={voiceEngine.toggleMic}
            />

            {/* Live Subtitle Card */}
            <div className="glass-card-active rounded-[24px] p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2 text-xs text-pink-200/80 mb-2">
                <span className="font-medium">
                  {voiceState === 'listening' || voiceState === 'live'
                    ? 'Listening for "Hey Shrzu"...'
                    : voiceState === 'thinking'
                      ? 'Shrzu is thinking...'
                      : voiceState === 'speaking'
                        ? 'Shrzu is speaking'
                        : 'Live Subtitle'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void voiceEngine.testVoice().then((res) => {
                        if (res.engine === 'browser_fallback' && res.error) {
                          showToast('Using device female voice');
                        }
                      });
                    }}
                    className="flex items-center gap-1 rounded-lg border border-pink-400/25 bg-pink-500/12 px-2 py-1 text-[10px] font-medium text-pink-100 hover:bg-pink-500/25 transition whitespace-nowrap"
                  >
                    <Volume2 className="h-3 w-3" />
                    Test Voice
                  </button>
                  <span className="text-[11px] text-cyan-200/80 hidden sm:inline">
                    {settings.language}
                  </span>
                </div>
              </div>

              <p className="text-sm leading-relaxed text-white sm:text-[15px]">
                {interimText ? (
                  <span className="text-cyan-200 italic">&ldquo;{interimText}&rdquo;</span>
                ) : (
                  subtitle
                )}
              </p>

              {/* Inline Text/Command Input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendMessage(inputText);
                }}
                className="mt-4 flex items-center gap-2"
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Ask Shrzu in Hinglish, Hindi, Nepali, or English..."
                  className="h-11 min-w-0 flex-1 rounded-2xl border border-white/12 bg-[#0b0813]/70 px-3.5 text-sm text-white placeholder:text-purple-200/40 focus:border-pink-400/50 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isSending || !inputText.trim()}
                  aria-label="Send message to Shrzu"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-500 to-cyan-500 text-white shadow-lg shadow-pink-500/25 transition hover:brightness-110 disabled:opacity-45"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>

              {/* Quick Suggestions */}
              <div className="mt-3 flex flex-wrap gap-2">
                {[
                  { label: 'Weather & News', prompt: 'Aaj ka latest tech news aur weather batao Ji' },
                  { label: 'Open Netflix', prompt: 'Turn on Living Room TV and open Netflix' },
                  { label: 'Build Clock App', prompt: 'Create a glowing romantic digital clock HTML webpage with live preview' },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => void handleSendMessage(chip.prompt, chip.label === 'Build Clock App' ? 'code' : 'chat')}
                    disabled={isSending}
                    className="rounded-xl border border-white/10 bg-white/[0.05] px-3 py-1.5 text-[11px] font-medium text-purple-100/90 transition hover:border-pink-400/35 hover:bg-pink-500/15 whitespace-nowrap disabled:opacity-50"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* RIGHT / 2-COLUMN GLASSMORPHISM DASHBOARD GRID */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
            {/* 1) Smart TV Controller Card */}
            <article className="glass-card flex flex-col justify-between rounded-[24px] p-4 sm:p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300 border border-cyan-400/20">
                      <Tv className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-white">Smart TV Controller</h2>
                      <p className="text-xs text-purple-200/70 tabular-nums">
                        {tv.ip ? `${tv.ip}:${tv.port}` : tv.name} ·{' '}
                        {tv.power ? `${tv.activeApp} · ${tv.muted ? 'Muted' : `${tv.volume}%`}` : 'Off'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => applySmartTvCommand('power_toggle')}
                    aria-label="Toggle TV Power"
                    className={`flex h-11 flex-col items-center justify-center rounded-xl border text-[11px] font-medium transition active:scale-95 ${
                      tv.power
                        ? 'border-pink-400/40 bg-pink-500/20 text-pink-100'
                        : 'border-white/10 bg-white/5 text-purple-200/75'
                    }`}
                  >
                    <Power className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => applySmartTvCommand('vol_up')}
                    aria-label="TV Volume Up"
                    className="flex h-11 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white hover:bg-white/10 active:scale-95"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => applySmartTvCommand('vol_down')}
                    aria-label="TV Volume Down"
                    className="flex h-11 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white hover:bg-white/10 active:scale-95"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => applySmartTvCommand('home')}
                    className="flex h-11 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-xs font-medium text-purple-100 hover:bg-white/10 active:scale-95"
                  >
                    Apps
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveModal('remote')}
                className="mt-3.5 flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-500/12 text-xs font-medium text-cyan-100 transition hover:bg-cyan-500/20"
              >
                Open Remote Mode
              </button>
            </article>

            {/* 2) Device & Phone Control Card */}
            <article className="glass-card rounded-[24px] p-4 sm:p-5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-pink-500/15 text-pink-300 border border-pink-400/20">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-white">Device &amp; Phone</h2>
                  <p className="text-xs text-purple-200/70">System status toggles</p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">
                {[
                  { key: 'wifi' as const, label: 'Wi-Fi', icon: Wifi },
                  { key: 'bluetooth' as const, label: 'Bluetooth', icon: Bluetooth },
                  { key: 'screenMonitor' as const, label: 'Screen Monitor', icon: Monitor },
                  { key: 'filesAccess' as const, label: 'Files Access', icon: FolderCheck },
                ].map((item) => {
                  const Icon = item.icon;
                  const on = device[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => quickToggleDevice(item.key, item.label)}
                      className={`flex h-10 items-center gap-2 rounded-xl border px-3 text-xs font-medium transition active:scale-95 ${
                        on
                          ? 'border-pink-400/35 bg-pink-500/16 text-white'
                          : 'border-white/10 bg-white/[0.04] text-purple-200/60'
                      }`}
                    >
                      <Icon className={`h-3.5 w-3.5 shrink-0 ${on ? 'text-pink-300' : 'text-purple-300/50'}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => quickToggleDevice('notifications', 'Notifications')}
                className={`mt-2 flex h-10 w-full items-center justify-between rounded-xl border px-3 text-xs font-medium transition ${
                  device.notifications
                    ? 'border-cyan-400/35 bg-cyan-500/14 text-cyan-100'
                    : 'border-white/10 bg-white/[0.04] text-purple-200/60'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Bell className="h-3.5 w-3.5" />
                  Notifications
                </span>
                <span>{device.notifications ? 'On' : 'Paused'}</span>
              </button>
            </article>

            {/* 3) App & Activity Control Card */}
            <article className="glass-card sm:col-span-2 rounded-[24px] p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-white">App &amp; Activity Control</h2>
                  <p className="text-xs text-purple-200/70">
                    {apps.filter((a) => a.monitored).length} of {apps.length} apps monitored
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal('apps')}
                  className="rounded-xl border border-white/12 bg-white/5 px-3 py-1.5 text-xs font-medium text-purple-100 hover:bg-white/10"
                >
                  Configure
                </button>
              </div>

              <div className="mt-4 grid grid-cols-5 gap-2">
                {apps.map((app) => {
                  const Icon = appIconFor(app.id);
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => applyPhoneAction('open_app', app.name)}
                      className={`group flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 transition active:scale-95 ${
                        app.monitored
                          ? 'border-white/14 bg-white/[0.06] hover:border-pink-400/35'
                          : 'border-white/5 bg-white/[0.02] opacity-55'
                      }`}
                    >
                      <div
                        className="flex h-10 w-10 items-center justify-center rounded-xl bg-black/30"
                        style={{ color: app.accent }}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="w-full truncate text-center text-[11px] font-medium text-purple-100">
                        {app.name === 'Phone Calls' ? 'Calls' : app.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </article>

            {/* 4) Coding & Search Sandbox Card */}
            <article className="glass-card sm:col-span-2 rounded-[24px] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/20 text-purple-200 border border-purple-400/25">
                    <Code2 className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-white">Coding &amp; Search Sandbox</h2>
                    <p className="text-xs text-purple-200/70">
                      Live Google Search grounding &amp; ShrzuProjects preview
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadActive}
                    aria-label="Save current project file"
                    className="flex h-9 items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-3 text-xs font-medium text-purple-100 hover:bg-white/10"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveModal('code')}
                    className="flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-pink-500/85 to-cyan-500/85 px-3.5 text-xs font-semibold text-white transition hover:brightness-110"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Live Preview
                  </button>
                </div>
              </div>

              {/* Grounding Search Citations */}
              {latestSources.length > 0 && (
                <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                  <span className="flex items-center gap-1 text-[11px] font-medium text-cyan-200">
                    <Search className="h-3 w-3" />
                    Sources:
                  </span>
                  {latestSources.slice(0, 4).map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex max-w-[200px] items-center gap-1 truncate rounded-lg border border-cyan-400/20 bg-cyan-500/10 px-2 py-1 text-[11px] text-cyan-100 hover:bg-cyan-500/20"
                    >
                      <span className="truncate">{src.title || src.url.replace(/^https?:\/\//, '')}</span>
                      <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                    </a>
                  ))}
                </div>
              )}

              {/* Syntax Preview */}
              <div className="mt-3.5 overflow-hidden rounded-2xl border border-white/10 bg-[#090612]">
                <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2 text-[11px] text-purple-200/65">
                  <span className="font-mono">{activeProject.filename}</span>
                  <span>
                    {activeProject.language.toUpperCase()} · {projects.length} {projects.length === 1 ? 'file' : 'files'}
                  </span>
                </div>
                <pre className="max-h-36 overflow-hidden p-3.5 font-mono text-[11px] leading-relaxed text-cyan-100/90">
                  {activeProject.code.slice(0, 460)}
                  {activeProject.code.length > 460 ? '\n...' : ''}
                </pre>
              </div>
            </article>

            {/* 5) Live Wallpaper Setup Card */}
            <article className="glass-card sm:col-span-2 relative overflow-hidden rounded-[24px] p-4 sm:p-5">
              <img
                src={WALLPAPER_BG}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-30"
              />
              <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-pink-500/20 text-pink-200 border border-pink-400/30">
                    <ImageIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-white">Live Wallpaper Engine</h2>
                    <p className="text-xs text-purple-100/80">
                      {settings.wallpaperActive
                        ? 'Active across Home & Lock Screen canvas'
                        : 'Ambient aurora glow synced with Shrzu'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal('wallpaper')}
                  className="flex h-11 shrink-0 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-pink-500 to-purple-500 px-5 text-xs font-semibold text-white shadow-lg shadow-pink-500/25 transition hover:brightness-110 active:scale-[0.98]"
                >
                  {settings.wallpaperActive
                    ? 'Preview Active Wallpaper'
                    : 'Activate Live Wallpaper Engine — Home & Lock Screen'}
                </button>
              </div>
            </article>
          </section>
        </main>
      </div>

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-24 left-1/2 z-40 -translate-x-1/2 rounded-full border border-pink-400/35 bg-[#151124]/92 px-4 py-2 text-xs font-medium text-pink-100 shadow-xl backdrop-blur-md whitespace-nowrap"
        >
          {toast}
        </div>
      )}

      {/* BOTTOM DOCK */}
      <nav
        aria-label="Quick navigation dock"
        className="fixed inset-x-0 bottom-3 z-40 mx-auto w-[calc(100%-24px)] max-w-lg px-1"
      >
        <div className="glass-dock grid grid-cols-5 items-center rounded-[28px] px-2 py-1.5">
          <button
            type="button"
            onClick={() => setActiveModal('brain')}
            aria-label="AI Brain and Memory"
            className="flex h-12 flex-col items-center justify-center gap-0.5 rounded-2xl text-purple-200/80 transition hover:bg-white/5 hover:text-white"
          >
            <Brain className="h-5 w-5" />
            <span className="text-[10px] font-medium">Memory</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveModal('remote')}
            aria-label="Smart TV Full Remote"
            className="flex h-12 flex-col items-center justify-center gap-0.5 rounded-2xl text-purple-200/80 transition hover:bg-white/5 hover:text-white"
          >
            <Tv className="h-5 w-5" />
            <span className="text-[10px] font-medium">Remote</span>
          </button>

          {/* Central Glowing Mic Orb */}
          <div className="relative flex flex-col items-center justify-center">
            {(voiceEngine.isMicActive || voiceState === 'speaking') && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-4 h-16 w-16 rounded-full border border-pink-400/60 animate-orb-ripple"
              />
            )}
            <button
              type="button"
              onClick={voiceEngine.toggleMic}
              aria-label={voiceEngine.isMicActive ? 'Stop listening' : 'Listening: Hey Shrzu'}
              className={`-mt-6 flex h-16 w-16 items-center justify-center rounded-full border-2 text-white shadow-2xl transition active:scale-95 ${
                voiceEngine.isMicActive
                  ? 'border-cyan-200 bg-gradient-to-br from-cyan-400 via-pink-500 to-purple-600 shadow-cyan-500/45'
                  : 'border-pink-200/80 bg-gradient-to-br from-pink-500 via-fuchsia-500 to-purple-600 shadow-pink-500/45 hover:brightness-110'
              }`}
            >
              <Mic className="h-6 w-6" />
            </button>
            <span className="mt-0.5 whitespace-nowrap text-[9px] font-medium text-pink-200/90">
              {voiceEngine.isMicActive ? 'Listening...' : 'Hey Shrzu'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setActiveModal('apps')}
            aria-label="App Automation"
            className="flex h-12 flex-col items-center justify-center gap-0.5 rounded-2xl text-purple-200/80 transition hover:bg-white/5 hover:text-white"
          >
            <Bell className="h-5 w-5" />
            <span className="text-[10px] font-medium">Apps</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveModal('settings')}
            aria-label="Settings"
            className="flex h-12 flex-col items-center justify-center gap-0.5 rounded-2xl text-purple-200/80 transition hover:bg-white/5 hover:text-white"
          >
            <Settings className="h-5 w-5" />
            <span className="text-[10px] font-medium">Settings</span>
          </button>
        </div>
      </nav>

      {/* Modals & Drawers */}
      <SmartTvRemoteModal
        open={activeModal === 'remote'}
        tv={tv}
        onClose={() => setActiveModal(null)}
        onCommand={applySmartTvCommand}
      />

      <CodePreviewModal
        open={activeModal === 'code'}
        files={projects}
        selectedId={selectedProjectId}
        onSelect={setSelectedProjectId}
        onUpdateCode={(id, code) =>
          setProjects((prev) =>
            prev.map((f) => (f.id === id ? { ...f, code, updatedAt: nowTime() } : f))
          )
        }
        onDeleteFile={(id) => {
          setProjects((prev) => {
            const next = prev.filter((f) => f.id !== id);
            if (selectedProjectId === id) {
              setSelectedProjectId(next[0]?.id || null);
            }
            return next;
          });
        }}
        onAskGenerate={() => {
          inputRef.current?.focus();
          setInputText('Create a glowing music visualizer HTML webpage');
        }}
        onClose={() => setActiveModal(null)}
      />

      <WallpaperPreviewModal
        open={activeModal === 'wallpaper'}
        active={settings.wallpaperActive}
        amplitudeRef={voiceEngine.amplitudeRef}
        onViewSource={() => setActiveModal('brain')}
        onActivate={(active) => {
          setSettings((prev) => ({ ...prev, wallpaperActive: active }));
          showToast(
            active
              ? 'Live Wallpaper active (Android: ACTION_CHANGE_LIVE_WALLPAPER)'
              : 'Live Wallpaper paused'
          );
          addActivity(
            'Wallpaper Engine',
            active
              ? 'Activated ShrzuLiveWallpaperService'
              : 'Deactivated live wallpaper',
            'voice'
          );
        }}
        onClose={() => setActiveModal(null)}
      />

      <BrainMemoryDrawer
        open={activeModal === 'brain'}
        memories={memories}
        messages={messages}
        activityLog={activityLog}
        onAddMemory={addMemoryItem}
        onDeleteMemory={(id) => setMemories((prev) => prev.filter((m) => m.id !== id))}
        onClose={() => setActiveModal(null)}
      />

      <AppAutomationModal
        open={activeModal === 'apps'}
        apps={apps}
        onToggleMonitor={(id) => {
          setApps((prev) =>
            prev.map((a) => (a.id === id ? { ...a, monitored: !a.monitored } : a))
          );
        }}
        onQuickAction={(prompt) => void handleSendMessage(prompt)}
        onClose={() => setActiveModal(null)}
      />

      <SettingsDrawer
        open={activeModal === 'settings'}
        settings={settings}
        tv={tv}
        geminiStatus={geminiStatus}
        onTestGemini={async () => {
          setErrorBanner(null);
          try {
            const res = await fetch('/api/shrzu/test', { method: 'POST' });
            const data = (await res.json()) as {
              connected?: boolean;
              model?: string;
              latencyMs?: number;
              error?: string;
            };
            if (!res.ok || !data.connected) {
              const msg = data.error || `HTTP ${res.status}`;
              setGeminiStatus({ state: 'error', detail: `Error: ${msg}` });
              setErrorBanner(`Gemini error: ${msg}`);
              return;
            }
            setGeminiStatus({
              state: 'connected',
              detail: `Connected to ${data.model} (${data.latencyMs}ms).`,
            });
            showToast(`Connected (${data.model})`);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Network error';
            setGeminiStatus({ state: 'error', detail: `Error: ${msg}` });
            setErrorBanner(`Gemini error: ${msg}`);
          }
        }}
        onTestVoice={async () => {
          setErrorBanner(null);
          const result = await voiceEngine.testVoice();
          showToast(
            result.engine.startsWith('gemini_tts')
              ? 'Speaking via Gemini TTS'
              : 'Speaking via device female voice'
          );
        }}
        onUpdate={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
        onUpdateTv={(patch) => setTv((prev) => ({ ...prev, ...patch }))}
        onTestTv={() => dispatchTvNetwork(tv, 'home')}
        onOpenVoiceprint={() => setActiveModal('voiceprint')}
        onClose={() => setActiveModal(null)}
      />

      <VoiceprintSetupModal
        open={activeModal === 'voiceprint'}
        settings={settings}
        onUpdate={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
        onEnrolled={() => {
          showToast('15s owner voiceprint enrolled');
          addActivity('Voiceprint Setup', '15s owner voice sample recorded', 'voice');
        }}
        onClose={() => setActiveModal(null)}
      />
    </div>
  );
}
