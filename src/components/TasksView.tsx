import {CheckCircle2, Crown, Gift, Sparkles, Trophy} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {
  ACTIVENESS_CHEST_CATALOG,
  TASK_CATALOG,
} from '../data/weplayCatalog.ts';
import {claimTaskReward} from '../services/memberService.ts';
import {soundService} from '../services/soundService.ts';
import {AppView, SocialProfile, SocialStatePayload} from '../types.ts';

interface TasksViewProps {
  socialState: SocialStatePayload;
  memberToken: string | null;
  defaultGroup?: 'Daily' | 'Growth' | 'Family' | 'Ranking';
  onStateUpdate: (state: SocialStatePayload) => void;
  onOpenProfile: (profile: SocialProfile) => void;
  onNavigate?: (view: AppView) => void;
}

interface CompletedQuestBurst {
  burstId: number;
  rewardText: string;
}

const SPARK_OFFSETS: Array<{tx: string; ty: string; colorClass: string}> = [
  {tx: '-16px', ty: '-14px', colorClass: 'bg-emerald-400'},
  {tx: '16px', ty: '-15px', colorClass: 'bg-[#FFE500]'},
  {tx: '-18px', ty: '8px', colorClass: 'bg-[#FF9F00]'},
  {tx: '18px', ty: '9px', colorClass: 'bg-emerald-300'},
];

export function TasksView({
  socialState,
  memberToken,
  defaultGroup = 'Daily',
  onStateUpdate,
  onOpenProfile,
  onNavigate,
}: TasksViewProps) {
  const {activeProfile, claimedTasks, profiles} = socialState;
  const [group, setGroup] = useState<'Daily' | 'Growth' | 'Family' | 'Ranking'>(
    defaultGroup
  );
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeTick, setNoticeTick] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [completedBursts, setCompletedBursts] = useState<
    Record<string, CompletedQuestBurst>
  >({});
  const [meterPulse, setMeterPulse] = useState(false);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const claimedSet = new Set(claimedTasks);
  const tasks =
    group === 'Ranking'
      ? []
      : TASK_CATALOG.filter((t) => t.group === group);

  const sortedRanking = [...profiles].sort((a, b) => b.charm - a.charm);

  const handleClaim = async (key: string, rewardText: string) => {
    setBusyKey(key);
    setNotice(null);
    setError(null);
    try {
      const res = await claimTaskReward(memberToken, key);
      soundService.playReward();
      onStateUpdate(res.state);
      setNotice(res.message);
      setNoticeTick((prev) => prev + 1);

      const burstId = Date.now();
      setCompletedBursts((prev) => ({
        ...prev,
        [key]: {burstId, rewardText},
      }));
      setMeterPulse(true);

      const burstTimer = window.setTimeout(() => {
        setCompletedBursts((prev) => {
          if (prev[key]?.burstId !== burstId) return prev;
          const next = {...prev};
          delete next[key];
          return next;
        });
      }, 1350);

      const meterTimer = window.setTimeout(() => {
        setMeterPulse(false);
      }, 820);

      timersRef.current.push(burstTimer, meterTimer);
    } catch (err) {
      soundService.playError();
      setError(err instanceof Error ? err.message : 'Claim failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const currentActiveness =
    group === 'Family'
      ? activeProfile.familyActiveness
      : activeProfile.activenessDaily;
  const visibleChests = ACTIVENESS_CHEST_CATALOG.filter(
    (c) => c.group === (group === 'Family' ? 'Family' : 'Daily')
  );

  return (
    <section className="w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-5 space-y-5 pb-24 overflow-x-hidden box-border">
      {/* Flipkart Royal Blue Tasks Banner + Connected Activeness Chest Progress Bar */}
      <div className="fk-card rounded-2xl overflow-hidden">
        <div className="fk-topbar text-white px-5 sm:px-6 py-5 space-y-5">
          {/* Tabs Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(['Daily', 'Growth', 'Family', 'Ranking'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setGroup(tab)}
                  className={`px-3.5 py-1.5 text-sm font-extrabold rounded-xl cursor-pointer whitespace-nowrap ${
                    group === tab
                      ? 'btn-3d-yellow'
                      : 'btn-3d-white text-[#172337]'
                  }`}
                >
                  {tab === 'Ranking' ? 'Ranking' : tab}
                </button>
              ))}
            </div>

            <div
              className={`font-mono text-xs bg-black/20 px-3.5 py-1.5 rounded-xl w-fit transition-transform duration-300 ${
                meterPulse ? 'scale-105 bg-black/30' : ''
              }`}
            >
              Lv.{activeProfile.level} ({activeProfile.exp}/{activeProfile.expMax}{' '}
              EXP)
            </div>
          </div>

          {group !== 'Ranking' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-semibold">
                <span
                  className={`inline-flex items-center gap-1.5 transition-transform duration-300 ${
                    meterPulse ? 'scale-[1.03] text-[#FFE500]' : ''
                  }`}
                >
                  {group === 'Family'
                    ? `Family Activeness: ${currentActiveness}`
                    : `Today's Activeness: ${currentActiveness}`}
                </span>
                <span className="text-emerald-50/90 text-xs">
                  {group === 'Family'
                    ? `Fund ${(activeProfile.familyFund / 1000).toFixed(1)}k · Blue Coins ${activeProfile.blueCoins}`
                    : 'Refresh at 00:00 (GMT+5.5)'}
                </span>
              </div>

              {/* Connected Milestone Track & Chests */}
              <div className="relative pt-1">
                <div className="h-2 bg-white/30 rounded-full overflow-hidden mb-3">
                  <div
                    className={`h-full bg-[#FFE500] rounded-full transition-all duration-500 ease-out ${
                      meterPulse ? 'quest-meter-glow' : ''
                    }`}
                    style={{width: `${Math.min(100, currentActiveness)}%`}}
                  />
                </div>

                <div
                  className={`grid gap-2.5 ${
                    visibleChests.length === 3 ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'
                  }`}
                >
                  {visibleChests.map((chest) => {
                    const unlocked = currentActiveness >= chest.milestone;
                    const collected = claimedSet.has(chest.key);
                    const canCollect = unlocked && !collected;
                    const justClaimedChest = Boolean(completedBursts[chest.key]);
                    return (
                      <button
                        key={chest.key}
                        type="button"
                        disabled={!canCollect || busyKey === chest.key}
                        onClick={() =>
                          void handleClaim(chest.key, chest.rewardText)
                        }
                        className={`relative min-w-0 p-2.5 sm:p-3 rounded-2xl border text-center text-xs transition-all duration-200 ${
                          justClaimedChest ? 'quest-badge-pop' : ''
                        } ${
                          collected
                            ? 'bg-white/25 border-white/50 text-white'
                            : canCollect
                              ? 'bg-[#FFE500] border-amber-200 text-slate-900 font-extrabold shadow-sm hover:-translate-y-0.5 hover:scale-[1.02] active:scale-[0.98] cursor-pointer'
                              : 'bg-black/15 border-white/20 text-emerald-50 cursor-default'
                        }`}
                      >
                        {justClaimedChest && (
                          <span
                            aria-hidden="true"
                            className="quest-float-reward pointer-events-none absolute left-1/2 -top-2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full bg-white text-[#128952] text-[10px] font-extrabold shadow-md z-20"
                          >
                            +{chest.rewardText}
                          </span>
                        )}
                        <Gift
                          className={`w-5 h-5 mx-auto mb-1 transition-transform ${
                            justClaimedChest
                              ? 'scale-110 text-[#FFE500]'
                              : collected
                                ? 'text-white'
                                : canCollect
                                  ? 'text-[#FB641B]'
                                  : 'text-emerald-100'
                          }`}
                        />
                        <div className="font-mono font-bold">
                          {chest.milestone} Pts
                        </div>
                        <div className="text-[10px] sm:text-[11px] mt-0.5 leading-tight break-words">
                          {collected
                            ? 'Collected'
                            : canCollect
                              ? busyKey === chest.key
                                ? 'Claiming...'
                                : 'Claim Chest'
                              : chest.rewardText}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Trophy className="w-4 h-4 text-[#FFE500]" />
              <span>Global Charm &amp; Star Leaderboard</span>
            </div>
          )}
        </div>
      </div>

      {notice && (
        <div
          key={noticeTick}
          role="status"
          className="quest-notice-pop p-3.5 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-2 shadow-xs"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 quest-badge-pop" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="p-3.5 text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-2xl"
        >
          {error}
        </div>
      )}

      {group === 'Ranking' ? (
        <div className="fk-card rounded-2xl overflow-hidden divide-y divide-slate-100">
          {sortedRanking.map((player, index) => (
            <div
              key={player.profileId}
              className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50"
            >
              <div className="flex items-center gap-3">
                <span
                  className={`font-mono text-sm font-extrabold w-8 tabular-nums ${
                    index === 0
                      ? 'text-[#FF9F00]'
                      : index === 1
                        ? 'text-slate-600'
                        : index === 2
                          ? 'text-[#FB641B]'
                          : 'text-[#2874F0]'
                  }`}
                >
                  #{index + 1}
                </span>
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    {index === 0 && (
                      <Crown className="w-4 h-4 text-[#FF9F00]" />
                    )}
                    <span>{player.name}</span>
                  </div>
                  <div className="text-xs text-slate-500 tabular-nums">
                    ID: <span className="font-mono">{player.numericId}</span> ·
                    Lv.{player.level} · {player.badge}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="text-right tabular-nums">
                  <div className="font-mono text-sm font-bold text-[#FB641B]">
                    {player.charm.toLocaleString()} Charm
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {player.starsCount} Stars
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenProfile(player)}
                  className="btn-3d-white px-3.5 py-1.5 text-xs font-extrabold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                >
                  Profile
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="fk-card rounded-2xl divide-y divide-slate-100 overflow-visible">
          {tasks.map((task) => {
            const claimed = claimedSet.has(task.key);
            const completedBurst = completedBursts[task.key];
            return (
              <div
                key={task.key}
                className={`relative p-3.5 sm:p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 transition-colors duration-300 ${
                  completedBurst
                    ? 'quest-row-bounce ring-1 ring-emerald-300/70 rounded-xl z-10'
                    : claimed
                      ? 'bg-emerald-50/25'
                      : 'hover:bg-slate-50/70'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-0.5 flex items-start gap-2.5">
                  <span
                    className={`mt-0.5 inline-flex items-center justify-center w-6 h-6 rounded-lg shrink-0 transition-all duration-300 ${
                      completedBurst
                        ? 'quest-badge-pop bg-emerald-500 text-white shadow-sm'
                        : claimed
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-amber-50 text-amber-600'
                    }`}
                    aria-hidden="true"
                  >
                    {claimed ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                  </span>

                  <div className="min-w-0">
                    <div
                      className={`text-sm font-bold transition-colors ${
                        claimed ? 'text-emerald-950' : 'text-slate-900'
                      }`}
                    >
                      {task.title}
                    </div>
                    <div className="text-xs text-slate-500">
                      {task.progressText} ·{' '}
                      <span className="font-semibold text-[#FB641B]">
                        {task.rewardText}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="relative flex items-center gap-2 shrink-0">
                  {completedBurst && (
                    <>
                      <span
                        key={completedBurst.burstId}
                        aria-hidden="true"
                        className="quest-float-reward pointer-events-none absolute -top-3 right-0 whitespace-nowrap px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold shadow-md z-20"
                      >
                        +{completedBurst.rewardText}
                      </span>
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 flex items-center justify-center"
                      >
                        {SPARK_OFFSETS.map((spark, idx) => (
                          <span
                            key={`${completedBurst.burstId}-${idx}`}
                            className={`quest-spark-dot absolute w-1.5 h-1.5 rounded-full ${spark.colorClass}`}
                            style={
                              {
                                '--tx': spark.tx,
                                '--ty': spark.ty,
                              } as React.CSSProperties
                            }
                          />
                        ))}
                      </span>
                    </>
                  )}

                  {!claimed && task.goView && onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate(task.goView!)}
                      className="btn-3d-emerald px-4 py-1.5 text-xs font-extrabold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Go
                    </button>
                  )}

                  {claimed ? (
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold text-emerald-700 whitespace-nowrap ${
                        completedBurst ? 'quest-badge-pop' : ''
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      Claimed
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busyKey === task.key}
                      onClick={() =>
                        void handleClaim(task.key, task.rewardText)
                      }
                      className="btn-3d-orange px-4 py-1.5 text-xs font-extrabold rounded-xl disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {busyKey === task.key ? '...' : 'Claim'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
