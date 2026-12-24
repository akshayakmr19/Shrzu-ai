import React from 'react';
import {
  Bell,
  Instagram,
  MessageCircle,
  Phone,
  PlayCircle,
  Share2,
  X,
} from 'lucide-react';
import { AppMonitorItem } from '../types';

interface AppAutomationModalProps {
  open: boolean;
  apps: AppMonitorItem[];
  onToggleMonitor: (id: string) => void;
  onQuickAction: (prompt: string) => void;
  onClose: () => void;
}

const APP_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  facebook: Share2,
  instagram: Instagram,
  youtube: PlayCircle,
  whatsapp: MessageCircle,
  phone_calls: Phone,
};

export const AppAutomationModal: React.FC<AppAutomationModalProps> = ({
  open,
  apps,
  onToggleMonitor,
  onQuickAction,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="App Automation Controls"
    >
      <div
        className="w-full max-w-lg rounded-t-[28px] sm:rounded-[28px] border border-white/15 bg-[#120d22]/96 p-5 shadow-2xl max-h-[88dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-purple-500/20 text-purple-200 border border-purple-400/25">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">App Automation</h2>
              <p className="text-xs text-purple-200/70">Voice-triggered actions &amp; monitoring</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close App Automation"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/5 text-purple-100 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-2.5">
          {apps.map((app) => {
            const Icon = APP_ICONS[app.id] || Bell;
            return (
              <div
                key={app.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5"
                    style={{ color: app.accent }}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">{app.name}</p>
                    <p className="truncate text-xs text-purple-200/60">{app.rule}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onQuickAction(`Open ${app.name} and check what's new`);
                      onClose();
                    }}
                    className="h-9 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-medium text-purple-100 hover:bg-white/10"
                  >
                    Run
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={app.monitored}
                    aria-label={`Toggle ${app.name} monitoring`}
                    onClick={() => onToggleMonitor(app.id)}
                    className={`relative h-7 w-12 rounded-full transition ${
                      app.monitored ? 'bg-pink-500/80' : 'bg-white/15'
                    }`}
                  >
                    <span
                      className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                        app.monitored ? 'left-6' : 'left-1'
                      }`}
                    />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
