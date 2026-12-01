import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import heroStudioSyncImg from '../assets/images/hero_studio_sync_1796090865183.jpg';
import {loginMember} from '../services/memberService.ts';
import {soundService} from '../services/soundService.ts';
import {MemberRecord} from '../types.ts';
import {QuestKartLogo} from './QuestKartLogo.tsx';

interface LoginPortalProps {
  prefillIdentifier?: string;
  compactPopup?: boolean;
  platformName?: string;
  onSuccess: (token: string, member: MemberRecord) => void;
  onGoRegister: () => void;
  onGoRecover: () => void;
}

export function LoginPortal({
  prefillIdentifier = '',
  compactPopup = false,
  platformName = 'RAINAKSH WORLD',
  onSuccess,
  onGoRegister,
  onGoRecover,
}: LoginPortalProps) {
  const [identifier, setIdentifier] = useState(prefillIdentifier);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState(false);

  useEffect(() => {
    if (prefillIdentifier) {
      setIdentifier(prefillIdentifier);
    }
  }, [prefillIdentifier]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await loginMember(identifier, password);
      soundService.playSuccess();
      onSuccess(res.token, res.member);
    } catch (err) {
      soundService.playError();
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      className={
        compactPopup
          ? 'p-3 sm:p-5 bg-[#F1F3F6]'
          : 'max-w-4xl mx-auto px-3 sm:px-6 py-8 lg:py-12'
      }
    >
      <div className="fk-card rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 shadow-lg">
        {/* Left Brand Showcase Column */}
        <div className="md:col-span-5 relative fk-plus-banner text-white p-5 sm:p-7 flex flex-col justify-between gap-6 min-w-0 overflow-hidden">
          {!bannerError && (
            <img
              src={heroStudioSyncImg}
              alt={`${platformName} login showcase`}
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
            <h1 className="font-display text-[clamp(1.3rem,3vw,1.7rem)] font-extrabold tracking-tight leading-snug break-words text-white pt-1">
              Welcome Back!
            </h1>
            <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed break-words">
              Sign in from any device to restore your exact profile, level, wallet coins, and gift history automatically.
            </p>
          </div>

          <div className="relative z-10 space-y-2.5 pt-4 border-t border-white/15 min-w-0">
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#FFE500]">
              4 Ways You Can Log In
            </div>
            <div className="grid grid-cols-2 md:grid-cols-1 gap-2 text-xs text-blue-50">
              {[
                'Unique User ID (e.g. NOVA777)',
                'Username (symbol-free)',
                'Registered Mobile Number',
                'Registered Email Address',
              ].map((item) => (
                <div
                  key={item}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/15 min-w-0"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#FFE500] shrink-0" />
                  <span className="truncate">{item}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Clean Form Panel */}
        <form
          onSubmit={handleSubmit}
          className="md:col-span-7 p-5 sm:p-7 space-y-5 bg-white flex flex-col justify-between min-w-0"
        >
          <div className="space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#2874F0]">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Multi-Device Verified Access</span>
              </div>
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#172337] mt-1">
                Sign In to Your Account
              </h2>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login-identifier"
                className="block text-xs sm:text-sm font-bold text-[#172337]"
              >
                User ID, Username, Mobile, or Email
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#2874F0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-identifier"
                  type="text"
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Enter User ID, Username, Mobile, or Email"
                  className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 text-sm text-[#172337] bg-[#F8FAFC] border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2874F0] focus:border-[#2874F0] transition-colors"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="login-password"
                  className="block text-xs sm:text-sm font-bold text-[#172337]"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={onGoRecover}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#2874F0] hover:underline cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Forgot User ID or Password?</span>
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#2874F0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full min-h-[46px] pl-10 pr-11 py-2.5 text-sm text-[#172337] bg-[#F8FAFC] border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2874F0] focus:border-[#2874F0] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-[#172337] hover:bg-slate-100 cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 text-xs sm:text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-xl break-words"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-3d-blue w-full min-h-[48px] px-5 py-2.5 text-sm font-extrabold uppercase tracking-wide text-white rounded-xl inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <LogIn className="w-4 h-4 text-[#FFE500]" />
              <span>{loading ? 'Signing In...' : `Login to ${platformName}`}</span>
            </button>
          </div>

          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5 text-xs text-slate-600">
            <span className="font-medium">New to {platformName}?</span>
            <button
              type="button"
              onClick={onGoRegister}
              className="btn-3d-orange inline-flex items-center gap-1.5 px-4 py-2 font-extrabold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Create Free Account</span>
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
