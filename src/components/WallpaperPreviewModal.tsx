import React, { useEffect, useRef, useState } from 'react';
import { Check, Code2, Heart, Lock, Smartphone, X } from 'lucide-react';

interface WallpaperPreviewModalProps {
  open: boolean;
  active: boolean;
  amplitudeRef?: React.MutableRefObject<number>;
  onActivate: (active: boolean) => void;
  onViewSource?: () => void;
  onClose: () => void;
}

const WALLPAPER_URL = '/src/assets/images/shrzu_wallpaper_bg_1798133480067.jpg';

export const WallpaperPreviewModal: React.FC<WallpaperPreviewModalProps> = ({
  open,
  active,
  amplitudeRef,
  onActivate,
  onViewSource,
  onClose,
}) => {
  const [screen, setScreen] = useState<'lock' | 'home'>('lock');
  const [now, setNow] = useState(new Date());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, [open]);

  // Mirrors ShrzuLiveWallpaperService.kt canvas light waves & avatar aura
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;

    const drawWave = (
      w: number,
      h: number,
      yRatio: number,
      ampPx: number,
      freq: number,
      speed: number,
      color: string,
      stroke: number
    ) => {
      ctx.beginPath();
      const baseY = h * yRatio;
      const steps = 40;
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const x = t * w;
        const env = Math.sin(t * Math.PI);
        const y =
          baseY +
          Math.sin(t * Math.PI * 2 * freq + phase * speed) * ampPx * (0.35 + 0.65 * env);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = stroke;
      ctx.lineCap = 'round';
      ctx.stroke();
    };

    const render = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const amp = amplitudeRef?.current ?? 0;
      phase += 0.045 + amp * 0.05;

      // Dynamic ambient glow aura
      const cx = w * 0.5;
      const cy = h * 0.44;
      const r = Math.min(w, h) * (0.42 + 0.03 * Math.sin(phase) + amp * 0.08);
      const aura = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      aura.addColorStop(0, `rgba(244, 114, 182, ${0.32 + amp * 0.25})`);
      aura.addColorStop(0.55, `rgba(34, 211, 238, ${0.16 + amp * 0.14})`);
      aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      // Dynamic light waves
      drawWave(w, h, 0.62, 16 + amp * 20, 1.6, 1.0, 'rgba(244, 114, 182, 0.52)', 2.4);
      drawWave(w, h, 0.67, 13 + amp * 16, 2.1, -0.78, 'rgba(34, 211, 238, 0.46)', 2.0);
      drawWave(w, h, 0.72, 10 + amp * 12, 1.3, 0.55, 'rgba(168, 85, 247, 0.36)', 1.6);

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [amplitudeRef, open]);

  if (!open) return null;

  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const dateStr = now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Live Wallpaper Engine Preview"
      onClick={onClose}
    >
      <div
        className="relative flex w-full max-w-sm flex-col overflow-hidden rounded-[34px] border border-white/20 bg-[#0B0813] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative h-[600px] w-full overflow-hidden">
          <img
            src={WALLPAPER_URL}
            alt="Shrzu Live Aurora Wallpaper"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover animate-shrzu-breathe scale-105 opacity-75"
          />
          <canvas
            ref={canvasRef}
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-label="Live animated light wave canvas"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/78" />

          <button
            type="button"
            onClick={onClose}
            aria-label="Close wallpaper preview"
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md hover:bg-black/65"
          >
            <X className="h-5 w-5" />
          </button>

          {/* Screen Mode Switch */}
          <div className="absolute left-4 top-4 flex items-center gap-1 rounded-full bg-black/45 p-1 backdrop-blur-md border border-white/15">
            <button
              type="button"
              onClick={() => setScreen('lock')}
              className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                screen === 'lock' ? 'bg-pink-500/80 text-white' : 'text-purple-100/75'
              }`}
            >
              <Lock className="h-3 w-3" />
              Lock
            </button>
            <button
              type="button"
              onClick={() => setScreen('home')}
              className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                screen === 'home' ? 'bg-cyan-500/75 text-white' : 'text-purple-100/75'
              }`}
            >
              <Smartphone className="h-3 w-3" />
              Home
            </button>
          </div>

          {screen === 'lock' ? (
            <div className="absolute inset-x-0 top-24 flex flex-col items-center text-center">
              <p className="text-xs font-medium tracking-wide text-pink-100/85">{dateStr}</p>
              <p className="mt-1 text-6xl font-semibold tracking-tight text-white tabular-nums drop-shadow-lg">
                {timeStr}
              </p>
              <div className="mt-6 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-pink-500/45 to-cyan-400/35 ring-1 ring-white/35 backdrop-blur-md animate-shrzu-aura">
                <Heart className="h-7 w-7 text-pink-100 fill-pink-300/70" />
              </div>
              <p className="mt-3 text-xs text-purple-100/80">Say &ldquo;Hey Shrzu&rdquo; anytime</p>
            </div>
          ) : (
            <div className="absolute inset-x-6 bottom-36 grid grid-cols-4 gap-4">
              {['Music', 'TV', 'Notes', 'Code', 'Calls', 'Msgs', 'Photos', 'Shrzu'].map((label, i) => (
                <div key={label} className="flex flex-col items-center gap-1.5">
                  <div
                    className={`h-12 w-12 rounded-2xl border border-white/20 backdrop-blur-md ${
                      i === 7
                        ? 'bg-gradient-to-br from-pink-500/60 to-cyan-400/50 flex items-center justify-center'
                        : 'bg-white/12'
                    }`}
                  >
                    {i === 7 && <Heart className="h-5 w-5 text-white fill-white/60" />}
                  </div>
                  <span className="text-[11px] text-white/85">{label}</span>
                </div>
              ))}
            </div>
          )}

          <div className="absolute inset-x-5 bottom-5 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => onActivate(!active)}
              className={`flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold transition active:scale-[0.98] ${
                active
                  ? 'bg-emerald-500/85 text-white'
                  : 'bg-gradient-to-r from-pink-500 to-cyan-500 text-white shadow-lg shadow-pink-500/30'
              }`}
            >
              {active ? <Check className="h-4 w-4" /> : null}
              {active ? 'Live Wallpaper Engine Active' : 'Activate Live Wallpaper Engine'}
            </button>

            <div className="flex items-center justify-between px-1 text-[10px] text-purple-100/75">
              <span className="truncate font-mono">ACTION_CHANGE_LIVE_WALLPAPER</span>
              {onViewSource && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onViewSource();
                  }}
                  className="flex shrink-0 items-center gap-1 text-cyan-200 hover:text-cyan-100"
                >
                  <Code2 className="h-3 w-3" />
                  Service .kt
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
