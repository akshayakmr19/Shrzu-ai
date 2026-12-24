import React, { useState } from 'react';
import {
  Brain,
  Code2,
  Copy,
  Check,
  History,
  MessageSquare,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { ActivityLogItem, ChatMessage, MemoryItem } from '../types';
import { KOTLIN_BLUEPRINT_CODE } from '../data/defaults';

interface BrainMemoryDrawerProps {
  open: boolean;
  memories: MemoryItem[];
  messages: ChatMessage[];
  activityLog: ActivityLogItem[];
  onAddMemory: (fact: string, category: string) => void;
  onDeleteMemory: (id: string) => void;
  onClose: () => void;
}

export const BrainMemoryDrawer: React.FC<BrainMemoryDrawerProps> = ({
  open,
  memories,
  messages,
  activityLog,
  onAddMemory,
  onDeleteMemory,
  onClose,
}) => {
  const [tab, setTab] = useState<'memories' | 'chat' | 'activity' | 'kotlin'>('memories');
  const [fact, setFact] = useState('');
  const [category, setCategory] = useState('Preference');
  const [copiedKt, setCopiedKt] = useState(false);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fact.trim()) return;
    onAddMemory(fact.trim(), category);
    setFact('');
  };

  const handleCopyKotlin = async () => {
    await navigator.clipboard.writeText(KOTLIN_BLUEPRINT_CODE);
    setCopiedKt(true);
    setTimeout(() => setCopiedKt(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Shrzu AI Brain and Memory"
    >
      <div
        className="flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px] border border-white/15 bg-[#120d22]/96 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-pink-500/15 text-pink-300 border border-pink-400/25">
              <Brain className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">AI Brain & Memory</h2>
              <p className="text-xs text-purple-200/70">
                {memories.length} memories · {messages.length} messages
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Brain"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/5 text-purple-100 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex gap-1.5 overflow-x-auto border-b border-white/10 px-4 py-2.5">
          {[
            { id: 'memories', label: 'Memories', icon: Brain },
            { id: 'chat', label: 'Transcript', icon: MessageSquare },
            { id: 'activity', label: 'Actions', icon: History },
            { id: 'kotlin', label: 'Kotlin Spec', icon: Code2 },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                  active
                    ? 'bg-pink-500/22 text-pink-100 border border-pink-400/35'
                    : 'bg-white/[0.04] text-purple-200/75 hover:bg-white/[0.08]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'memories' && (
            <div className="space-y-4">
              <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
                <input
                  value={fact}
                  onChange={(e) => setFact(e.target.value)}
                  placeholder="Teach Shrzu something to remember..."
                  className="h-11 flex-1 rounded-xl border border-white/12 bg-white/5 px-3.5 text-sm text-white placeholder:text-purple-200/40 focus:border-pink-400/50 focus:outline-none"
                />
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  aria-label="Memory category"
                  className="h-11 rounded-xl border border-white/12 bg-[#1a1330] px-3 text-xs text-purple-100 focus:outline-none"
                >
                  <option value="Preference">Preference</option>
                  <option value="Routine">Routine</option>
                  <option value="Favorite">Favorite</option>
                  <option value="People">People</option>
                </select>
                <button
                  type="submit"
                  className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-pink-500 to-purple-500 px-4 text-xs font-semibold text-white"
                >
                  <Plus className="h-4 w-4" />
                  Save
                </button>
              </form>

              <div className="space-y-2.5">
                {memories.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-start justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5"
                  >
                    <div>
                      <p className="text-sm text-purple-50">{m.fact}</p>
                      <p className="mt-1 text-xs text-purple-200/55">
                        {m.category} · {m.createdAt}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteMemory(m.id)}
                      aria-label="Delete memory"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-purple-200/55 hover:bg-rose-500/15 hover:text-rose-200"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'chat' && (
            <div className="space-y-3">
              {messages.length === 0 ? (
                <p className="py-10 text-center text-sm text-purple-200/60">
                  No messages yet. Say &ldquo;Hey Shrzu&rdquo; or type below to start chatting.
                </p>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-2xl border p-3.5 text-sm ${
                      msg.role === 'user'
                        ? 'ml-8 border-cyan-400/20 bg-cyan-500/10 text-cyan-50'
                        : 'mr-8 border-pink-400/20 bg-pink-500/10 text-pink-50'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between text-[11px] text-purple-200/60">
                      <span>{msg.role === 'user' ? 'You' : 'Shrzu'}</span>
                      <span>
                        {msg.timestamp}
                        {msg.modelUsed ? ` · ${msg.modelUsed}` : ''}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'activity' && (
            <div className="space-y-2.5">
              {activityLog.length === 0 ? (
                <p className="py-10 text-center text-sm text-purple-200/60">
                  Device toggles, TV commands, and tool actions will appear here.
                </p>
              ) : (
                activityLog.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">{item.title}</p>
                      <p className="truncate text-xs text-purple-200/65">{item.detail}</p>
                    </div>
                    <span className="shrink-0 pl-3 text-[11px] text-purple-200/50 tabular-nums">
                      {item.timestamp}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'kotlin' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-purple-200/75">
                  Native Android modules added under <span className="font-mono text-cyan-200">/native-android-reference/app/src/main/</span>
                </p>
                <button
                  type="button"
                  onClick={handleCopyKotlin}
                  className="flex shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10"
                >
                  {copiedKt ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedKt ? 'Copied' : 'Copy Compose'}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {[
                  { path: 'AndroidManifest.xml', note: 'Wallpaper + mic foreground service + lock screen flags' },
                  { path: 'res/xml/shrzu_wallpaper.xml', note: 'Live wallpaper metadata descriptor' },
                  { path: 'wallpaper/ShrzuLiveWallpaperService.kt', note: 'Canvas ambient waves, avatar aura & particles' },
                  { path: 'voice/ShrzuVoiceForegroundService.kt', note: 'Microphone ForegroundService + WakeLock loop' },
                  { path: 'voice/PicovoiceHooks.kt', note: 'Porcupine wake-word & Eagle speaker verification stubs' },
                  { path: 'voice/ShrzuSpeechManager.kt', note: 'Android TTS (hi-IN/en-IN female) & SpeechRecognizer' },
                  { path: 'automation/ShrzuAccessibilityService.kt', note: 'Read screen, click nodes, scroll & app automation' },
                  { path: 'res/xml/shrzu_accessibility_config.xml', note: 'Accessibility retrieval & gesture XML config' },
                  { path: 'automation/ShrzuNotificationService.kt', note: 'Read incoming alerts & RemoteInput quick reply' },
                  { path: 'automation/ShrzuDeviceActions.kt', note: 'Call, SMS, Files, MediaProjection Vision & Shizuku' },
                  { path: 'tv/SmartTvNetworkController.kt', note: 'Samsung Tizen WS (8001/8002) & Android TV ADB' },
                  { path: 'MainActivity.kt', note: 'setShowWhenLocked, setTurnScreenOn, wallpaper intent' },
                  { path: 'ui/VoiceprintSetupScreen.kt', note: '15s enrollment, AccessKey & Extend Unlock screen' },
                ].map((mod) => (
                  <div
                    key={mod.path}
                    className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5"
                  >
                    <p className="truncate font-mono text-[11px] text-cyan-200">{mod.path}</p>
                    <p className="mt-0.5 text-[11px] text-purple-200/65">{mod.note}</p>
                  </div>
                ))}
              </div>

              <pre className="overflow-x-auto rounded-2xl border border-white/10 bg-[#090612] p-4 font-mono text-xs leading-relaxed text-cyan-100">
                {KOTLIN_BLUEPRINT_CODE}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
