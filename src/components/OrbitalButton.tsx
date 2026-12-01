import React from 'react';

interface OrbitalBadgeProps {
  icon: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  ringText?: string;
  platformName?: string;
  accentFrom?: string;
  accentTo?: string;
}

/**
 * Tactile 3D Spherical Icon Emblem with continuous 3D planetary equatorial
 * revolving platform name around the center orb (matching the main Earth logo).
 */
export function OrbitalBadge({
  icon,
  size = 'md',
  ringText,
  platformName = 'RAINAKSH WORLD',
  accentFrom = '#2874F0',
  accentTo = '#0F2A6B',
}: OrbitalBadgeProps) {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');

  const cleanTitle = (platformName || 'RAINAKSH WORLD').trim();
  const spaceIdx = cleanTitle.indexOf(' ');
  const primaryWord = spaceIdx > 0 ? cleanTitle.slice(0, spaceIdx) : cleanTitle;
  const accentWord = spaceIdx > 0 ? cleanTitle.slice(spaceIdx + 1) : 'WORLD';

  const resolvedOrbitText =
    ringText || `${primaryWord.toUpperCase()} • ${accentWord.toUpperCase()} • `;
  const orbitChars = Array.from(resolvedOrbitText);

  const metrics =
    size === 'sm'
      ? {box: 'w-12 h-10', orbPx: 25, radiusPx: 19, fontPx: 6.8}
      : size === 'lg'
        ? {box: 'w-18 h-16', orbPx: 42, radiusPx: 31, fontPx: 10}
        : {box: 'w-14 h-12', orbPx: 32, radiusPx: 24, fontPx: 7.8};

  return (
    <span
      className={`logo-gyro-3d relative inline-flex items-center justify-center shrink-0 select-none ${metrics.box}`}
      style={{transformStyle: 'preserve-3d'}}
    >
      {/* Tilted 3D Equatorial Orbit Track */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
        style={{
          transform: 'rotateZ(-14deg) rotateX(74deg)',
          transformStyle: 'preserve-3d',
        }}
      >
        <span
          style={{
            width: `${metrics.radiusPx * 2 + 4}px`,
            height: `${metrics.radiusPx * 2 + 4}px`,
          }}
          className="rounded-full border border-[#FFE500]/65 shadow-[0_0_6px_rgba(255,229,0,0.4)]"
        />
      </span>

      {/* Tactile 3D Spinning Globe Icon Sphere */}
      <span
        style={{
          width: `${metrics.orbPx}px`,
          height: `${metrics.orbPx}px`,
          transform: 'translateZ(0px) rotate(-14deg)',
          clipPath: 'circle(50% at 50% 50%)',
          background: `radial-gradient(circle at 30% 25%, rgba(255,255,255,0.46), transparent 46%), linear-gradient(155deg, ${accentFrom}, ${accentTo})`,
        }}
        className="orbital-sphere-3d relative rounded-full border border-[#FFE500]/80 flex items-center justify-center text-white"
      >
        {/* Subtle scrolling planetary meridian grid inside the sphere */}
        <span
          aria-hidden="true"
          className="earth-continents-track pointer-events-none absolute inset-y-0 left-0 flex w-[200%] h-full opacity-30"
        >
          {[0, 1].map((panel) => (
            <svg
              key={panel}
              viewBox="0 0 60 60"
              preserveAspectRatio="none"
              className="w-1/2 h-full shrink-0"
            >
              <ellipse
                id={`orbLat_${uid}_${panel}`}
                cx="30"
                cy="30"
                rx="22"
                ry="10"
                fill="none"
                stroke="#FFE500"
                strokeWidth="0.9"
              />
              <line x1="15" y1="0" x2="15" y2="60" stroke="#93C5FD" strokeWidth="0.8" />
              <line x1="45" y1="0" x2="45" y2="60" stroke="#93C5FD" strokeWidth="0.8" />
            </svg>
          ))}
        </span>

        {/* Counter-rotated crisp center icon */}
        <span style={{transform: 'rotate(14deg)'}} className="relative z-10 flex items-center justify-center">
          {icon}
        </span>
      </span>

      {/* True 3D Equatorial Revolving Platform Name Around the Icon Orb */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
        style={{
          transform: 'rotateZ(-14deg) rotateX(15deg)',
          transformStyle: 'preserve-3d',
        }}
      >
        <span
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
                  fontSize: `${metrics.fontPx}px`,
                  lineHeight: 1,
                  transform: `rotateY(${deg}deg) translateZ(${metrics.radiusPx}px)`,
                  backfaceVisibility: 'hidden',
                  WebkitBackfaceVisibility: 'hidden',
                  textShadow:
                    '0 1px 0 #0B1528, 0 -1px 0 #0B1528, 1px 0 0 #0B1528, -1px 0 0 #0B1528, 0 2px 4px rgba(11,21,40,0.9)',
                }}
                className="font-mono font-black text-[#FFE500] uppercase select-none"
              >
                {ch === ' ' ? '\u00A0' : ch}
              </span>
            );
          })}
        </span>
      </span>
    </span>
  );
}

interface OrbitalButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  sublabel?: string;
  icon: React.ReactNode;
  platformName?: string;
  accentFrom?: string;
  accentTo?: string;
  size?: 'sm' | 'md' | 'lg';
}

/**
 * 3D Tactile Marketplace Orbital Button with revolving planetary RAINAKSH ring around its emblem.
 */
export function OrbitalButton({
  label,
  sublabel,
  icon,
  platformName,
  accentFrom = '#2874F0',
  accentTo = '#0F2A6B',
  size = 'md',
  className = '',
  type = 'button',
  ...rest
}: OrbitalButtonProps) {
  return (
    <button
      type={type}
      {...rest}
      className={`group inline-flex items-center gap-2 sm:gap-2.5 px-3 py-1.5 rounded-xl fk-card fk-card-hover text-left cursor-pointer active:translate-y-[2px] ${className}`}
    >
      <OrbitalBadge
        icon={icon}
        size={size}
        platformName={platformName}
        accentFrom={accentFrom}
        accentTo={accentTo}
      />
      <span className="min-w-0 leading-tight">
        <span className="block text-xs sm:text-sm font-extrabold text-[#172337] group-hover:text-[#2874F0] transition-colors truncate">
          {label}
        </span>
        {sublabel && (
          <span className="block text-[10px] sm:text-[11px] font-medium text-slate-500 truncate">
            {sublabel}
          </span>
        )}
      </span>
    </button>
  );
}
