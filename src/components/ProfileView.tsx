import {
  Award,
  Camera,
  ChevronRight,
  Copy,
  Crown,
  Gift,
  Headphones,
  Heart,
  HelpCircle,
  Lock,
  MessageCircle,
  Pencil,
  Send,
  Shield,
  ShoppingBag,
  Sparkles,
  Star,
  UserPlus,
  Users,
} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {
  ABOUT_GIFT_RULES,
  CHARM_LEVEL_LADDER,
  GIFT_BADGES,
  GIFT_CATALOG,
} from '../data/weplayCatalog.ts';
import {
  customizeSocialProfile,
  likeMomentPost,
  placeBffBid,
  publishMomentPost,
} from '../services/memberService.ts';
import {soundService} from '../services/soundService.ts';
import {
  AppView,
  MemberRecord,
  NameGlowStyle,
  SocialProfile,
  SocialStatePayload,
} from '../types.ts';
import {AvatarEditorModal} from './AvatarEditorModal.tsx';
import {getNameGlowClass, NAME_GLOW_PRESETS} from './DigitalIdCard.tsx';
import {EditProfileModal} from './EditProfileModal.tsx';
import {InfoSectionTab} from './PlatformInfoModal.tsx';

export type ProfileTab =
  | 'moments'
  | 'my_nest'
  | 'gift_wall'
  | 'gift_badge'
  | 'gift_record'
  | 'bff_guard'
  | 'family'
  | 'stats';

interface ProfileViewProps {
  profile: SocialProfile;
  socialState: SocialStatePayload;
  memberToken: string | null;
  ownMember?: MemberRecord | null;
  initialTab?: ProfileTab;
  onSelectProfile: (profile: SocialProfile) => void;
  onOpenGift: (profile: SocialProfile) => void;
  onOpenChat: (profile: SocialProfile) => void;
  onNavigate?: (view: AppView) => void;
  onOpenInvite?: () => void;
  onOpenInfo?: (tab: InfoSectionTab) => void;
  onStateUpdate: (state: SocialStatePayload) => void;
}

function getFrameRingClass(frame?: string): string {
  const f = (frame || '').toLowerCase();
  if (f.includes('fiery') || f.includes('gold')) {
    return 'ring-3 ring-amber-400 shadow-[0_6px_18px_rgba(245,158,11,0.45)]';
  }
  if (f.includes('cobalt') || f.includes('royal')) {
    return 'ring-3 ring-[#2874F0] shadow-[0_6px_18px_rgba(40,116,240,0.45)]';
  }
  if (f.includes('sakura') || f.includes('pink')) {
    return 'ring-3 ring-pink-400 shadow-[0_6px_18px_rgba(244,114,182,0.45)]';
  }
  if (f.includes('emerald')) {
    return 'ring-3 ring-emerald-400 shadow-[0_6px_18px_rgba(16,185,129,0.4)]';
  }
  if (f.includes('starlight') || f.includes('silver')) {
    return 'ring-3 ring-slate-300 shadow-[0_6px_18px_rgba(148,163,184,0.45)]';
  }
  return 'ring-2 ring-white shadow-md';
}

export function ProfileView({
  profile,
  socialState,
  memberToken,
  ownMember,
  initialTab,
  onSelectProfile,
  onOpenGift,
  onOpenChat,
  onNavigate,
  onOpenInvite,
  onOpenInfo,
  onStateUpdate,
}: ProfileViewProps) {
  const [tab, setTab] = useState<ProfileTab>(initialTab || 'moments');
  const [giftFilter, setGiftFilter] = useState<'all' | 'received' | 'sent'>('all');
  const [momentText, setMomentText] = useState('');
  const [momentTag, setMomentTag] = useState('PK Friendship Forever');
  const [posting, setPosting] = useState(false);
  const [bffLabel, setBffLabel] = useState('Besties');
  const [bffFeedback, setBffFeedback] = useState<string | null>(null);
  const [showGiftRules, setShowGiftRules] = useState(false);
  const [rocketLaunched, setRocketLaunched] = useState(false);
  const [savingGlow, setSavingGlow] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [avatarEditorOpen, setAvatarEditorOpen] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const detailAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setAvatarError(false);
  }, [profile.avatarUrl]);

  useEffect(() => {
    if (initialTab) {
      setTab(initialTab);
    }
  }, [initialTab]);

  const isOwnProfile = profile.profileId === socialState.activeProfile.profileId;
  const isRedactedOther = !isOwnProfile || Boolean(profile.isPrivateRedacted);
  const displayUserId =
    (isOwnProfile && ownMember?.customUserId) || profile.numericId;

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(displayUserId);
    } catch {
      // clipboard unavailable
    }
    setCopiedId(true);
    soundService.playClick();
    window.setTimeout(() => setCopiedId(false), 1800);
  };

  const handleSelectListTab = (nextTab: ProfileTab) => {
    setTab(nextTab);
    soundService.playClick();
    window.setTimeout(() => {
      detailAnchorRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
    }, 60);
  };

  const handleChangeGlow = async (nextGlow: NameGlowStyle) => {
    if (!isOwnProfile) return;
    setSavingGlow(true);
    try {
      const res = await customizeSocialProfile(memberToken, {nameGlowStyle: nextGlow});
      onStateUpdate(res.state);
      soundService.playSuccess();
    } catch {
      onStateUpdate({
        ...socialState,
        activeProfile: {...socialState.activeProfile, nameGlowStyle: nextGlow},
      });
    } finally {
      setSavingGlow(false);
    }
  };

  const charmRemaining = Math.max(0, profile.nextCharmTarget - profile.charm);
  const charmPct = Math.min(
    100,
    Math.round((profile.charm / Math.max(1, profile.nextCharmTarget)) * 100)
  );
  const expPct = Math.min(
    100,
    Math.round((profile.exp / Math.max(1, profile.expMax)) * 100)
  );

  const profileMoments = socialState.moments.filter(
    (m) => m.authorProfileId === profile.profileId
  );
  const receivedLogs = socialState.giftLogs.filter(
    (g) => g.recipientProfileId === profile.profileId && (isOwnProfile || !g.isPrivate)
  );
  const sentLogs = socialState.giftLogs.filter(
    (g) => g.senderProfileId === profile.profileId && (isOwnProfile || !g.isPrivate)
  );
  const visibleGiftHistory = socialState.giftLogs.filter(
    (g) =>
      (g.recipientProfileId === profile.profileId ||
        g.senderProfileId === profile.profileId) &&
      (isOwnProfile || !g.isPrivate)
  );

  const handlePublishMoment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!momentText.trim()) return;
    setPosting(true);
    try {
      const res = await publishMomentPost(
        memberToken,
        momentText.trim(),
        momentTag
      );
      onStateUpdate(res.state);
      setMomentText('');
    } finally {
      setPosting(false);
    }
  };

  const handleBffBid = async () => {
    setBffFeedback(null);
    try {
      const res = await placeBffBid(memberToken, profile.name, bffLabel);
      onStateUpdate(res.state);
      setBffFeedback(res.message);
    } catch (err) {
      setBffFeedback(
        err instanceof Error ? err.message : 'Auction bid failed.'
      );
    }
  };

  const momentPreviewTiles = (
    profileMoments.length > 0 ? profileMoments : socialState.moments
  ).slice(0, 4);

  return (
    <section className="w-full max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5 pb-24 overflow-x-hidden box-border">
      <AvatarEditorModal
        open={avatarEditorOpen}
        onClose={() => setAvatarEditorOpen(false)}
        profile={socialState.activeProfile}
        socialState={socialState}
        memberToken={memberToken}
        onStateUpdate={onStateUpdate}
      />

      <EditProfileModal
        open={editProfileOpen}
        onClose={() => setEditProfileOpen(false)}
        profile={socialState.activeProfile}
        ownMember={ownMember}
        socialState={socialState}
        memberToken={memberToken}
        onOpenAvatarEditor={() => setAvatarEditorOpen(true)}
        onStateUpdate={onStateUpdate}
      />

      {/* Compact Player Directory Switcher Strip */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-2.5 flex flex-wrap items-center gap-1.5 sm:gap-2 shadow-xs">
        <span className="text-[11px] font-bold text-slate-500 px-1.5 shrink-0">
          Players:
        </span>
        {socialState.profiles.map((p) => {
          const active = p.profileId === profile.profileId;
          const isMe = p.profileId === socialState.activeProfile.profileId;
          return (
            <button
              key={p.profileId}
              type="button"
              onClick={() => onSelectProfile(p)}
              className={`px-2.5 sm:px-3 py-1 text-xs font-extrabold rounded-full cursor-pointer transition-all max-w-full truncate ${
                active
                  ? 'bg-[#36B5FF] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {isMe ? `${p.name} (Me)` : p.name}
            </button>
          );
        })}
      </div>

      {isOwnProfile ? (
        /* ================= OWN PROFILE ("Me" Page matching WePlay Reference) ================= */
        <div className="space-y-4">
          {/* Top Pastel Pink/Peach Banner + 4 Shortcut Actions */}
          <div className="bg-white rounded-3xl overflow-hidden shadow-sm border border-slate-200/80">
            <div
              className="relative p-5 sm:p-6 pb-5"
              style={{
                background:
                  'linear-gradient(135deg, #FFE2EB 0%, #FFEBF0 52%, #FFF5F7 100%)',
              }}
            >
              {profile.coverUrl && (
                <img
                  src={profile.coverUrl}
                  alt="Cover"
                  className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
                />
              )}
              <div className="relative flex items-center justify-between gap-2.5 sm:gap-4 min-w-0">
                <div className="flex items-center gap-2.5 sm:gap-4 min-w-0 flex-1">
                  {/* Squircle Profile Photo with Instant Camera Edit Button */}
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setAvatarEditorOpen(true)}
                      title="Edit & Adjust Profile Photo"
                      className={`w-16 h-16 sm:w-22 sm:h-22 rounded-2xl overflow-hidden bg-gradient-to-br from-pink-400 to-rose-500 flex items-center justify-center text-white text-lg sm:text-2xl font-extrabold cursor-pointer transition-transform hover:scale-[1.02] ${getFrameRingClass(
                        profile.equippedFrame
                      )}`}
                    >
                      {profile.avatarUrl && !avatarError ? (
                        <img
                          src={profile.avatarUrl}
                          alt={profile.name}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                          onError={() => setAvatarError(true)}
                        />
                      ) : (
                        profile.name.slice(0, 2).toUpperCase()
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAvatarEditorOpen(true)}
                      aria-label="Change profile photo"
                      className="absolute -bottom-1.5 -right-1.5 w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white text-[#172337] border border-slate-200 shadow-md flex items-center justify-center hover:bg-sky-50 hover:text-[#0284C7] cursor-pointer transition-colors"
                    >
                      <Camera className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    </button>
                  </div>

                  {/* Name + Lv + EXP Progress Bar */}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
                      <h1
                        className={`font-display text-base sm:text-2xl font-extrabold tracking-tight truncate max-w-full ${
                          profile.nameGlowStyle === 'royal' || !profile.nameGlowStyle
                            ? 'text-[#172337]'
                            : getNameGlowClass(profile.nameGlowStyle)
                        }`}
                      >
                        {profile.name}
                      </h1>
                      <span className="px-2 py-0.5 rounded-full bg-white/90 border border-pink-200 text-[10px] font-extrabold text-rose-600 shadow-2xs shrink-0">
                        {profile.badge}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[11px] font-semibold text-slate-600 min-w-0">
                      <span className="px-2 py-0.5 rounded-full bg-[#36B5FF] text-white font-mono font-extrabold text-[10px] shrink-0">
                        Lv.{profile.level}
                      </span>
                      <div className="flex-1 min-w-[56px] max-w-[144px] h-2 rounded-full bg-white/80 border border-pink-200/80 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#36B5FF] to-[#2874F0]"
                          style={{width: `${expPct}%`}}
                        />
                      </div>
                      <span className="font-mono text-[10px] text-slate-500 tabular-nums shrink-0">
                        {profile.exp}/{profile.expMax}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pt-0.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => void handleCopyId()}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/85 hover:bg-white text-[10px] sm:text-[11px] font-mono font-bold text-slate-600 border border-pink-200/70 cursor-pointer max-w-full"
                      >
                        <span className="truncate">ID: {displayUserId}</span>
                        <Copy className="w-3 h-3 text-[#36B5FF] shrink-0" />
                        {copiedId && (
                          <span className="text-[#0284C7] font-sans font-extrabold shrink-0">
                            Copied!
                          </span>
                        )}
                      </button>
                      <span className="text-[11px] text-slate-500 truncate max-w-full">
                        {profile.location} · {profile.gender}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right Edit Profile Trigger (>) */}
                <button
                  type="button"
                  onClick={() => setEditProfileOpen(true)}
                  aria-label="Edit Profile"
                  className="shrink-0 inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-2xl bg-white/90 hover:bg-white text-xs font-extrabold text-[#172337] shadow-xs border border-pink-200/70 cursor-pointer transition-all"
                >
                  <Pencil className="w-3.5 h-3.5 text-[#36B5FF]" />
                  <span className="hidden sm:inline">Edit</span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>
              </div>

              {profile.signature && (
                <p className="relative mt-3 text-xs text-slate-600 bg-white/75 rounded-xl px-3 py-2 border border-pink-100 break-words">
                  {profile.signature}
                </p>
              )}

              {/* Quick Name Glow Bar */}
              <div className="relative mt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-extrabold text-slate-500 inline-flex items-center gap-1 mr-1">
                  <Sparkles className="w-3 h-3 text-amber-500" />
                  <span>Glow:</span>
                </span>
                {NAME_GLOW_PRESETS.map((preset) => {
                  const active = preset.id === (profile.nameGlowStyle || 'royal');
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={savingGlow}
                      onClick={() => void handleChangeGlow(preset.id)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition-all ${
                        active
                          ? 'bg-[#172337] text-white shadow-2xs'
                          : 'bg-white/80 text-slate-700 hover:bg-white border border-pink-200/70'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full bg-gradient-to-r ${preset.swatch}`}
                      />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4 WePlay Shortcut Buttons Strip: VIP / Shop / PLAY Show / Love Home */}
            <div className="grid grid-cols-4 gap-1 sm:gap-2 px-2 sm:px-6 py-3.5 sm:py-4 bg-white border-t border-slate-100">
              <button
                type="button"
                onClick={() => onNavigate?.('status')}
                className="flex flex-col items-center gap-1.5 py-2 px-0.5 rounded-2xl hover:bg-slate-50 cursor-pointer transition-colors group min-w-0"
              >
                <span className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                  <Crown className="w-5 h-5" />
                  <span className="absolute -top-1.5 -right-2 px-1 py-[1px] rounded-full bg-rose-500 text-white text-[8px] font-extrabold shadow-2xs ring-1 ring-white">
                    VIP
                  </span>
                </span>
                <span className="text-[10px] sm:text-[11px] font-bold text-[#172337] truncate max-w-full">
                  VIP Pass
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate?.('shop')}
                className="flex flex-col items-center gap-1.5 py-2 px-0.5 rounded-2xl hover:bg-slate-50 cursor-pointer transition-colors group min-w-0"
              >
                <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-pink-400 to-rose-500 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                  <ShoppingBag className="w-5 h-5" />
                </span>
                <span className="text-[10px] sm:text-[11px] font-bold text-[#172337] truncate max-w-full">
                  Shop
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate?.('studio3d')}
                className="flex flex-col items-center gap-1.5 py-2 px-0.5 rounded-2xl hover:bg-slate-50 cursor-pointer transition-colors group min-w-0"
              >
                <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-sky-400 to-blue-600 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                  <Sparkles className="w-5 h-5" />
                </span>
                <span className="text-[10px] sm:text-[11px] font-bold text-[#172337] truncate max-w-full">
                  PLAY Show
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectListTab('my_nest')}
                className="flex flex-col items-center gap-1.5 py-2 px-0.5 rounded-2xl hover:bg-slate-50 cursor-pointer transition-colors group min-w-0"
              >
                <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-rose-400 to-red-500 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                  <Heart className="w-5 h-5 fill-white" />
                </span>
                <span className="text-[10px] sm:text-[11px] font-bold text-[#172337] truncate max-w-full">
                  Love Home
                </span>
              </button>
            </div>
          </div>

          {/* Crisp WePlay "Me" Navigation Rows Card */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden divide-y divide-slate-100">
            {[
              {
                icon: <Star className="w-4 h-4 text-amber-500" />,
                label: 'Moments',
                badgeText: `${profile.momentsCount} Posts`,
                onClick: () => handleSelectListTab('moments'),
              },
              {
                icon: <Award className="w-4 h-4 text-[#36B5FF]" />,
                label: 'Stats & Charm',
                badgeText: `${profile.charm.toLocaleString()} Charm`,
                onClick: () => handleSelectListTab('stats'),
              },
              {
                icon: <Gift className="w-4 h-4 text-rose-500" />,
                label: 'Gift Wall & Badges',
                badgeText: `${profile.giftsCount} / 117 Lit`,
                onClick: () => handleSelectListTab('gift_wall'),
              },
              {
                icon: <UserPlus className="w-4 h-4 text-orange-500" />,
                label: 'Invite Friends',
                badgeText: 'Earn',
                badgeHighlight: true,
                onClick: () => onOpenInvite?.(),
              },
              {
                icon: <Shield className="w-4 h-4 text-indigo-500" />,
                label: 'BFF, Guard & Family',
                badgeText: profile.familyName,
                onClick: () => handleSelectListTab('bff_guard'),
              },
              {
                icon: <Headphones className="w-4 h-4 text-emerald-600" />,
                label: 'Customer Service',
                badgeText: 'Help & Rules',
                onClick: () => onOpenInfo?.('contact'),
              },
              {
                icon: <Camera className="w-4 h-4 text-pink-500" />,
                label: 'Profile Photo & Edit Settings',
                badgeText: 'Customize',
                onClick: () => setEditProfileOpen(true),
              },
            ].map((row) => (
              <button
                key={row.label}
                type="button"
                onClick={row.onClick}
                className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/90 transition-colors cursor-pointer text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center shrink-0">
                    {row.icon}
                  </span>
                  <span className="text-xs sm:text-sm font-bold text-[#172337] truncate">
                    {row.label}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-xs font-bold ${
                      row.badgeHighlight
                        ? 'text-orange-500'
                        : 'text-slate-400 font-mono'
                    }`}
                  >
                    {row.badgeText}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-300" />
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : (
        /* ================= INSPECTED PLAYER VIEW (Cover Banner + Curved Sheet matching Reference #6) ================= */
        <div className="bg-white rounded-3xl overflow-hidden shadow-sm border border-slate-200/80">
          {/* Full-bleed Top Cover Image */}
          <div className="relative h-44 sm:h-56 bg-gradient-to-br from-slate-800 via-slate-700 to-slate-900 overflow-hidden">
            {profile.coverUrl ? (
              <img
                src={profile.coverUrl}
                alt={`${profile.name} cover`}
                className="w-full h-full object-cover"
              />
            ) : (
              <div
                className="w-full h-full"
                style={{
                  background:
                    'radial-gradient(circle at 30% 25%, rgba(56,189,248,0.35), transparent 55%), linear-gradient(135deg, #1E293B 0%, #334155 55%, #0F172A 100%)',
                }}
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/25 pointer-events-none" />
            <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
              <button
                type="button"
                onClick={() => onSelectProfile(socialState.activeProfile)}
                className="px-3 py-1 rounded-full bg-black/45 backdrop-blur-xs text-white text-xs font-bold hover:bg-black/65 cursor-pointer"
              >
                ← Back to Me
              </button>
              <span className="px-3 py-1 rounded-full bg-black/45 backdrop-blur-xs text-emerald-300 text-[11px] font-bold">
                {profile.onlineStatus || 'Online'}
              </span>
            </div>
          </div>

          {/* Overlapping Curved White Profile Sheet */}
          <div className="relative -mt-6 rounded-t-3xl bg-white px-4 sm:px-6 pt-5 pb-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`-mt-11 w-18 h-18 sm:w-20 sm:h-20 rounded-2xl overflow-hidden bg-gradient-to-br from-[#2874F0] to-[#0F172A] flex items-center justify-center text-white text-xl font-extrabold shrink-0 ${getFrameRingClass(
                    profile.equippedFrame
                  )}`}
                >
                  {profile.avatarUrl && !avatarError ? (
                    <img
                      src={profile.avatarUrl}
                      alt={profile.name}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarError(true)}
                    />
                  ) : (
                    profile.name.slice(0, 2).toUpperCase()
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h1
                      className={`font-display text-lg sm:text-xl font-extrabold truncate ${
                        profile.nameGlowStyle === 'royal' || !profile.nameGlowStyle
                          ? 'text-[#172337]'
                          : getNameGlowClass(profile.nameGlowStyle)
                      }`}
                    >
                      {profile.name}
                    </h1>
                    <span className="px-1.5 py-0.5 rounded-md bg-sky-100 text-[#0284C7] text-[10px] font-extrabold">
                      ✓
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 break-words">
                    {profile.signature}
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-semibold text-slate-400 shrink-0">
                {profile.location}
              </span>
            </div>

            {/* Level, Charm & Rank Chips + Country & ID */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-md bg-[#36B5FF] text-white text-[11px] font-extrabold font-mono">
                  {profile.gender === 'Female' ? '♀' : '♂'} Lv.{profile.level}
                </span>
                <span className="px-2.5 py-0.5 rounded-md bg-gradient-to-r from-amber-400 to-orange-400 text-white text-[11px] font-extrabold font-mono">
                  ★ {profile.charm.toLocaleString()}
                </span>
                <span className="px-2.5 py-0.5 rounded-md bg-gradient-to-r from-blue-500 to-indigo-600 text-white text-[11px] font-extrabold">
                  {profile.badge}
                </span>
                <span className="text-xs font-semibold text-slate-600 ml-auto">
                  {profile.location}
                </span>
              </div>

              <button
                type="button"
                onClick={() => void handleCopyId()}
                className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-500 hover:text-[#0284C7] cursor-pointer"
              >
                <span>ID:{profile.numericId}</span>
                <Copy className="w-3.5 h-3.5" />
                {copiedId && (
                  <span className="text-[#0284C7] font-sans font-bold">
                    Copied
                  </span>
                )}
              </button>

              {/* VIP / Honor Pills */}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span className="px-3 py-1 rounded-full bg-gradient-to-r from-violet-500 via-purple-500 to-sky-400 text-white text-[11px] font-extrabold shadow-2xs">
                  VIP Superior
                </span>
                <span className="px-3 py-1 rounded-full bg-gradient-to-r from-amber-400 to-yellow-500 text-amber-950 text-[11px] font-extrabold shadow-2xs">
                  {profile.equippedFrame || 'Honor Frame'}
                </span>
                <span className="px-3 py-1 rounded-full bg-gradient-to-r from-slate-700 to-slate-900 text-amber-300 text-[11px] font-extrabold shadow-2xs">
                  {profile.familyName}
                </span>
              </div>
            </div>

            {/* Moments Preview Strip */}
            <div className="pt-2 border-t border-slate-100 space-y-2.5">
              <button
                type="button"
                onClick={() => handleSelectListTab('moments')}
                className="w-full flex items-center justify-between text-left cursor-pointer"
              >
                <span className="text-sm font-extrabold text-[#172337]">
                  Moments{' '}
                  <span className="font-mono text-slate-400 text-xs ml-1">
                    {profile.momentsCount}
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {momentPreviewTiles.length > 0 ? (
                  momentPreviewTiles.map((m, i) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleSelectListTab('moments')}
                      className={`aspect-square rounded-xl p-2 text-left flex flex-col justify-between overflow-hidden cursor-pointer ${
                        [
                          'bg-gradient-to-br from-sky-500 to-indigo-700 text-white',
                          'bg-gradient-to-br from-slate-800 to-slate-950 text-sky-200',
                          'bg-gradient-to-br from-amber-500 to-rose-600 text-white',
                          'bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white',
                        ][i % 4]
                      }`}
                    >
                      <span className="text-[9px] font-extrabold uppercase opacity-80 truncate">
                        {m.tag}
                      </span>
                      <span className="text-[10px] font-semibold line-clamp-3 leading-tight">
                        {m.content}
                      </span>
                    </button>
                  ))
                ) : (
                  <div className="col-span-2 sm:col-span-4 py-4 text-center text-xs text-slate-400 bg-slate-50 rounded-xl">
                    No moments shared yet
                  </div>
                )}
              </div>
            </div>

            {/* Gift Wall Preview Strip */}
            <div className="pt-2 border-t border-slate-100 space-y-2.5">
              <button
                type="button"
                onClick={() => handleSelectListTab('gift_wall')}
                className="w-full flex items-center justify-between text-left cursor-pointer"
              >
                <span className="text-sm font-extrabold text-[#172337]">
                  Gift Wall
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400">
                  <span>Lit {profile.giftsCount} gifts</span>
                  <ChevronRight className="w-4 h-4" />
                </span>
              </button>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {GIFT_CATALOG.slice(0, 5).map((g, idx) => (
                  <button
                    key={g.key}
                    type="button"
                    onClick={() => onOpenGift(profile)}
                    className="p-2 rounded-xl bg-slate-50 hover:bg-sky-50 border border-slate-100 text-center space-y-1 cursor-pointer transition-colors min-w-0"
                  >
                    <div className="text-lg leading-none">
                      {['✈️', '💐', '💎', '🏎️', '👑'][idx % 5]}
                    </div>
                    <div className="text-[10px] font-bold text-slate-700 truncate">
                      {g.name}
                    </div>
                    <div className="text-[9px] font-mono text-slate-400">
                      x{idx === 0 ? 2 : 1}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Full-Width Sky-Blue Bottom Action Bar */}
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => onOpenChat(profile)}
                className="w-full py-3 rounded-full bg-[#36B5FF] hover:bg-[#1EA3F4] text-white text-xs sm:text-sm font-extrabold shadow-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Message / Add</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenGift(profile)}
                className="w-full py-3 rounded-full bg-gradient-to-r from-[#FF7A18] to-[#FB641B] text-white text-xs sm:text-sm font-extrabold shadow-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity hover:opacity-95"
              >
                <Gift className="w-4 h-4" />
                <span>Send Gift</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detailed Progress, Sub-Tabs & Sections Anchor */}
      <div
        ref={detailAnchorRef}
        className="bg-white border border-slate-200/80 rounded-3xl overflow-hidden shadow-xs"
      >
        {/* Charm, Energy, Stars, Gifts, Moments KPI Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 border-b border-slate-100">
          <div className="p-3.5 sm:p-4">
            <div className="text-[11px] font-semibold text-slate-500">
              Charm Score
            </div>
            <div className="font-mono text-lg font-extrabold text-[#2874F0] mt-0.5 tabular-nums">
              {profile.charm.toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              +{charmRemaining.toLocaleString()} to next
            </div>
          </div>
          <div className="p-3.5 sm:p-4">
            <div className="text-[11px] font-semibold text-slate-500">
              Energy Points
            </div>
            {isRedactedOther ? (
              <div className="inline-flex items-center gap-1 font-mono text-sm font-bold text-slate-500 mt-1">
                <Lock className="w-3.5 h-3.5 text-[#36B5FF]" />
                <span>Private</span>
              </div>
            ) : (
              <div className="font-mono text-lg font-extrabold text-emerald-600 mt-0.5 tabular-nums">
                {(profile.energy ?? 100).toLocaleString()}
              </div>
            )}
          </div>
          <div className="p-3.5 sm:p-4">
            <div className="text-[11px] font-semibold text-slate-500">
              Gift Wall
            </div>
            <div className="font-mono text-lg font-extrabold text-[#172337] mt-0.5 tabular-nums">
              {profile.giftsCount} / 117
            </div>
          </div>
          <div className="p-3.5 sm:p-4">
            <div className="text-[11px] font-semibold text-slate-500">
              Stars Collected
            </div>
            <div className="font-mono text-lg font-extrabold text-[#FB641B] mt-0.5 tabular-nums">
              {profile.starsCount} / 255
            </div>
          </div>
          <div className="p-3.5 sm:p-4 col-span-2 sm:col-span-1">
            <div className="text-[11px] font-semibold text-slate-500">
              Moments &amp; Relations
            </div>
            <div className="font-mono text-lg font-extrabold text-[#172337] mt-0.5 tabular-nums">
              {profile.momentsCount} Posts
            </div>
          </div>
        </div>

        {/* Profile Sub-Tabs */}
        <div className="px-3 sm:px-4 py-2.5 bg-slate-50/80 flex flex-wrap items-center gap-1.5">
          {(
            [
              {id: 'moments', label: `Moments (${profile.momentsCount})`},
              {id: 'my_nest', label: 'My Nest'},
              {id: 'gift_wall', label: 'Gift Wall'},
              {id: 'gift_badge', label: 'Gift Badge'},
              {
                id: 'gift_record',
                label: `Gift History (${visibleGiftHistory.length})`,
              },
              {id: 'bff_guard', label: 'BFF & Guard'},
              {id: 'family', label: 'Family'},
              {id: 'stats', label: 'Stats & Charm'},
            ] as Array<{id: ProfileTab; label: string}>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-extrabold rounded-full cursor-pointer transition-all ${
                tab === t.id
                  ? 'bg-[#36B5FF] text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content Area */}
      {tab === 'moments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handlePublishMoment}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl shadow-xs p-5 space-y-3 h-fit"
          >
            <h2 className="text-sm font-bold text-slate-900">
              Share a Moment Post
            </h2>
            <select
              value={momentTag}
              onChange={(e) => setMomentTag(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 text-xs font-medium border border-slate-300 rounded-xl bg-white"
            >
              <option value="PK Friendship Forever">
                PK Friendship Forever
              </option>
              <option value="Study / GK Notes">Study / GK Notes</option>
              <option value="Festive Post">Festive Post</option>
              <option value="Gift Exchange Partner">
                Gift Exchange Partner
              </option>
            </select>
            <textarea
              rows={3}
              required
              maxLength={280}
              value={momentText}
              onChange={(e) => setMomentText(e.target.value)}
              placeholder="Write a Moment update, GK note, or squad invite..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
            />
            <button
              type="submit"
              disabled={posting}
              className="btn-3d-orange w-full py-2.5 text-xs font-extrabold uppercase text-white rounded-xl disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {posting ? 'Publishing...' : 'Publish Moment'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {(profileMoments.length > 0
              ? profileMoments
              : socialState.moments
            ).map((m) => (
              <div
                key={m.id}
                className="bg-white border border-slate-200 rounded-2xl shadow-xs p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-bold text-slate-900 break-words">
                    {m.authorName} ·{' '}
                    <span className="text-[#2874F0]">{m.tag}</span>
                  </span>
                  <span className="font-mono tabular-nums">
                    {new Date(m.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <p className="text-sm text-slate-800 leading-relaxed break-words">
                  {m.content}
                </p>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      void likeMomentPost(memberToken, m.id).then((res) =>
                        onStateUpdate(res.state)
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl hover:bg-rose-100 cursor-pointer"
                  >
                    <Heart className="w-3.5 h-3.5" />
                    Like ({m.likes})
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'my_nest' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          {/* Dreamy Sky-Blue Couple Room Backdrop matching My Nest screenshot */}
          <div className="relative bg-gradient-to-b from-[#1E40AF] via-[#2B76D2] to-[#74B9F5] text-white p-6 sm:p-8 flex flex-col items-center text-center gap-4">
            <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#FFE500]">
              My Nest · Couple Sanctuary
            </div>
            <div className="flex items-center justify-center gap-4">
              <div className="w-16 h-16 rounded-2xl overflow-hidden bg-white text-[#2874F0] font-bold flex items-center justify-center border-2 border-[#FFE500] shadow-md text-lg">
                {profile.avatarUrl && !avatarError ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.name}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarError(true)}
                  />
                ) : (
                  profile.name.slice(0, 2).toUpperCase()
                )}
              </div>
              <div className="flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl bg-black/25 border border-white/20 text-[#FFE500] font-extrabold text-xs">
                <Crown className="w-4 h-4" />
                <span>Partner Bond</span>
              </div>
              <div className="w-16 h-16 rounded-2xl bg-white text-[#FB641B] font-extrabold flex items-center justify-center border-2 border-[#FFE500] shadow-md text-lg">
                H❤️
              </div>
            </div>
            <div className="text-sm sm:text-base font-extrabold text-white tracking-tight">
              {profile.name} &amp; Soulmate Sanctuary
            </div>
          </div>

          <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Rings I've worn + Recent gifts */}
            <div className="lg:col-span-8 space-y-5">
              <div className="space-y-3">
                <h2 className="text-sm font-bold text-slate-900">
                  Rings I&apos;ve worn
                </h2>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                  {[
                    {name: 'Crown Ring', color: 'bg-sky-50 border-sky-200 text-sky-900'},
                    {name: 'Flower Ring', color: 'bg-amber-50 border-amber-200 text-amber-900'},
                    {name: 'Platinum Ring', color: 'bg-rose-50 border-rose-200 text-rose-900'},
                    {name: 'Half Ring', color: 'bg-emerald-50 border-emerald-200 text-emerald-900'},
                    {name: 'Paradise Ring', color: 'bg-indigo-50 border-indigo-200 text-indigo-900'},
                  ].map((ring) => (
                    <div
                      key={ring.name}
                      className={`p-3 rounded-xl border text-center text-xs font-semibold ${ring.color}`}
                    >
                      <div className="text-xl mb-1">💍</div>
                      <div className="truncate">{ring.name}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <h2 className="text-sm font-bold text-slate-900">
                  Recent gifts
                </h2>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {(receivedLogs.length > 0
                    ? receivedLogs.slice(0, 4)
                    : [
                        {id: 'nr1', senderName: 'Linda', giftName: 'Crown Ring', quantity: 1, createdAt: new Date().toISOString()},
                        {id: 'nr2', senderName: 'Heart❤️', giftName: 'Diamond', quantity: 5, createdAt: new Date().toISOString()},
                        {id: 'nr3', senderName: '✧D e v✧', giftName: 'Roses', quantity: 12, createdAt: new Date().toISOString()},
                      ]
                  ).map((entry) => (
                    <div
                      key={entry.id}
                      className="p-3 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-bold text-slate-900">
                          {entry.senderName}
                        </span>
                        <span className="text-slate-500 ml-2 font-mono">
                          {new Date(entry.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <span className="font-semibold text-[#FB641B]">
                        {entry.quantity}x {entry.giftName}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Gift Rocket Celebration Launcher */}
            <div className="lg:col-span-4 bg-gradient-to-b from-purple-50 to-pink-50 border border-purple-200 rounded-2xl p-5 text-center space-y-3">
              <div
                className={`text-5xl transition-transform duration-500 ${
                  rocketLaunched ? '-translate-y-4 scale-110' : ''
                }`}
              >
                🚀
              </div>
              <h3 className="text-sm font-bold text-slate-900">
                Couple Gift Rocket
              </h3>
              <p className="text-xs text-slate-600">
                Launch a Couple Room Rocket celebration or send a ring gift to{' '}
                {profile.name}.
              </p>
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setRocketLaunched(true);
                    setTimeout(() => setRocketLaunched(false), 1200);
                  }}
                  className="btn-3d-blue w-full py-2 text-xs font-extrabold rounded-xl cursor-pointer"
                >
                  {rocketLaunched ? 'Rocket Launched!' : 'Launch Gift Rocket'}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenGift(profile)}
                  className="btn-3d-orange w-full py-2 text-xs font-extrabold rounded-xl cursor-pointer"
                >
                  Send Couple Gift
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'gift_wall' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Gift Wall (<span className="tabular-nums">{profile.giftsCount}</span> / 117 Gifts ·{' '}
                <span className="tabular-nums">{profile.starsCount}</span> / 255 Stars)
              </h2>
              <p className="text-xs text-slate-500">
                Send unlit gifts to light up the wall; top sender appears in the
                corner slot.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowGiftRules((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2874F0] hover:underline cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              {showGiftRules ? 'Hide Rules' : 'About Gift Rules'}
            </button>
          </div>

          {showGiftRules && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 p-3.5 bg-[#F1F3F6] border border-slate-200 rounded-xl">
              {ABOUT_GIFT_RULES.map((r) => (
                <div key={r.title} className="text-xs break-words">
                  <strong className="text-[#2874F0]">{r.title}: </strong>
                  <span className="text-slate-700">{r.body}</span>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            {GIFT_CATALOG.map((g, idx) => {
              const matchingLogs = socialState.giftLogs.filter(
                (l) =>
                  l.recipientProfileId === profile.profileId &&
                  l.giftKey === g.key &&
                  !l.isPrivate
              );
              const lit = matchingLogs.length > 0 || idx < 12;
              const topSender =
                matchingLogs[0]?.senderName ||
                (idx < 12 ? profile.guardLeaders[0]?.name || 'Heart❤️' : null);

              return (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => onOpenGift(profile)}
                  className={`p-3 text-left rounded-xl border transition-all flex flex-col justify-between gap-2 cursor-pointer hover:shadow-xs ${
                    lit
                      ? 'bg-amber-50/70 border-amber-300'
                      : 'bg-[#F8FAFC] border-slate-200 opacity-85 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] gap-1">
                    <span
                      className={`font-semibold ${
                        lit ? 'text-amber-800' : 'text-slate-500'
                      }`}
                    >
                      {lit ? 'Lit' : 'Unlit'}
                    </span>
                    {topSender && (
                      <span className="font-mono text-slate-600 truncate max-w-[85px]">
                        {topSender}
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-bold text-slate-900 break-words">
                    {g.name}
                  </div>
                  <div className="font-mono tabular-nums text-[11px] font-semibold text-[#FB641B]">
                    {g.goldCost} Gold
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'gift_badge' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            Gift Badge Collection
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {GIFT_BADGES.map((b) => (
              <div
                key={b.name}
                className={`p-4 rounded-xl border ${
                  b.unlocked
                    ? 'bg-blue-50/60 border-[#2874F0]'
                    : 'bg-[#F8FAFC] border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 break-words">
                    {b.name}
                  </span>
                  <Award
                    className={`w-4 h-4 shrink-0 ${
                      b.unlocked ? 'text-[#2874F0]' : 'text-slate-400'
                    }`}
                  />
                </div>
                <p className="text-xs text-slate-600 mt-1 break-words">{b.requirement}</p>
                <div className="text-[11px] font-semibold mt-2 text-slate-700">
                  {b.unlocked ? 'Illuminated & Wearable' : 'Locked · Collect Set'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'gift_record' && (() => {
        const filteredGiftRows =
          giftFilter === 'received'
            ? receivedLogs
            : giftFilter === 'sent'
              ? sentLogs
              : visibleGiftHistory;
        const totalCharmReceived = receivedLogs.reduce(
          (sum, g) => sum + (g.charmGained || 0),
          0
        );
        const totalGoldGifted = sentLogs.reduce(
          (sum, g) => sum + (g.totalGold || 0),
          0
        );
        const totalCoinsReturned = sentLogs.reduce(
          (sum, g) => sum + (g.comboCoinsReturned || 0),
          0
        );
        const totalGoldReturned = sentLogs.reduce(
          (sum, g) => sum + (g.comboGoldReturned || 0),
          0
        );
        const totalBonusGoldDrops = visibleGiftHistory.reduce(
          (sum, g) => sum + (g.bonusGold || 0),
          0
        );

        return (
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-4 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <Gift className="w-5 h-5 text-[#FB641B]" />
                  <span>Gift History, Received Info &amp; Coins Return</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 break-words">
                  {isOwnProfile
                    ? 'Includes public gifts, private gifts (visible only to you), and combo Coins Return rebates.'
                    : `Viewing public gifts for ${profile.name} (private gifts stay hidden to others).`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    {id: 'all', label: `All Activity (${visibleGiftHistory.length})`},
                    {id: 'received', label: `Gifts Received (${receivedLogs.length})`},
                    {id: 'sent', label: `Sent & Coins Return (${sentLogs.length})`},
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setGiftFilter(f.id)}
                    className={`px-3 py-1.5 text-xs font-extrabold rounded-xl cursor-pointer whitespace-nowrap ${
                      giftFilter === f.id
                        ? 'btn-3d-blue'
                        : 'btn-3d-white text-[#172337]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 4 Gift & Return KPI Summary Bar (Unified Divided Strip) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border border-slate-200 rounded-xl bg-[#F8FAFC] overflow-hidden">
              <div className="p-3.5 sm:p-4">
                <div className="text-[11px] font-semibold text-slate-600">
                  Gifts Received
                </div>
                <div className="font-mono text-lg font-extrabold text-[#2874F0] mt-0.5 tabular-nums">
                  {receivedLogs.length}
                </div>
                <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                  +{totalCharmReceived.toLocaleString()} Charm
                </div>
              </div>

              <div className="p-3.5 sm:p-4">
                <div className="text-[11px] font-semibold text-slate-600">
                  Gifts Sent
                </div>
                <div className="font-mono text-lg font-extrabold text-[#FB641B] mt-0.5 tabular-nums">
                  {sentLogs.length}
                </div>
                <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                  {totalGoldGifted.toLocaleString()} Gold Gifted
                </div>
              </div>

              <div className="p-3.5 sm:p-4">
                <div className="text-[11px] font-semibold text-slate-600">
                  Combo Coins Returned
                </div>
                <div className="font-mono text-lg font-extrabold text-emerald-700 mt-0.5 tabular-nums">
                  +{totalCoinsReturned.toLocaleString()} Coins
                </div>
                <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                  +{totalGoldReturned.toLocaleString()} Gold Returned
                </div>
              </div>

              <div className="p-3.5 sm:p-4">
                <div className="text-[11px] font-semibold text-slate-600">
                  Bonus Gold Drops
                </div>
                <div className="font-mono text-lg font-extrabold text-indigo-700 mt-0.5 tabular-nums">
                  +{totalBonusGoldDrops.toLocaleString()} Gold
                </div>
                <div className="text-[11px] text-slate-500">
                  10x / 99x Combo Rewards
                </div>
              </div>
            </div>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
              {filteredGiftRows.length === 0 ? (
                <p className="p-6 text-sm text-slate-500 text-center">
                  No gift records in this category yet. Send a 10x or 99x gift combo to trigger instant Combo Coins Return!
                </p>
              ) : (
                filteredGiftRows.map((log) => {
                  const isReceived = log.recipientProfileId === profile.profileId;
                  const recipientLabel =
                    log.recipientName ||
                    socialState.profiles.find((p) => p.profileId === log.recipientProfileId)
                      ?.name ||
                    log.recipientProfileId;
                  const coinsReturned = log.comboCoinsReturned || 0;
                  const goldReturned = log.comboGoldReturned || 0;

                  return (
                    <div
                      key={log.id}
                      className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-xs hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 break-words">
                          <span
                            className={`text-[10px] font-extrabold uppercase tracking-wider ${
                              isReceived
                                ? 'text-emerald-700'
                                : 'text-[#2874F0]'
                            }`}
                          >
                            {isReceived ? 'Received' : 'Sent'}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <strong className="text-slate-900">{log.senderName}</strong>
                          <span className="text-slate-400">→</span>
                          <strong className="text-slate-900">{recipientLabel}</strong>
                          <span className="text-slate-400">·</span>
                          <strong className="text-[#FB641B]">
                            {log.quantity}x {log.giftName}
                          </strong>
                          {log.isPrivate && (
                            <span className="inline-flex items-center gap-1 text-slate-600 text-[10px] font-bold">
                              <Lock className="w-3 h-3" />
                              Private Gift
                            </span>
                          )}
                        </div>

                        {log.customMessage && (
                          <div className="text-slate-600 italic break-words">
                            &ldquo;{log.customMessage}&rdquo;
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
                          <span className="text-slate-600">
                            {log.totalGold.toLocaleString()} Gold Value
                          </span>
                          <span className="text-[#2874F0] font-semibold">
                            +{log.charmGained.toLocaleString()} Charm
                          </span>
                          <span className="text-amber-700 font-semibold">
                            +{log.starsGained}★
                          </span>
                          {log.bonusGold > 0 && (
                            <span className="text-amber-800 font-bold">
                              · +{log.bonusGold} Bonus Gold
                            </span>
                          )}
                          {(coinsReturned > 0 || goldReturned > 0) && (
                            <span className="text-emerald-700 font-extrabold">
                              · Combo Return:{' '}
                              {coinsReturned > 0 ? `+${coinsReturned} Orange Coins` : ''}
                              {coinsReturned > 0 && goldReturned > 0 ? ' & ' : ''}
                              {goldReturned > 0 ? `+${goldReturned} Gold` : ''}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
                        {new Date(log.createdAt).toLocaleString()}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })()}

      {tab === 'bff_guard' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              BFF System &amp; Voice Room Auction
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Become BFF using two methods: bid in the Voice Room Auction (4,000
              Gold gift) OR reach 1,000 Guard with a friend and send a token.
            </p>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-700">
                Current Relations &amp; Slots:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {profile.relations.map((rel) => (
                  <span
                    key={rel}
                    className="px-2.5 py-1 text-xs font-semibold bg-[#F1F3F6] border border-slate-200 rounded-lg text-slate-800"
                  >
                    {rel}
                  </span>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 space-y-2.5">
              <label className="block text-xs font-semibold text-slate-700">
                Select BFF Slot Title (4,000 Gold Auction Bid):
              </label>
              <select
                value={bffLabel}
                onChange={(e) => setBffLabel(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
              >
                <option value="Besties">Besties</option>
                <option value="Bro and sis">Bro and sis</option>
                <option value="Bro">Bro</option>
                <option value="Confidant">Confidant</option>
                <option value="Apprentice">Apprentice</option>
                <option value="Sibling">Sibling</option>
              </select>
              <button
                type="button"
                onClick={() => void handleBffBid()}
                className="btn-3d-orange w-full py-2.5 text-xs font-extrabold uppercase rounded-xl cursor-pointer"
              >
                Place 4,000 Gold BFF Auction Bid
              </button>
              {bffFeedback && (
                <p className="text-xs font-medium text-[#2874F0] break-words">
                  {bffFeedback}
                </p>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#2874F0]" />
                <h2 className="text-base font-bold text-slate-900">
                  Guard Ranking Preview
                </h2>
              </div>
              <span className="text-xs text-slate-500">
                1,000+ Guard unlocks BFF
              </span>
            </div>
            <div className="divide-y divide-slate-200">
              {profile.guardLeaders.map((g, i) => (
                <div
                  key={g.name}
                  className="py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-semibold text-slate-900 break-words">
                    <span className="font-mono text-slate-400 mr-2">
                      #{i + 1}
                    </span>
                    {g.name}
                  </span>
                  <span className="font-mono tabular-nums font-bold text-[#2874F0] shrink-0">
                    {g.points.toLocaleString()} Guard
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'family' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <div className="text-xs font-semibold text-[#2874F0]">
                Family Guild · ID {profile.familyId}
              </div>
              <h2 className="text-xl font-bold text-slate-900 mt-0.5 break-words">
                {profile.familyName}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums">
              <span>
                Activeness: <strong>100,000</strong>
              </span>
              <span>
                Members: <strong>51 / 70+</strong>
              </span>
              <span>
                Fund: <strong>{(profile.familyFund / 1000).toFixed(1)}k</strong>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="p-3.5 bg-[#F8FAFC] border border-slate-200 rounded-xl">
              <div className="text-slate-500">Leader</div>
              <div className="font-bold text-slate-900 text-sm mt-0.5">OK</div>
            </div>
            <div className="p-3.5 bg-[#F8FAFC] border border-slate-200 rounded-xl">
              <div className="text-slate-500">Deputy</div>
              <div className="font-bold text-slate-900 text-sm mt-0.5">
                Honey
              </div>
            </div>
            <div className="p-3.5 bg-[#F8FAFC] border border-slate-200 rounded-xl">
              <div className="text-slate-500">Admins</div>
              <div className="font-bold text-slate-900 text-sm mt-0.5">
                spamzz-, Maxx !!
              </div>
            </div>
          </div>

          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 space-y-1">
            <div className="font-bold flex items-center gap-1.5">
              <Users className="w-4 h-4" />
              Family Notice &amp; Rules
            </div>
            <p className="break-words">
              Invitations are not allowed in the family; do not hit the steal
              without asking the deputy.
            </p>
          </div>
        </div>
      )}

      {tab === 'stats' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              Active &amp; Charm Progress
            </h2>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-semibold">
                <span>Active Level Lv.{profile.level}</span>
                <span className="font-mono tabular-nums">
                  {profile.exp} / {profile.expMax} EXP
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#2874F0]"
                  style={{width: `${expPct}%`}}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-semibold">
                <span>Charm Progress</span>
                <span className="font-mono tabular-nums">
                  {profile.charm.toLocaleString()} /{' '}
                  {profile.nextCharmTarget.toLocaleString()}
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#FB641B]"
                  style={{width: `${charmPct}%`}}
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FF9F00]" />
              <h2 className="text-base font-bold text-slate-900">
                Charm Levels &amp; Visual Tiers (Star · Diamond · Crown)
              </h2>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {CHARM_LEVEL_LADDER.map((tier) => {
                const reached = profile.charm >= tier.threshold;
                return (
                  <div
                    key={tier.label}
                    className={`p-3 rounded-xl border text-xs ${
                      reached
                        ? 'bg-blue-50 border-[#2874F0]'
                        : 'bg-[#F8FAFC] border-slate-200 text-slate-500'
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span className="font-mono tabular-nums">{tier.label}</span>
                      {tier.icon.includes('Crown') ? (
                        <Crown className="w-3.5 h-3.5 text-[#FF9F00]" />
                      ) : (
                        <Star className="w-3.5 h-3.5 text-[#2874F0]" />
                      )}
                    </div>
                    <div className="text-[11px] mt-1 break-words">{tier.icon}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
