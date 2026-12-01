import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import React, {useState} from 'react';
import {MemberStatus, MemberTier, NameGlowStyle} from '../types.ts';

export const NAME_GLOW_PRESETS: Array<{
  id: NameGlowStyle;
  label: string;
  swatch: string;
  className: string;
}> = [
  {
    id: 'royal',
    label: 'Royal',
    swatch: 'from-white via-sky-300 to-[#FFE500]',
    className: 'name-glow-royal',
  },
  {
    id: 'gold',
    label: 'Gold',
    swatch: 'from-amber-100 via-[#FFE500] to-[#FB923C]',
    className: 'name-glow-gold',
  },
  {
    id: 'cyber',
    label: 'Cyber',
    swatch: 'from-sky-100 via-[#38BDF8] to-indigo-400',
    className: 'name-glow-cyber',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    swatch: 'from-emerald-100 via-emerald-400 to-teal-200',
    className: 'name-glow-emerald',
  },
  {
    id: 'sunset',
    label: 'Blaze',
    swatch: 'from-orange-100 via-[#FB923C] to-pink-400',
    className: 'name-glow-sunset',
  },
];

export function getNameGlowClass(style?: NameGlowStyle): string {
  const found = NAME_GLOW_PRESETS.find((p) => p.id === style);
  return found ? found.className : 'name-glow-royal';
}

function maskEmailValue(email: string): string {
  const clean = email.trim();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 1) return '***@***';
  return `${clean.slice(0, 2)}***${clean.slice(atIdx)}`;
}

function maskPhoneValue(phone: string): string {
  const digits = phone.replace(/\s+/g, '');
  if (digits.length <= 4) return '••••';
  return `${'•'.repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
}

interface DigitalIdCardProps {
  displayName: string;
  customUserId?: string;
  username?: string;
  numericId?: string;
  badge?: string;
  tier?: MemberTier;
  level?: number;
  charm?: number;
  avatarUrl?: string;
  signature?: string;
  nameGlowStyle?: NameGlowStyle;
  onChangeGlowStyle?: (next: NameGlowStyle) => void;
  savingGlow?: boolean;
  isOwnCard?: boolean;
  email?: string;
  phone?: string;
  memberStatus?: MemberStatus;
  mode?: 'full' | 'compact' | 'preview';
  copiedId?: boolean;
  onCopyId?: () => void;
  onOpenFullCard?: () => void;
}

export function DigitalIdCard({
  displayName,
  customUserId,
  username,
  numericId,
  badge = 'VIP PLAYER',
  tier = 'standard',
  level = 1,
  charm = 0,
  avatarUrl = '',
  signature = '',
  nameGlowStyle = 'royal',
  onChangeGlowStyle,
  savingGlow = false,
  isOwnCard = false,
  email,
  phone,
  memberStatus,
  mode = 'full',
  copiedId = false,
  onCopyId,
  onOpenFullCard,
}: DigitalIdCardProps) {
  const [revealPrivateInfo, setRevealPrivateInfo] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  React.useEffect(() => {
    setAvatarError(false);
  }, [avatarUrl]);

  const glowClass = getNameGlowClass(nameGlowStyle);
  const safeName = displayName?.trim() || username?.trim() || 'Rainaksh Player';
  const safeUserId = customUserId?.trim() || numericId || 'PENDING ID';
  const safeHandle = username?.trim() ? `@${username.trim()}` : '';

  const statusTone =
    memberStatus === 'approved'
      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
      : memberStatus === 'rejected'
        ? 'bg-amber-500/20 text-amber-200 border-amber-400/40'
        : memberStatus === 'banned'
          ? 'bg-rose-500/20 text-rose-200 border-rose-400/40'
          : 'bg-sky-500/20 text-sky-100 border-sky-400/35';

  const statusLabel =
    memberStatus === 'approved'
      ? 'Verified Pass'
      : memberStatus === 'rejected'
        ? 'Needs Attention'
        : memberStatus === 'banned'
          ? 'Restricted'
          : memberStatus === 'pending'
            ? 'Pending Review'
            : badge;

  const isCompact = mode === 'compact';

  return (
    <div
      className={`id-card-3d-shell rounded-2xl sm:rounded-3xl border border-white/20 text-white overflow-hidden w-full ${
        isCompact ? 'p-3.5 sm:p-4' : 'p-4 sm:p-6'
      }`}
    >
      {/* Subtle geometric hologram mesh */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 -right-12 w-36 h-36 rounded-full bg-[#38BDF8]/15 blur-xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-14 -left-10 w-36 h-36 rounded-full bg-[#FFE500]/10 blur-xl"
      />

      <div className="relative z-10 space-y-3">
        {/* Top Hologram Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <div className="id-card-hologram w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-[#172337] font-display font-black text-sm shrink-0">
              ℟
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-extrabold uppercase tracking-widest text-[#FFE500] truncate">
                RAINAKSH DIGITAL ID
              </div>
              <div className="text-[10px] text-sky-200/90 font-mono uppercase truncate">
                {tier.toUpperCase()} PASS · LV.{level}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-extrabold uppercase whitespace-nowrap ${statusTone}`}
            >
              <ShieldCheck className="w-3 h-3 shrink-0" />
              <span>{statusLabel}</span>
            </span>
          </div>
        </div>

        {/* Center Identity Row */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 min-w-0">
          <div
            className={`${
              isCompact ? 'w-14 h-14 text-lg' : 'w-16 h-16 sm:w-20 sm:h-20 text-xl'
            } rounded-2xl overflow-hidden bg-gradient-to-br from-[#2874F0] to-[#0B1630] border-2 border-[#FFE500] flex items-center justify-center font-display font-extrabold text-[#FFE500] shrink-0 shadow-[0_10px_22px_rgba(40,116,240,0.45)]`}
          >
            {avatarUrl && !avatarError ? (
              <img
                src={avatarUrl}
                alt={safeName}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
                onError={() => setAvatarError(true)}
              />
            ) : (
              safeName.slice(0, 2).toUpperCase()
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="max-w-full overflow-hidden">
              <div
                className={`font-display font-extrabold tracking-tight leading-tight break-words ${
                  isCompact
                    ? 'text-[clamp(1.05rem,3vw,1.35rem)]'
                    : 'text-[clamp(1.18rem,3.2vw,1.65rem)]'
                } ${glowClass}`}
              >
                {safeName}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-sky-100 min-w-0">
              <span className="inline-flex items-center gap-1 font-mono font-bold text-[#FFE500] break-all">
                ID: {safeUserId}
              </span>
              {safeHandle && (
                <span className="font-mono text-sky-200 break-all">
                  {safeHandle}
                </span>
              )}
              {typeof charm === 'number' && charm > 0 && (
                <span className="font-mono text-emerald-300 font-semibold tabular-nums">
                  {charm.toLocaleString()} Charm
                </span>
              )}
            </div>

            {signature && !isCompact && (
              <p className="text-xs text-slate-200/90 leading-relaxed break-words line-clamp-2">
                {signature}
              </p>
            )}
          </div>

          {/* Copy ID or Open Full Card action */}
          <div className="flex flex-wrap sm:flex-col items-stretch sm:items-end gap-1.5 shrink-0">
            {onCopyId && (
              <button
                type="button"
                onClick={onCopyId}
                className="btn-3d-yellow px-3 py-1.5 rounded-xl text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {copiedId ? (
                  <Check className="w-3.5 h-3.5 text-emerald-800" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedId ? 'Copied ID' : 'Copy ID'}</span>
              </button>
            )}
            {onOpenFullCard && (
              <button
                type="button"
                onClick={onOpenFullCard}
                className="btn-3d-white px-3 py-1.5 rounded-xl text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#2874F0]" />
                <span>Full ID Card</span>
              </button>
            )}
          </div>
        </div>

        {/* Owner Privacy Shield (Email / Phone Masked by default, Never in DOM unless Owner clicks Reveal) */}
        {isOwnCard && (email || phone) && !isCompact && (
          <div className="p-2.5 sm:p-3 rounded-xl bg-black/25 border border-white/15 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
              <span className="inline-flex items-center gap-1 text-emerald-300 font-bold whitespace-nowrap">
                <Lock className="w-3 h-3 shrink-0" />
                Privacy Shield:
              </span>
              {email && (
                <span className="font-mono text-slate-100 break-all">
                  {revealPrivateInfo ? email : maskEmailValue(email)}
                </span>
              )}
              {phone && (
                <span className="font-mono text-slate-200 break-all">
                  {revealPrivateInfo ? phone : maskPhoneValue(phone)}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setRevealPrivateInfo((v) => !v)}
              className="btn-3d-slate px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
            >
              {revealPrivateInfo ? (
                <>
                  <EyeOff className="w-3 h-3" />
                  <span>Hide Info</span>
                </>
              ) : (
                <>
                  <Eye className="w-3 h-3" />
                  <span>Reveal Info</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* Premium Username Glow Style Selector (when editable by owner) */}
        {onChangeGlowStyle && (
          <div className="pt-2.5 border-t border-white/15 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-sky-100 inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#FFE500]" />
              <span>Name Glow Effect:</span>
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {NAME_GLOW_PRESETS.map((preset) => {
                const active = preset.id === nameGlowStyle;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={savingGlow}
                    onClick={() => onChangeGlowStyle(preset.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
                      active
                        ? 'bg-[#FFE500] text-[#172337] shadow-sm ring-2 ring-white/80'
                        : 'bg-white/10 text-white hover:bg-white/20 border border-white/15'
                    }`}
                  >
                    <span
                      className={`w-2.5 h-2.5 rounded-full bg-gradient-to-r ${preset.swatch} shrink-0`}
                    />
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
