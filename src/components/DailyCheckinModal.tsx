import {
  CalendarCheck2,
  Check,
  Coins,
  Flame,
  Gift,
  Sofa,
  Sparkles,
  X,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import {DAILY_CHECKIN_REWARDS} from '../data/weplayCatalog.ts';
import {claimDailyCheckin} from '../services/memberService.ts';
import {soundService} from '../services/soundService.ts';
import {
  DailyCheckinState,
  SocialProfile,
  SocialStatePayload,
  WallpaperSettings,
} from '../types.ts';
import {PAGE_WALLPAPER_MAP} from '../utils/pageWallpapers.ts';
import {LiveWallpaper} from './LiveWallpaper.tsx';

interface DailyCheckinModalProps {
  open: boolean;
  activeProfile: SocialProfile;
  dailyCheckin?: DailyCheckinState;
  memberToken: string | null;
  autoTriggered?: boolean;
  wallpaperSettings?: WallpaperSettings;
  onClose: () => void;
  onOpenStudio3D?: () => void;
  onStateUpdate: (state: SocialStatePayload) => void;
}

export function DailyCheckinModal({
  open,
  activeProfile,
  dailyCheckin,
  memberToken,
  autoTriggered = false,
  wallpaperSettings,
  onClose,
  onOpenStudio3D,
  onStateUpdate,
}: DailyCheckinModalProps) {
  const [claiming, setClaiming] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [claimedDecorName, setClaimedDecorName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const streak = dailyCheckin?.streak ?? activeProfile.checkinStreak ?? 0;
  const canClaim =
    dailyCheckin?.canClaimToday ?? activeProfile.canClaimDailyCheckin;
  const currentCyclePos = streak % DAILY_CHECKIN_REWARDS.length;
  const targetDayIndex = canClaim
    ? currentCyclePos
    : currentCyclePos === 0 && streak > 0
      ? DAILY_CHECKIN_REWARDS.length - 1
      : Math.max(0, currentCyclePos - 1);

  const todayReward = DAILY_CHECKIN_REWARDS[targetDayIndex];

  const handleClaim = async () => {
    setClaiming(true);
    setNotice(null);
    setClaimedDecorName(null);
    setError(null);
    try {
      const res = await claimDailyCheckin(memberToken);
      soundService.playReward();
      onStateUpdate(res.state);
      setNotice(res.message);
      if (
        todayReward?.uniqueItemCategory === 'room_decor' &&
        todayReward.uniqueItemName
      ) {
        setClaimedDecorName(todayReward.uniqueItemName);
      }
    } catch (err) {
      soundService.playError();
      setError(
        err instanceof Error ? err.message : 'Unable to claim daily reward.'
      );
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Daily Check-In Rewards"
      className="popup-backdrop fixed inset-0 z-50 bg-[#040814]/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="popup-dialog-panel relative bg-[#F1F3F6] border border-slate-300 rounded-2xl shadow-[0_28px_80px_-12px_rgba(0,0,0,0.7)] w-full max-w-2xl overflow-hidden my-auto">
        <div className="pointer-events-none opacity-15">
          <LiveWallpaper
            settings={wallpaperSettings || PAGE_WALLPAPER_MAP.popup_checkin}
            embedded
            subtleOverlay
          />
        </div>
        {/* Header */}
        <div className="relative z-10 fk-topbar text-white px-5 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <CalendarCheck2 className="w-5 h-5 text-[#FFE500]" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base sm:text-lg font-extrabold tracking-tight">
                  Daily Check-In Rewards
                </h2>
                {autoTriggered && canClaim && (
                  <span className="px-2 py-0.5 rounded-lg bg-[#FFE500] text-[#172337] text-[10px] font-extrabold uppercase tracking-wider">
                    First Login Bonus
                  </span>
                )}
              </div>
              <p className="text-xs text-blue-100 mt-0.5">
                Log in consecutively to earn Coins, Gold, Energy &amp; 3D Room Decor items
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#172337] text-[#FFE500] font-mono text-xs font-bold border border-white/15"
              title="Consecutive daily check-in streak"
            >
              <Flame className="w-3.5 h-3.5 text-[#FB641B]" />
              <span className="tabular-nums">{streak}d Streak</span>
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close daily rewards"
              className="btn-3d-white w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="relative z-10 p-5 space-y-4 bg-[#F1F3F6]/90 backdrop-blur-[2px]">
          {/* 7-Day Responsive Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {DAILY_CHECKIN_REWARDS.map((item, idx) => {
              const claimedAlready = canClaim
                ? idx < currentCyclePos
                : idx <= targetDayIndex && streak > 0;
              const isTodayTarget = canClaim && idx === targetDayIndex;
              const isRoomDecor = item.uniqueItemCategory === 'room_decor';

              return (
                <div
                  key={item.day}
                  className={`relative rounded-xl border p-3 flex flex-col justify-between gap-2 transition-colors ${
                    item.day === 7 ? 'col-span-2 sm:col-span-2' : ''
                  } ${
                    isTodayTarget
                      ? 'border-[#FB641B] bg-amber-50 ring-2 ring-[#FB641B]/35 shadow-sm'
                      : claimedAlready
                        ? 'border-emerald-200 bg-emerald-50/85'
                        : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-xs font-extrabold text-slate-900 tabular-nums">
                      Day {item.day}
                    </span>
                    {claimedAlready ? (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700">
                        <Check className="w-3 h-3" />
                        Claimed
                      </span>
                    ) : isTodayTarget ? (
                      <span className="text-[10px] font-extrabold uppercase text-[#FB641B]">
                        Ready
                      </span>
                    ) : isRoomDecor ? (
                      <span className="text-[10px] font-bold text-indigo-700">
                        Room Decor
                      </span>
                    ) : item.uniqueItemKey ? (
                      <span className="text-[10px] font-bold text-[#2874F0]">
                        Unique
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold text-slate-400">
                        Currency
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isRoomDecor
                          ? 'bg-indigo-600 text-[#FFE500]'
                          : item.uniqueItemKey
                            ? 'bg-[#2874F0] text-[#FFE500]'
                            : 'bg-amber-50 border border-amber-200 text-[#FF9F00]'
                      }`}
                    >
                      {isRoomDecor ? (
                        <Sofa className="w-4 h-4" />
                      ) : item.uniqueItemKey ? (
                        <Gift className="w-4 h-4" />
                      ) : (
                        <Coins className="w-4 h-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] font-semibold text-[#FB641B] leading-tight">
                        {item.rewardLabel}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {notice && (
            <div
              role="status"
              className="p-3 text-xs font-semibold text-emerald-950 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-wrap items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>{notice}</span>
              </div>
              {claimedDecorName && onOpenStudio3D && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenStudio3D();
                  }}
                  className="btn-3d-blue px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer"
                >
                  Place {claimedDecorName} in 3D Space →
                </button>
              )}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-xl"
            >
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 bg-white -mx-5 -mb-5 px-5 py-3.5">
            <div className="text-xs text-slate-600">
              {canClaim
                ? `Claim Day ${targetDayIndex + 1} (${todayReward.rewardLabel}) to reach a ${streak + 1}-day streak.`
                : `Today's check-in claimed (${streak}-day streak active). Come back tomorrow!`}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="btn-3d-white px-4 py-2 text-xs font-bold rounded-xl cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                disabled={!canClaim || claiming}
                onClick={() => void handleClaim()}
                className="btn-3d-orange px-5 py-2 text-xs font-extrabold uppercase tracking-wide text-white rounded-xl disabled:opacity-50 cursor-pointer"
              >
                {claiming
                  ? 'Claiming...'
                  : canClaim
                    ? 'Claim Daily Reward'
                    : 'Claimed Today ✓'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
