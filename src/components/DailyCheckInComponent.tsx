import {Award, CheckCircle2, Flame, Gift, X, Zap} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {claimDailyEnergyCheckin} from '../services/memberService.ts';
import {soundService} from '../services/soundService.ts';
import {SocialProfile, SocialStatePayload} from '../types.ts';

export interface DailyCheckInComponentProps {
  open: boolean;
  activeProfile: SocialProfile;
  memberToken: string | null;
  onStateUpdate: (state: SocialStatePayload) => void;
  onClose: () => void;
  onOpenStreakRewards?: () => void;
}

const CONFETTI_VECTORS: Array<{
  cx: string;
  cy: string;
  color: string;
  delayMs: number;
  sizeClass: string;
}> = [
  {cx: '-92px', cy: '-76px', color: '#FFE500', delayMs: 20, sizeClass: 'w-2.5 h-2.5 rounded-sm'},
  {cx: '-52px', cy: '-102px', color: '#FB641B', delayMs: 50, sizeClass: 'w-2 h-3 rounded-full'},
  {cx: '0px', cy: '-114px', color: '#38BDF8', delayMs: 10, sizeClass: 'w-2.5 h-2.5 rounded-sm'},
  {cx: '54px', cy: '-100px', color: '#10B981', delayMs: 40, sizeClass: 'w-2.5 h-2.5 rounded-full'},
  {cx: '94px', cy: '-72px', color: '#FFE500', delayMs: 65, sizeClass: 'w-2 h-3 rounded-sm'},
  {cx: '-106px', cy: '-24px', color: '#38BDF8', delayMs: 85, sizeClass: 'w-2 h-2 rounded-full'},
  {cx: '108px', cy: '-26px', color: '#FB641B', delayMs: 75, sizeClass: 'w-2.5 h-2.5 rounded-sm'},
  {cx: '-84px', cy: '38px', color: '#10B981', delayMs: 95, sizeClass: 'w-2 h-2 rounded-sm'},
  {cx: '86px', cy: '36px', color: '#EC4899', delayMs: 110, sizeClass: 'w-2.5 h-2.5 rounded-full'},
  {cx: '-38px', cy: '-68px', color: '#FFFFFF', delayMs: 35, sizeClass: 'w-1.5 h-1.5 rounded-full'},
  {cx: '40px', cy: '-64px', color: '#FACC15', delayMs: 55, sizeClass: 'w-2 h-2 rounded-full'},
  {cx: '-18px', cy: '-92px', color: '#FB7185', delayMs: 45, sizeClass: 'w-2 h-2.5 rounded-sm'},
];

export function DailyCheckInComponent({
  open,
  activeProfile,
  memberToken,
  onStateUpdate,
  onClose,
  onOpenStreakRewards,
}: DailyCheckInComponentProps) {
  const [granting, setGranting] = useState(false);
  const [energyGranted, setEnergyGranted] = useState<number>(0);
  const [displayEnergy, setDisplayEnergy] = useState<number>(
    activeProfile.energy ?? 100
  );
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [celebrationKey, setCelebrationKey] = useState<number>(0);
  const triggeredForDateRef = useRef<string>('');
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;

    const todayKey = `${activeProfile.profileId}:${new Date().toISOString().slice(0, 10)}`;
    const baselineEnergy = activeProfile.energy ?? 100;
    setDisplayEnergy(baselineEnergy);
    setErrorMessage(null);

    if (!activeProfile.canClaimDailyEnergy) {
      setEnergyGranted(0);
      setStatusMessage(
        "Today's first-login Energy bonus has already been added to your profile."
      );
      return;
    }

    if (triggeredForDateRef.current === todayKey) {
      return;
    }
    triggeredForDateRef.current = todayKey;

    let cancelled = false;
    setGranting(true);

    void claimDailyEnergyCheckin(memberToken)
      .then((res) => {
        if (cancelled) return;
        onStateUpdate(res.state);
        setEnergyGranted(res.energyGranted);
        setStatusMessage(res.message);

        if (!res.alreadyGranted && res.energyGranted > 0) {
          setCelebrationKey((prev) => prev + 1);
          soundService.playReward();

          const fromVal = Math.max(0, res.energyTotal - res.energyGranted);
          const toVal = res.energyTotal;
          const startTime = performance.now();
          const durationMs = 720;

          const tick = (now: number) => {
            const elapsed = Math.min(1, (now - startTime) / durationMs);
            const eased = 1 - Math.pow(1 - elapsed, 3);
            setDisplayEnergy(Math.round(fromVal + (toVal - fromVal) * eased));
            if (elapsed < 1 && !cancelled) {
              rafRef.current = window.requestAnimationFrame(tick);
            }
          };
          rafRef.current = window.requestAnimationFrame(tick);
        } else {
          setDisplayEnergy(res.energyTotal);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        triggeredForDateRef.current = '';
        soundService.playError();
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Could not grant daily Energy points right now.'
        );
      })
      .finally(() => {
        if (!cancelled) setGranting(false);
      });

    return () => {
      cancelled = true;
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [
    open,
    activeProfile.profileId,
    activeProfile.canClaimDailyEnergy,
    activeProfile.energy,
    memberToken,
    onStateUpdate,
  ]);

  if (!open) return null;

  const streak = activeProfile.checkinStreak ?? 0;
  const streakBonus = Math.min(35, streak * 5);
  const currentTotalEnergy = Math.max(displayEnergy, activeProfile.energy ?? 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Daily Check-In Energy Bonus"
      className="popup-backdrop fixed inset-0 z-50 bg-[#040814]/78 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="popup-dialog-panel relative w-full max-w-md rounded-2xl overflow-hidden bg-white border border-slate-200 shadow-[0_28px_80px_-14px_rgba(4,9,24,0.75)] my-auto">
        {/* Top Celebratory Header */}
        <div className="relative overflow-hidden fk-plus-banner text-white px-5 pt-6 pb-7 text-center">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close daily check-in"
            className="btn-3d-white absolute top-3 right-3 w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer z-20"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Animated Confetti & Radial Ring Burst */}
          <div className="relative mx-auto w-24 h-24 flex items-center justify-center mb-3">
            {celebrationKey > 0 && (
              <div key={celebrationKey} aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="energy-ring-expand absolute w-24 h-24 rounded-full border-2 border-[#FFE500]/75" />
                <span className="energy-ring-expand absolute w-24 h-24 rounded-full border border-[#38BDF8]/65 [animation-delay:160ms]" />
                {CONFETTI_VECTORS.map((particle, index) => (
                  <span
                    key={`${celebrationKey}-${index}`}
                    className={`energy-confetti-fly absolute ${particle.sizeClass}`}
                    style={
                      {
                        backgroundColor: particle.color,
                        animationDelay: `${particle.delayMs}ms`,
                        '--cx': particle.cx,
                        '--cy': particle.cy,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </div>
            )}

            <div
              key={`bolt-${celebrationKey}`}
              className={`relative z-10 w-20 h-20 rounded-2xl bg-gradient-to-br from-[#2874F0] to-[#0B1730] border-2 border-[#FFE500] flex items-center justify-center shadow-[0_12px_30px_rgba(255,229,0,0.3)] ${
                celebrationKey > 0 ? 'energy-bolt-celebrate' : ''
              }`}
            >
              <Zap className="w-10 h-10 text-[#FFE500] fill-[#FFE500]/25" />
            </div>
          </div>

          <div className="text-xs font-mono text-[#FFE500] tracking-wide">
            First Login of the Day · {activeProfile.name}
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white mt-1 break-words">
            {granting
              ? 'Granting Daily Energy...'
              : energyGranted > 0
                ? `+${energyGranted} Energy Granted`
                : 'Daily Energy Active'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-200 mt-1.5 leading-relaxed break-words">
            {statusMessage ||
              'Welcome back today! Your profile Energy powers World boosts and studio activities.'}
          </p>
        </div>

        {/* Energy Balance & Multiplier Details */}
        <div className="p-5 space-y-4 bg-[#F1F3F6]">
          <div className="grid grid-cols-2 gap-3">
            <div className="fk-card p-3.5">
              <div className="text-xs text-slate-500 font-medium">
                Profile Energy
              </div>
              <div className="font-mono tabular-nums text-2xl font-extrabold text-[#2874F0] mt-0.5 flex items-center gap-1.5">
                <Zap className="w-5 h-5 text-[#FB641B] shrink-0" />
                <span>{currentTotalEnergy.toLocaleString()}</span>
              </div>
            </div>

            <div className="fk-card p-3.5">
              <div className="text-xs text-slate-500 font-medium">
                Login Streak
              </div>
              <div className="font-mono tabular-nums text-2xl font-extrabold text-slate-900 mt-0.5 flex items-center gap-1.5">
                <Flame className="w-5 h-5 text-[#FB641B] shrink-0" />
                <span>{streak}d</span>
              </div>
            </div>
          </div>

          <div className="fk-card p-3.5 space-y-1.5 text-xs text-slate-700">
            <div className="flex items-center justify-between gap-2">
              <span>Base First-Login Reward</span>
              <span className="font-mono tabular-nums font-bold text-slate-900">
                +25 Energy
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Streak Bonus ({streak}d × 5, max 35)</span>
              <span className="font-mono tabular-nums font-bold text-[#FB641B]">
                +{streakBonus} Energy
              </span>
            </div>
            <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between gap-2 font-bold text-slate-900">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Status Today</span>
              </span>
              <span className="text-emerald-700">
                {granting
                  ? 'Crediting...'
                  : energyGranted > 0
                    ? `Credited +${energyGranted}`
                    : 'Claimed Today'}
              </span>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 break-words"
            >
              {errorMessage}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
            {onOpenStreakRewards && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenStreakRewards();
                }}
                className="btn-3d-blue inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-bold text-white cursor-pointer"
              >
                <Gift className="w-4 h-4 text-[#FFE500]" />
                <span>7-Day Streak Chests</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="btn-3d-orange inline-flex items-center justify-center gap-1.5 px-5 py-2.5 min-h-[44px] rounded-xl text-xs font-extrabold text-white cursor-pointer"
            >
              <Award className="w-4 h-4" />
              <span>Collect &amp; Continue</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
