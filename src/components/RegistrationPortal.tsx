import {
  AlertCircle,
  Check,
  CloudCheck,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {
  checkAvailability,
  clearPendingRegistrationSync,
  registerMember,
  savePendingRegistrationSync,
} from '../services/memberService.ts';
import {soundService} from '../services/soundService.ts';
import {
  AvailabilityStatus,
  MemberRecord,
  MemberTier,
  NameGlowStyle,
  PendingRegistrationSync,
} from '../types.ts';
import {
  generateMemorableUserIds,
  generateMemorableUsernames,
  validateCustomUserId,
  validateUsername,
} from '../utils/idValidation.ts';
import {DigitalIdCard} from './DigitalIdCard.tsx';
import {QuestKartLogo} from './QuestKartLogo.tsx';

interface RegistrationPortalProps {
  initialInviteRef?: string;
  initialPendingSync?: PendingRegistrationSync | null;
  compactPopup?: boolean;
  platformName?: string;
  onRegistered: (token: string, member: MemberRecord) => void;
  onGoLogin: () => void;
}

const TIER_OPTIONS: Array<{value: MemberTier; label: string; hint: string}> = [
  {value: 'standard', label: 'Player Standard', hint: 'Core arcade & community access'},
  {value: 'creator', label: 'Streamer / Creator', hint: 'Verified creator badge & showcase'},
  {value: 'vip', label: 'VIP World Pass', hint: 'Priority tournaments & squad lobbies'},
  {value: 'staff', label: 'Guild Coordinator', hint: 'Internal team & event host access'},
];

const SECURITY_QUESTIONS = [
  'What is your favorite childhood video game?',
  'What is the name of your first school or hometown?',
  'What is your lucky nickname or pet name?',
  'Who is your all-time favorite gaming character?',
];

export function RegistrationPortal({
  initialInviteRef = '',
  initialPendingSync = null,
  compactPopup = false,
  platformName = 'RAINAKSH WORLD',
  onRegistered,
  onGoLogin,
}: RegistrationPortalProps) {
  const [fullName, setFullName] = useState(initialPendingSync?.fullName || '');
  const [email, setEmail] = useState(initialPendingSync?.email || '');
  const [phone, setPhone] = useState(initialPendingSync?.phone || '');
  const [tier, setTier] = useState<MemberTier>(initialPendingSync?.tier || 'standard');
  const [bio, setBio] = useState(initialPendingSync?.bio || '');
  const [previewGlow, setPreviewGlow] = useState<NameGlowStyle>('royal');
  const [inviteRef, setInviteRef] = useState(initialPendingSync?.inviteRef || initialInviteRef);

  const [customUserId, setCustomUserId] = useState(initialPendingSync?.customUserId || '');
  const [username, setUsername] = useState(initialPendingSync?.username || '');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [securityQuestion, setSecurityQuestion] = useState(
    initialPendingSync?.securityQuestion || SECURITY_QUESTIONS[0]
  );
  const [securityAnswer, setSecurityAnswer] = useState('');

  useEffect(() => {
    if (initialInviteRef) {
      setInviteRef(initialInviteRef);
    }
  }, [initialInviteRef]);

  useEffect(() => {
    if (initialPendingSync) {
      setFullName(initialPendingSync.fullName);
      setEmail(initialPendingSync.email);
      setPhone(initialPendingSync.phone);
      setTier(initialPendingSync.tier);
      setBio(initialPendingSync.bio);
      setCustomUserId(initialPendingSync.customUserId);
      setUsername(initialPendingSync.username);
      if (initialPendingSync.inviteRef) setInviteRef(initialPendingSync.inviteRef);
      if (initialPendingSync.securityQuestion) {
        setSecurityQuestion(initialPendingSync.securityQuestion);
      }
    }
  }, [initialPendingSync]);

  const [idAvailability, setIdAvailability] = useState<AvailabilityStatus>('idle');
  const [usernameAvailability, setUsernameAvailability] =
    useState<AvailabilityStatus>('idle');

  const [idSuggestions, setIdSuggestions] = useState<string[]>(() =>
    generateMemorableUserIds()
  );
  const [usernameSuggestions, setUsernameSuggestions] = useState<string[]>(() =>
    generateMemorableUsernames()
  );

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<{
    token: string;
    member: MemberRecord;
    recoveryCode: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const idValidation = useMemo(
    () => validateCustomUserId(customUserId),
    [customUserId]
  );
  const usernameValidation = useMemo(
    () => validateUsername(username),
    [username]
  );

  useEffect(() => {
    if (!customUserId.trim()) {
      setIdAvailability('idle');
      return;
    }
    if (!idValidation.valid) {
      setIdAvailability('invalid');
      return;
    }
    setIdAvailability('checking');
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await checkAvailability({customUserId});
        if (!cancelled) setIdAvailability(res.customUserIdStatus);
      } catch {
        if (!cancelled) setIdAvailability('idle');
      }
    }, 260);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [customUserId, idValidation.valid]);

  useEffect(() => {
    if (!username.trim()) {
      setUsernameAvailability('idle');
      return;
    }
    if (!usernameValidation.valid) {
      setUsernameAvailability('invalid');
      return;
    }
    setUsernameAvailability('checking');
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await checkAvailability({username});
        if (!cancelled) setUsernameAvailability(res.usernameStatus);
      } catch {
        if (!cancelled) setUsernameAvailability('idle');
      }
    }, 260);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username, usernameValidation.valid]);

  const refreshSuggestions = () => {
    setIdSuggestions(generateMemorableUserIds(fullName));
    setUsernameSuggestions(generateMemorableUsernames(fullName));
  };

  const handleAutoFillIds = () => {
    const freshIds = generateMemorableUserIds(fullName);
    const freshUsernames = generateMemorableUsernames(fullName);
    setIdSuggestions(freshIds);
    setUsernameSuggestions(freshUsernames);
    if (freshIds[0]) setCustomUserId(freshIds[0]);
    if (freshUsernames[0]) setUsername(freshUsernames[0]);
    soundService.playSuccess();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!idValidation.valid) {
      soundService.playError();
      setSubmitError(
        idValidation.error || 'Please choose a valid symbol-free User ID.'
      );
      return;
    }
    if (!usernameValidation.valid) {
      soundService.playError();
      setSubmitError(
        usernameValidation.error || 'Please choose a valid symbol-free Username.'
      );
      return;
    }
    if (idAvailability === 'taken' || idAvailability === 'banned') {
      soundService.playError();
      setSubmitError(
        idAvailability === 'banned'
          ? 'This User ID is banned. Choose another memorable ID.'
          : 'This User ID is already taken. Choose another.'
      );
      return;
    }
    if (usernameAvailability === 'taken') {
      soundService.playError();
      setSubmitError('This Username is already reserved. Choose another.');
      return;
    }
    if (password.length < 8) {
      soundService.playError();
      setSubmitError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      soundService.playError();
      setSubmitError('Password and Confirm Password do not match.');
      return;
    }
    if (securityAnswer.trim().length < 2) {
      soundService.playError();
      setSubmitError(
        'Please enter your recovery security answer (at least 2 characters).'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await registerMember({
        customUserId: idValidation.normalized,
        username: username.trim(),
        fullName,
        email,
        phone,
        password,
        securityQuestion,
        securityAnswer,
        tier,
        bio,
        inviteRef: inviteRef.trim() || undefined,
      });
      clearPendingRegistrationSync();
      soundService.playSuccess();
      setCreatedResult(res);
    } catch (err) {
      soundService.playError();
      const errMsg = err instanceof Error ? err.message : 'Registration failed.';
      // Persist non-secret registration draft in localStorage if server sync was interrupted
      savePendingRegistrationSync({
        pendingId: `pending_${Date.now().toString(36)}`,
        customUserId: idValidation.normalized,
        username: username.trim(),
        fullName,
        email,
        phone,
        tier,
        bio,
        inviteRef: inviteRef.trim() || undefined,
        securityQuestion,
        failedAt: new Date().toISOString(),
        errorMsg: errMsg,
      });
      setSubmitError(errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  if (createdResult) {
    const {member, recoveryCode, token} = createdResult;
    return (
      <section className={compactPopup ? 'p-3 sm:p-6' : 'max-w-3xl mx-auto px-3 sm:px-6 py-10'}>
        <div className="fk-card rounded-2xl overflow-hidden shadow-lg">
          <div className="fk-topbar px-5 sm:px-6 py-4 text-white flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <QuestKartLogo
                size="sm"
                compact
                branding={{platformName}}
              />
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-white mt-1">
                Welcome, {member.fullName}
              </h1>
              <div className="mt-1 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/20 border border-emerald-300/40 text-xs font-semibold text-emerald-100">
                <CloudCheck className="w-4 h-4 text-[#FFE500] shrink-0" />
                <span>Auto-Synced Across All Devices · Profile &amp; Cloud Vault Live</span>
              </div>
            </div>
            <div className="w-10 h-10 rounded-full bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <Check className="w-6 h-6 text-[#FFE500]" />
            </div>
          </div>
          <div className="p-5 sm:p-8 space-y-6 bg-white">

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 bg-[#F1F3F6] border border-slate-200 rounded-xl">
              <div className="text-xs text-slate-500">Your Unique User ID</div>
              <div className="font-mono text-2xl font-bold tracking-wider text-[#172337] mt-1">
                {member.customUserId}
              </div>
            </div>
            <div className="p-4 bg-[#F1F3F6] border border-slate-200 rounded-xl">
              <div className="text-xs text-slate-500">Your Unique Username</div>
              <div className="font-mono text-xl font-semibold text-[#172337] mt-1">
                {member.username}
              </div>
            </div>
          </div>

          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                <KeyRound className="w-4 h-4" />
                <span>Save Your One-Time Recovery Backup Code</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(recoveryCode);
                  soundService.playSuccess();
                  setCopiedCode(true);
                }}
                className="btn-3d-white inline-flex items-center gap-1 px-3 py-1 text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedCode ? 'Copied' : 'Copy Code'}
              </button>
            </div>
            <div className="font-mono text-lg font-bold tracking-widest text-[#172337]">
              {recoveryCode}
            </div>
            <p className="text-xs text-amber-800">
              You can sign in anytime using your Username, User ID, Mobile
              Number, or Email + Password. Keep this backup code or your
              security answer safe to recover your User ID and reset your
              password.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onGoLogin}
              className="btn-3d-white px-5 py-2.5 text-sm font-bold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
            >
              Test Multi-ID Login
            </button>
            <button
              type="button"
              onClick={() => onRegistered(token, member)}
              className="btn-3d-orange px-6 py-2.5 text-sm font-extrabold uppercase tracking-wide rounded-xl cursor-pointer whitespace-nowrap shrink-0"
            >
              Enter Gaming Hub
            </button>
          </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      className={
        compactPopup
          ? 'p-3 sm:p-5 bg-[#F1F3F6]'
          : 'max-w-7xl mx-auto px-3 sm:px-6 py-6 lg:py-8'
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Clean Sectioned Registration Container */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 fk-card rounded-2xl overflow-hidden"
        >
          <div className="fk-topbar px-4 sm:px-6 py-3.5 text-white flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1 min-w-0">
              <QuestKartLogo
                size="sm"
                branding={{platformName}}
                showSubtitle
              />
              <p className="text-[11px] sm:text-xs text-blue-100 truncate">
                Create Your Member Pass · Auto-synced across phone &amp; desktop
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleAutoFillIds}
                className="btn-3d-yellow px-3 py-1.5 text-xs font-extrabold rounded-xl whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Auto-Fill IDs</span>
              </button>
              <button
                type="button"
                onClick={onGoLogin}
                className="btn-3d-white px-3 py-1.5 text-xs font-extrabold rounded-xl whitespace-nowrap cursor-pointer"
              >
                Login
              </button>
            </div>
          </div>

          {/* Step Guide */}
          <div className="px-4 sm:px-6 py-2.5 bg-[#F8FAFC] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-600">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-[#2874F0]">1. Unique ID &amp; Username</span>
              <span aria-hidden="true">·</span>
              <span>2. Account &amp; Password</span>
              <span aria-hidden="true">·</span>
              <span>3. Recovery Security</span>
            </div>
            <button
              type="button"
              onClick={refreshSuggestions}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#2874F0] hover:underline whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Suggest New IDs</span>
            </button>
          </div>

          <div className="p-4 sm:p-6 space-y-5 bg-white">
            {/* Step 1: Side-by-Side Unique User ID & Username */}
            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200/80 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2 min-w-0">
                  <label
                    htmlFor="custom-user-id"
                    className="block text-xs sm:text-sm font-bold text-[#172337]"
                  >
                    Unique User ID (No Symbols)
                  </label>
                  <input
                    id="custom-user-id"
                    type="text"
                    required
                    value={customUserId}
                    maxLength={16}
                    autoComplete="off"
                    placeholder="e.g. NOVA777"
                    onChange={(e) => setCustomUserId(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 font-mono text-sm sm:text-base uppercase tracking-wider text-[#172337] bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2874F0] focus:border-[#2874F0]"
                  />
                  <AvailabilityNote
                    raw={customUserId}
                    validationError={idValidation.error}
                    status={idAvailability}
                    kind="User ID"
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    {idSuggestions.slice(0, 3).map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setCustomUserId(item)}
                        className={`px-2.5 py-1 font-mono text-[11px] font-bold rounded-lg whitespace-nowrap cursor-pointer ${
                          customUserId.toUpperCase() === item
                            ? 'btn-3d-blue'
                            : 'btn-3d-white text-[#172337]'
                        }`}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 min-w-0">
                  <label
                    htmlFor="unique-username"
                    className="block text-xs sm:text-sm font-bold text-[#172337]"
                  >
                    Unique Username (No Symbols)
                  </label>
                  <input
                    id="unique-username"
                    type="text"
                    required
                    value={username}
                    maxLength={20}
                    autoComplete="username"
                    placeholder="e.g. novaplayer26"
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 font-mono text-sm sm:text-base text-[#172337] bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2874F0] focus:border-[#2874F0]"
                  />
                  <AvailabilityNote
                    raw={username}
                    validationError={usernameValidation.error}
                    status={usernameAvailability}
                    kind="Username"
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    {usernameSuggestions.slice(0, 3).map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setUsername(item)}
                        className={`px-2.5 py-1 font-mono text-[11px] font-bold rounded-lg whitespace-nowrap cursor-pointer ${
                          username.toLowerCase() === item
                            ? 'btn-3d-blue'
                            : 'btn-3d-white text-[#172337]'
                        }`}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Step 2: Personal Contact & Password */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="full-name"
                  className="block text-xs sm:text-sm font-bold text-[#172337]"
                >
                  Full Name
                </label>
                <input
                  id="full-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm text-[#172337] border border-slate-300 rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="email-addr"
                  className="block text-xs sm:text-sm font-bold text-[#172337]"
                >
                  Email Address
                </label>
                <input
                  id="email-addr"
                  type="email"
                  required
                  maxLength={120}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="player@domain.com"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm text-[#172337] border border-slate-300 rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="phone-number"
                  className="block text-xs sm:text-sm font-bold text-[#172337]"
                >
                  Mobile Number
                </label>
                <input
                  id="phone-number"
                  type="tel"
                  required
                  maxLength={20}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full min-h-[44px] px-3.5 py-2 font-mono text-sm text-[#172337] border border-slate-300 rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="member-tier"
                  className="block text-xs sm:text-sm font-bold text-[#172337]"
                >
                  Membership Pass Tier
                </label>
                <select
                  id="member-tier"
                  value={tier}
                  onChange={(e) => setTier(e.target.value as MemberTier)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm text-[#172337] border border-slate-300 rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
                >
                  {TIER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="reg-password"
                  className="block text-xs sm:text-sm font-bold text-[#172337]"
                >
                  Password (Min 8 Characters)
                </label>
                <div className="relative">
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create strong password"
                    className="w-full min-h-[44px] pl-3.5 pr-10 py-2 text-sm text-[#172337] border border-slate-300 rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-[#172337] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="reg-confirm-password"
                  className="block text-xs sm:text-sm font-bold text-[#172337]"
                >
                  Confirm Password
                </label>
                <input
                  id="reg-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm text-[#172337] border border-slate-300 rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
                />
              </div>
            </div>

            {/* Step 3: Recovery & Optional Bonus Details */}
            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="security-question"
                  className="block text-xs sm:text-sm font-bold text-[#172337]"
                >
                  Recovery Security Question
                </label>
                <select
                  id="security-question"
                  value={securityQuestion}
                  onChange={(e) => setSecurityQuestion(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm text-[#172337] border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
                >
                  {SECURITY_QUESTIONS.map((q) => (
                    <option key={q} value={q}>
                      {q}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="security-answer"
                  className="block text-xs sm:text-sm font-bold text-[#172337]"
                >
                  Recovery Secret Answer
                </label>
                <input
                  id="security-answer"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={securityAnswer}
                  onChange={(e) => setSecurityAnswer(e.target.value)}
                  placeholder="Used if you ever forget your ID"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm text-[#172337] border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="member-bio"
                  className="block text-xs font-bold text-slate-700"
                >
                  Bio / Note (Optional)
                </label>
                <input
                  id="member-bio"
                  type="text"
                  maxLength={280}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Your greeting or favorite game..."
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm text-[#172337] border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="invite-ref"
                  className="block text-xs font-bold text-slate-700"
                >
                  Friend Invite ID (Optional +Bonus)
                </label>
                <input
                  id="invite-ref"
                  type="text"
                  maxLength={32}
                  value={inviteRef}
                  onChange={(e) => setInviteRef(e.target.value)}
                  placeholder="e.g. NOVA777 (+150 Gold)"
                  className="w-full min-h-[42px] px-3.5 py-2 font-mono text-sm text-[#172337] border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
                />
              </div>
            </div>

            {submitError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-xl"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span className="break-words">{submitError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-3d-orange w-full min-h-[50px] px-6 py-3 text-sm font-extrabold uppercase tracking-wide text-white rounded-xl disabled:opacity-50 cursor-pointer"
            >
              {submitting
                ? 'Creating Member Account...'
                : 'Complete Registration & Claim Unique ID'}
            </button>
          </div>
        </form>

        {/* Right: Sticky Live 3D Digital ID Card Preview + Account Benefits */}
        <aside className="lg:col-span-4 lg:sticky lg:top-4 space-y-4 min-w-0">
          <DigitalIdCard
            displayName={fullName.trim() || 'New Challenger'}
            customUserId={idValidation.normalized || 'PLAYER2026'}
            username={username.trim() || 'yourhandle'}
            tier={tier}
            level={1}
            avatarUrl=""
            signature={bio.trim() || 'Permanent cloud-synced account · +100 Starter Energy'}
            nameGlowStyle={previewGlow}
            onChangeGlowStyle={setPreviewGlow}
            isOwnCard
            email={email.trim() || undefined}
            phone={phone.trim() || undefined}
            memberStatus="pending"
            mode="preview"
          />

          <div className="fk-card rounded-2xl p-4 sm:p-5 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#2874F0]">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Account Highlights</span>
            </div>
            <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
              <li className="flex items-start gap-2">
                <Check className="w-3.5 h-3.5 text-[#388E3C] shrink-0 mt-0.5" />
                <span>Log in anytime with User ID, Username, Mobile, or Email.</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-3.5 h-3.5 text-[#388E3C] shrink-0 mt-0.5" />
                <span>Personal email &amp; phone stay strictly private from players.</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-3.5 h-3.5 text-[#388E3C] shrink-0 mt-0.5" />
                <span>Instant auto-sync across phone, tablet, and desktop.</span>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </section>
  );
}

function AvailabilityNote({
  raw,
  validationError,
  status,
  kind,
}: {
  raw: string;
  validationError: string | null;
  status: AvailabilityStatus;
  kind: string;
}) {
  if (!raw.trim()) {
    return (
      <p className="text-xs text-slate-500">
        English letters and digits only — zero symbols or spaces.
      </p>
    );
  }
  if (validationError) {
    return <p className="text-xs font-medium text-rose-700">{validationError}</p>;
  }
  if (status === 'checking') {
    return (
      <p className="text-xs text-slate-500">
        Checking {kind} availability...
      </p>
    );
  }
  if (status === 'available') {
    return (
      <p className="text-xs font-medium text-emerald-700">
        {kind} is symbol-free and available to claim.
      </p>
    );
  }
  if (status === 'taken') {
    return (
      <p className="text-xs font-medium text-rose-700">
        This {kind} is already registered. Pick another unique ID.
      </p>
    );
  }
  if (status === 'banned') {
    return (
      <p className="text-xs font-medium text-red-800">
        This {kind} is permanently banned by administration.
      </p>
    );
  }
  return null;
}
