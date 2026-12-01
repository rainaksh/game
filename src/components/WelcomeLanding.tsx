import {
  ArrowRight,
  Box,
  Check,
  ChevronLeft,
  ChevronRight,
  Globe,
  Images,
  Info,
  KeyRound,
  Keyboard,
  LogIn,
  Menu,
  Music,
  Palette,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import cardStudioImg from '../assets/images/card_3d_studio_1795788443701.jpg';
import cardTypingImg from '../assets/images/card_typing_academy_1795788444238.jpg';
import heroStudioSyncImg from '../assets/images/hero_studio_sync_1796090865183.jpg';
import heroVipRewardsImg from '../assets/images/hero_vip_rewards_1796090864753.jpg';
import heroWorldHubImg from '../assets/images/hero_world_hub_1796090864507.jpg';
import {soundService, useSoundSettings} from '../services/soundService.ts';
import {PlatformConfigPayload} from '../types.ts';
import {OrbitalBadge} from './OrbitalButton.tsx';
import {InfoSectionTab} from './PlatformInfoModal.tsx';
import {QuestKartLogo} from './QuestKartLogo.tsx';

export type WelcomePopupType =
  | 'register'
  | 'login'
  | 'admin'
  | 'recover'
  | 'more'
  | 'wallpaper'
  | 'typing'
  | 'music'
  | null;

interface WelcomeLandingProps {
  platformConfig?: PlatformConfigPayload | null;
  onOpenPopup: (popup: Exclude<WelcomePopupType, null>) => void;
  onOpenInfo?: (tab: InfoSectionTab) => void;
}

const HERO_SLIDES = [
  {
    id: 'welcome_world',
    kicker: 'RAINAKSH WORLD · 3D Social Hub',
    title: 'Welcome to RAINAKSH WORLD — Play, Create & Sync Everywhere',
    description:
      'Claim a permanent, symbol-free User ID synced across phone and desktop. Join 1,000+ player rooms, decorate 4K 3D spaces, and earn daily login rewards.',
    image: heroWorldHubImg,
    shortLabel: '3D Social Hub',
    highlight: 'Free Starter · +100 Energy & 4-Way Multi-Device Login',
    badgeLabel: 'Featured Launch',
    primaryActionLabel: 'Join Free Now',
    primaryPopup: 'register' as const,
  },
  {
    id: 'vip_rewards',
    kicker: 'VIP Passes & Gift Cashback',
    title: 'Send Gifts, Unlock Exclusive Rings & Earn Instant Coins Return',
    description:
      'Share 5x to 99x gift combos with clear sender and receiver history, automatic Coins cashback to your wallet, and glowing Gold World passes.',
    image: heroVipRewardsImg,
    shortLabel: 'VIP Rewards',
    highlight: 'Instant Gift Alerts · Automatic Coins Cashback Ledger',
    badgeLabel: 'Rewards & Gifts',
    primaryActionLabel: 'Join & Claim Bonus',
    primaryPopup: 'register' as const,
  },
  {
    id: 'plan_3d_studio',
    kicker: '4K Studio & Cross-Device Sync',
    title: 'Interactive 3D Cozy Rooms, Real-Time Duo Emotes & Auto Sync',
    description:
      'Design your personal 3D space, invite friends for synced actions, and stream songs from the online community playlist right inside your room.',
    image: heroStudioSyncImg,
    shortLabel: 'Studio Sync',
    highlight: 'Same Profile & Dashboard Auto-Synced on Phone & PC',
    badgeLabel: '3D Studio Sync',
    primaryActionLabel: 'Member Login',
    primaryPopup: 'login' as const,
  },
  {
    id: 'cozy_space_preview',
    kicker: 'Personal 3D Nest & Couple Lounge',
    title: 'Customize Your 3D Nest With Collectibles, Badges & Live Wallpapers',
    description:
      'Build your cozy sanctuary with showcase themes, animated backgrounds, and glowing profile tiers that stay synced across every device.',
    image: cardStudioImg,
    shortLabel: '3D Cozy Nest',
    highlight: '12+ Live Themes · Instant Multi-Device Profile Card',
    badgeLabel: '3D Nest Showcase',
    primaryActionLabel: 'Join Free Now',
    primaryPopup: 'register' as const,
  },
  {
    id: 'plan_typing_academy',
    kicker: 'TypingClub Academy · Skill Window',
    title: 'Master Touch Typing Across 5 Guided Stages & Earn Gold Coins',
    description:
      'Practice directly in the interactive TypingClub Academy with real-time WPM speed tracking, 10-finger drills, and Falling Stars bonus games.',
    image: cardTypingImg,
    shortLabel: 'TypingClub Academy',
    highlight: 'Instant Play · Bonus Gold Coins on Every Drill',
    badgeLabel: 'Skill Academy',
    primaryActionLabel: 'Open TypingClub',
    primaryPopup: 'typing' as const,
  },
];

export function WelcomeLanding({
  platformConfig,
  onOpenPopup,
  onOpenInfo,
}: WelcomeLandingProps) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [sliderModalOpen, setSliderModalOpen] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const soundSettings = useSoundSettings();

  const platformName = platformConfig?.branding.platformName || 'RAINAKSH WORLD';

  useEffect(() => {
    if (sliderModalOpen) return;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [sliderModalOpen]);

  useEffect(() => {
    if (!sliderModalOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSliderModalOpen(false);
      } else if (e.key === 'ArrowRight') {
        setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
      } else if (e.key === 'ArrowLeft') {
        setSlideIdx((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [sliderModalOpen]);

  const currentSlide = useMemo(
    () => HERO_SLIDES[slideIdx % HERO_SLIDES.length],
    [slideIdx]
  );

  const openSliderAt = (index?: number) => {
    if (typeof index === 'number') {
      setSlideIdx(index % HERO_SLIDES.length);
    }
    setSliderModalOpen(true);
  };

  return (
    <div className="fk-home-font min-h-screen w-full max-w-full overflow-x-hidden flex flex-col bg-[#F1F3F6] text-[#212121]">
      {/* 1. FLIPKART TOP HEADER: 3D Live Logo + Essential Actions */}
      <header className="fk-topbar sticky top-0 z-30 text-white">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 min-h-[64px] py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-4">
          <button
            type="button"
            onClick={() => setSlideIdx(0)}
            className="text-left focus:outline-none shrink-0 cursor-pointer"
            aria-label={platformName}
          >
            <QuestKartLogo
              size="md"
              branding={platformConfig?.branding}
              showSubtitle
            />
          </button>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenPopup('login')}
              className="btn-3d-white inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 text-[#2874F0] shrink-0" />
              <span>Login</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenPopup('register')}
              className="btn-3d-yellow inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5 text-[#172337] shrink-0" />
              <span>Join Free</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenPopup('more')}
              className="btn-3d-orange inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-xl text-xs font-bold text-white whitespace-nowrap shrink-0 cursor-pointer"
              title="Open Menu"
            >
              <OrbitalBadge
                size="sm"
                platformName={platformName}
                accentFrom="#FFE500"
                accentTo="#F59E0B"
                icon={<Menu className="w-3.5 h-3.5 text-[#172337]" />}
              />
              <span>Menu</span>
            </button>

            <button
              type="button"
              data-sound="none"
              onClick={() => soundService.toggleEnabled()}
              aria-label={soundSettings.enabled ? 'Mute audio' : 'Enable audio'}
              title={soundSettings.enabled ? 'Mute UI Sounds' : 'Enable UI Sounds'}
              className="w-9 h-9 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white transition-colors shrink-0 cursor-pointer"
            >
              {soundSettings.enabled ? (
                <Volume2 className="w-4 h-4 text-[#FFE500]" />
              ) : (
                <VolumeX className="w-4 h-4 text-blue-100" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* 2. CLEAN FLIPKART WELCOME CARD (Essential Info, Action Buttons & Open Image Slider) */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-6 py-6 sm:py-10 flex flex-col justify-center">
        <section
          aria-label="Platform Welcome & Essential Options"
          className="fk-card rounded-2xl overflow-hidden bg-white"
        >
          <div className="fk-plus-banner px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-white">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <QuestKartLogo
                size="sm"
                compact
                branding={platformConfig?.branding}
              />
              <span className="text-xs sm:text-sm font-medium text-[#FFE500] truncate">
                · {currentSlide.kicker}
              </span>
            </div>
            <span className="text-xs font-medium text-blue-100 tabular-nums shrink-0">
              {currentSlide.shortLabel} · {slideIdx + 1} / {HERO_SLIDES.length}
            </span>
          </div>

          <div className="p-5 sm:p-8 lg:p-10 space-y-6 bg-white">
            <div className="space-y-3.5 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                <span className="text-[#2874F0] font-bold">{currentSlide.badgeLabel}</span>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="text-[#388E3C] font-bold">Auto-Synced Across All Devices</span>
              </div>

              <h1 className="font-display text-[clamp(1.5rem,3.4vw,2.35rem)] font-bold text-[#212121] tracking-tight leading-snug break-words [text-wrap:balance]">
                {currentSlide.title}
              </h1>

              <p className="text-sm sm:text-base text-[#52525B] leading-relaxed break-words">
                {currentSlide.description}
              </p>

              <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs sm:text-sm font-medium text-[#212121] flex items-start sm:items-center gap-2.5">
                <Check className="w-4 h-4 text-[#388E3C] shrink-0 mt-0.5 sm:mt-0" />
                <span className="break-words">{currentSlide.highlight}</span>
              </div>
            </div>

            {/* Essential Primary Buttons Only */}
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => onOpenPopup(currentSlide.primaryPopup)}
                className="btn-3d-orange inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer"
              >
                <span>{currentSlide.primaryActionLabel}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() =>
                  onOpenPopup(
                    currentSlide.primaryPopup === 'login' ? 'register' : 'login'
                  )
                }
                className="btn-3d-blue inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer"
              >
                {currentSlide.primaryPopup === 'login' ? (
                  <>
                    <UserPlus className="w-4 h-4 text-[#FFE500] shrink-0" />
                    <span>Join Free</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4 text-[#FFE500] shrink-0" />
                    <span>Member Login</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => openSliderAt(slideIdx)}
                className="btn-3d-white inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer"
              >
                <Images className="w-4 h-4 text-[#2874F0] shrink-0" />
                <span>Open Image Slider</span>
              </button>
            </div>

            {/* Clean Essential Information Options & Topic Switcher */}
            <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-bold text-[#2874F0]">
                <button
                  type="button"
                  onClick={() => onOpenInfo?.('about')}
                  className="inline-flex items-center gap-1.5 hover:underline cursor-pointer whitespace-nowrap"
                >
                  <Info className="w-3.5 h-3.5 shrink-0" />
                  <span>About Platform</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenInfo?.('faq')}
                  className="hover:underline cursor-pointer whitespace-nowrap"
                >
                  Help &amp; FAQ
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPopup('recover')}
                  className="hover:underline cursor-pointer whitespace-nowrap"
                >
                  Recover User ID
                </button>
                <button
                  type="button"
                  onClick={() => onOpenInfo?.('contact')}
                  className="hover:underline cursor-pointer whitespace-nowrap"
                >
                  Contact Support
                </button>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  {HERO_SLIDES.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSlideIdx(idx)}
                      aria-label={`Select topic ${idx + 1}: ${s.badgeLabel}`}
                      className={`h-2.5 rounded-full transition-all cursor-pointer ${
                        idx === slideIdx
                          ? 'w-7 bg-[#2874F0]'
                          : 'w-2.5 bg-slate-300 hover:bg-slate-400'
                      }`}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setSlideIdx(
                        (prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length
                      )
                    }
                    aria-label="Previous welcome highlight"
                    className="btn-3d-white w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4 text-[#212121]" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length)
                    }
                    aria-label="Next welcome highlight"
                    className="btn-3d-white w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4 text-[#212121]" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 3. STRUCTURED FLIPKART NAVY FOOTER (High-Contrast Clear Important Links, Zero Pics) */}
      <footer className="fk-home-font bg-[#172337] text-slate-100 border-t border-slate-700/80 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-9 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-7 text-[13px]">
          <div className="space-y-3 col-span-2 sm:col-span-3 lg:col-span-1">
            <QuestKartLogo
              size="sm"
              branding={platformConfig?.branding}
              showSubtitle
            />
            <p className="text-xs text-slate-200 leading-relaxed">
              Multi-device 3D Social World, TypingClub Academy, Gold Storefront &amp; Cloud Sync Platform.
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[#FFE500]">
              Important Links
            </div>
            <ul className="space-y-2 text-slate-100">
              <li>
                <button
                  type="button"
                  onClick={() => openSliderAt(0)}
                  className="text-slate-100 hover:text-[#FFE500] font-medium transition-colors cursor-pointer text-left"
                >
                  Open Image Slider
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPopup('register')}
                  className="text-slate-100 hover:text-[#FFE500] font-medium transition-colors cursor-pointer text-left"
                >
                  Player Standard Pass (Free)
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPopup('register')}
                  className="text-slate-100 hover:text-[#FFE500] font-medium transition-colors cursor-pointer text-left"
                >
                  VIP World &amp; Plus Pass
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPopup('recover')}
                  className="text-slate-100 hover:text-[#FFE500] font-medium transition-colors cursor-pointer text-left"
                >
                  ID &amp; Password Recovery
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPopup('typing')}
                  className="text-slate-100 hover:text-[#FFE500] font-medium transition-colors cursor-pointer text-left"
                >
                  TypingClub Academy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPopup('music')}
                  className="text-slate-100 hover:text-[#FFE500] font-medium transition-colors cursor-pointer text-left"
                >
                  Music Playlist &amp; Upload
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPopup('wallpaper')}
                  className="text-slate-100 hover:text-[#FFE500] font-medium transition-colors cursor-pointer text-left"
                >
                  Live Wallpaper Studio
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[#FFE500]">
              Platform Info
            </div>
            <ul className="space-y-2 text-slate-100">
              <li>
                <button
                  type="button"
                  onClick={() => onOpenInfo?.('about')}
                  className="text-slate-100 hover:text-[#FFE500] font-medium transition-colors cursor-pointer text-left"
                >
                  About Us (हमारे बारे में)
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenInfo?.('products')}
                  className="text-slate-100 hover:text-[#FFE500] font-medium transition-colors cursor-pointer text-left"
                >
                  Products &amp; Services
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenInfo?.('faq')}
                  className="text-slate-100 hover:text-[#FFE500] font-medium transition-colors cursor-pointer text-left"
                >
                  Multi-Device Auto-Sync &amp; FAQ
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenInfo?.('contact')}
                  className="text-slate-100 hover:text-[#FFE500] font-medium transition-colors cursor-pointer text-left"
                >
                  Contact Support
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[#FFE500]">
              Consumer Policy
            </div>
            <ul className="space-y-2 text-slate-100">
              <li>
                <button
                  type="button"
                  onClick={() => onOpenInfo?.('privacy')}
                  className="text-slate-100 hover:text-[#FFE500] font-medium transition-colors cursor-pointer text-left"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenInfo?.('terms')}
                  className="text-slate-100 hover:text-[#FFE500] font-medium transition-colors cursor-pointer text-left"
                >
                  Terms &amp; Conditions
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenInfo?.('disclaimer')}
                  className="text-slate-100 hover:text-[#FFE500] font-medium transition-colors cursor-pointer text-left"
                >
                  Platform Disclaimer
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[#FFE500]">
              Quick Portals
            </div>
            <div className="flex flex-col items-start gap-2 text-slate-100">
              <button
                type="button"
                onClick={() => onOpenPopup('register')}
                className="text-slate-100 hover:text-[#FFE500] font-medium transition-colors cursor-pointer text-left"
              >
                Join Free Now
              </button>
              <button
                type="button"
                onClick={() => onOpenPopup('login')}
                className="text-slate-100 hover:text-[#FFE500] font-medium transition-colors cursor-pointer text-left"
              >
                Member Login
              </button>
              <button
                type="button"
                onClick={() => onOpenPopup('recover')}
                className="text-slate-100 hover:text-[#FFE500] font-medium transition-colors cursor-pointer text-left"
              >
                Recover Lost User ID
              </button>
              <button
                type="button"
                onClick={() => onOpenPopup('more')}
                className="text-slate-100 hover:text-[#FFE500] font-medium transition-colors cursor-pointer text-left"
              >
                Open Full Menu
              </button>
              <button
                type="button"
                onClick={() => onOpenPopup('admin')}
                className="text-slate-100 hover:text-[#FFE500] font-medium transition-colors cursor-pointer text-left"
              >
                Admin Security Login
              </button>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-700/80 px-4 sm:px-6 py-4 text-xs text-slate-200">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <span>© {new Date().getFullYear()} {platformName}. All rights reserved.</span>
            <span className="text-[#FFE500] font-medium">
              Clean Multi-Device Platform · Instant Sync
            </span>
          </div>
        </div>
      </footer>

      {/* 4. FULLSCREEN INTERACTIVE IMAGE SLIDER MODAL */}
      {sliderModalOpen && (
        <div
          className="popup-backdrop fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={() => setSliderModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Platform Image Slider"
        >
          <div
            className="fk-home-font popup-dialog-panel w-full max-w-4xl bg-white rounded-2xl overflow-hidden shadow-2xl border border-slate-200 flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Clean Flipkart Blue Header */}
            <div className="fk-topbar px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 text-white shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <QuestKartLogo
                  size="sm"
                  compact
                  branding={platformConfig?.branding}
                />
                <span className="text-xs sm:text-sm font-bold text-[#FFE500] truncate">
                  · Image Slider ({slideIdx + 1} / {HERO_SLIDES.length})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSliderModalOpen(false)}
                aria-label="Close image slider"
                className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Large Slide Image Viewport */}
            <div className="relative aspect-[16/9] bg-[#172337] overflow-hidden shrink-0">
              {!failedImages[currentSlide.id] ? (
                <img
                  key={`modal_${currentSlide.id}`}
                  src={currentSlide.image}
                  alt={currentSlide.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-white p-6">
                  <Sparkles className="w-10 h-10 text-[#FFE500] mb-2" />
                  <div className="text-lg font-bold">{currentSlide.title}</div>
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  setSlideIdx(
                    (prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length
                  )
                }
                aria-label="Previous image"
                className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-12 rounded-xl bg-white/90 hover:bg-white text-[#212121] shadow-lg flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length)
                }
                aria-label="Next image"
                className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-12 rounded-xl bg-white/90 hover:bg-white text-[#212121] shadow-lg flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Caption + Action + Thumbnail Strip */}
            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto bg-white">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-bold text-[#388E3C]">
                    {currentSlide.badgeLabel} · {currentSlide.highlight}
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-[#212121] leading-snug">
                    {currentSlide.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#52525B]">
                    {currentSlide.description}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const target = currentSlide.primaryPopup;
                    setSliderModalOpen(false);
                    onOpenPopup(target);
                  }}
                  className="btn-3d-orange px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {currentSlide.primaryActionLabel}
                </button>
              </div>

              {/* Thumbnail Strip */}
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 pt-3 border-t border-slate-100">
                {HERO_SLIDES.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSlideIdx(idx)}
                    className={`relative aspect-[16/10] rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                      idx === slideIdx
                        ? 'border-[#2874F0] ring-2 ring-[#2874F0]/25'
                        : 'border-slate-200 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={s.image}
                      alt={s.shortLabel}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-white truncate">
                      {s.shortLabel}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function MoreMenuPopupContent({
  platformConfig,
  onSelect,
}: {
  platformConfig?: PlatformConfigPayload | null;
  onSelect: (popup: Exclude<WelcomePopupType, null>) => void;
}) {
  const platformName = platformConfig?.branding.platformName || 'RAINAKSH WORLD';

  const items: Array<{
    id: Exclude<WelcomePopupType, null>;
    title: string;
    desc: string;
    accentFrom: string;
    accentTo: string;
    btnClass: string;
    actionLabel: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'typing',
      title: 'TypingClub Academy',
      desc: '5 stages, 10-finger drills, Falling Stars game & WPM stats',
      accentFrom: '#0284C7',
      accentTo: '#0F172A',
      btnClass: 'btn-3d-blue',
      actionLabel: 'Launch',
      icon: <Keyboard className="w-4 h-4 text-[#FFE500]" />,
    },
    {
      id: 'music',
      title: 'Music Playlist & Upload',
      desc: 'Stream online song URLs or upload MP3/audio tracks',
      accentFrom: '#EC4899',
      accentTo: '#831843',
      btnClass: 'btn-3d-orange',
      actionLabel: 'Listen',
      icon: <Music className="w-4 h-4 text-white" />,
    },
    {
      id: 'login',
      title: 'Player Multi-ID Login',
      desc: 'Sign in with User ID, Username, Mobile Number or Email',
      accentFrom: '#2874F0',
      accentTo: '#172337',
      btnClass: 'btn-3d-blue',
      actionLabel: 'Sign In',
      icon: <LogIn className="w-4 h-4 text-[#FFE500]" />,
    },
    {
      id: 'register',
      title: 'Join & Claim User ID',
      desc: 'Create a permanent symbol-free User ID synced everywhere',
      accentFrom: '#FB641B',
      accentTo: '#9A3412',
      btnClass: 'btn-3d-orange',
      actionLabel: 'Join',
      icon: <UserPlus className="w-4 h-4 text-white" />,
    },
    {
      id: 'recover',
      title: 'Account & ID Recovery',
      desc: 'Reveal forgotten User ID/Username or reset password',
      accentFrom: '#6366F1',
      accentTo: '#1E1B4B',
      btnClass: 'btn-3d-blue',
      actionLabel: 'Recover',
      icon: <KeyRound className="w-4 h-4 text-[#FFE500]" />,
    },
    {
      id: 'wallpaper',
      title: 'Live Wallpaper Studio',
      desc: '12 animated presets, neon glow colors & custom photos',
      accentFrom: '#0D9488',
      accentTo: '#134E4A',
      btnClass: 'btn-3d-emerald',
      actionLabel: 'Style',
      icon: <Palette className="w-4 h-4 text-[#FFE500]" />,
    },
    {
      id: 'admin',
      title: 'Admin Master Control',
      desc: 'Admin User ID + Password login, live response ledger & 7-photo slider',
      accentFrom: '#172337',
      accentTo: '#020617',
      btnClass: 'btn-3d-slate',
      actionLabel: 'Manage',
      icon: <ShieldCheck className="w-4 h-4 text-[#FFE500]" />,
    },
  ];

  return (
    <div className="p-4 sm:p-6 space-y-4 bg-[#F1F3F6] text-[#172337]">
      <div className="fk-plus-banner rounded-xl p-4 text-white flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1.5 min-w-0">
          <QuestKartLogo
            size="sm"
            compact
            branding={platformConfig?.branding}
          />
          <div className="text-xs sm:text-sm font-bold text-blue-100">
            Menu · Choose any portal below
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FFE500]">
          <Box className="w-4 h-4" />
          <span>8 Systems Ready</span>
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {items.map((item) => (
          <div
            key={item.id}
            className="menu-glass-card rounded-2xl p-3.5 flex flex-col justify-between gap-3"
          >
            <div className="flex items-start gap-3">
              <OrbitalBadge
                size="md"
                platformName={platformName}
                accentFrom={item.accentFrom}
                accentTo={item.accentTo}
                icon={item.icon}
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-extrabold text-[#172337] leading-snug">
                  {item.title}
                </div>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                <Info className="w-3.5 h-3.5 text-[#2874F0]" />
                <span>Instant Access</span>
              </span>
              <button
                type="button"
                onClick={() => onSelect(item.id)}
                className={`${item.btnClass} px-3.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer`}
              >
                {item.actionLabel}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
