import {
  Activity,
  Check,
  Clock,
  Lock,
  LogOut,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  customizeSocialProfile,
  updateOwnPendingProfile,
} from '../services/memberService.ts';
import {soundService} from '../services/soundService.ts';
import {
  MemberRecord,
  MemberTier,
  NameGlowStyle,
  SocialStatePayload,
  WeeklyPassMetric,
} from '../types.ts';
import {DigitalIdCard} from './DigitalIdCard.tsx';
import {QuestKartLogo} from './QuestKartLogo.tsx';

interface MemberStatusViewProps {
  memberToken: string | null;
  member: MemberRecord | null;
  platformName?: string;
  socialState?: SocialStatePayload | null;
  onMemberUpdated: (member: MemberRecord) => void;
  onSocialStateUpdate?: (state: SocialStatePayload) => void;
  onRefreshMember: () => Promise<void>;
  onSignOutMember: () => void;
  onGoLogin: () => void;
  onGoRegister: () => void;
}

export function MemberStatusView({
  memberToken,
  member,
  platformName = 'RAINAKSH WORLD',
  socialState,
  onMemberUpdated,
  onSocialStateUpdate,
  onRefreshMember,
  onSignOutMember,
  onGoLogin,
  onGoRegister,
}: MemberStatusViewProps) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [tier, setTier] = useState<MemberTier>('standard');
  const [bio, setBio] = useState('');
  const [saving, setSaving] = useState(false);
  const [savingGlow, setSavingGlow] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chartMode, setChartMode] = useState<'all' | 'activity' | 'tasks'>('all');

  const weeklyData: WeeklyPassMetric[] = useMemo(() => {
    if (socialState?.weeklyMetrics && socialState.weeklyMetrics.length > 0) {
      return socialState.weeklyMetrics;
    }
    const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Today'];
    let cumulative = 0;
    return dayNames.map((day, i) => {
      const tasksCompleted = (i % 3) + 1;
      cumulative += tasksCompleted;
      return {
        day,
        date: '',
        activityScore: 35 + i * 7,
        playTimeMinutes: 30 + i * 8,
        tasksCompleted,
        cumulativeTasks: cumulative,
      };
    });
  }, [socialState?.weeklyMetrics]);

  const weeklySummary = useMemo(() => {
    const totalMinutes = weeklyData.reduce((acc, d) => acc + d.playTimeMinutes, 0);
    const avgActivity = Math.round(
      weeklyData.reduce((acc, d) => acc + d.activityScore, 0) /
        Math.max(1, weeklyData.length)
    );
    const totalTasks =
      weeklyData[weeklyData.length - 1]?.cumulativeTasks ??
      weeklyData.reduce((acc, d) => acc + d.tasksCompleted, 0);
    const prevTasks = weeklyData[0]?.cumulativeTasks || 1;
    const growthPct = Math.round(((totalTasks - prevTasks) / prevTasks) * 100);
    return {
      totalHoursLabel: `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`,
      avgActivity,
      totalTasks,
      growthPct,
    };
  }, [weeklyData]);

  useEffect(() => {
    if (member) {
      setFullName(member.fullName);
      setPhone(member.phone);
      setTier(member.tier);
      setBio(member.bio);
    }
  }, [member]);

  if (!memberToken || !member) {
    return (
      <section className="w-full max-w-3xl mx-auto px-3 sm:px-6 py-8 sm:py-10 overflow-x-hidden box-border">
        <div className="fk-card rounded-2xl overflow-hidden">
          <div className="fk-topbar px-6 py-4 text-white flex flex-wrap items-center justify-between gap-3">
            <QuestKartLogo size="sm" compact branding={{platformName}} />
            <h1 className="inline-flex items-center gap-2 font-display text-sm sm:text-base font-extrabold uppercase tracking-wider text-[#FFE500]">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Member Pass</span>
            </h1>
          </div>
          <div className="p-8 text-center space-y-5">
            <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              Sign in with your Username, User ID, Mobile Number, or Email +
              Password to view your Member Pass, live approval status, and
              administrator review notes.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onGoLogin}
                className="btn-3d-orange px-6 py-2.5 text-sm font-extrabold uppercase tracking-wide rounded-xl cursor-pointer whitespace-nowrap shrink-0"
              >
                Player Login
              </button>
              <button
                type="button"
                onClick={onGoRegister}
                className="btn-3d-white px-5 py-2.5 text-sm font-bold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
              >
                New Member Registration
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const canEditPending = member.status === 'pending';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditPending) return;
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const updated = await updateOwnPendingProfile(memberToken, {
        fullName,
        phone,
        tier,
        bio,
      });
      onMemberUpdated(updated);
      setMessage('Pending profile details updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    setError(null);
    try {
      await onRefreshMember();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not refresh status.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleChangeGlow = async (nextGlow: NameGlowStyle) => {
    setSavingGlow(true);
    try {
      const res = await customizeSocialProfile(memberToken, {nameGlowStyle: nextGlow});
      onSocialStateUpdate?.(res.state);
      soundService.playSuccess();
    } catch {
      if (socialState && onSocialStateUpdate) {
        onSocialStateUpdate({
          ...socialState,
          activeProfile: {...socialState.activeProfile, nameGlowStyle: nextGlow},
        });
      }
    } finally {
      setSavingGlow(false);
    }
  };

  return (
    <section className="w-full max-w-4xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-6 overflow-x-hidden box-border">
      {/* Top Toolbar + 3D Digital ID Card */}
      <div className="space-y-4">
        <div className="fk-card rounded-2xl overflow-hidden">
          <div className="fk-plus-banner px-4 sm:px-6 py-3 text-white flex flex-wrap items-center justify-between gap-2">
            <QuestKartLogo size="sm" compact branding={{platformName}} />
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#FFE500]">
              Digital ID &amp; Member Pass
            </span>
          </div>
          <div className="px-4 sm:px-6 py-3.5 bg-white flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600 min-w-0">
              Private credentials remain masked behind Privacy Shield unless revealed.
            </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={refreshing}
              className="btn-3d-white inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold rounded-xl disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
              />
              Refresh Status
            </button>
            <button
              type="button"
              onClick={onSignOutMember}
              className="btn-3d-slate inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
          </div>
        </div>

        <DigitalIdCard
          displayName={socialState?.activeProfile.name || member.fullName}
          customUserId={member.customUserId}
          username={member.username}
          numericId={socialState?.activeProfile.numericId}
          badge={socialState?.activeProfile.badge || member.tier.toUpperCase()}
          tier={member.tier}
          level={socialState?.activeProfile.level || 1}
          charm={socialState?.activeProfile.charm || 0}
          avatarUrl={socialState?.activeProfile.avatarUrl}
          signature={socialState?.activeProfile.signature || member.bio}
          nameGlowStyle={socialState?.activeProfile.nameGlowStyle || 'royal'}
          onChangeGlowStyle={handleChangeGlow}
          savingGlow={savingGlow}
          isOwnCard
          email={member.email}
          phone={member.phone}
          memberStatus={member.status}
          mode="full"
          copiedId={copiedId}
          onCopyId={() => {
            void navigator.clipboard.writeText(member.customUserId);
            setCopiedId(true);
            soundService.playSuccess();
            window.setTimeout(() => setCopiedId(false), 1800);
          }}
        />

        {(member.statusReason || member.reviewedBy) && (
          <div className="fk-card rounded-2xl p-4 space-y-1">
            <div className="text-xs font-semibold text-slate-700">
              Administrator Review Remark
            </div>
            <p className="text-sm text-slate-800 break-words">
              {member.statusReason || 'Reviewed by administrator.'}
            </p>
            {member.reviewedBy && (
              <div className="text-xs text-slate-500">
                Reviewed by {member.reviewedBy}
              </div>
            )}
          </div>
        )}

        {member.status === 'banned' && (
          <div className="flex items-start gap-2.5 p-4 bg-rose-50 border border-rose-200 rounded-2xl text-sm text-rose-800">
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Account &amp; User ID Banned</div>
              <p className="mt-0.5 break-words">
                Your User ID ({member.customUserId}) is locked by security
                policy and cannot be edited or re-registered unless an
                administrator lifts the ban.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Weekly Activity, Play Time & Task Completion Growth Chart (Recharts) */}
      <div className="fk-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#2874F0]">
              7-Day Player Telemetry
            </p>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">
              Weekly Activity, Play Time &amp; Task Completion Growth
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#F1F3F6] border border-slate-200 rounded-xl w-fit">
            {(
              [
                {id: 'all', label: 'All Metrics'},
                {id: 'activity', label: 'Activity & Play Time'},
                {id: 'tasks', label: 'Task Growth'},
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setChartMode(tab.id)}
                className={`px-3 py-1.5 text-xs font-extrabold rounded-lg cursor-pointer ${
                  chartMode === tab.id
                    ? 'btn-3d-blue'
                    : 'btn-3d-white text-[#172337]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Unified Single-Elevation Summary KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 rounded-xl bg-[#F8FAFC] border border-slate-200 overflow-hidden">
          <div className="p-3.5 sm:p-4 flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#2874F0]/12 text-[#2874F0] flex items-center justify-center shrink-0">
              <Activity className="w-5 h-5" />
            </span>
            <div>
              <div className="text-[11px] font-medium text-slate-500">
                Avg Weekly Activity
              </div>
              <div className="font-mono text-lg font-extrabold text-slate-900 tabular-nums">
                {weeklySummary.avgActivity}
                <span className="text-xs font-normal text-slate-500 ml-1">
                  / 100 pts
                </span>
              </div>
            </div>
          </div>

          <div className="p-3.5 sm:p-4 flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#FB641B]/12 text-[#FB641B] flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </span>
            <div>
              <div className="text-[11px] font-medium text-slate-500">
                7-Day Play Time
              </div>
              <div className="font-mono text-lg font-extrabold text-slate-900 tabular-nums">
                {weeklySummary.totalHoursLabel}
              </div>
            </div>
          </div>

          <div className="p-3.5 sm:p-4 flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-700 flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" />
            </span>
            <div>
              <div className="text-[11px] font-medium text-slate-500">
                Task Completion Growth
              </div>
              <div className="font-mono text-lg font-extrabold text-slate-900 tabular-nums">
                {weeklySummary.totalTasks} tasks
                <span className="text-xs font-bold text-emerald-700 ml-1.5">
                  +{weeklySummary.growthPct}%
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Recharts Visualization */}
        <div className="h-[290px] w-full pt-1">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={weeklyData}
              margin={{top: 10, right: 12, left: -12, bottom: 4}}
            >
              <defs>
                <linearGradient id="questActivityGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#2874F0" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#2874F0" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#E2E8F0"
              />
              <XAxis
                dataKey="day"
                tick={{fontSize: 12, fill: '#475569', fontWeight: 600}}
                axisLine={{stroke: '#CBD5E1'}}
                tickLine={false}
              />
              <YAxis
                yAxisId="left"
                tick={{fontSize: 11, fill: '#64748B'}}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                tick={{fontSize: 11, fill: '#059669'}}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#172337',
                  borderColor: '#334155',
                  borderRadius: '12px',
                  color: '#FFFFFF',
                  fontSize: '12px',
                  boxShadow: '0 14px 32px rgba(15, 23, 42, 0.35)',
                }}
                labelStyle={{
                  color: '#FFE500',
                  fontWeight: 700,
                  marginBottom: '4px',
                }}
                formatter={(value, name) => {
                  const num = Number(value ?? 0);
                  if (name === 'Play Time') return [`${num} mins`, name];
                  if (name === 'Activity Score') return [`${num} pts`, name];
                  if (name === 'Cumulative Tasks') return [`${num} tasks`, name];
                  return [`${num}`, String(name)];
                }}
              />

              {(chartMode === 'all' || chartMode === 'activity') && (
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="activityScore"
                  name="Activity Score"
                  stroke="#2874F0"
                  strokeWidth={2.5}
                  fill="url(#questActivityGrad)"
                />
              )}

              {(chartMode === 'all' || chartMode === 'activity') && (
                <Bar
                  yAxisId="left"
                  dataKey="playTimeMinutes"
                  name="Play Time"
                  fill="#FB641B"
                  radius={[6, 6, 0, 0]}
                  barSize={chartMode === 'activity' ? 28 : 20}
                />
              )}

              {(chartMode === 'all' || chartMode === 'tasks') && (
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="cumulativeTasks"
                  name="Cumulative Tasks"
                  stroke="#10B981"
                  strokeWidth={3}
                  dot={{r: 4, fill: '#10B981', stroke: '#FFFFFF', strokeWidth: 2}}
                  activeDot={{r: 6}}
                />
              )}

              {chartMode === 'tasks' && (
                <Bar
                  yAxisId="right"
                  dataKey="tasksCompleted"
                  name="Daily Tasks"
                  fill="#FF9F00"
                  radius={[6, 6, 0, 0]}
                  barSize={24}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* Clean Custom Legend */}
        <div className="flex flex-wrap items-center justify-center gap-4 pt-1 border-t border-slate-100 text-xs font-semibold text-slate-600">
          {(chartMode === 'all' || chartMode === 'activity') && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-[#2874F0]" />
                Activity Score (pts)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-[#FB641B]" />
                Play Time (mins)
              </span>
            </>
          )}
          {(chartMode === 'all' || chartMode === 'tasks') && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-[#10B981]" />
              Cumulative Tasks Completed
            </span>
          )}
          {chartMode === 'tasks' && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-[#FF9F00]" />
              Daily Tasks Completed
            </span>
          )}
        </div>
      </div>

      {/* Pending Profile Editor */}
      <div className="fk-card rounded-2xl p-5 sm:p-6 mb-16">
        <div className="flex items-center justify-between gap-4 mb-5 pb-3 border-b border-slate-200">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Profile Details
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {canEditPending
                ? 'You can refine contact info while your registration is pending.'
                : 'Profile editing is locked after final administrator review.'}
            </p>
          </div>
          {!canEditPending && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 shrink-0">
              <Lock className="w-3.5 h-3.5" />
              Locked
            </span>
          )}
        </div>

        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs sm:text-sm font-bold text-[#172337]">
              Full Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              disabled={!canEditPending}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F8FAFC] border border-slate-300 rounded-xl focus:bg-white disabled:bg-slate-50 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs sm:text-sm font-bold text-[#172337]">
              Mobile Number
            </label>
            <input
              type="tel"
              required
              maxLength={20}
              disabled={!canEditPending}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 font-mono text-sm bg-[#F8FAFC] border border-slate-300 rounded-xl focus:bg-white disabled:bg-slate-50 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs sm:text-sm font-bold text-[#172337]">
              Membership Pass Tier
            </label>
            <select
              disabled={!canEditPending}
              value={tier}
              onChange={(e) => setTier(e.target.value as MemberTier)}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F8FAFC] border border-slate-300 rounded-xl focus:bg-white disabled:bg-slate-50 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
            >
              <option value="standard">Player Standard</option>
              <option value="creator">Streamer / Creator</option>
              <option value="vip">VIP World Pass</option>
              <option value="staff">Guild Coordinator</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs sm:text-sm font-bold text-[#172337]">
              Squad / Bio Note
            </label>
            <input
              type="text"
              maxLength={280}
              disabled={!canEditPending}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F8FAFC] border border-slate-300 rounded-xl focus:bg-white disabled:bg-slate-50 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
            />
          </div>

          {message && (
            <div className="sm:col-span-2 flex items-center gap-2 text-sm text-emerald-700">
              <Check className="w-4 h-4" />
              <span>{message}</span>
            </div>
          )}
          {error && (
            <div className="sm:col-span-2 text-sm text-rose-700">{error}</div>
          )}

          {canEditPending && (
            <div className="sm:col-span-2 flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="btn-3d-orange px-6 py-2.5 text-sm font-extrabold uppercase tracking-wide rounded-xl disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          )}
        </form>
      </div>
    </section>
  );
}
