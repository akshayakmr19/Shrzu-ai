import React from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CornerUpLeft,
  Home,
  Minus,
  Pause,
  Plus,
  Power,
  Tv,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { SmartTvState } from '../types';

interface SmartTvRemoteModalProps {
  open: boolean;
  tv: SmartTvState;
  onClose: () => void;
  onCommand: (command: string, appName?: string) => void;
}

const STREAMING_APPS = [
  { name: 'Netflix', color: 'from-rose-600/30 to-red-900/30 border-rose-500/30 text-rose-200' },
  { name: 'YouTube', color: 'from-red-500/30 to-pink-900/30 border-red-400/30 text-red-100' },
  { name: 'Prime Video', color: 'from-sky-500/30 to-blue-900/30 border-sky-400/30 text-sky-100' },
  { name: 'Hotstar', color: 'from-indigo-500/30 to-cyan-900/30 border-cyan-400/30 text-cyan-100' },
  { name: 'Spotify', color: 'from-emerald-500/30 to-teal-900/30 border-emerald-400/30 text-emerald-100' },
];

export const SmartTvRemoteModal: React.FC<SmartTvRemoteModalProps> = ({
  open,
  tv,
  onClose,
  onCommand,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Smart TV Remote Control"
    >
      <div
        className="w-full max-w-md rounded-t-[28px] sm:rounded-[28px] glass-card border border-white/15 bg-[#120d22]/95 p-5 shadow-2xl max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-white/20 sm:hidden" />

        <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-300 border border-cyan-400/25">
              <Tv className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">{tv.name}</h2>
              <p className="text-xs text-purple-200/70 tabular-nums">
                {tv.power ? `On · ${tv.activeApp} · Vol ${tv.muted ? 'Muted' : `${tv.volume}%`}` : 'Standby'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close TV Remote"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/5 text-purple-100 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Power & Quick Bar */}
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => onCommand('power_toggle')}
            className={`flex h-12 items-center justify-center gap-2 rounded-2xl border text-xs font-medium transition active:scale-95 ${
              tv.power
                ? 'border-pink-400/40 bg-pink-500/20 text-pink-100'
                : 'border-white/10 bg-white/5 text-purple-200'
            }`}
          >
            <Power className="h-4 w-4" />
            {tv.power ? 'Turn Off' : 'Turn On'}
          </button>
          <button
            type="button"
            onClick={() => onCommand('mute')}
            className={`flex h-12 items-center justify-center gap-2 rounded-2xl border text-xs font-medium transition active:scale-95 ${
              tv.muted
                ? 'border-cyan-400/40 bg-cyan-500/20 text-cyan-100'
                : 'border-white/10 bg-white/5 text-purple-100'
            }`}
          >
            {tv.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            {tv.muted ? 'Unmute' : 'Mute'}
          </button>
          <button
            type="button"
            onClick={() => onCommand('play_pause')}
            className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 text-xs font-medium text-purple-100 transition hover:bg-white/10 active:scale-95"
          >
            <Pause className="h-4 w-4" />
            Play/Pause
          </button>
        </div>

        {/* D-Pad Navigation */}
        <div className="my-5 flex items-center justify-center">
          <div className="relative grid h-48 w-48 grid-cols-3 grid-rows-3 place-items-center rounded-full border border-white/12 bg-white/[0.04] p-2 shadow-inner">
            <div />
            <button
              type="button"
              onClick={() => onCommand('up')}
              aria-label="Navigate Up"
              className="flex h-12 w-12 items-center justify-center rounded-full text-purple-100 transition hover:bg-white/10 active:scale-90"
            >
              <ChevronUp className="h-6 w-6" />
            </button>
            <div />

            <button
              type="button"
              onClick={() => onCommand('left')}
              aria-label="Navigate Left"
              className="flex h-12 w-12 items-center justify-center rounded-full text-purple-100 transition hover:bg-white/10 active:scale-90"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>

            <button
              type="button"
              onClick={() => onCommand('ok')}
              className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-pink-500/80 to-purple-600/80 text-sm font-semibold text-white shadow-lg shadow-pink-500/25 transition active:scale-95"
            >
              OK
            </button>

            <button
              type="button"
              onClick={() => onCommand('right')}
              aria-label="Navigate Right"
              className="flex h-12 w-12 items-center justify-center rounded-full text-purple-100 transition hover:bg-white/10 active:scale-90"
            >
              <ChevronRight className="h-6 w-6" />
            </button>

            <div />
            <button
              type="button"
              onClick={() => onCommand('down')}
              aria-label="Navigate Down"
              className="flex h-12 w-12 items-center justify-center rounded-full text-purple-100 transition hover:bg-white/10 active:scale-90"
            >
              <ChevronDown className="h-6 w-6" />
            </button>
            <div />
          </div>
        </div>

        {/* Back / Home + Volume / Channel */}
        <div className="grid grid-cols-2 gap-3">
          <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 p-1.5">
            <button
              type="button"
              onClick={() => onCommand('vol_down')}
              aria-label="Volume Down"
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/5 text-white hover:bg-white/10 active:scale-95"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="text-xs font-medium text-purple-200 tabular-nums">VOL {tv.volume}</span>
            <button
              type="button"
              onClick={() => onCommand('vol_up')}
              aria-label="Volume Up"
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/5 text-white hover:bg-white/10 active:scale-95"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 p-1.5">
            <button
              type="button"
              onClick={() => onCommand('ch_down')}
              aria-label="Channel Down"
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/5 text-white hover:bg-white/10 active:scale-95"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="text-xs font-medium text-purple-200 tabular-nums">CH {tv.channel}</span>
            <button
              type="button"
              onClick={() => onCommand('ch_up')}
              aria-label="Channel Up"
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/5 text-white hover:bg-white/10 active:scale-95"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onCommand('back')}
            className="flex h-11 items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 text-xs font-medium text-purple-100 hover:bg-white/10"
          >
            <CornerUpLeft className="h-4 w-4" />
            Back
          </button>
          <button
            type="button"
            onClick={() => onCommand('home')}
            className="flex h-11 items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 text-xs font-medium text-purple-100 hover:bg-white/10"
          >
            <Home className="h-4 w-4" />
            Home
          </button>
        </div>

        {/* Apps Launcher */}
        <div className="mt-5">
          <p className="mb-2.5 text-xs font-medium text-purple-200/75">Quick Launch Apps</p>
          <div className="grid grid-cols-3 gap-2">
            {STREAMING_APPS.map((app) => (
              <button
                key={app.name}
                type="button"
                onClick={() => onCommand('launch_app', app.name)}
                className={`h-11 rounded-xl border bg-gradient-to-br px-2 text-xs font-medium transition active:scale-95 ${app.color} ${
                  tv.activeApp === app.name ? 'ring-1 ring-white/50' : ''
                }`}
              >
                {app.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
