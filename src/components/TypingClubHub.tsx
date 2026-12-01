import {
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  Gamepad2,
  Globe,
  GraduationCap,
  Keyboard,
  Play,
  Plus,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Star,
  Target,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  FINGER_META,
  KEYBOARD_ROWS,
  PLACEMENT_TEST_PROMPT,
  resolveCharKeyInfo,
  STARRY_GAME_WORDS,
  TYPING_LESSONS,
  TYPING_STAGES,
  TypingLesson,
} from '../data/typingCatalog.ts';
import {
  completeTypingSession,
  createTypingCustomDrill,
  fetchTypingState,
} from '../services/memberService.ts';
import {soundService, useSoundSettings} from '../services/soundService.ts';
import {
  SocialStatePayload,
  TypingFingerId,
  TypingFingerStat,
  TypingStatePayload,
} from '../types.ts';

interface TypingClubHubProps {
  memberToken: string | null;
  onSocialStateUpdate: (state: SocialStatePayload) => void;
  isSpecialWindow?: boolean;
  onCloseWindow?: () => void;
  onOpenShop?: () => void;
  playerName?: string;
}

type TypingViewTab =
  | 'home'
  | 'path'
  | 'practice'
  | 'game'
  | 'skills'
  | 'school'
  | 'store'
  | 'custom';

type TypingLanguage = 'English (US)' | 'English (UK)' | 'Code & Symbols';

interface ActiveDrillSession {
  id: string;
  title: string;
  stageLabel: string;
  prompt: string;
  targetWpm: number;
  targetAccuracy: number;
  tip: string;
  nextLessonId?: string;
}

function playKeyTone(type: 'hit' | 'miss' | 'finish', enabled: boolean) {
  soundService.playKeyTone(type, enabled);
}

export function TypingClubHub({
  memberToken,
  onSocialStateUpdate,
  isSpecialWindow = false,
  onCloseWindow,
  onOpenShop,
  playerName = 'Player',
}: TypingClubHubProps) {
  const [tab, setTab] = useState<TypingViewTab>('home');
  const [language, setLanguage] = useState<TypingLanguage>('English (US)');
  const [typingState, setTypingState] = useState<TypingStatePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Practice stage state
  const [activeDrill, setActiveDrill] = useState<ActiveDrillSession>(() =>
    lessonToDrill(TYPING_LESSONS[0])
  );
  const [cursorIndex, setCursorIndex] = useState(0);
  const [mistakeMap, setMistakeMap] = useState<Record<number, boolean>>({});
  const [totalKeystrokes, setTotalKeystrokes] = useState(0);
  const [errorCount, setErrorCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const globalSound = useSoundSettings();
  const soundEnabled = globalSound.enabled;
  const [showKeyboardGuide, setShowKeyboardGuide] = useState(true);
  const [flashKey, setFlashKey] = useState<{code: string; ok: boolean} | null>(null);
  const [sessionWeakKeys, setSessionWeakKeys] = useState<Record<string, number>>({});
  const [sessionFingerStats, setSessionFingerStats] = useState<
    Partial<Record<TypingFingerId, TypingFingerStat>>
  >({});
  const [completionSummary, setCompletionSummary] = useState<{
    wpm: number;
    accuracy: number;
    stars: number;
    score: number;
    message: string;
  } | null>(null);
  const [savingResult, setSavingResult] = useState(false);

  // Custom drill form state
  const [customTitle, setCustomTitle] = useState('');
  const [customText, setCustomText] = useState('');
  const [savingCustom, setSavingCustom] = useState(false);
  const [customNotice, setCustomNotice] = useState<string | null>(null);

  const stageContainerRef = useRef<HTMLDivElement | null>(null);

  const loadTypingState = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchTypingState(memberToken);
      setTypingState(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load typing progress.');
    } finally {
      setLoading(false);
    }
  }, [memberToken]);

  useEffect(() => {
    void loadTypingState();
  }, [loadTypingState]);

  // Live WPM clock tick during active typing
  useEffect(() => {
    if (tab !== 'practice' || !startedAt || completionSummary) return;
    const timer = window.setInterval(() => {
      setNowTick(Date.now());
    }, 400);
    return () => window.clearInterval(timer);
  }, [tab, startedAt, completionSummary]);

  const startDrill = (drill: ActiveDrillSession) => {
    setActiveDrill(drill);
    setCursorIndex(0);
    setMistakeMap({});
    setTotalKeystrokes(0);
    setErrorCount(0);
    setStreak(0);
    setStartedAt(null);
    setNowTick(Date.now());
    setSessionWeakKeys({});
    setSessionFingerStats({});
    setCompletionSummary(null);
    setTab('practice');
    window.setTimeout(() => {
      stageContainerRef.current?.focus();
    }, 60);
  };

  const launchPlacementTest = () => {
    startDrill({
      id: 'tc_placement_test',
      title: 'Touch Typing Placement Test',
      stageLabel: 'Diagnostic Assessment',
      prompt: PLACEMENT_TEST_PROMPT,
      targetWpm: 35,
      targetAccuracy: 94,
      tip: 'Type naturally without looking down. Your score unlocks tailored skill recommendations.',
    });
  };

  const launchWeakKeysDrill = () => {
    const entries = Object.entries(typingState?.weakKeys || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([k]) => (k === 'SPACE' ? 'a' : k.toLowerCase()));
    const keys = entries.length >= 2 ? entries : ['q', 'p', 'z', 'x', ';', 'v'];
    const words: string[] = [];
    for (let i = 0; i < 12; i++) {
      const a = keys[i % keys.length];
      const b = keys[(i + 1) % keys.length];
      const c = keys[(i + 2) % keys.length];
      words.push(`${a}${b}${a}${c}`);
    }
    startDrill({
      id: 'tc_weak_keys_focus',
      title: `Weak Key Booster (${keys.map((k) => k.toUpperCase()).join(', ')})`,
      stageLabel: 'Adaptive Skill Drill',
      prompt: words.join(' '),
      targetWpm: 25,
      targetAccuracy: 96,
      tip: 'Slow down slightly to lock muscle memory on your tricky keys.',
    });
  };

  const finishActiveDrill = useCallback(
    async (
      finalKeystrokes: number,
      finalErrors: number,
      finalWeak: Record<string, number>,
      finalFingers: Partial<Record<TypingFingerId, TypingFingerStat>>
    ) => {
      const startTs = startedAt || Date.now() - 5000;
      const elapsedSec = Math.max(2, Math.round((Date.now() - startTs) / 1000));
      const elapsedMin = Math.max(elapsedSec / 60, 1 / 30);
      const wpm = Math.max(
        1,
        Math.round(activeDrill.prompt.length / 5 / elapsedMin)
      );
      const accuracy = Math.max(
        0,
        Math.min(
          100,
          Math.round(
            ((Math.max(1, finalKeystrokes) - finalErrors) /
              Math.max(1, finalKeystrokes)) *
              100
          )
        )
      );

      let stars = 1;
      if (accuracy >= 88) stars = 2;
      if (accuracy >= 92 && wpm >= Math.round(activeDrill.targetWpm * 0.7)) stars = 3;
      if (accuracy >= 95 && wpm >= Math.round(activeDrill.targetWpm * 0.9)) stars = 4;
      if (accuracy >= activeDrill.targetAccuracy && wpm >= activeDrill.targetWpm)
        stars = 5;

      const score = Math.round(wpm * accuracy * (1 + stars * 0.15));
      playKeyTone('finish', soundEnabled);

      setSavingResult(true);
      try {
        const res = await completeTypingSession(memberToken, {
          lessonId: activeDrill.id,
          label: activeDrill.title.slice(0, 22),
          wpm,
          accuracy,
          stars,
          score,
          durationSeconds: elapsedSec,
          weakKeys: finalWeak,
          fingerStats: finalFingers,
        });
        setTypingState(res.typingState);
        onSocialStateUpdate(res.socialState);
        setCompletionSummary({
          wpm,
          accuracy,
          stars,
          score,
          message: res.message,
        });
      } catch (err) {
        setCompletionSummary({
          wpm,
          accuracy,
          stars,
          score,
          message:
            err instanceof Error
              ? err.message
              : `Completed ${wpm} WPM · ${accuracy}% Accuracy (${stars}★).`,
        });
      } finally {
        setSavingResult(false);
      }
    },
    [activeDrill, memberToken, onSocialStateUpdate, soundEnabled, startedAt]
  );

  // Global physical keyboard listener when inside Practice Stage
  useEffect(() => {
    if (tab !== 'practice' || completionSummary) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (
        e.key === 'Shift' ||
        e.key === 'CapsLock' ||
        e.key === 'Tab' ||
        e.key === 'Escape'
      ) {
        return;
      }

      if (e.key === ' ') {
        e.preventDefault();
      }

      if (e.key === 'Backspace') {
        e.preventDefault();
        setCursorIndex((prev) => Math.max(0, prev - 1));
        return;
      }

      if (e.key.length !== 1) return;
      e.preventDefault();

      const expectedChar = activeDrill.prompt[cursorIndex];
      if (expectedChar === undefined) return;

      if (!startedAt) {
        setStartedAt(Date.now());
      }

      const keyInfo = resolveCharKeyInfo(expectedChar);
      const isHit = e.key === expectedChar;
      const nextTotal = totalKeystrokes + 1;
      const nextErrors = isHit ? errorCount : errorCount + 1;

      setTotalKeystrokes(nextTotal);
      if (!isHit) setErrorCount(nextErrors);
      setStreak((prev) => (isHit ? prev + 1 : 0));
      setFlashKey({code: keyInfo.baseCode, ok: isHit});
      window.setTimeout(() => setFlashKey(null), 160);

      playKeyTone(isHit ? 'hit' : 'miss', soundEnabled);

      const updatedFingerStats: Partial<Record<TypingFingerId, TypingFingerStat>> = {
        ...sessionFingerStats,
        [keyInfo.finger]: {
          hits: (sessionFingerStats[keyInfo.finger]?.hits || 0) + (isHit ? 1 : 0),
          misses: (sessionFingerStats[keyInfo.finger]?.misses || 0) + (isHit ? 0 : 1),
        },
      };
      setSessionFingerStats(updatedFingerStats);

      let updatedWeak = sessionWeakKeys;
      if (!isHit) {
        const weakLabel = expectedChar === ' ' ? 'SPACE' : expectedChar.toUpperCase();
        updatedWeak = {
          ...sessionWeakKeys,
          [weakLabel]: (sessionWeakKeys[weakLabel] || 0) + 1,
        };
        setSessionWeakKeys(updatedWeak);
        setMistakeMap((prev) => ({...prev, [cursorIndex]: true}));
      }

      // Advance cursor on hit (or advance gently on miss after recording mistake so user keeps flow, just like TypingClub flexible mode)
      if (isHit) {
        const nextCursor = cursorIndex + 1;
        setCursorIndex(nextCursor);
        if (nextCursor >= activeDrill.prompt.length) {
          void finishActiveDrill(
            nextTotal,
            nextErrors,
            updatedWeak,
            updatedFingerStats
          );
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    tab,
    completionSummary,
    activeDrill,
    cursorIndex,
    startedAt,
    totalKeystrokes,
    errorCount,
    soundEnabled,
    sessionFingerStats,
    sessionWeakKeys,
    finishActiveDrill,
  ]);

  const progressMap = useMemo(() => {
    const map = new Map<string, {stars: number; bestWpm: number; bestAccuracy: number}>();
    for (const item of typingState?.lessons || []) {
      map.set(item.lessonId, {
        stars: item.stars,
        bestWpm: item.bestWpm,
        bestAccuracy: item.bestAccuracy,
      });
    }
    return map;
  }, [typingState]);

  const elapsedSeconds = startedAt
    ? Math.max(1, Math.round((nowTick - startedAt) / 1000))
    : 0;
  const liveWpm =
    startedAt && cursorIndex > 0
      ? Math.round(cursorIndex / 5 / Math.max(elapsedSeconds / 60, 1 / 30))
      : 0;
  const liveAccuracy =
    totalKeystrokes > 0
      ? Math.max(
          0,
          Math.round(((totalKeystrokes - errorCount) / totalKeystrokes) * 100)
        )
      : 100;

  const targetChar = activeDrill.prompt[cursorIndex] || '';
  const targetKeyInfo = resolveCharKeyInfo(targetChar);
  const targetFingerMeta = FINGER_META[targetKeyInfo.finger];

  const handleCreateCustomDrill = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCustom(true);
    setCustomNotice(null);
    setErrorMsg(null);
    try {
      const res = await createTypingCustomDrill(memberToken, customTitle, customText);
      setTypingState(res.typingState);
      setCustomTitle('');
      setCustomText('');
      setCustomNotice(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save drill.');
    } finally {
      setSavingCustom(false);
    }
  };

  return (
    <section
      className={
        isSpecialWindow
          ? 'w-full space-y-5'
          : 'max-w-7xl mx-auto px-3 sm:px-6 pt-3 pb-24 space-y-5'
      }
    >
      {/* 1. TypingClub Special Window Navigation + Starry Night Moon & Clouds Hero */}
      <div className="relative rounded-2xl overflow-hidden border border-sky-400/25 shadow-md bg-gradient-to-b from-[#0A2249] via-[#133A73] to-[#235BA6] text-white">
        {/* Decorative Starfield SVG */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 320"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none opacity-85"
        >
          <circle cx="90" cy="40" r="1.4" fill="#FFFFFF" opacity="0.7" />
          <circle cx="240" cy="75" r="1.8" fill="#FFE500" opacity="0.8" />
          <circle cx="380" cy="30" r="1.2" fill="#FFFFFF" opacity="0.6" />
          <circle cx="520" cy="52" r="1.6" fill="#FFFFFF" opacity="0.75" />
          <circle cx="670" cy="25" r="1.3" fill="#FFFFFF" opacity="0.6" />
          <circle cx="810" cy="65" r="1.7" fill="#BAE6FD" opacity="0.85" />
          <circle cx="960" cy="38" r="1.5" fill="#FFFFFF" opacity="0.75" />
          <circle cx="1110" cy="70" r="1.8" fill="#FFE500" opacity="0.8" />
          <circle cx="1040" cy="115" r="1.2" fill="#FFFFFF" opacity="0.55" />
          <defs>
            <radialGradient id="tcMoonGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
              <stop offset="55%" stopColor="#E0F2FE" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#133A73" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="155" cy="148" r="95" fill="url(#tcMoonGlow)" />
          <circle cx="155" cy="148" r="46" fill="#F8FAFC" />
          <circle cx="142" cy="138" r="9" fill="#E2E8F0" opacity="0.6" />
          <circle cx="168" cy="156" r="12" fill="#E2E8F0" opacity="0.45" />
          <circle cx="152" cy="168" r="5" fill="#CBD5E1" opacity="0.5" />
          <path
            d="M0 320 L0 278 Q40 258 85 275 Q135 242 195 270 Q260 250 315 276 Q380 245 450 274 Q525 252 585 275 Q660 245 730 272 Q810 240 885 270 Q960 235 1035 264 Q1115 230 1200 256 L1200 320 Z"
            fill="#F8FAFC"
            opacity="0.18"
          />
          <path
            d="M0 320 L0 292 Q55 272 115 288 Q175 265 245 290 Q320 270 390 292 Q475 268 545 290 Q625 272 700 292 Q780 265 860 286 Q940 258 1020 280 Q1110 242 1200 272 L1200 320 Z"
            fill="#FFFFFF"
            opacity="0.96"
          />
        </svg>

        {/* TypingClub Top Navigation Bar (Matching Screenshot Window Buttons) */}
        <div className="relative z-20 px-4 sm:px-7 py-3.5 border-b border-white/10 bg-[#081A36]/45 backdrop-blur-sm flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setTab('home')}
            className="font-display text-lg font-extrabold tracking-tight text-white hover:text-sky-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            TypingClub
          </button>

          <div className="flex flex-wrap items-center gap-3 sm:gap-5 text-xs font-semibold text-sky-100">
            <button
              type="button"
              onClick={() => setTab('home')}
              className={`hover:text-white transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'home' ? 'text-[#FFE500] underline underline-offset-4' : ''
              }`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => {
                const nextLesson =
                  TYPING_LESSONS.find(
                    (l) => (progressMap.get(l.id)?.stars || 0) < 3
                  ) || TYPING_LESSONS[0];
                startDrill(lessonToDrill(nextLesson));
              }}
              className="hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Get Started
            </button>
            <button
              type="button"
              onClick={() => setTab('school')}
              className={`hover:text-white transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'school' ? 'text-[#FFE500] underline underline-offset-4' : ''
              }`}
            >
              School Edition
            </button>
            <button
              type="button"
              onClick={() => setTab('store')}
              className={`hover:text-white transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'store' ? 'text-[#FFE500] underline underline-offset-4' : ''
              }`}
            >
              Store
            </button>

            <label className="inline-flex items-center gap-1 cursor-pointer">
              <Globe className="w-3.5 h-3.5 text-sky-300" />
              <select
                aria-label="Typing Language Mode"
                value={language}
                onChange={(e) => setLanguage(e.target.value as TypingLanguage)}
                className="bg-transparent text-xs font-semibold text-sky-100 focus:outline-none cursor-pointer"
              >
                <option value="English (US)" className="text-slate-900">
                  English (US)
                </option>
                <option value="English (UK)" className="text-slate-900">
                  English (UK)
                </option>
                <option value="Code & Symbols" className="text-slate-900">
                  Code &amp; Symbols
                </option>
              </select>
            </label>

            <button
              type="button"
              onClick={() => setTab('skills')}
              className="btn-3d-white px-3.5 py-1.5 rounded-xl font-extrabold text-xs cursor-pointer whitespace-nowrap shrink-0"
            >
              {playerName}
            </button>

            {isSpecialWindow && onCloseWindow && (
              <button
                type="button"
                onClick={onCloseWindow}
                aria-label="Close TypingClub Window"
                className="btn-3d-white p-1.5 rounded-xl cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="relative z-10 px-5 sm:px-8 pt-6 pb-12 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="md:pl-36 space-y-2.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-medium text-sky-200">
              <span>TypingClub Academy</span>
              <span aria-hidden="true">·</span>
              <span>{language}</span>
              <span aria-hidden="true">·</span>
              <span>Special Window Edition</span>
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-white [text-wrap:balance]">
              Learn Touch Typing for free!
            </h1>
            <p className="text-xs sm:text-sm text-sky-100/90 leading-relaxed">
              Master all 10 fingers with guided interactive lessons, live WPM
              telemetry, starry typing games, weak-key diagnostics, and synced
              certificates.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  const nextLesson =
                    TYPING_LESSONS.find(
                      (l) => (progressMap.get(l.id)?.stars || 0) < 3
                    ) || TYPING_LESSONS[0];
                  startDrill(lessonToDrill(nextLesson));
                }}
                className="btn-3d-yellow px-5 py-2.5 rounded-xl font-display font-extrabold text-xs sm:text-sm cursor-pointer whitespace-nowrap shrink-0"
              >
                Get Started
              </button>
              <button
                type="button"
                onClick={launchPlacementTest}
                className="btn-3d-blue px-4 py-2.5 rounded-xl text-white font-bold text-xs sm:text-sm cursor-pointer whitespace-nowrap shrink-0"
              >
                Placement Test
              </button>
              <button
                type="button"
                onClick={() => setTab('path')}
                className="btn-3d-slate px-4 py-2.5 rounded-xl text-white font-bold text-xs sm:text-sm cursor-pointer whitespace-nowrap shrink-0"
              >
                All Lessons ({TYPING_LESSONS.length})
              </button>
            </div>
          </div>

          {/* Persistent Mastery Telemetry Summary */}
          <div className="grid grid-cols-3 gap-3 bg-[#081A36]/75 border border-white/15 rounded-xl p-3.5 backdrop-blur-sm shrink-0">
            <div className="text-center px-2">
              <div className="text-[11px] text-sky-200">Earned Stars</div>
              <div className="font-mono tabular-nums text-xl font-extrabold text-[#FFE500]">
                {typingState?.totalStars ?? 0}
              </div>
            </div>
            <div className="text-center px-2 border-x border-white/15">
              <div className="text-[11px] text-sky-200">Best Speed</div>
              <div className="font-mono tabular-nums text-xl font-extrabold text-white">
                {typingState?.bestWpm ?? 0}{' '}
                <span className="text-[10px] font-normal">WPM</span>
              </div>
            </div>
            <div className="text-center px-2">
              <div className="text-[11px] text-sky-200">Accuracy</div>
              <div className="font-mono tabular-nums text-xl font-extrabold text-emerald-300">
                {typingState?.avgAccuracy ?? 100}%
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Clean Segmented Module Switcher (Every TypingClub System Button) */}
      <div className="fk-card rounded-2xl p-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              {id: 'home', label: 'Typing Home', icon: <Sparkles className="w-4 h-4" />},
              {id: 'path', label: 'Lesson Plan', icon: <BookOpen className="w-4 h-4" />},
              {id: 'practice', label: 'Practice Stage', icon: <Keyboard className="w-4 h-4" />},
              {id: 'game', label: 'Falling Stars Game', icon: <Gamepad2 className="w-4 h-4" />},
              {id: 'skills', label: 'Skills & Analytics', icon: <BarChart3 className="w-4 h-4" />},
              {id: 'school', label: 'School Edition', icon: <GraduationCap className="w-4 h-4" />},
              {id: 'store', label: 'Badges & Store', icon: <ShoppingBag className="w-4 h-4" />},
              {id: 'custom', label: 'Custom Drills', icon: <Plus className="w-4 h-4" />},
            ] as Array<{id: TypingViewTab; label: string; icon: React.ReactNode}>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer shrink-0 ${
                tab === item.id
                  ? 'btn-3d-blue text-white'
                  : 'btn-3d-white'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={launchWeakKeysDrill}
          className="btn-3d-orange inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white cursor-pointer whitespace-nowrap shrink-0"
        >
          <Target className="w-4 h-4 text-[#FFE500]" />
          <span>Practice Weak Keys</span>
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-xl"
        >
          {errorMsg}
        </div>
      )}

      {/* TAB 0: TYPINGCLUB HOME PAGE (Account Setup, Tips & Tricks & Quick Launch Tiles) */}
      {tab === 'home' && (
        <div className="space-y-5">
          <div className="fk-card rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#133A73]">
                  Account Setup · Tips &amp; Tricks
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  Launch any TypingClub learning module, diagnostic test, or arcade challenge from your special TypingClub window.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-600">
                <Flame className="w-4 h-4 text-[#FB641B]" />
                <span>{typingState?.totalSessions ?? 0} Sessions Completed</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <button
                type="button"
                onClick={() => setTab('path')}
                className="fk-card fk-card-hover p-4 rounded-xl text-left space-y-2 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="w-9 h-9 rounded-lg bg-[#2874F0] text-white flex items-center justify-center">
                    <BookOpen className="w-4 h-4" />
                  </span>
                  <span className="font-mono text-xs font-bold text-[#2874F0]">
                    {TYPING_LESSONS.length} Lessons
                  </span>
                </div>
                <div className="font-bold text-slate-900">1. Guided Lesson Plan</div>
                <p className="text-xs text-slate-600">
                  Progress through 5 structured stages from Home Row F &amp; J to 60+ WPM fluency and code symbols.
                </p>
              </button>

              <button
                type="button"
                onClick={launchPlacementTest}
                className="fk-card fk-card-hover p-4 rounded-xl text-left space-y-2 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="w-9 h-9 rounded-lg bg-[#FB641B] text-white flex items-center justify-center">
                    <Target className="w-4 h-4" />
                  </span>
                  <span className="font-mono text-xs font-bold text-[#FB641B]">
                    35+ WPM Goal
                  </span>
                </div>
                <div className="font-bold text-slate-900">2. Placement &amp; Speed Test</div>
                <p className="text-xs text-slate-600">
                  Measure baseline speed and accuracy immediately and detect which keys need targeted practice.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setTab('game')}
                className="fk-card fk-card-hover p-4 rounded-xl text-left space-y-2 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="w-9 h-9 rounded-lg bg-[#6366F1] text-white flex items-center justify-center">
                    <Gamepad2 className="w-4 h-4" />
                  </span>
                  <span className="font-mono text-xs font-bold text-[#6366F1]">
                    Arcade Mode
                  </span>
                </div>
                <div className="font-bold text-slate-900">3. Falling Stars Typing Game</div>
                <p className="text-xs text-slate-600">
                  Catch falling star words with combo multipliers before they reach the clouds to win coins and stars.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setTab('skills')}
                className="fk-card fk-card-hover p-4 rounded-xl text-left space-y-2 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
                    <BarChart3 className="w-4 h-4" />
                  </span>
                  <span className="font-mono text-xs font-bold text-emerald-700">
                    10 Fingers
                  </span>
                </div>
                <div className="font-bold text-slate-900">4. Finger Precision &amp; Analytics</div>
                <p className="text-xs text-slate-600">
                  Inspect per-finger hit rates, WPM growth graphs, and pinpoint error hotspots across the keyboard.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setTab('school')}
                className="fk-card fk-card-hover p-4 rounded-xl text-left space-y-2 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="w-9 h-9 rounded-lg bg-amber-500 text-white flex items-center justify-center">
                    <GraduationCap className="w-4 h-4" />
                  </span>
                  <span className="font-mono text-xs font-bold text-amber-700">
                    Leaderboard
                  </span>
                </div>
                <div className="font-bold text-slate-900">5. School Edition &amp; Certificates</div>
                <p className="text-xs text-slate-600">
                  Compare class rankings, track classroom WPM benchmarks, and view your verified TypingClub certificate.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setTab('custom')}
                className="fk-card fk-card-hover p-4 rounded-xl text-left space-y-2 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="w-9 h-9 rounded-lg bg-slate-800 text-[#FFE500] flex items-center justify-center">
                    <Plus className="w-4 h-4" />
                  </span>
                  <span className="font-mono text-xs font-bold text-slate-700">
                    {typingState?.customDrills.length ?? 0} Saved
                  </span>
                </div>
                <div className="font-bold text-slate-900">6. Custom Drills &amp; Weak Keys</div>
                <p className="text-xs text-slate-600">
                  Create your own practice paragraphs or generate an adaptive drill focused on your weakest characters.
                </p>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: CURRICULUM & LESSON PATH */}
      {tab === 'path' && (
        <div className="space-y-6">
          {loading && !typingState ? (
            <div className="fk-card rounded-2xl p-10 text-center text-sm text-slate-500">
              Loading your TypingClub curriculum &amp; skill records...
            </div>
          ) : (
            TYPING_STAGES.map((stage) => {
              const stageLessons = TYPING_LESSONS.filter(
                (l) => l.stage === stage.id
              );
              const stageStars = stageLessons.reduce(
                (acc, l) => acc + (progressMap.get(l.id)?.stars || 0),
                0
              );
              const maxStageStars = stageLessons.length * 5;

              return (
                <div
                  key={stage.id}
                  className="fk-card rounded-2xl p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">
                        {stage.label}
                      </h2>
                      <p className="text-xs text-slate-500">{stage.subtitle}</p>
                    </div>
                    <div className="font-mono tabular-nums text-xs font-bold text-amber-700">
                      {stageStars} / {maxStageStars} Stars
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {stageLessons.map((lesson) => {
                      const prog = progressMap.get(lesson.id);
                      const stars = prog?.stars || 0;
                      return (
                        <div
                          key={lesson.id}
                          className="fk-card fk-card-hover p-4 rounded-xl flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                              <span className="font-mono font-bold text-[#2874F0]">
                                Lesson {String(lesson.number).padStart(2, '0')}
                              </span>
                              <span className="font-mono tabular-nums">
                                Goal {lesson.targetWpm} WPM · {lesson.targetAccuracy}%
                              </span>
                            </div>
                            <h3 className="text-sm font-bold text-slate-900">
                              {lesson.title}
                            </h3>
                            <div className="text-xs text-slate-600">
                              Keys: {lesson.focusKeys.join(' · ')}
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
                            <div
                              className="flex items-center gap-0.5"
                              aria-label={`${stars} out of 5 stars`}
                            >
                              {[1, 2, 3, 4, 5].map((n) => (
                                <Star
                                  key={n}
                                  className={`w-4 h-4 ${
                                    n <= stars
                                      ? 'text-amber-400 fill-amber-400'
                                      : 'text-slate-300'
                                  }`}
                                />
                              ))}
                              {prog && prog.bestWpm > 0 && (
                                <span className="ml-1.5 font-mono tabular-nums text-[11px] text-slate-600">
                                  {prog.bestWpm} WPM
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => startDrill(lessonToDrill(lesson))}
                              className="btn-3d-blue inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Play className="w-3.5 h-3.5" />
                              <span>{stars > 0 ? 'Retry' : 'Start'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: INTERACTIVE TYPING STAGE + VIRTUAL KEYBOARD + HAND FINGER GUIDE */}
      {tab === 'practice' && (
        <div
          ref={stageContainerRef}
          tabIndex={0}
          className="fk-card rounded-2xl p-5 sm:p-7 space-y-6 focus:outline-none"
        >
          {/* Stage Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <div className="text-xs text-slate-500 font-medium">
                {activeDrill.stageLabel} · Target {activeDrill.targetWpm} WPM
              </div>
              <h2 className="text-xl font-extrabold text-slate-900">
                {activeDrill.title}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-sound="none"
                onClick={() => soundService.toggleEnabled()}
                className="btn-3d-white inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                {soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 text-[#2874F0]" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-slate-500" />
                )}
                <span>{soundEnabled ? 'Sound On' : 'Muted'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowKeyboardGuide((v) => !v)}
                className="btn-3d-white inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                {showKeyboardGuide ? (
                  <Eye className="w-3.5 h-3.5 text-[#2874F0]" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                )}
                <span>{showKeyboardGuide ? 'Hide Hands & Keys' : 'Show Guide'}</span>
              </button>

              <button
                type="button"
                onClick={() => startDrill(activeDrill)}
                className="btn-3d-white inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restart</span>
              </button>
            </div>
          </div>

          {/* Live Metrics Deck */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-[#F8FAFC] border border-slate-200 rounded-xl p-3.5">
            <div>
              <div className="text-[11px] text-slate-500">Speed</div>
              <div className="font-mono tabular-nums text-lg font-extrabold text-[#0284C7]">
                {completionSummary ? completionSummary.wpm : liveWpm} WPM
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Accuracy</div>
              <div className="font-mono tabular-nums text-lg font-extrabold text-emerald-700">
                {completionSummary ? completionSummary.accuracy : liveAccuracy}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Progress</div>
              <div className="font-mono tabular-nums text-lg font-extrabold text-slate-900">
                {Math.round((cursorIndex / Math.max(1, activeDrill.prompt.length)) * 100)}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Streak</div>
              <div className="font-mono tabular-nums text-lg font-extrabold text-[#FB641B]">
                {streak}x
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Mistakes</div>
              <div className="font-mono tabular-nums text-lg font-extrabold text-rose-700">
                {errorCount}
              </div>
            </div>
          </div>

          {/* Completion Scorecard or Live Typing Prompt */}
          {completionSummary ? (
            <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-6 sm:p-8 text-center space-y-5">
              <div className="flex justify-center gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    className={`w-9 h-9 transition-transform ${
                      n <= completionSummary.stars
                        ? 'text-amber-400 fill-amber-400 scale-105'
                        : 'text-slate-300'
                    }`}
                  />
                ))}
              </div>
              <div className="space-y-1">
                <h3 className="text-2xl font-extrabold text-slate-900">
                  Lesson Complete · {completionSummary.stars} Stars
                </h3>
                <p className="text-sm text-slate-600">{completionSummary.message}</p>
              </div>
              <div className="max-w-md mx-auto grid grid-cols-3 gap-3 bg-white border border-slate-200 rounded-xl p-3">
                <div>
                  <div className="text-[11px] text-slate-500">Speed</div>
                  <div className="font-mono tabular-nums text-lg font-extrabold text-[#0284C7]">
                    {completionSummary.wpm} WPM
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Accuracy</div>
                  <div className="font-mono tabular-nums text-lg font-extrabold text-emerald-700">
                    {completionSummary.accuracy}%
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Score</div>
                  <div className="font-mono tabular-nums text-lg font-extrabold text-slate-900">
                    {completionSummary.score}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={savingResult}
                  onClick={() => startDrill(activeDrill)}
                  className="btn-3d-white px-5 py-2.5 rounded-xl text-sm font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Retry Lesson
                </button>
                {activeDrill.nextLessonId && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextL = TYPING_LESSONS.find(
                        (l) => l.id === activeDrill.nextLessonId
                      );
                      if (nextL) startDrill(lessonToDrill(nextL));
                    }}
                    className="btn-3d-orange px-6 py-2.5 rounded-xl text-sm font-extrabold text-white cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Continue to Next Lesson
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Prompt Text Display */}
              <div className="p-5 sm:p-6 rounded-2xl bg-[#F8FAFC] border border-slate-200 font-mono text-xl sm:text-2xl leading-relaxed tracking-wide select-none">
                {activeDrill.prompt.split('').map((ch, idx) => {
                  const isTyped = idx < cursorIndex;
                  const isCurrent = idx === cursorIndex;
                  const hadMistake = Boolean(mistakeMap[idx]);

                  let cls = 'text-slate-400';
                  if (isTyped) {
                    cls = hadMistake
                      ? 'text-amber-700 bg-amber-100 rounded-xs'
                      : 'text-emerald-700 bg-emerald-50 rounded-xs';
                  } else if (isCurrent) {
                    cls =
                      'text-white bg-[#0284C7] rounded-xs px-0.5 underline decoration-2 decoration-[#FFE500]';
                  }

                  return (
                    <span key={idx} className={cls}>
                      {ch === ' ' && isCurrent ? '␣' : ch}
                    </span>
                  );
                })}
              </div>

              {/* Explicit Finger & Technique Callout (Dual-coded: text + color, never hue-only) */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <div className="flex items-center gap-2 font-semibold text-slate-800">
                  <span
                    className="w-3 h-3 rounded-sm shrink-0"
                    style={{backgroundColor: targetFingerMeta.colorHex}}
                  />
                  <span>
                    Next Key:{' '}
                    <strong className="font-mono text-[#0284C7]">
                      {targetChar === ' ' ? 'SPACEBAR' : `[${targetChar}]`}
                    </strong>{' '}
                    · Use <strong>{targetFingerMeta.label}</strong>
                    {targetKeyInfo.needsShift ? ' + Hold Shift' : ''}
                  </span>
                </div>
                <span className="text-slate-500">{activeDrill.tip}</span>
              </div>

              {/* Virtual Interactive QWERTY Keyboard & Hand Guide */}
              {showKeyboardGuide && (
                <div className="space-y-4 pt-2">
                  <div className="p-3 sm:p-4 rounded-2xl bg-[#0F172A] border border-slate-800 space-y-1.5 overflow-x-auto">
                    {KEYBOARD_ROWS.map((row, rIdx) => (
                      <div key={rIdx} className="flex justify-center gap-1 sm:gap-1.5 min-w-[540px]">
                        {row.map((kDef) => {
                          const isTarget =
                            kDef.code === targetKeyInfo.baseCode ||
                            (targetKeyInfo.needsShift &&
                              (kDef.code === 'SHIFT_L' || kDef.code === 'SHIFT_R'));
                          const isFlashing =
                            flashKey && flashKey.code === kDef.code;
                          const fColor = FINGER_META[kDef.finger].colorHex;

                          return (
                            <div
                              key={kDef.code}
                              style={{
                                flex: kDef.widthUnits || 1,
                                borderColor: isTarget ? '#FFE500' : fColor,
                              }}
                              className={`h-10 sm:h-11 rounded-lg border-b-4 flex flex-col items-center justify-center text-xs font-mono font-bold select-none transition-transform duration-75 ${
                                isFlashing
                                  ? flashKey.ok
                                    ? 'bg-emerald-500 text-white scale-95'
                                    : 'bg-rose-600 text-white scale-95'
                                  : isTarget
                                    ? 'bg-[#0284C7] text-white ring-2 ring-[#FFE500] -translate-y-0.5'
                                    : 'bg-slate-800 text-slate-200'
                              }`}
                            >
                              {kDef.shiftLabel && (
                                <span className="text-[9px] text-slate-400 leading-none">
                                  {kDef.shiftLabel}
                                </span>
                              )}
                              <span>{kDef.label}</span>
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>

                  {/* Dual-Hand Finger Diagram */}
                  <div className="grid grid-cols-2 sm:grid-cols-9 gap-1.5 text-center">
                    {(Object.keys(FINGER_META) as TypingFingerId[]).map((fid) => {
                      const meta = FINGER_META[fid];
                      const active = targetKeyInfo.finger === fid;
                      return (
                        <div
                          key={fid}
                          className={`p-2 rounded-lg border text-[11px] transition-all ${
                            active
                              ? 'bg-[#0A2249] text-white border-[#0284C7] font-bold shadow-xs'
                              : 'bg-[#F8FAFC] text-slate-600 border-slate-200'
                          }`}
                        >
                          <div
                            className="w-full h-1.5 rounded-full mb-1"
                            style={{backgroundColor: meta.colorHex}}
                          />
                          <div className="truncate">{meta.shortLabel}</div>
                          <div className="font-mono text-[10px] opacity-80">
                            {meta.homeKey}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: FALLING STARS TYPING GAME */}
      {tab === 'game' && (
        <FallingStarsTypingGame
          onCompleteGame={async (wpm, accuracy, stars, score, durationSeconds) => {
            try {
              const res = await completeTypingSession(memberToken, {
                lessonId: 'tc_game_falling_stars',
                label: 'Falling Stars',
                wpm,
                accuracy,
                stars,
                score,
                durationSeconds,
                weakKeys: {},
                fingerStats: {},
              });
              setTypingState(res.typingState);
              onSocialStateUpdate(res.socialState);
              return res.message;
            } catch (err) {
              return err instanceof Error ? err.message : 'Score recorded.';
            }
          }}
        />
      )}

      {/* TAB 4: SKILLS SYSTEM, RECHARTS ANALYTICS & SCHOOL LEADERBOARD */}
      {tab === 'skills' && (
        <div className="space-y-5">
          {/* KPI Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div className="fk-card rounded-2xl p-4">
              <div className="text-xs text-slate-500">Total Earned Stars</div>
              <div className="font-mono tabular-nums text-2xl font-extrabold text-amber-600 mt-1">
                {typingState?.totalStars ?? 0}
              </div>
            </div>
            <div className="fk-card rounded-2xl p-4">
              <div className="text-xs text-slate-500">Average Speed</div>
              <div className="font-mono tabular-nums text-2xl font-extrabold text-[#2874F0] mt-1">
                {typingState?.avgWpm ?? 0} WPM
              </div>
            </div>
            <div className="fk-card rounded-2xl p-4">
              <div className="text-xs text-slate-500">Practice Sessions</div>
              <div className="font-mono tabular-nums text-2xl font-extrabold text-slate-900 mt-1">
                {typingState?.totalSessions ?? 0}
              </div>
            </div>
            <div className="fk-card rounded-2xl p-4">
              <div className="text-xs text-slate-500">Practice Time</div>
              <div className="font-mono tabular-nums text-2xl font-extrabold text-emerald-700 mt-1">
                {Math.max(0, Math.round((typingState?.totalSecondsPracticed || 0) / 60))}{' '}
                min
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* WPM & Accuracy Chart */}
            <div className="lg:col-span-7 fk-card rounded-2xl p-5 space-y-3">
              <h3 className="text-base font-bold text-slate-900">
                WPM &amp; Accuracy Skill Progression
              </h3>
              {(typingState?.recentHistory || []).length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-slate-500 bg-slate-50 rounded-xl">
                  Complete any TypingClub lesson or game to chart your speed growth.
                </div>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={typingState?.recentHistory || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="label" tick={{fontSize: 11}} />
                      <YAxis tick={{fontSize: 11}} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="wpm"
                        name="Speed (WPM)"
                        stroke="#0284C7"
                        fill="#BAE6FD"
                      />
                      <Area
                        type="monotone"
                        dataKey="accuracy"
                        name="Accuracy (%)"
                        stroke="#10B981"
                        fill="#D1FAE5"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* 10-Finger Precision Breakdown */}
            <div className="lg:col-span-5 fk-card rounded-2xl p-5 space-y-3">
              <h3 className="text-base font-bold text-slate-900">
                10-Finger Precision Breakdown
              </h3>
              <div className="space-y-2">
                {(Object.keys(FINGER_META) as TypingFingerId[]).map((fid) => {
                  const meta = FINGER_META[fid];
                  const st = typingState?.fingerStats?.[fid] || {hits: 0, misses: 0};
                  const total = st.hits + st.misses;
                  const pct = total > 0 ? Math.round((st.hits / total) * 100) : 100;
                  return (
                    <div key={fid} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-slate-800">
                          {meta.shortLabel} ({meta.homeKey})
                        </span>
                        <span className="font-mono tabular-nums text-slate-600">
                          {pct}% ({total} keys)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: meta.colorHex,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Achievement Badges */}
            <div className="lg:col-span-6 fk-card rounded-2xl p-5 space-y-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Award className="w-4 h-4 text-[#2874F0]" />
                <span>Skill Certificates &amp; Badges</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  {
                    title: 'Home Row Certified',
                    desc: 'Complete 3+ sessions',
                    unlocked: (typingState?.totalSessions || 0) >= 3,
                  },
                  {
                    title: 'Star Collector',
                    desc: 'Earn 15+ total stars',
                    unlocked: (typingState?.totalStars || 0) >= 15,
                  },
                  {
                    title: '40 WPM Sprinter',
                    desc: 'Reach 40+ WPM best speed',
                    unlocked: (typingState?.bestWpm || 0) >= 40,
                  },
                  {
                    title: 'Precision Hawk',
                    desc: 'Hold 95%+ average accuracy',
                    unlocked:
                      (typingState?.totalSessions || 0) > 0 &&
                      (typingState?.avgAccuracy || 0) >= 95,
                  },
                ].map((badge) => (
                  <div
                    key={badge.title}
                    className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                      badge.unlocked
                        ? 'bg-emerald-50 border-emerald-200'
                        : 'bg-slate-50 border-slate-200 opacity-70'
                    }`}
                  >
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        badge.unlocked ? 'text-emerald-600' : 'text-slate-400'
                      }`}
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        {badge.title}
                      </div>
                      <div className="text-[11px] text-slate-600">{badge.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Classroom / World Typing Leaderboard */}
            <div className="lg:col-span-6 fk-card rounded-2xl p-5 space-y-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" />
                <span>TypingClub School &amp; Class Ranking</span>
              </h3>
              <div className="divide-y divide-slate-100">
                {(typingState?.leaderboard || []).slice(0, 6).map((row, idx) => (
                  <div
                    key={row.profileId}
                    className="py-2 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono font-bold text-slate-500 w-5">
                        #{idx + 1}
                      </span>
                      <span className="font-bold text-slate-900">{row.name}</span>
                    </div>
                    <div className="flex items-center gap-3 font-mono tabular-nums text-slate-700">
                      <span>{row.totalStars} ★</span>
                      <span className="text-[#2874F0] font-bold">
                        {row.avgWpm} WPM
                      </span>
                      <span>{row.accuracyAvg}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: SCHOOL EDITION & CERTIFICATE */}
      {tab === 'school' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 fk-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-[#2874F0]" />
                <span>School Edition · Class Ranking</span>
              </h3>
              <span className="text-xs font-mono text-slate-500">
                {typingState?.leaderboard.length ?? 0} Active Students
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {(typingState?.leaderboard || []).map((row, idx) => (
                <div
                  key={row.profileId}
                  className="py-2.5 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-bold text-slate-500 w-5">
                      #{idx + 1}
                    </span>
                    <span className="font-bold text-slate-900">{row.name}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono tabular-nums text-slate-700">
                    <span>{row.totalStars} ★</span>
                    <span className="text-[#2874F0] font-bold">
                      {row.avgWpm} WPM
                    </span>
                    <span>{row.accuracyAvg}%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 fk-plus-banner text-white rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-widest text-sky-200">
                RAINAKSH WORLD · TypingClub Certificate
              </span>
              <Award className="w-6 h-6 text-[#FFE500]" />
            </div>
            <div className="space-y-1">
              <div className="text-xs text-sky-200">Awarded to</div>
              <div className="font-display text-2xl font-extrabold text-white">
                {playerName}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-white/15 font-mono tabular-nums">
              <div>
                <div className="text-[11px] text-sky-200">Peak Speed</div>
                <div className="text-lg font-extrabold text-[#FFE500]">
                  {typingState?.bestWpm ?? 0} WPM
                </div>
              </div>
              <div>
                <div className="text-[11px] text-sky-200">Accuracy</div>
                <div className="text-lg font-extrabold text-emerald-300">
                  {typingState?.avgAccuracy ?? 100}%
                </div>
              </div>
              <div>
                <div className="text-[11px] text-sky-200">Stars Earned</div>
                <div className="text-lg font-extrabold text-white">
                  {typingState?.totalStars ?? 0} ★
                </div>
              </div>
            </div>
            <p className="text-xs text-sky-100/85">
              Complete Stage 5 fluency lessons with 95%+ accuracy to achieve Master Typist certification.
            </p>
          </div>
        </div>
      )}

      {/* TAB 7: TYPING STORE & STAR REWARDS */}
      {tab === 'store' && (
        <div className="fk-card rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-[#FB641B]" />
                <span>TypingClub Store &amp; Milestone Unlocks</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Every completed TypingClub lesson awards Orange Coins and EXP directly to your RAINAKSH WORLD wallet.
              </p>
            </div>
            {onOpenShop && (
              <button
                type="button"
                onClick={onOpenShop}
                className="btn-3d-orange px-4 py-2 rounded-xl text-white text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0"
              >
                Open World Gold Shop
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {[
              {
                name: 'Home Row Novice',
                req: '5 Stars',
                unlocked: (typingState?.totalStars ?? 0) >= 5,
                reward: '+25 Bonus Coins per 5★',
              },
              {
                name: '30 WPM Pace Setter',
                req: '30+ WPM',
                unlocked: (typingState?.bestWpm ?? 0) >= 30,
                reward: 'Speed Tier Unlocked',
              },
              {
                name: 'Precision Typist',
                req: '96%+ Accuracy',
                unlocked:
                  (typingState?.totalSessions ?? 0) > 0 &&
                  (typingState?.avgAccuracy ?? 0) >= 96,
                reward: 'Accuracy Honor Frame',
              },
              {
                name: '50★ Grandmaster',
                req: '50 Stars',
                unlocked: (typingState?.totalStars ?? 0) >= 50,
                reward: 'Master Typist Crest',
              },
            ].map((item) => (
              <div
                key={item.name}
                className={`fk-card-hover p-4 rounded-xl border space-y-2 ${
                  item.unlocked
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : 'bg-[#F8FAFC] border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-slate-900">{item.name}</span>
                  <span
                    className={
                      item.unlocked ? 'text-emerald-700' : 'text-slate-400'
                    }
                  >
                    {item.unlocked ? 'Unlocked' : item.req}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600">{item.reward}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: CUSTOM DRILL CREATOR */}
      {tab === 'custom' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleCreateCustomDrill}
            className="lg:col-span-5 fk-card rounded-2xl p-5 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">
              Create Custom Typing Lesson
            </h3>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Drill Title
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={48}
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="e.g. Python Loops Practice"
                className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Practice Paragraph (10–500 chars)
              </label>
              <textarea
                rows={4}
                required
                minLength={10}
                maxLength={500}
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
                placeholder="Paste any paragraph, essay, or code snippet to practice..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            {customNotice && (
              <div className="p-2.5 text-xs bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg">
                {customNotice}
              </div>
            )}
            <button
              type="submit"
              disabled={savingCustom}
              className="btn-3d-blue w-full py-2.5 rounded-xl text-white text-sm font-bold cursor-pointer disabled:opacity-50"
            >
              {savingCustom ? 'Saving...' : 'Save Custom Drill'}
            </button>
          </form>

          <div className="lg:col-span-7 fk-card rounded-2xl p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-900">
              Saved Custom Lessons ({typingState?.customDrills.length || 0})
            </h3>
            {(typingState?.customDrills || []).length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-xl">
                Save your first custom typing passage on the left to practice anytime across devices.
              </div>
            ) : (
              <div className="space-y-2.5">
                {(typingState?.customDrills || []).map((drill) => (
                  <div
                    key={drill.id}
                    className="fk-card fk-card-hover p-3.5 rounded-xl flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate">
                        {drill.title}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {drill.text}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        startDrill({
                          id: drill.id,
                          title: drill.title,
                          stageLabel: 'Custom Saved Drill',
                          prompt: drill.text,
                          targetWpm: 35,
                          targetAccuracy: 95,
                          tip: 'Practice your custom passage with consistent rhythm.',
                        })
                      }
                      className="btn-3d-blue inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-bold text-white shrink-0 cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Practice</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function lessonToDrill(lesson: TypingLesson): ActiveDrillSession {
  const idx = TYPING_LESSONS.findIndex((l) => l.id === lesson.id);
  const next = idx >= 0 && idx + 1 < TYPING_LESSONS.length ? TYPING_LESSONS[idx + 1] : null;
  return {
    id: lesson.id,
    title: lesson.title,
    stageLabel: lesson.stageLabel,
    prompt: lesson.prompt,
    targetWpm: lesson.targetWpm,
    targetAccuracy: lesson.targetAccuracy,
    tip: lesson.tip,
    nextLessonId: next?.id,
  };
}

interface FallingWord {
  id: string;
  text: string;
  xPct: number;
  yPct: number;
  speed: number;
}

function FallingStarsTypingGame({
  onCompleteGame,
}: {
  onCompleteGame: (
    wpm: number,
    accuracy: number,
    stars: number,
    score: number,
    durationSeconds: number
  ) => Promise<string>;
}) {
  const [running, setRunning] = useState(false);
  const [words, setWords] = useState<FallingWord[]>([]);
  const [typedInput, setTypedInput] = useState('');
  const [score, setScore] = useState(0);
  const [cleared, setCleared] = useState(0);
  const [combo, setCombo] = useState(1);
  const [lives, setLives] = useState(5);
  const [timeLeft, setTimeLeft] = useState(40);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const wordsRef = useRef<FallingWord[]>([]);

  useEffect(() => {
    wordsRef.current = words;
  }, [words]);

  const startNewGame = () => {
    setRunning(true);
    setScore(0);
    setCleared(0);
    setCombo(1);
    setLives(5);
    setTimeLeft(40);
    setTypedInput('');
    setResultMsg(null);
    setWords([
      {
        id: 'fw_0',
        text: STARRY_GAME_WORDS[0],
        xPct: 24,
        yPct: 8,
        speed: 0.75,
      },
      {
        id: 'fw_1',
        text: STARRY_GAME_WORDS[2],
        xPct: 62,
        yPct: 4,
        speed: 0.85,
      },
    ]);
    window.setTimeout(() => inputRef.current?.focus(), 50);
  };

  useEffect(() => {
    if (!running) return;
    const tickTimer = window.setInterval(() => {
      setWords((prev) => {
        let missed = 0;
        const moved = prev
          .map((w) => ({...w, yPct: w.yPct + w.speed * 1.4}))
          .filter((w) => {
            if (w.yPct >= 88) {
              missed += 1;
              return false;
            }
            return true;
          });

        if (missed > 0) {
          setLives((l) => Math.max(0, l - missed));
          setCombo(1);
        }

        if (moved.length < 4 && Math.random() < 0.25) {
          const randWord =
            STARRY_GAME_WORDS[Math.floor(Math.random() * STARRY_GAME_WORDS.length)];
          moved.push({
            id: `fw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            text: randWord,
            xPct: 12 + Math.floor(Math.random() * 70),
            yPct: 4,
            speed: 0.7 + Math.random() * 0.55,
          });
        }
        return moved;
      });
    }, 120);

    const secTimer = window.setInterval(() => {
      setTimeLeft((t) => Math.max(0, t - 1));
    }, 1000);

    return () => {
      window.clearInterval(tickTimer);
      window.clearInterval(secTimer);
    };
  }, [running]);

  useEffect(() => {
    if (!running) return;
    if (lives <= 0 || timeLeft <= 0) {
      setRunning(false);
      const elapsed = Math.max(5, 40 - timeLeft);
      const estWpm = Math.max(12, Math.round((cleared * 5) / (elapsed / 60)));
      const estAcc = Math.max(70, Math.min(100, 100 - (5 - lives) * 4));
      const stars = Math.min(5, Math.max(1, Math.ceil(cleared / 4)));
      void onCompleteGame(estWpm, estAcc, stars, score, elapsed).then((msg) => {
        setResultMsg(msg);
      });
    }
  }, [running, lives, timeLeft, cleared, score, onCompleteGame]);

  const handleInputChange = (val: string) => {
    const cleaned = val.trim().toLowerCase();
    const hitWord = wordsRef.current.find((w) => w.text === cleaned);
    if (hitWord) {
      setWords((prev) => prev.filter((w) => w.id !== hitWord.id));
      setTypedInput('');
      setCleared((c) => c + 1);
      setScore((s) => s + hitWord.text.length * 15 * combo);
      setCombo((c) => Math.min(5, c + 1));
    } else {
      setTypedInput(val);
    }
  };

  return (
    <div className="fk-card rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#2874F0]" />
            <span>Falling Stars Typing Arcade</span>
          </h3>
          <p className="text-xs text-slate-500">
            Type falling words before they hit the cloud skyline to earn stars &amp; coins.
          </p>
        </div>
        <div className="flex items-center gap-4 font-mono tabular-nums text-xs font-bold">
          <span>Score: {score}</span>
          <span className="text-amber-600">Combo: {combo}x</span>
          <span className="text-rose-600">Lives: {lives}/5</span>
          <span className="text-[#2874F0]">Time: {timeLeft}s</span>
        </div>
      </div>

      <div className="relative h-80 rounded-2xl overflow-hidden bg-gradient-to-b from-[#0A2249] via-[#133A73] to-[#235BA6] border border-sky-900">
        {words.map((w) => (
          <div
            key={w.id}
            style={{left: `${w.xPct}%`, top: `${w.yPct}%`}}
            className="absolute -translate-x-1/2 px-3 py-1 rounded-lg bg-white/95 text-[#0A2249] font-mono text-sm font-extrabold shadow-sm border border-sky-200"
          >
            {w.text}
          </div>
        ))}

        {!running && (
          <div className="absolute inset-0 bg-[#061229]/80 flex flex-col items-center justify-center p-6 text-center text-white space-y-3">
            <Zap className="w-10 h-10 text-[#FFE500]" />
            <h4 className="text-xl font-extrabold">
              {resultMsg ? 'Round Complete!' : 'Defend the Starry Sky'}
            </h4>
            {resultMsg && (
              <p className="text-xs text-emerald-300 max-w-md">{resultMsg}</p>
            )}
            <button
              type="button"
              onClick={startNewGame}
              className="btn-3d-yellow px-6 py-2.5 rounded-xl font-extrabold text-sm cursor-pointer whitespace-nowrap shrink-0"
            >
              {resultMsg ? 'Play Again' : 'Launch Game'}
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-3">
        <input
          ref={inputRef}
          type="text"
          disabled={!running}
          value={typedInput}
          onChange={(e) => handleInputChange(e.target.value)}
          placeholder={
            running
              ? 'Type any falling word here...'
              : 'Press Launch Game above to begin...'
          }
          className="w-full min-h-[44px] px-4 py-2 font-mono text-base border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
        />
        {running && (
          <button
            type="button"
            onClick={() => setRunning(false)}
            className="btn-3d-orange px-4 py-2.5 rounded-xl text-xs font-extrabold text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            End Round
          </button>
        )}
      </div>
    </div>
  );
}
