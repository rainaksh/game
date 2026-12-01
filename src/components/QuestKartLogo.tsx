import React from 'react';
import {PlatformBrandingConfig} from '../types.ts';

interface QuestKartLogoProps {
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
  branding?: Partial<PlatformBrandingConfig>;
  showSubtitle?: boolean;
}

export function QuestKartLogo({
  compact = false,
  size = 'md',
  branding,
  showSubtitle = false,
}: QuestKartLogoProps) {
  const fullName = (branding?.platformName || 'RAINAKSH WORLD').trim();
  const spaceIdx = fullName.indexOf(' ');
  const primaryWord = spaceIdx > 0 ? fullName.slice(0, spaceIdx) : fullName;
  const accentWord = spaceIdx > 0 ? fullName.slice(spaceIdx + 1) : 'WORLD';

  const orbitString = `${primaryWord.toUpperCase()} • ${accentWord.toUpperCase()} • `;
  const orbitChars = Array.from(orbitString);
  const uidPrefix = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');

  const sizeMetrics =
    size === 'sm'
      ? {box: 'w-13 h-11', globePx: 28, radiusPx: 21, fontPx: 7.5}
      : size === 'lg'
        ? {box: 'w-20 h-16', globePx: 44, radiusPx: 32, fontPx: 10.5}
        : {box: 'w-15 h-13', globePx: 34, radiusPx: 25, fontPx: 8.6};

  return (
    <div className="logo-3d-stage flex items-center gap-2.5 sm:gap-3.5 select-none shrink-0 group">
      {/* 3D Rotating 🌍 Earth + 3D Equatorial Revolving RAINAKSH WORLD Ring */}
      <div
        className={`logo-gyro-3d relative ${sizeMetrics.box} flex items-center justify-center shrink-0`}
        style={{transformStyle: 'preserve-3d'}}
      >
        {/* Atmospheric aura behind Earth */}
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_45%_45%,rgba(56,189,248,0.42),rgba(255,229,0,0.18)_55%,transparent_76%)] blur-[3px]"
          style={{transform: 'translateZ(-18px)'}}
        />

        {/* Tilted 3D Equatorial Golden Ring Track (behind & in front of Earth plane) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
          style={{
            transform: 'rotateZ(-14deg) rotateX(74deg)',
            transformStyle: 'preserve-3d',
          }}
        >
          <div
            style={{
              width: `${sizeMetrics.radiusPx * 2 + 4}px`,
              height: `${sizeMetrics.radiusPx * 2 + 4}px`,
            }}
            className="rounded-full border border-[#FFE500]/55 shadow-[0_0_8px_rgba(255,229,0,0.38)]"
          />
        </div>

        {/* 3D Rotating Earth Globe Sphere (spinning West -> East on tilted axis) */}
        <div
          style={{
            width: `${sizeMetrics.globePx}px`,
            height: `${sizeMetrics.globePx}px`,
            transform: 'translateZ(0px) rotate(-14deg)',
            clipPath: 'circle(50% at 50% 50%)',
          }}
          className="relative rounded-full bg-[#0A2463] shadow-[0_6px_16px_rgba(0,0,0,0.6),0_0_12px_rgba(56,189,248,0.45)] flex items-center justify-center"
        >
          {/* Seamless Looping Continents Map Scrolling Left-to-Right Like Earth */}
          <div
            aria-hidden="true"
            className="earth-continents-track absolute inset-y-0 left-0 flex w-[200%] h-full"
          >
            {[0, 1].map((panel) => (
              <svg
                key={panel}
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="w-1/2 h-full shrink-0"
              >
                <defs>
                  <linearGradient id={`ocean_${uidPrefix}_${panel}`} x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#38BDF8" />
                    <stop offset="50%" stopColor="#2874F0" />
                    <stop offset="100%" stopColor="#0F2A6B" />
                  </linearGradient>
                </defs>
                <rect width="100" height="100" fill={`url(#ocean_${uidPrefix}_${panel})`} />
                {/* Seamless wrapping Earth landmasses */}
                <path
                  d="M4,28 C14,18 28,20 32,32 C34,40 24,52 16,50 C8,48 0,36 4,28 Z"
                  fill="#22C55E"
                  opacity="0.88"
                />
                <path
                  d="M20,56 C30,52 38,62 35,74 C31,84 18,86 13,74 C10,66 14,58 20,56 Z"
                  fill="#16A34A"
                  opacity="0.85"
                />
                <path
                  d="M46,16 C60,12 78,22 76,38 C74,48 64,56 54,50 C45,45 38,24 46,16 Z"
                  fill="#22C55E"
                  opacity="0.9"
                />
                <path
                  d="M58,56 C70,53 82,62 79,76 C74,86 60,84 55,73 C51,64 52,58 58,56 Z"
                  fill="#10B981"
                  opacity="0.82"
                />
                <path
                  d="M84,26 C92,22 100,28 100,38 C100,48 92,50 86,44 C81,38 79,29 84,26 Z"
                  fill="#34D399"
                  opacity="0.82"
                />
                {/* Soft polar ice & cloud bands */}
                <ellipse cx="50" cy="6" rx="46" ry="5" fill="rgba(255,255,255,0.62)" />
                <ellipse cx="50" cy="95" rx="46" ry="5" fill="rgba(255,255,255,0.55)" />
                <ellipse cx="30" cy="40" rx="16" ry="3.5" fill="rgba(255,255,255,0.28)" />
                <ellipse cx="75" cy="64" rx="14" ry="3" fill="rgba(255,255,255,0.24)" />
              </svg>
            ))}
          </div>

          {/* Spherical 3D Shadow, Specular Highlight & Subtle Golden Rim */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full border border-[#FFE500]/75"
            style={{
              background:
                'radial-gradient(circle at 30% 28%, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.06) 36%, rgba(7,17,38,0.48) 78%, rgba(4,9,22,0.82) 100%)',
              boxShadow: 'inset -4px -5px 8px rgba(4,9,22,0.72), inset 2px 2px 5px rgba(191,219,254,0.48)',
            }}
          />
        </div>

        {/* True 3D Equatorial Revolving RAINAKSH WORLD Text Cylinder */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
          style={{
            transform: 'rotateZ(-14deg) rotateX(15deg)',
            transformStyle: 'preserve-3d',
          }}
        >
          <div
            className="earth-equator-spin relative flex items-center justify-center"
            style={{transformStyle: 'preserve-3d'}}
          >
            {orbitChars.map((ch, idx) => {
              const deg = (idx / orbitChars.length) * 360;
              return (
                <span
                  key={idx}
                  style={{
                    position: 'absolute',
                    fontSize: `${sizeMetrics.fontPx}px`,
                    lineHeight: 1,
                    transform: `rotateY(${deg}deg) translateZ(${sizeMetrics.radiusPx}px)`,
                    backfaceVisibility: 'hidden',
                    WebkitBackfaceVisibility: 'hidden',
                    textShadow:
                      '0 1px 2px rgba(5,12,28,0.98), 0 0 6px rgba(255,229,0,0.7)',
                  }}
                  className="font-mono font-black text-[#FFE500] uppercase select-none"
                >
                  {ch === ' ' ? '\u00A0' : ch}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3D Live Extruded Platform Title & Subtitle */}
      <div className="logo-3d-live-stack leading-none min-w-0">
        <div className="flex items-baseline gap-1 sm:gap-1.5 flex-wrap">
          <span
            className={`logo-3d-text font-black tracking-wide text-white ${
              compact
                ? 'text-sm sm:text-base'
                : size === 'lg'
                  ? 'text-xl sm:text-2xl lg:text-3xl'
                  : 'text-sm sm:text-lg lg:text-xl'
            }`}
          >
            {primaryWord}
          </span>
          {accentWord && (
            <span
              className={`logo-3d-verse font-black tracking-wider ${
                compact
                  ? 'text-xs sm:text-sm'
                  : size === 'lg'
                    ? 'text-lg sm:text-xl lg:text-2xl'
                    : 'text-xs sm:text-base lg:text-lg'
              }`}
            >
              {accentWord}
            </span>
          )}
        </div>

        {(showSubtitle || !compact) && (
          <div className="flex items-center gap-1 mt-0.5 text-[9px] sm:text-[10px] font-semibold italic tracking-wide text-blue-100 truncate">
            <span>Explore</span>
            <span className="text-[#FFE500] font-extrabold not-italic">Plus ✦</span>
            <span className="hidden md:inline text-white/80 not-italic">
              · {branding?.tagline || '3D Social World'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
