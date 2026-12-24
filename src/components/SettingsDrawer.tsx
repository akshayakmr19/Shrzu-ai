import React, { useEffect, useState } from 'react';
import {
  ChevronRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mic,
  Radio,
  Settings2,
  ShieldCheck,
  Smartphone,
  Tv,
  Volume2,
  X,
} from 'lucide-react';
import { ShrzuSettings, SmartTvState, SmartTvType } from '../types';
import {
  getStoredGeminiApiKey,
  setStoredGeminiApiKey,
} from '../lib/shrzuClient';

interface SettingsDrawerProps {
  open: boolean;
  settings: ShrzuSettings;
  tv: SmartTvState;
  geminiStatus: { state: 'unknown' | 'connected' | 'error'; detail: string };
  onTestGemini: () => Promise<void>;
  onTestVoice: () => Promise<void>;
  onUpdate: (patch: Partial<ShrzuSettings>) => void;
  onUpdateTv: (patch: Partial<SmartTvState>) => void;
  onTestTv: () => Promise<string>;
  onOpenVoiceprint: () => void;
  onClose: () => void;
}

const VOICES = [
  { id: 'Kore', label: 'Kore', desc: 'Warm & gentle' },
  { id: 'Zephyr', label: 'Zephyr', desc: 'Bright & sweet' },
  { id: 'Aoede', label: 'Aoede', desc: 'Soft & melodic' },
  { id: 'Leda', label: 'Leda', desc: 'Calm & caring' },
];

const LANGUAGES = ['Auto / Hinglish', 'Hindi', 'English', 'Nepali'];

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  settings,
  tv,
  geminiStatus,
  onTestGemini,
  onTestVoice,
  onUpdate,
  onUpdateTv,
  onTestTv,
  onOpenVoiceprint,
  onClose,
}) => {
  const [testingTv, setTestingTv] = useState(false);
  const [tvTestMsg, setTvTestMsg] = useState<string | null>(null);
  const [testingGemini, setTestingGemini] = useState(false);
  const [testingVoice, setTestingVoice] = useState(false);
  const [apkKey, setApkKey] = useState('');
  const [showApkKey, setShowApkKey] = useState(false);
  const [apkKeySaved, setApkKeySaved] = useState(false);

  useEffect(() => {
    if (open) {
      setApkKey(getStoredGeminiApiKey());
      setApkKeySaved(false);
    }
  }, [open]);

  if (!open) return null;

  const handleApkKeyChange = (value: string) => {
    setApkKey(value);
    setStoredGeminiApiKey(value);
    setApkKeySaved(true);
  };

  const handleTvTypeChange = (tvType: SmartTvType) => {
    onUpdateTv({
      tvType,
      port: tvType === 'samsung_tizen' ? 8001 : 5555,
    });
    setTvTestMsg(null);
  };

  const handleTestConnection = async () => {
    setTestingTv(true);
    setTvTestMsg(null);
    try {
      const msg = await onTestTv();
      setTvTestMsg(msg);
    } finally {
      setTestingTv(false);
    }
  };

  const handleTestGemini = async () => {
    setTestingGemini(true);
    try {
      await onTestGemini();
    } finally {
      setTestingGemini(false);
    }
  };

  const handleTestVoice = async () => {
    setTestingVoice(true);
    try {
      await onTestVoice();
    } finally {
      setTestingVoice(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Shrzu Settings"
    >
      <div
        className="w-full max-w-md rounded-t-[28px] sm:rounded-[28px] border border-white/15 bg-[#120d22]/96 p-5 shadow-2xl max-h-[88dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-300 border border-cyan-400/25">
              <Settings2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Shrzu Settings</h2>
              <p className="text-xs text-purple-200/70">AI brain, voice &amp; Smart TV Wi-Fi</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/5 text-purple-100 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Gemini Brain Status & Voice Test */}
          <section className="rounded-2xl border border-pink-400/30 bg-gradient-to-br from-pink-500/12 to-purple-600/12 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-white">Gemini Brain Setup</p>
              <span
                className={`text-[11px] font-medium ${
                  geminiStatus.state === 'connected'
                    ? 'text-emerald-300'
                    : geminiStatus.state === 'error'
                      ? 'text-rose-300'
                      : 'text-purple-200/70'
                }`}
              >
                {geminiStatus.state === 'connected'
                  ? 'Connected to Gemini'
                  : geminiStatus.state === 'error'
                    ? 'Error'
                    : 'Not tested yet'}
              </span>
            </div>

            <p className="text-[11px] leading-relaxed text-purple-100/80">
              {geminiStatus.detail ||
                'Web preview uses your server secret automatically. For the standalone Android APK, enter your Gemini API key below.'}
            </p>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="shrzu-apk-gemini-key"
                  className="flex items-center gap-1.5 text-[11px] font-medium text-pink-100"
                >
                  <KeyRound className="h-3.5 w-3.5 text-pink-300" />
                  Gemini API Key (For Standalone APK)
                </label>
                {apkKeySaved && (
                  <span className="text-[10px] font-medium text-emerald-300">Saved locally</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="shrzu-apk-gemini-key"
                  type={showApkKey ? 'text' : 'password'}
                  value={apkKey}
                  onChange={(e) => handleApkKeyChange(e.target.value)}
                  placeholder="AIzaSy... (stored only on this device)"
                  autoComplete="off"
                  spellCheck={false}
                  className="h-10 min-w-0 flex-1 rounded-xl border border-white/15 bg-[#0b0813]/85 px-3 font-mono text-xs text-white placeholder:text-purple-200/35 focus:border-pink-400/55 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowApkKey((v) => !v)}
                  aria-label={showApkKey ? 'Hide API key' : 'Show API key'}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-white/5 text-purple-100 transition hover:bg-white/10"
                >
                  {showApkKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="text-[10px] leading-relaxed text-purple-200/60">
                Saved in localStorage and used directly when running inside the Android APK or when <span className="font-mono">/api/shrzu/*</span> is unavailable.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={testingGemini}
                onClick={() => void handleTestGemini()}
                className="flex h-10 items-center justify-center rounded-xl bg-gradient-to-r from-pink-500 to-cyan-500 px-3 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
              >
                {testingGemini ? 'Testing...' : 'Test Connection'}
              </button>
              <button
                type="button"
                disabled={testingVoice}
                onClick={() => void handleTestVoice()}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-pink-400/35 bg-pink-500/15 px-3 text-xs font-semibold text-pink-100 transition hover:bg-pink-500/25 disabled:opacity-50"
              >
                <Volume2 className="h-3.5 w-3.5" />
                {testingVoice ? 'Speaking...' : 'Test Voice'}
              </button>
            </div>
          </section>

          {/* Dedicated Voiceprint Setup Entry */}
          <button
            type="button"
            onClick={onOpenVoiceprint}
            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-cyan-400/35 bg-gradient-to-r from-cyan-500/14 to-pink-500/12 p-4 text-left transition hover:border-cyan-300/55 active:scale-[0.99]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-200">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">Voiceprint Setup</p>
                <p className="truncate text-xs text-cyan-100/80">
                  {settings.voiceprintEnrolled
                    ? `Owner enrolled · Porcupine ${settings.picovoiceAccessKey ? 'key set' : 'stub'}`
                    : 'Record 15s sample · Configure Picovoice'}
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-cyan-200" />
          </button>

          {/* Smart TV Wi-Fi Setup (No IR Required) */}
          <section className="rounded-2xl border border-white/12 bg-white/[0.04] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Tv className="h-4 w-4 text-cyan-300" />
                <p className="text-sm font-semibold text-white">Smart TV Wi-Fi Setup</p>
              </div>
              <span
                className={`text-[10px] font-medium ${
                  tv.connectionStatus === 'connected'
                    ? 'text-emerald-300'
                    : tv.connectionStatus === 'unreachable'
                      ? 'text-amber-200'
                      : 'text-purple-200/60'
                }`}
              >
                {tv.connectionStatus === 'connected'
                  ? 'Connected'
                  : tv.connectionStatus === 'unreachable'
                    ? 'LAN Saved'
                    : 'Not set'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleTvTypeChange('samsung_tizen')}
                className={`rounded-xl border px-2.5 py-2 text-left text-[11px] font-medium transition ${
                  tv.tvType === 'samsung_tizen'
                    ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100'
                    : 'border-white/10 bg-white/[0.03] text-purple-200/75'
                }`}
              >
                Samsung Tizen WS
                <span className="block text-[10px] font-normal opacity-75">Port 8001 / 8002</span>
              </button>
              <button
                type="button"
                onClick={() => handleTvTypeChange('android_tv_adb')}
                className={`rounded-xl border px-2.5 py-2 text-left text-[11px] font-medium transition ${
                  tv.tvType === 'android_tv_adb'
                    ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100'
                    : 'border-white/10 bg-white/[0.03] text-purple-200/75'
                }`}
              >
                Android TV / ADB
                <span className="block text-[10px] font-normal opacity-75">Port 5555 Wi-Fi</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={tv.ip}
                onChange={(e) => onUpdateTv({ ip: e.target.value })}
                placeholder="192.168.1.42"
                aria-label="Smart TV local IP address"
                className="col-span-2 h-10 rounded-xl border border-white/12 bg-[#0b0813]/80 px-3 font-mono text-xs text-white placeholder:text-purple-200/35 focus:border-cyan-400/50 focus:outline-none"
              />
              <input
                type="number"
                value={tv.port}
                onChange={(e) => onUpdateTv({ port: Number(e.target.value) || (tv.tvType === 'samsung_tizen' ? 8001 : 5555) })}
                aria-label="Smart TV port"
                className="h-10 rounded-xl border border-white/12 bg-[#0b0813]/80 px-3 font-mono text-xs text-white focus:border-cyan-400/50 focus:outline-none tabular-nums"
              />
            </div>

            {tv.tvType === 'samsung_tizen' && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={tv.tizenToken}
                  onChange={(e) => onUpdateTv({ tizenToken: e.target.value })}
                  placeholder="Optional Tizen pairing token (wss 8002)"
                  aria-label="Samsung Tizen pairing token"
                  className="h-9 min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0b0813]/75 px-3 text-[11px] text-white placeholder:text-purple-200/35 focus:border-cyan-400/40 focus:outline-none font-mono"
                />
              </div>
            )}

            <button
              type="button"
              disabled={testingTv || !tv.ip.trim()}
              onClick={() => void handleTestConnection()}
              className="flex h-10 w-full items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/15 text-xs font-medium text-cyan-100 transition hover:bg-cyan-500/25 disabled:opacity-45"
            >
              {testingTv ? 'Checking TV...' : 'Test Wi-Fi TV Connection'}
            </button>

            {tvTestMsg && (
              <p className="rounded-xl bg-black/30 px-3 py-2 text-[11px] leading-relaxed text-purple-100/85">
                {tvTestMsg}
              </p>
            )}
          </section>

          {/* Voice Persona */}
          <div>
            <p className="mb-2 text-xs font-medium text-purple-200/80">Sweet Voice Persona</p>
            <div className="grid grid-cols-2 gap-2">
              {VOICES.map((v) => {
                const active = settings.voice === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onUpdate({ voice: v.id })}
                    className={`rounded-2xl border p-3 text-left transition ${
                      active
                        ? 'border-pink-400/50 bg-pink-500/18 text-white'
                        : 'border-white/10 bg-white/[0.04] text-purple-200/75 hover:bg-white/[0.08]'
                    }`}
                  >
                    <p className="text-sm font-medium">{v.label}</p>
                    <p className="text-[11px] text-purple-200/60">{v.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Language */}
          <div>
            <p className="mb-2 text-xs font-medium text-purple-200/80">Primary Language</p>
            <div className="grid grid-cols-2 gap-2">
              {LANGUAGES.map((lang) => {
                const active = settings.language === lang;
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => onUpdate({ language: lang })}
                    className={`h-10 rounded-xl border text-xs font-medium transition ${
                      active
                        ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100'
                        : 'border-white/10 bg-white/[0.04] text-purple-200/75 hover:bg-white/[0.08]'
                    }`}
                  >
                    {lang}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Toggles */}
          <div className="space-y-2.5">
            {[
              {
                key: 'autoSpeak' as const,
                label: 'Auto-Speak Replies',
                desc: 'Play Shrzu voice response automatically',
                icon: Volume2,
              },
              {
                key: 'liveMode' as const,
                label: 'Live Voice Stream Mode',
                desc: 'Use bidirectional Gemini Live audio on mic tap',
                icon: Radio,
              },
              {
                key: 'foregroundMicEnabled' as const,
                label: 'Foreground Mic Service',
                desc: 'Android microphone foreground service hook',
                icon: Mic,
              },
              {
                key: 'lockScreenWakeEnabled' as const,
                label: 'Lock Screen Wake-Up',
                desc: 'setShowWhenLocked & setTurnScreenOn',
                icon: Smartphone,
              },
              {
                key: 'extendUnlockEnabled' as const,
                label: 'Extend Unlock / Smart Lock Guide',
                desc: 'Show Android hands-free unlock steps',
                icon: Lock,
              },
            ].map((row) => {
              const Icon = row.icon;
              const checked = settings[row.key];
              return (
                <div
                  key={row.key}
                  className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon className="h-4 w-4 shrink-0 text-pink-300" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">{row.label}</p>
                        <p className="truncate text-[11px] text-purple-200/60">{row.desc}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={checked}
                      aria-label={row.label}
                      onClick={() => onUpdate({ [row.key]: !checked })}
                      className={`relative h-7 w-12 shrink-0 rounded-full transition ${
                        checked ? 'bg-pink-500/80' : 'bg-white/15'
                      }`}
                    >
                      <span
                        className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                          checked ? 'left-6' : 'left-1'
                        }`}
                      />
                    </button>
                  </div>

                  {row.key === 'extendUnlockEnabled' && checked && (
                    <p className="rounded-xl border border-cyan-400/20 bg-cyan-500/10 px-3 py-2 text-[11px] leading-relaxed text-cyan-50/90">
                      On Android, open <strong>Settings → Security &amp; privacy → Extend Unlock</strong> (Smart Lock) and enable <strong>Trusted Places</strong> or <strong>Trusted Devices</strong> for safe hands-free wake access.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
