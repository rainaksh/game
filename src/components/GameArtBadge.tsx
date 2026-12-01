import React from 'react';
import {Gamepad2} from 'lucide-react';

export interface GameVisualTheme {
  gradient: string;
  borderHex?: string;
  chipBg: string;
}

export const GAME_VISUAL_THEMES: Record<string, GameVisualTheme> = {
  whos_the_spy: {
    gradient: 'linear-gradient(135deg, #27A6FF 0%, #1C7EF2 60%, #155ED9 100%)',
    chipBg: '#1D8DF4',
  },
  tricksters_cafe: {
    gradient: 'linear-gradient(135deg, #9C5B2D 0%, #7B3E17 65%, #5C290B 100%)',
    chipBg: '#8A481E',
  },
  hide_and_seek: {
    gradient: 'linear-gradient(135deg, #20E0EE 0%, #0EAEC7 65%, #0888A3 100%)',
    chipBg: '#11BBD4',
  },
  space_werewolf: {
    gradient: 'linear-gradient(135deg, #7464FA 0%, #5645D9 65%, #3E2EB5 100%)',
    chipBg: '#5C4CE8',
  },
  oh_my_card: {
    gradient: 'linear-gradient(135deg, #93E334 0%, #5CB817 65%, #3E910B 100%)',
    chipBg: '#66C71D',
  },
  ludo: {
    gradient: 'linear-gradient(135deg, #A368F5 0%, #7C41D9 65%, #5D29B5 100%)',
    chipBg: '#8248E0',
  },
  guess_my_drawing: {
    gradient: 'linear-gradient(135deg, #98D941 0%, #63B021 65%, #468B12 100%)',
    chipBg: '#6BB927',
  },
  bingo: {
    gradient: 'linear-gradient(135deg, #8F8DF5 0%, #6A66DA 65%, #4D48BA 100%)',
    chipBg: '#716DE0',
  },
  mic_grab: {
    gradient: 'linear-gradient(135deg, #F55B7E 0%, #DB3760 65%, #B52147 100%)',
    chipBg: '#E33E68',
  },
  crazy_alpaca: {
    gradient: 'linear-gradient(135deg, #8BD93A 0%, #58AD18 100%)',
    chipBg: '#5EB61D',
  },
  jackaroo: {
    gradient: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)',
    chipBg: '#EA8B09',
  },
  liars_party: {
    gradient: 'linear-gradient(135deg, #B75625 0%, #7A2F0F 100%)',
    chipBg: '#9B421A',
  },
  petrol_pump: {
    gradient: 'linear-gradient(135deg, #FB7185 0%, #E11D48 100%)',
    chipBg: '#E11D48',
  },
  paint_to_hide: {
    gradient: 'linear-gradient(135deg, #38BDF8 0%, #0284C7 100%)',
    chipBg: '#0EA5E9',
  },
  pool: {
    gradient: 'linear-gradient(135deg, #34D399 0%, #059669 100%)',
    chipBg: '#10B981',
  },
  survival_challenge: {
    gradient: 'linear-gradient(135deg, #F43F5E 0%, #BE123C 100%)',
    chipBg: '#E11D48',
  },
  video_room: {
    gradient: 'linear-gradient(135deg, #6366F1 0%, #4338CA 100%)',
    chipBg: '#4F46E5',
  },
  spin: {
    gradient: 'linear-gradient(135deg, #A855F7 0%, #7E22CE 100%)',
    chipBg: '#9333EA',
  },
};

export function getGameVisualTheme(gameId: string, fallbackColor?: string): GameVisualTheme {
  if (GAME_VISUAL_THEMES[gameId]) return GAME_VISUAL_THEMES[gameId];
  const color = fallbackColor || '#2874F0';
  return {
    gradient: `linear-gradient(135deg, ${color} 0%, #1E293B 100%)`,
    chipBg: color,
  };
}

export function GameArtIllustration({
  gameId,
  className = 'w-14 h-14 sm:w-16 sm:h-16',
}: {
  gameId: string;
  className?: string;
}) {
  switch (gameId) {
    case 'whos_the_spy':
      return (
        <svg viewBox="0 0 140 76" className={className} aria-hidden="true">
          {/* Background magnifying glass silhouette */}
          <circle cx="52" cy="40" r="17" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="5" />
          <line x1="64" y1="52" x2="76" y2="64" stroke="rgba(255,255,255,0.28)" strokeWidth="6" strokeLinecap="round" />
          <circle cx="116" cy="36" r="14" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="4" />
          {/* Trench Coat Detective */}
          <path d="M62 72c0-15 48-15 48 0v4H62v-4z" fill="#374151" />
          <path d="M74 58l12 10 12-10v18H74V58z" fill="#1F2937" />
          <path d="M72 56l14 7 14-7" fill="none" stroke="#6B7280" strokeWidth="2.5" />
          {/* Head */}
          <ellipse cx="86" cy="42" rx="15" ry="14" fill="#FDE6C4" />
          {/* Dark Sunglasses */}
          <rect x="72" y="37" width="12" height="7" rx="3" fill="#111827" />
          <rect x="88" y="37" width="12" height="7" rx="3" fill="#111827" />
          <line x1="84" y1="40" x2="88" y2="40" stroke="#111827" strokeWidth="2" />
          <line x1="74" y1="39" x2="79" y2="39" stroke="#60A5FA" strokeWidth="1.2" opacity="0.7" />
          <line x1="90" y1="39" x2="95" y2="39" stroke="#60A5FA" strokeWidth="1.2" opacity="0.7" />
          {/* Fedora Hat */}
          <ellipse cx="86" cy="30" rx="22" ry="5" fill="#1F2937" />
          <path d="M71 29c2-14 28-14 30 0z" fill="#374151" />
          <rect x="72" y="25" width="28" height="3.5" rx="1.5" fill="#0F172A" />
        </svg>
      );

    case 'tricksters_cafe':
      return (
        <svg viewBox="0 0 88 76" className={className} aria-hidden="true">
          {/* Cafe shirt & yellow bandana */}
          <path d="M22 72c2-14 44-14 46 0z" fill="#F8FAFC" />
          <path d="M36 56l10 14 10-14z" fill="#FACC15" />
          <rect x="30" y="54" width="30" height="8" rx="4" fill="#FDE047" />
          {/* Croc Head */}
          <ellipse cx="47" cy="36" rx="19" ry="15" fill="#65A30D" />
          <ellipse cx="52" cy="41" rx="17" ry="10" fill="#84CC16" />
          {/* Sunglasses */}
          <rect x="36" y="23" width="11" height="6" rx="2.5" fill="#F97316" />
          <rect x="49" y="23" width="11" height="6" rx="2.5" fill="#F97316" />
          <line x1="47" y1="26" x2="49" y2="26" stroke="#EA580C" strokeWidth="2" />
          {/* Grin teeth */}
          <path d="M40 43q12 5 22-1" fill="none" stroke="#1A2E05" strokeWidth="2" strokeLinecap="round" />
          {/* Two cards */}
          <rect x="8" y="42" width="13" height="19" rx="2.5" fill="#1E293B" stroke="#F8FAFC" strokeWidth="1.2" transform="rotate(-14 14 51)" />
          <rect x="17" y="41" width="13" height="19" rx="2.5" fill="#334155" stroke="#F8FAFC" strokeWidth="1.2" transform="rotate(6 23 50)" />
        </svg>
      );

    case 'hide_and_seek':
      return (
        <svg viewBox="0 0 88 76" className={className} aria-hidden="true">
          {/* Peeking dark shadow */}
          <circle cx="24" cy="22" r="7" fill="#0F172A" />
          <path d="M18 30l6 16-7 10 3-11-6-10z" fill="#0F172A" />
          <circle cx="22" cy="21" r="1.4" fill="#FFFFFF" />
          <circle cx="26" cy="21" r="1.4" fill="#FFFFFF" />
          {/* Wall behind */}
          <rect x="29" y="14" width="38" height="44" rx="6" fill="#94A3B8" opacity="0.55" />
          {/* Cute Scared Toilet Prop */}
          <ellipse cx="53" cy="36" rx="14" ry="16" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <ellipse cx="53" cy="58" rx="16" ry="10" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1.5" />
          <ellipse cx="53" cy="57" rx="11" ry="6" fill="#FED7AA" />
          {/* Worried Eyes */}
          <circle cx="48" cy="33" r="3" fill="#1E293B" />
          <circle cx="58" cy="33" r="3" fill="#1E293B" />
          <circle cx="49" cy="32" r="1" fill="#FFFFFF" />
          <circle cx="59" cy="32" r="1" fill="#FFFFFF" />
          <ellipse cx="53" cy="41" rx="3" ry="2" fill="#EF4444" />
        </svg>
      );

    case 'space_werewolf':
      return (
        <svg viewBox="0 0 88 76" className={className} aria-hidden="true">
          {/* Body */}
          <rect x="33" y="46" width="28" height="24" rx="10" fill="#F8FAFC" />
          <rect x="40" y="53" width="14" height="9" rx="3" fill="#93C5FD" />
          {/* Waving arm */}
          <path d="M33 52l-12-8" stroke="#F8FAFC" strokeWidth="7" strokeLinecap="round" />
          {/* Cat Helmet */}
          <polygon points="33,24 37,10 45,21" fill="#FFFFFF" />
          <polygon points="61,24 57,10 49,21" fill="#FFFFFF" />
          <ellipse cx="47" cy="32" rx="17" ry="15" fill="#FFFFFF" />
          {/* Visor */}
          <rect x="35" y="24" width="24" height="14" rx="7" fill="#3B82F6" />
          <circle cx="42" cy="31" r="2.2" fill="#E0F2FE" />
          <circle cx="52" cy="31" r="2.2" fill="#E0F2FE" />
          <path d="M45 35q2 2 4 0" fill="none" stroke="#BAE6FD" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );

    case 'oh_my_card':
      return (
        <svg viewBox="0 0 88 76" className={className} aria-hidden="true">
          {/* Red Card */}
          <g transform="rotate(-12 46 38)">
            <rect x="36" y="14" width="26" height="38" rx="4" fill="#EF4444" stroke="#FFFFFF" strokeWidth="2" />
            <ellipse cx="49" cy="33" rx="8" ry="12" fill="#FFFFFF" opacity="0.9" transform="rotate(20 49 33)" />
          </g>
          {/* Yellow Card */}
          <g transform="rotate(14 58 42)">
            <rect x="44" y="18" width="26" height="38" rx="4" fill="#FACC15" stroke="#FFFFFF" strokeWidth="2" />
            <ellipse cx="57" cy="37" rx="8" ry="12" fill="#FFFFFF" opacity="0.9" transform="rotate(20 57 37)" />
          </g>
          {/* Green Front Card */}
          <g transform="rotate(-4 36 44)">
            <rect x="20" y="22" width="28" height="40" rx="5" fill="#65A30D" stroke="#FFFFFF" strokeWidth="2.2" />
            <ellipse cx="34" cy="42" rx="10" ry="14" fill="#FFFFFF" transform="rotate(22 34 42)" />
            <path d="M29 41h9l-3-3m3 3l-3 3" fill="none" stroke="#65A30D" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </svg>
      );

    case 'ludo':
      return (
        <svg viewBox="0 0 88 76" className={className} aria-hidden="true">
          {/* Board corner base */}
          <path d="M18 66l26-14 28 12-26 10z" fill="#FDE68A" stroke="#F59E0B" strokeWidth="1.5" />
          {/* Crimson King Pawn */}
          <path d="M28 60c0-16 6-26 12-26s12 10 12 26z" fill="#E11D48" stroke="#FFE4E6" strokeWidth="1.5" />
          <circle cx="40" cy="24" r="8" fill="#F43F5E" stroke="#FFE4E6" strokeWidth="1.5" />
          <polygon points="34,18 37,11 40,16 43,11 46,18" fill="#FACC15" />
          {/* 3D White Die */}
          <rect x="52" y="28" width="22" height="22" rx="5" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" transform="rotate(-12 63 39)" />
          <circle cx="58" cy="34" r="1.8" fill="#1E293B" />
          <circle cx="67" cy="33" r="1.8" fill="#1E293B" />
          <circle cx="63" cy="39" r="1.8" fill="#EF4444" />
          <circle cx="59" cy="44" r="1.8" fill="#1E293B" />
          <circle cx="68" cy="43" r="1.8" fill="#1E293B" />
        </svg>
      );

    case 'guess_my_drawing':
      return (
        <svg viewBox="0 0 88 76" className={className} aria-hidden="true">
          {/* Sketch paper */}
          <ellipse cx="48" cy="58" rx="24" ry="12" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1.5" />
          <path d="M38 58q10-8 20 0" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
          {/* Big Yellow Pencil */}
          <g transform="rotate(34 48 36)">
            <rect x="40" y="10" width="16" height="36" rx="3" fill="#FACC15" stroke="#CA8A04" strokeWidth="1.2" />
            <rect x="40" y="8" width="16" height="8" rx="3" fill="#FB7185" />
            <rect x="40" y="15" width="16" height="4" fill="#CBD5E1" />
            <polygon points="40,46 56,46 48,59" fill="#FDE68A" />
            <polygon points="45.5,54 50.5,54 48,59" fill="#1E293B" />
          </g>
        </svg>
      );

    case 'bingo':
      return (
        <svg viewBox="0 0 88 76" className={className} aria-hidden="true">
          {/* Bingo Card */}
          <g transform="rotate(-8 40 36)">
            <rect x="22" y="14" width="36" height="42" rx="5" fill="#1E1B4B" stroke="#E0E7FF" strokeWidth="1.8" />
            <rect x="27" y="22" width="7" height="7" rx="1.5" fill="#FACC15" />
            <rect x="36" y="22" width="7" height="7" rx="1.5" fill="#818CF8" />
            <rect x="45" y="22" width="7" height="7" rx="1.5" fill="#34D399" />
            <rect x="27" y="31" width="7" height="7" rx="1.5" fill="#818CF8" />
            <rect x="36" y="31" width="7" height="7" rx="1.5" fill="#FACC15" />
            <rect x="45" y="31" width="7" height="7" rx="1.5" fill="#818CF8" />
            <rect x="27" y="40" width="7" height="7" rx="1.5" fill="#34D399" />
            <rect x="36" y="40" width="7" height="7" rx="1.5" fill="#818CF8" />
            <rect x="45" y="40" width="7" height="7" rx="1.5" fill="#FACC15" />
          </g>
          {/* Golden 8 Ball */}
          <circle cx="59" cy="52" r="14" fill="#F59E0B" stroke="#FEF08A" strokeWidth="2" />
          <circle cx="59" cy="52" r="7.5" fill="#FFFFFF" />
          <text x="59" y="55" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#1E293B">
            8
          </text>
        </svg>
      );

    case 'mic_grab':
      return (
        <svg viewBox="0 0 88 76" className={className} aria-hidden="true">
          {/* Golden Mic */}
          <g transform="rotate(24 44 36)">
            <rect x="34" y="12" width="20" height="26" rx="10" fill="#FDE047" stroke="#FEF9C3" strokeWidth="1.5" />
            <rect x="34" y="22" width="20" height="5" fill="#CA8A04" />
            <rect x="40" y="38" width="8" height="22" rx="3" fill="#475569" />
          </g>
          {/* Glowing Gift Pack */}
          <rect x="52" y="38" width="22" height="19" rx="3.5" fill="#A855F7" stroke="#FDE047" strokeWidth="1.5" />
          <rect x="61" y="38" width="4" height="19" fill="#FACC15" />
          <rect x="52" y="45" width="22" height="4" fill="#FACC15" />
        </svg>
      );

    case 'crazy_alpaca':
      return (
        <svg viewBox="0 0 80 76" className={className} aria-hidden="true">
          <path d="M26 24l4-14 6 12z" fill="#FEF3C7" />
          <path d="M44 22l6-12 4 14z" fill="#FEF3C7" />
          <ellipse cx="40" cy="36" rx="17" ry="15" fill="#FFFFFF" />
          <ellipse cx="40" cy="60" rx="19" ry="16" fill="#FFFFFF" />
          <circle cx="34" cy="34" r="2.5" fill="#1E293B" />
          <circle cx="46" cy="34" r="2.5" fill="#1E293B" />
          <ellipse cx="40" cy="40" rx="4.5" ry="2.8" fill="#FDA4AF" />
        </svg>
      );

    case 'pool':
      return (
        <svg viewBox="0 0 80 76" className={className} aria-hidden="true">
          <circle cx="30" cy="34" r="14" fill="#1E293B" stroke="#FFFFFF" strokeWidth="1.5" />
          <circle cx="30" cy="34" r="6" fill="#FFFFFF" />
          <text x="30" y="37" textAnchor="middle" fontSize="8" fontWeight="900" fill="#1E293B">
            8
          </text>
          <circle cx="56" cy="46" r="13" fill="#EF4444" stroke="#FFFFFF" strokeWidth="1.5" />
          <rect x="44" y="42" width="24" height="7" rx="3.5" fill="#FFFFFF" opacity="0.85" />
        </svg>
      );

    default:
      return (
        <div className={`${className} flex items-center justify-center`}>
          <Gamepad2 className="w-8 h-8 text-white/95 drop-shadow" />
        </div>
      );
  }
}
