import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Lock,
  Search,
  ShieldCheck,
} from 'lucide-react';
import React, {useState} from 'react';
import heroStudioSyncImg from '../assets/images/hero_studio_sync_1796090865183.jpg';
import {
  lookupRecoveryAccount,
  verifyAndRecoverAccount,
} from '../services/memberService.ts';
import {soundService} from '../services/soundService.ts';
import {RecoveryLookupResult, RecoveryVerifyResult} from '../types.ts';
import {QuestKartLogo} from './QuestKartLogo.tsx';
import {StatusIndicator} from './StatusIndicator.tsx';

interface RecoveryPortalProps {
  compactPopup?: boolean;
  platformName?: string;
  onGoLogin: (prefillIdentifier?: string) => void;
  onGoRegister: () => void;
}

export function RecoveryPortal({
  compactPopup = false,
  platformName = 'RAINAKSH WORLD',
  onGoLogin,
  onGoRegister,
}: RecoveryPortalProps) {
  const [query, setQuery] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] =
    useState<RecoveryLookupResult | null>(null);

  const [method, setMethod] = useState<'security_answer' | 'recovery_code'>(
    'security_answer'
  );
  const [verificationInput, setVerificationInput] = useState('');
  const [resetPassword, setResetPassword] = useState(true);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [bannerError, setBannerError] = useState(false);

  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [recovered, setRecovered] = useState<RecoveryVerifyResult | null>(null);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    setVerifyError(null);
    setLookupLoading(true);
    try {
      const res = await lookupRecoveryAccount(query.trim());
      soundService.playSuccess();
      setLookupResult(res);
    } catch (err) {
      soundService.playError();
      setLookupError(
        err instanceof Error ? err.message : 'Could not find member account.'
      );
    } finally {
      setLookupLoading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyError(null);

    if (resetPassword) {
      if (newPassword.length < 8) {
        soundService.playError();
        setVerifyError('New password must be at least 8 characters long.');
        return;
      }
      if (newPassword !== confirmNewPassword) {
        soundService.playError();
        setVerifyError('New password and confirmation do not match.');
        return;
      }
    }

    setVerifyLoading(true);
    try {
      const res = await verifyAndRecoverAccount({
        query: query.trim(),
        method,
        verificationInput: verificationInput.trim(),
        newPassword: resetPassword ? newPassword : undefined,
      });
      soundService.playSuccess();
      setRecovered(res);
    } catch (err) {
      soundService.playError();
      setVerifyError(
        err instanceof Error ? err.message : 'Verification failed.'
      );
    } finally {
      setVerifyLoading(false);
    }
  };

  const resetAll = () => {
    setLookupResult(null);
    setRecovered(null);
    setVerificationInput('');
    setNewPassword('');
    setConfirmNewPassword('');
    setLookupError(null);
    setVerifyError(null);
  };

  if (recovered) {
    const {member, passwordUpdated} = recovered;
    return (
      <section className={compactPopup ? 'p-3 sm:p-5 bg-[#F1F3F6]' : 'max-w-3xl mx-auto px-3 sm:px-6 py-8 lg:py-10'}>
        <div className="fk-card rounded-2xl overflow-hidden shadow-lg">
          <div className="fk-topbar px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-white">
            <div className="flex flex-col gap-1.5 min-w-0">
              <QuestKartLogo size="sm" compact branding={{platformName}} />
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-[#FFE500] shrink-0" />
                <h1 className="font-display text-base sm:text-lg font-extrabold truncate">
                  Account Credentials Recovered
                </h1>
              </div>
              <p className="text-xs text-blue-100 truncate">
                Your User ID, Username, and profile details are verified below
              </p>
            </div>
            <button
              type="button"
              onClick={resetAll}
              className="btn-3d-white px-3.5 py-1.5 text-xs font-extrabold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
            >
              Recover Another
            </button>
          </div>

          <div className="p-5 sm:p-6 space-y-5 bg-white">
            {passwordUpdated && (
              <div className="p-3.5 text-xs sm:text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl font-semibold">
                Your password has been updated cleanly. Sign in below with your new password.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 bg-gradient-to-br from-[#172337] to-[#1E3A8A] text-white rounded-xl border border-slate-700">
                <div className="text-[11px] uppercase tracking-wider font-semibold text-blue-200">
                  Recovered User ID
                </div>
                <div className="font-mono text-2xl font-extrabold tracking-widest text-[#FFE500] mt-1 break-all">
                  {member.customUserId}
                </div>
              </div>
              <div className="p-4 bg-[#F8FAFC] border border-slate-200 rounded-xl">
                <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                  Recovered Username
                </div>
                <div className="font-mono text-xl font-extrabold text-[#172337] mt-1 break-all">
                  {member.username}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-slate-100 pt-5 text-sm">
              <div>
                <div className="text-xs text-slate-500">Full Name</div>
                <div className="font-bold text-slate-900 mt-0.5">
                  {member.fullName}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Account Status</div>
                <div className="mt-0.5">
                  <StatusIndicator status={member.status} />
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Registered Email</div>
                <div className="font-mono text-slate-800 mt-0.5 break-all">
                  {member.email}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Mobile Number</div>
                <div className="font-mono text-slate-800 mt-0.5 tabular-nums">
                  {member.phone}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Membership Pass Tier</div>
                <div className="font-bold uppercase text-slate-800 mt-0.5">
                  {member.tier}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">
                  Admin Remark / Note
                </div>
                <div className="text-slate-700 mt-0.5">
                  {member.statusReason || 'No remarks recorded.'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => onGoLogin(member.customUserId)}
                className="btn-3d-orange px-6 py-2.5 text-sm font-extrabold uppercase tracking-wide text-white rounded-xl cursor-pointer whitespace-nowrap"
              >
                Login with {member.customUserId}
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
          : 'max-w-4xl mx-auto px-3 sm:px-6 py-8 lg:py-10'
      }
    >
      <div className="fk-card rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 shadow-lg">
        {/* Left Navy + Visual Recovery Column */}
        <div className="md:col-span-5 relative fk-plus-banner text-white p-5 sm:p-7 flex flex-col justify-between gap-6 min-w-0 overflow-hidden">
          {!bannerError && (
            <img
              src={heroStudioSyncImg}
              alt="Account recovery showcase"
              referrerPolicy="no-referrer"
              onError={() => setBannerError(true)}
              className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-[#172337]/92 via-[#1E3A8A]/88 to-[#0B1730]/96 pointer-events-none" />

          <div className="relative z-10 space-y-3 min-w-0">
            <QuestKartLogo
              size="md"
              branding={{platformName}}
              showSubtitle
            />
            <div className="inline-flex items-center gap-2 text-xs font-extrabold tracking-wide text-[#FFE500] pt-1">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Instant Account Recovery</span>
            </div>
            <h1 className="font-display text-[clamp(1.25rem,2.8vw,1.65rem)] font-extrabold tracking-tight leading-snug break-words text-white">
              Forgot User ID or Password?
            </h1>
            <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed break-words">
              Look up your account using your registered Mobile Number, Email,
              Username, or User ID to reveal your complete pass and reset your
              password.
            </p>
          </div>

          <ul className="relative z-10 space-y-2.5 pt-4 border-t border-white/15 text-xs text-blue-50">
            <li className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#FFE500] shrink-0" />
              <span>Recovers Unique User ID &amp; Username</span>
            </li>
            <li className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#FFE500] shrink-0" />
              <span>Displays Email, Phone, Tier &amp; Approval Status</span>
            </li>
            <li className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#FFE500] shrink-0" />
              <span>Resets password via Security Answer or Backup Code</span>
            </li>
          </ul>
        </div>

        {/* Right Clean Form Flow */}
        <div className="md:col-span-7 p-5 sm:p-7 bg-white space-y-5 min-w-0">
          {!lookupResult ? (
            <form onSubmit={handleLookup} className="space-y-5">
              <div className="border-b border-slate-100 pb-3">
                <div className="text-xs font-bold uppercase tracking-wider text-[#2874F0]">
                  Step 1 of 2 · Locate Account
                </div>
                <h2 className="font-display text-lg font-extrabold text-[#172337] mt-0.5">
                  Find Your Registered Profile
                </h2>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="recover-query"
                  className="block text-xs sm:text-sm font-bold text-[#172337]"
                >
                  Registered Email, Mobile Number, Username, or User ID
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-[#2874F0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="recover-query"
                    type="text"
                    required
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="e.g. player@domain.com or 9876543210"
                    className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 text-sm text-[#172337] bg-[#F8FAFC] border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2874F0] focus:border-[#2874F0] transition-colors"
                  />
                </div>
              </div>

              {lookupError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3.5 text-xs sm:text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-xl"
                >
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{lookupError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={lookupLoading}
                className="btn-3d-orange w-full min-h-[48px] px-5 py-2.5 text-sm font-extrabold uppercase tracking-wide text-white rounded-xl disabled:opacity-50 cursor-pointer"
              >
                {lookupLoading ? 'Searching Registry...' : 'Locate Account'}
              </button>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                <button
                  type="button"
                  onClick={() => onGoLogin()}
                  className="font-bold text-[#2874F0] hover:underline cursor-pointer"
                >
                  Back to Login
                </button>
                <button
                  type="button"
                  onClick={onGoRegister}
                  className="font-bold text-[#2874F0] hover:underline cursor-pointer"
                >
                  New Registration
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleVerify} className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#2874F0]">
                    Step 2 of 2 · Account Matched
                  </div>
                  <div className="text-xs font-mono text-slate-600 mt-0.5">
                    {lookupResult.maskedEmail} · {lookupResult.maskedPhone}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={resetAll}
                  className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Change Account
                </button>
              </div>

              {/* Verification Method Toggle */}
              <div className="grid grid-cols-2 gap-1.5 p-1.5 bg-[#F1F3F6] rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setMethod('security_answer');
                    setVerificationInput('');
                    setVerifyError(null);
                  }}
                  className={`py-2 px-3 text-xs font-extrabold rounded-lg cursor-pointer ${
                    method === 'security_answer'
                      ? 'btn-3d-blue'
                      : 'btn-3d-white text-[#172337]'
                  }`}
                >
                  Security Question
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMethod('recovery_code');
                    setVerificationInput('');
                    setVerifyError(null);
                  }}
                  className={`py-2 px-3 text-xs font-extrabold rounded-lg cursor-pointer ${
                    method === 'recovery_code'
                      ? 'btn-3d-blue'
                      : 'btn-3d-white text-[#172337]'
                  }`}
                >
                  Backup Code
                </button>
              </div>

              {method === 'security_answer' ? (
                <div className="space-y-2">
                  <div className="flex items-start gap-2 p-3 bg-blue-50/70 border border-blue-200 rounded-xl text-xs text-slate-800">
                    <HelpCircle className="w-4 h-4 text-[#2874F0] shrink-0 mt-0.5" />
                    <span className="font-semibold">
                      {lookupResult.securityQuestion}
                    </span>
                  </div>
                  <label
                    htmlFor="recover-answer"
                    className="block text-xs sm:text-sm font-bold text-[#172337]"
                  >
                    Your Secret Answer
                  </label>
                  <input
                    id="recover-answer"
                    type="text"
                    required
                    value={verificationInput}
                    onChange={(e) => setVerificationInput(e.target.value)}
                    placeholder="Enter your secret answer"
                    className="w-full min-h-[44px] px-3.5 py-2.5 text-sm text-[#172337] bg-[#F8FAFC] border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label
                    htmlFor="recover-code"
                    className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#172337]"
                  >
                    <KeyRound className="w-4 h-4 text-[#2874F0]" />
                    <span>One-Time Recovery Backup Code</span>
                  </label>
                  <input
                    id="recover-code"
                    type="text"
                    required
                    value={verificationInput}
                    onChange={(e) => setVerificationInput(e.target.value)}
                    placeholder="e.g. RC8K4M2P9X"
                    className="w-full min-h-[44px] px-3.5 py-2.5 font-mono uppercase tracking-wider text-sm text-[#172337] bg-[#F8FAFC] border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
                  />
                </div>
              )}

              {/* Optional Password Reset Toggle */}
              <div className="pt-3 border-t border-slate-100 space-y-3">
                <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={resetPassword}
                    onChange={(e) => setResetPassword(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#2874F0] focus:ring-[#2874F0]"
                  />
                  <span>Also set a new password right now</span>
                </label>

                {resetPassword && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label
                        htmlFor="recover-new-pass"
                        className="block text-xs font-bold text-slate-700"
                      >
                        New Password (Min 8 chars)
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="recover-new-pass"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          maxLength={128}
                          autoComplete="new-password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="New password"
                          className="w-full min-h-[42px] pl-9 pr-9 py-2 text-sm text-[#172337] bg-[#F8FAFC] border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={
                            showPassword ? 'Hide password' : 'Show password'
                          }
                          className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="recover-confirm-pass"
                        className="block text-xs font-bold text-slate-700"
                      >
                        Confirm New Password
                      </label>
                      <input
                        id="recover-confirm-pass"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        maxLength={128}
                        autoComplete="new-password"
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full min-h-[42px] px-3.5 py-2 text-sm text-[#172337] bg-[#F8FAFC] border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {verifyError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3.5 text-xs sm:text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-xl"
                >
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{verifyError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={verifyLoading}
                className="btn-3d-orange w-full min-h-[48px] px-5 py-2.5 text-sm font-extrabold uppercase tracking-wide text-white rounded-xl disabled:opacity-50 cursor-pointer"
              >
                {verifyLoading
                  ? 'Verifying & Recovering...'
                  : 'Verify & Reveal User ID / Details'}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
