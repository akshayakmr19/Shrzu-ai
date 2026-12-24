import React, { useEffect, useRef, useState } from 'react';
import { Heart, Volume2, VolumeX } from 'lucide-react';
import { VoiceState } from '../types';

interface ShrzuPortraitProps {
  voiceState: VoiceState;
  amplitudeRef: React.MutableRefObject<number>;
  isSpeaking: boolean;
  onStopSpeaking: () => void;
  onToggleMic: () => void;
}

const PORTRAIT_URL = '/src/assets/images/shrzu_avatar_portrait_1798133478636.jpg';

const PARTICLES = [
  { left: '12%', top: '22%', size: 4, delay: '0s', color: 'rgba(244,114,182,0.7)' },
  { left: '84%', top: '18%', size: 3, delay: '1.2s', color: 'rgba(34,211,238,0.7)' },
  { left: '20%', top: '68%', size: 3, delay: '2.1s', color: 'rgba(244,114,182,0.55)' },
  { left: '88%', top: '58%', size: 4, delay: '0.7s', color: 'rgba(34,211,238,0.6)' },
  { left: '72%', top: '12%', size: 2.5, delay: '2.9s', color: 'rgba(255,255,255,0.6)' },
];

export const ShrzuPortrait: React.FC<ShrzuPortraitProps> = ({
  voiceState,
  amplitudeRef,
  isSpeaking,
  onStopSpeaking,
  onToggleMic,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [imgError, setImgError] = useState(false);

  // Real-time reactive audio waveform visualizer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;
    const barCount = 34;

    const draw = () => {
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

      const amp = amplitudeRef.current;
      const active =
        voiceState === 'listening' ||
        voiceState === 'speaking' ||
        voiceState === 'live' ||
        voiceState === 'thinking';

      const baseEnergy =
        voiceState === 'speaking'
          ? Math.max(0.28, amp * 1.3)
          : voiceState === 'listening' || voiceState === 'live'
            ? Math.max(0.2, amp * 1.45)
            : voiceState === 'thinking'
              ? 0.24
              : 0.08;

      phase += active ? 0.14 : 0.04;

      const gap = 3;
      const barWidth = Math.max(2, (w - (barCount - 1) * gap) / barCount);
      const midY = h / 2;

      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, 'rgba(34, 211, 238, 0.9)');
      grad.addColorStop(0.5, 'rgba(244, 114, 182, 0.98)');
      grad.addColorStop(1, 'rgba(168, 85, 247, 0.9)');
      ctx.fillStyle = grad;

      for (let i = 0; i < barCount; i += 1) {
        const norm = i / (barCount - 1);
        const envelope = Math.sin(norm * Math.PI);
        const wave =
          Math.sin(phase + i * 0.42) * 0.55 + Math.cos(phase * 0.7 - i * 0.28) * 0.45;
        const height = Math.max(
          3,
          (4 + Math.abs(wave) * (h - 10) * baseEnergy) * (0.28 + envelope * 0.72)
        );
        const x = i * (barWidth + gap);
        const y = midY - height / 2;
        const r = Math.min(barWidth / 2, height / 2);

        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, height, r);
        ctx.fill();
      }

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [amplitudeRef, voiceState]);

  const statusText =
    voiceState === 'speaking'
      ? 'Speaking warmly...'
      : voiceState === 'listening'
        ? 'Listening to you...'
        : voiceState === 'live'
          ? 'Live voice connected'
          : voiceState === 'thinking'
            ? 'Thinking...'
            : 'Ready for "Hey Shrzu"';

  return (
    <div className="relative mx-auto w-full max-w-[380px] lg:max-w-none">
      {/* Ambient aura glow behind portrait */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-4 rounded-[36px] blur-3xl transition-opacity duration-500 animate-shrzu-aura ${
          voiceState === 'speaking' || voiceState === 'live'
            ? 'bg-gradient-to-tr from-pink-500/45 via-fuchsia-500/30 to-cyan-400/40 opacity-95'
            : voiceState === 'listening'
              ? 'bg-gradient-to-tr from-cyan-400/40 via-pink-500/35 to-purple-500/35 opacity-85'
              : 'bg-gradient-to-tr from-pink-500/25 via-purple-600/20 to-cyan-400/20 opacity-65'
        }`}
      />

      <div className="relative overflow-hidden rounded-[28px] glass-card p-2">
        <div
          role="button"
          tabIndex={0}
          onClick={onToggleMic}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onToggleMic();
            }
          }}
          aria-label="Tap Shrzu portrait to start or stop voice listening"
          className="group relative aspect-[3/4] max-h-[430px] w-full overflow-hidden rounded-[22px] bg-[#151124] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400"
        >
          {/* Floating particles */}
          {PARTICLES.map((p, idx) => (
            <span
              key={idx}
              aria-hidden="true"
              className="pointer-events-none absolute rounded-full animate-float-particle z-10"
              style={{
                left: p.left,
                top: p.top,
                width: `${p.size}px`,
                height: `${p.size}px`,
                backgroundColor: p.color,
                animationDelay: p.delay,
              }}
            />
          ))}

          {/* Portrait with subtle breathing motion */}
          <div className="h-full w-full animate-shrzu-breathe">
            {!imgError ? (
              <img
                src={PORTRAIT_URL}
                alt="Shrzu personal AI companion portrait"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-[#25183c] to-[#0d0918]">
                <Heart className="h-16 w-16 text-pink-400 fill-pink-500/30" />
                <span className="mt-3 text-lg font-medium text-pink-100">Shrzu</span>
              </div>
            )}
          </div>

          {/* Subtle natural eye-region blink dim sweep */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-[24%] top-[28%] h-[11%] rounded-full bg-gradient-to-b from-transparent via-[#181028]/70 to-transparent blur-sm animate-shrzu-blink"
          />

          {/* Soft rim glow ring on speaking/listening */}
          {(voiceState === 'speaking' || voiceState === 'listening' || voiceState === 'live') && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-[22px] ring-2 ring-inset ring-pink-400/50 transition-opacity duration-300"
            />
          )}

          {/* Measured scrim for crisp waveform + caption contrast */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#090612]/95 via-[#090612]/62 to-transparent"
          />

          {/* Mute toggle when speaking */}
          {isSpeaking && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onStopSpeaking();
              }}
              aria-label="Stop speaking"
              className="absolute right-3 top-3 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-pink-200 backdrop-blur-md transition hover:bg-pink-500/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400"
            >
              <VolumeX className="h-4 w-4" />
            </button>
          )}

          {/* Waveform visualizer overlay */}
          <div className="absolute inset-x-4 bottom-3 z-10 flex flex-col gap-1.5">
            <canvas
              ref={canvasRef}
              className="h-12 w-full"
              aria-label="Real-time voice waveform visualizer"
            />
            <div className="flex items-center justify-between text-xs text-purple-100/85">
              <span className="flex items-center gap-1.5 font-medium">
                {voiceState === 'speaking' ? (
                  <Volume2 className="h-3.5 w-3.5 text-pink-300" />
                ) : (
                  <Heart className="h-3.5 w-3.5 text-pink-400 fill-pink-400/60" />
                )}
                {statusText}
              </span>
              <span className="text-[11px] text-cyan-200/80">Tap to talk</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
