import {
  Check,
  Coins,
  Copy,
  Crown,
  Dice1,
  Dice2,
  Dice3,
  Dice4,
  Dice5,
  Dice6,
  Gift,
  Mic,
  MicOff,
  Plus,
  Send,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {GameCatalogItem, GIFT_CATALOG} from '../data/weplayCatalog.ts';
import {
  CloudLiveParticipant,
  createGameLobby,
  GameLobbyPlayer,
  GameLobbyRecord,
  joinGameLobby,
  leaveGameLobby,
  removeCloudLiveParticipant,
  sendCloudRoomMessage,
  sendCloudRtcSignal,
  subscribeCloudRoomParticipants,
  subscribeCloudRtcSignals,
  subscribeGameLobby,
  subscribeOpenGameLobbies,
  updateGameLobby,
  upsertCloudLiveParticipant,
} from '../services/cloudRealtimeService.ts';
import {
  completeMiniGame,
  sendGiftAction,
  settleGameWager,
} from '../services/memberService.ts';
import {realtimeArenaService} from '../services/realtimeArenaService.ts';
import {soundService} from '../services/soundService.ts';
import {voiceRtcService} from '../services/voiceRtcService.ts';
import {
  PlatformGameConfig,
  SocialProfile,
  SocialStatePayload,
  WallpaperSettings,
} from '../types.ts';
import {PAGE_WALLPAPER_MAP} from '../utils/pageWallpapers.ts';
import {LiveWallpaper} from './LiveWallpaper.tsx';

export type LudoSeatColor = 'red' | 'green' | 'yellow' | 'blue';

interface SeatTheme {
  color: LudoSeatColor;
  label: string;
  bgClass: string;
  ringClass: string;
  softBgClass: string;
  textClass: string;
  tokenBg: string;
  tokenBorder: string;
  startTrackIndex: number;
  yardOrigin: [number, number]; // [row, col]
  homeColumn: Array<[number, number]>; // 5 colored home stretch squares (progress 51..55)
  homeSlotCenter: [number, number]; // Goal center point (progress 56)
}

const SEATS: SeatTheme[] = [
  {
    color: 'red',
    label: 'Red',
    bgClass: 'bg-rose-600',
    ringClass: 'ring-rose-500',
    softBgClass: 'bg-rose-50 border-rose-200',
    textClass: 'text-rose-700',
    tokenBg: '#E11D48',
    tokenBorder: '#FFE4E6',
    startTrackIndex: 0,
    yardOrigin: [0, 0],
    homeColumn: [
      [7, 1],
      [7, 2],
      [7, 3],
      [7, 4],
      [7, 5],
    ],
    homeSlotCenter: [7, 6.15],
  },
  {
    color: 'green',
    label: 'Green',
    bgClass: 'bg-emerald-600',
    ringClass: 'ring-emerald-500',
    softBgClass: 'bg-emerald-50 border-emerald-200',
    textClass: 'text-emerald-700',
    tokenBg: '#16A34A',
    tokenBorder: '#DCFCE7',
    startTrackIndex: 13,
    yardOrigin: [0, 9],
    homeColumn: [
      [1, 7],
      [2, 7],
      [3, 7],
      [4, 7],
      [5, 7],
    ],
    homeSlotCenter: [6.15, 7],
  },
  {
    color: 'yellow',
    label: 'Yellow',
    bgClass: 'bg-amber-500',
    ringClass: 'ring-amber-400',
    softBgClass: 'bg-amber-50 border-amber-200',
    textClass: 'text-amber-700',
    tokenBg: '#D97706',
    tokenBorder: '#FEF3C7',
    startTrackIndex: 26,
    yardOrigin: [9, 9],
    homeColumn: [
      [7, 13],
      [7, 12],
      [7, 11],
      [7, 10],
      [7, 9],
    ],
    homeSlotCenter: [7, 7.85],
  },
  {
    color: 'blue',
    label: 'Blue',
    bgClass: 'bg-blue-600',
    ringClass: 'ring-blue-500',
    softBgClass: 'bg-blue-50 border-blue-200',
    textClass: 'text-blue-700',
    tokenBg: '#2563EB',
    tokenBorder: '#DBEAFE',
    startTrackIndex: 39,
    yardOrigin: [9, 0],
    homeColumn: [
      [13, 7],
      [12, 7],
      [11, 7],
      [10, 7],
      [9, 7],
    ],
    homeSlotCenter: [7.85, 7],
  },
];

// 52-cell clockwise outer track on 15x15 Ludo grid ([row, col], 0-indexed)
const MAIN_TRACK: Array<[number, number]> = [
  [6, 1], // 0 Red start (safe)
  [6, 2],
  [6, 3],
  [6, 4],
  [6, 5],
  [5, 6],
  [4, 6],
  [3, 6],
  [2, 6], // 8 Star safe
  [1, 6],
  [0, 6],
  [0, 7],
  [0, 8],
  [1, 8], // 13 Green start (safe)
  [2, 8],
  [3, 8],
  [4, 8],
  [5, 8],
  [6, 9],
  [6, 10],
  [6, 11],
  [6, 12], // 21 Star safe
  [6, 13],
  [6, 14],
  [7, 14],
  [8, 14],
  [8, 13], // 26 Yellow start (safe)
  [8, 12],
  [8, 11],
  [8, 10],
  [8, 9],
  [9, 8],
  [10, 8],
  [11, 8],
  [12, 8], // 34 Star safe
  [13, 8],
  [14, 8],
  [14, 7],
  [14, 6],
  [13, 6], // 39 Blue start (safe)
  [12, 6],
  [11, 6],
  [10, 6],
  [9, 6],
  [8, 5],
  [8, 4],
  [8, 3],
  [8, 2], // 47 Star safe
  [8, 1],
  [8, 0],
  [7, 0],
  [6, 0],
];

const SAFE_TRACK_INDICES = new Set<number>([0, 8, 13, 21, 26, 34, 39, 47]);
const STAR_INDICES = new Set<number>([8, 21, 34, 47]);
const WAGER_PRESETS = [0, 50, 100, 250, 500];

const YARD_OFFSETS: Array<[number, number]> = [
  [1.65, 1.65],
  [1.65, 3.35],
  [3.35, 1.65],
  [3.35, 3.35],
];

interface LudoMatchState {
  mode: 'free' | 'coins';
  entryFee: number;
  potCoins: number;
  roundNumber: number;
  turnSeatIndex: number;
  turnPhase: 'roll' | 'move' | 'finished';
  diceValue: number;
  consecutiveSixes: number;
  tokens: Record<string, [number, number, number, number]>;
  stakesPaid: Record<string, boolean>;
  winnerProfileId: string;
  winnerName: string;
  lastEventText: string;
}

function normalizeLudoState(
  raw: Record<string, unknown> | undefined,
  players: GameLobbyPlayer[]
): LudoMatchState {
  const mode = raw?.mode === 'coins' ? 'coins' : 'free';
  const entryFee = Math.max(0, Number(raw?.entryFee) || 0);
  const roundNumber = Math.max(1, Number(raw?.roundNumber) || 1);
  const turnPhaseRaw = String(raw?.turnPhase || 'roll');
  const turnPhase: LudoMatchState['turnPhase'] =
    turnPhaseRaw === 'move' || turnPhaseRaw === 'finished' ? turnPhaseRaw : 'roll';
  const turnSeatIndex =
    players.length > 0
      ? Math.max(0, Number(raw?.turnSeatIndex) || 0) % players.length
      : 0;
  const rawTokens =
    raw?.tokens && typeof raw.tokens === 'object'
      ? (raw.tokens as Record<string, unknown>)
      : {};
  const tokens: Record<string, [number, number, number, number]> = {};
  for (const pl of players) {
    const arr = rawTokens[pl.profileId];
    if (Array.isArray(arr) && arr.length === 4) {
      tokens[pl.profileId] = [
        Number(arr[0] ?? -1),
        Number(arr[1] ?? -1),
        Number(arr[2] ?? -1),
        Number(arr[3] ?? -1),
      ];
    } else {
      tokens[pl.profileId] = [-1, -1, -1, -1];
    }
  }
  const stakesPaidRaw =
    raw?.stakesPaid && typeof raw.stakesPaid === 'object'
      ? (raw.stakesPaid as Record<string, boolean>)
      : {};
  return {
    mode,
    entryFee,
    potCoins: Math.max(0, Number(raw?.potCoins) || entryFee * players.length),
    roundNumber,
    turnSeatIndex,
    turnPhase,
    diceValue: Math.max(1, Math.min(6, Number(raw?.diceValue) || 6)),
    consecutiveSixes: Math.max(0, Number(raw?.consecutiveSixes) || 0),
    tokens,
    stakesPaid: stakesPaidRaw,
    winnerProfileId: String(raw?.winnerProfileId || ''),
    winnerName: String(raw?.winnerName || ''),
    lastEventText: String(raw?.lastEventText || 'Waiting for players to roll!'),
  };
}

function getMovableTokenIndices(
  playerTokens: [number, number, number, number],
  dice: number
): number[] {
  const indices: number[] = [];
  for (let i = 0; i < 4; i++) {
    const pos = playerTokens[i];
    if (pos === 56) continue;
    if (pos === -1) {
      if (dice === 6) indices.push(i);
    } else if (pos + dice <= 56) {
      indices.push(i);
    }
  }
  return indices;
}

function toGlobalTrackIndex(seatIndex: number, step: number): number | null {
  if (step < 0 || step > 50) return null;
  const seat = SEATS[seatIndex % 4];
  return (seat.startTrackIndex + step) % 52;
}

function getBoardCoordForToken(
  seatIndex: number,
  tokenIndex: number,
  step: number
): [number, number] {
  const seat = SEATS[seatIndex % 4];
  if (step < 0) {
    const off = YARD_OFFSETS[tokenIndex % 4];
    return [seat.yardOrigin[0] + off[0], seat.yardOrigin[1] + off[1]];
  }
  if (step <= 50) {
    const idx = (seat.startTrackIndex + step) % 52;
    return MAIN_TRACK[idx];
  }
  if (step <= 55) {
    return seat.homeColumn[step - 51];
  }
  return seat.homeSlotCenter;
}

function renderDiceIcon(val: number, rolling: boolean) {
  const cls = `w-6 h-6 sm:w-7 sm:h-7 ${rolling ? 'animate-spin' : ''}`;
  switch (val) {
    case 1:
      return <Dice1 className={cls} />;
    case 2:
      return <Dice2 className={cls} />;
    case 3:
      return <Dice3 className={cls} />;
    case 4:
      return <Dice4 className={cls} />;
    case 5:
      return <Dice5 className={cls} />;
    default:
      return <Dice6 className={cls} />;
  }
}

export interface MultiplayerLudoModalProps {
  game: PlatformGameConfig | GameCatalogItem;
  activeProfile: SocialProfile;
  memberToken: string | null;
  wallpaperSettings?: WallpaperSettings;
  onStateUpdate: (state: SocialStatePayload) => void;
  onClose: () => void;
}

export function MultiplayerLudoModal({
  game,
  activeProfile,
  memberToken,
  wallpaperSettings,
  onStateUpdate,
  onClose,
}: MultiplayerLudoModalProps) {
  const [selectedEntryFee, setSelectedEntryFee] = useState<number>(0);
  const [lobby, setLobby] = useState<GameLobbyRecord | null>(null);
  const [openLobbies, setOpenLobbies] = useState<GameLobbyRecord[]>([]);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [lobbyBusy, setLobbyBusy] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const [rollingAnim, setRollingAnim] = useState(false);
  const [chatText, setChatText] = useState('');
  const [rightTab, setRightTab] = useState<'chat' | 'gift'>('chat');

  // Voice RTC inside Ludo Table
  const [micJoined, setMicJoined] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [speakingLevel, setSpeakingLevel] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceParticipants, setVoiceParticipants] = useState<CloudLiveParticipant[]>([]);
  const [connectedVoicePeers, setConnectedVoicePeers] = useState<string[]>([]);

  // Inline Gift Drawer inside Ludo Table
  const [giftRecipientId, setGiftRecipientId] = useState<string>('');
  const [giftKey, setGiftKey] = useState<string>(GIFT_CATALOG[0]?.key || 'golden_rose');
  const [giftQty, setGiftQty] = useState<number>(1);
  const [giftBusy, setGiftBusy] = useState(false);
  const [giftFeedback, setGiftFeedback] = useState<string | null>(null);

  const [walletNotice, setWalletNotice] = useState<string | null>(null);

  const stakedRoundsRef = useRef<Set<string>>(new Set());
  const claimedWinRoundsRef = useRef<Set<string>>(new Set());
  const lobbyRef = useRef<GameLobbyRecord | null>(null);
  lobbyRef.current = lobby;

  const stableClientId = useMemo(
    () =>
      `ludo_${activeProfile.profileId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 22)}_${realtimeArenaService
        .getClientId()
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 14)}`,
    [activeProfile.profileId]
  );

  // Subscribe to Open 4-Player Ludo Tables
  useEffect(() => {
    const unsub = subscribeOpenGameLobbies((rows) => {
      setOpenLobbies(rows);
    }, 'ludo');
    return () => unsub();
  }, []);

  // Subscribe to Active Ludo Table (Firestore + WS)
  useEffect(() => {
    const roomCode = lobby?.roomCode;
    if (!roomCode) return;

    const unsubCloud = subscribeGameLobby(roomCode, (remote) => {
      if (!remote) {
        setLobby(null);
        return;
      }
      setLobby(remote);
    });

    const unsubWs = realtimeArenaService.subscribeGameSync((evt) => {
      if (evt.roomCode === roomCode && evt.lobby) {
        // Firestore listener handles canonical merge cleanly; trigger light audio feedback on turn updates
        soundService.playNav();
      }
    });

    return () => {
      unsubCloud();
      unsubWs();
    };
  }, [lobby?.roomCode]);

  // Leave lobby cleanly on unmount
  useEffect(() => {
    return () => {
      const current = lobbyRef.current;
      if (current && activeProfile.profileId) {
        void leaveGameLobby(current.roomCode, activeProfile.profileId);
      }
    };
  }, [activeProfile.profileId]);

  const ludoState = useMemo(
    () => (lobby ? normalizeLudoState(lobby.state, lobby.players) : null),
    [lobby]
  );

  // Automatic stake deduction on match start & winner coin pot payout on finish (runs once per round)
  useEffect(() => {
    if (!lobby || !ludoState) return;
    const roundKey = `${lobby.roomCode}_r${ludoState.roundNumber}`;

    if (
      lobby.status === 'playing' &&
      ludoState.mode === 'coins' &&
      ludoState.entryFee > 0 &&
      !stakedRoundsRef.current.has(roundKey)
    ) {
      const isSeated = lobby.players.some((p) => p.profileId === activeProfile.profileId);
      if (isSeated) {
        stakedRoundsRef.current.add(roundKey);
        void settleGameWager(memberToken, {
          deltaCoins: -ludoState.entryFee,
          expGain: 10,
          charmGain: 5,
          reason: `Ludo Match ${lobby.roomCode} Entry`,
        })
          .then((res) => {
            onStateUpdate(res.state);
            setWalletNotice(`Staked ${ludoState.entryFee} Coins into Pot!`);
          })
          .catch((err) => {
            setLobbyError(
              err instanceof Error ? err.message : 'Coin wager check failed.'
            );
          });
      }
    }

    if (
      lobby.status === 'finished' &&
      ludoState.winnerProfileId === activeProfile.profileId &&
      !claimedWinRoundsRef.current.has(roundKey)
    ) {
      claimedWinRoundsRef.current.add(roundKey);
      const pot =
        ludoState.mode === 'coins' && ludoState.potCoins > 0
          ? ludoState.potCoins
          : Math.max(game.coinReward || 35, 35);
      if (ludoState.mode === 'coins' && pot > 0) {
        void settleGameWager(memberToken, {
          deltaCoins: pot,
          expGain: 65,
          charmGain: 40,
          reason: `Ludo Champion Pot (${lobby.roomCode})`,
        })
          .then((res) => {
            onStateUpdate(res.state);
            soundService.playReward();
            setWalletNotice(`You won +${pot.toLocaleString()} Orange Coins & +65 EXP!`);
          })
          .catch(() => {});
      } else {
        void completeMiniGame(memberToken, 'ludo')
          .then((res) => {
            onStateUpdate(res.state);
            soundService.playReward();
            setWalletNotice(res.message);
          })
          .catch(() => {});
      }
    }
  }, [
    lobby,
    ludoState,
    activeProfile.profileId,
    memberToken,
    onStateUpdate,
    game.coinReward,
  ]);

  // Real-Time WebRTC Voice Chat synced to `ludo_${lobby.roomCode}`
  const voiceRoomKey = lobby ? `ludo_${lobby.roomCode}` : '';

  useEffect(() => {
    if (!voiceRoomKey) {
      voiceRtcService.disconnectAll();
      setMicJoined(false);
      setVoiceParticipants([]);
      setConnectedVoicePeers([]);
      return;
    }

    realtimeArenaService.connect(activeProfile, voiceRoomKey);

    voiceRtcService.configure(
      stableClientId,
      (toClientId, kind, payload) => {
        const sentWs = realtimeArenaService.sendRtcSignal(toClientId, kind, payload);
        if (!sentWs) {
          void sendCloudRtcSignal(voiceRoomKey, {
            fromClientId: stableClientId,
            fromProfileId: activeProfile.profileId,
            fromName: activeProfile.name,
            toClientId,
            kind,
            payload,
          });
        }
      },
      (micOn, speaking, level) => {
        setSpeakingLevel(level);
        setIsSpeaking(speaking);
        realtimeArenaService.sendVoiceState(micOn, speaking, level);
        void upsertCloudLiveParticipant(voiceRoomKey, {
          clientId: stableClientId,
          profileId: activeProfile.profileId,
          name: activeProfile.name,
          badge: activeProfile.badge,
          level: activeProfile.level,
          avatarUrl: activeProfile.avatarUrl || '',
          micActive: micOn,
          isSpeaking: speaking,
          audioLevel: level,
          x: 0,
          z: 0,
          rotationY: 0,
          action: micOn ? 'ludo_mic' : 'ludo_listen',
        });
      },
      (peers) => setConnectedVoicePeers(peers)
    );

    const publishPresence = () => {
      void upsertCloudLiveParticipant(voiceRoomKey, {
        clientId: stableClientId,
        profileId: activeProfile.profileId,
        name: activeProfile.name,
        badge: activeProfile.badge,
        level: activeProfile.level,
        avatarUrl: activeProfile.avatarUrl || '',
        micActive: voiceRtcService.isMicOn(),
        isSpeaking: false,
        audioLevel: 0,
        x: 0,
        z: 0,
        rotationY: 0,
        action: voiceRtcService.isMicOn() ? 'ludo_mic' : 'ludo_listen',
      });
    };
    publishPresence();
    const hb = window.setInterval(publishPresence, 18000);

    const unsubParts = subscribeCloudRoomParticipants(voiceRoomKey, (parts) => {
      setVoiceParticipants(parts);
      voiceRtcService.syncPeers(parts.map((p) => p.clientId));
    });
    const unsubCloudRtc = subscribeCloudRtcSignals(voiceRoomKey, stableClientId, (sig) => {
      void voiceRtcService.handleSignal(sig.fromClientId, sig.kind, sig.payload);
    });
    const unsubWsRtc = realtimeArenaService.subscribeRtcSignals((sig) => {
      void voiceRtcService.handleSignal(sig.fromClientId, sig.kind, sig.payload);
    });
    const unsubWsVoice = realtimeArenaService.subscribeVoiceState((evt) => {
      setVoiceParticipants((prev) =>
        prev.map((p) =>
          p.profileId === evt.profileId || p.clientId === evt.clientId
            ? {
                ...p,
                micActive: evt.micActive,
                isSpeaking: evt.isSpeaking,
                audioLevel: evt.audioLevel,
              }
            : p
        )
      );
    });

    return () => {
      window.clearInterval(hb);
      unsubParts();
      unsubCloudRtc();
      unsubWsRtc();
      unsubWsVoice();
      voiceRtcService.disconnectAll();
      setMicJoined(false);
      void removeCloudLiveParticipant(voiceRoomKey, stableClientId);
    };
  }, [voiceRoomKey, stableClientId, activeProfile]);

  const handleToggleMic = async () => {
    if (!voiceRoomKey) return;
    setMicError(null);
    if (micJoined) {
      voiceRtcService.stopMic();
      setMicJoined(false);
      setSpeakingLevel(0);
      setIsSpeaking(false);
      return;
    }
    const res = await voiceRtcService.startMic();
    if (!res.ok) {
      setMicError(res.error || 'Could not enable microphone.');
      return;
    }
    setMicJoined(true);
    void sendCloudRoomMessage(
      voiceRoomKey,
      activeProfile,
      `${activeProfile.name} turned on live Ludo voice mic.`,
      'system'
    ).catch(() => {});
  };

  const handleToggleDeafen = () => {
    const next = !deafened;
    setDeafened(next);
    voiceRtcService.setDeafened(next);
  };

  // Auto-select first opponent as gift target
  useEffect(() => {
    if (!lobby) return;
    const opponents = lobby.players.filter((p) => p.profileId !== activeProfile.profileId);
    if (opponents.length > 0 && !opponents.some((o) => o.profileId === giftRecipientId)) {
      setGiftRecipientId(opponents[0].profileId);
    }
  }, [lobby, activeProfile.profileId, giftRecipientId]);

  const handleCreateLudoTable = async () => {
    if (selectedEntryFee > 0 && activeProfile.orangeCoins < selectedEntryFee) {
      setLobbyError(
        `Need ${selectedEntryFee} Orange Coins to host this wager table (you have ${activeProfile.orangeCoins}).`
      );
      return;
    }
    setLobbyBusy(true);
    setLobbyError(null);
    try {
      const initialLudoState: Record<string, unknown> = {
        mode: selectedEntryFee > 0 ? 'coins' : 'free',
        entryFee: selectedEntryFee,
        potCoins: selectedEntryFee,
        roundNumber: 1,
        turnSeatIndex: 0,
        turnPhase: 'roll',
        diceValue: 6,
        consecutiveSixes: 0,
        tokens: {[activeProfile.profileId]: [-1, -1, -1, -1]},
        stakesPaid: {},
        winnerProfileId: '',
        winnerName: '',
        lastEventText: `${activeProfile.name} opened a ${
          selectedEntryFee > 0 ? `${selectedEntryFee} Coins` : 'Free'
        } 4-Player Ludo table!`,
      };
      const created = await createGameLobby(
        'ludo',
        '4-Player Live Ludo',
        activeProfile,
        initialLudoState
      );
      setLobby(created);
      soundService.playSuccess();
    } catch (err) {
      setLobbyError(err instanceof Error ? err.message : 'Could not create Ludo table.');
    } finally {
      setLobbyBusy(false);
    }
  };

  const handleJoinLudoTable = async (codeOverride?: string, previewFee = 0) => {
    const code = (codeOverride || joinCodeInput).trim().toUpperCase();
    if (!code) {
      setLobbyError('Enter a Room Code or tap an open Ludo table.');
      return;
    }
    if (previewFee > 0 && activeProfile.orangeCoins < previewFee) {
      setLobbyError(
        `This table requires ${previewFee} Orange Coins to join (you have ${activeProfile.orangeCoins}).`
      );
      return;
    }
    setLobbyBusy(true);
    setLobbyError(null);
    try {
      const joined = await joinGameLobby(code, activeProfile);
      const jEntry = Number(joined.state?.entryFee || 0);
      if (jEntry > 0 && activeProfile.orangeCoins < jEntry) {
        await leaveGameLobby(joined.roomCode, activeProfile.profileId);
        throw new Error(`This wager table needs ${jEntry} Orange Coins.`);
      }
      setLobby(joined);
      setJoinCodeInput('');
      soundService.playSuccess();
    } catch (err) {
      setLobbyError(err instanceof Error ? err.message : 'Could not join Ludo table.');
    } finally {
      setLobbyBusy(false);
    }
  };

  const handleLeaveTable = async () => {
    if (!lobby) return;
    const code = lobby.roomCode;
    voiceRtcService.disconnectAll();
    setMicJoined(false);
    setLobby(null);
    setWalletNotice(null);
    await leaveGameLobby(code, activeProfile.profileId);
  };

  const handleCopyCode = () => {
    if (!lobby || typeof navigator === 'undefined' || !navigator.clipboard) return;
    void navigator.clipboard.writeText(lobby.roomCode);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleStartMatch = async (roundIncrement = false) => {
    if (!lobby || !ludoState) return;
    if (ludoState.mode === 'coins' && lobby.players.length < 2) {
      setLobbyError('Coin wager match needs at least 2 real players seated at the table!');
      return;
    }
    if (ludoState.mode === 'coins' && activeProfile.orangeCoins < ludoState.entryFee) {
      setLobbyError(`You need ${ludoState.entryFee} Orange Coins to start this wager match.`);
      return;
    }
    setLobbyError(null);
    const nextTokens: Record<string, [number, number, number, number]> = {};
    for (const pl of lobby.players) {
      nextTokens[pl.profileId] = [-1, -1, -1, -1];
    }
    const nextRound = roundIncrement ? ludoState.roundNumber + 1 : ludoState.roundNumber;
    const potCoins = ludoState.entryFee * lobby.players.length;

    const updated = await updateGameLobby(lobby.roomCode, (cur) => ({
      status: 'playing',
      state: {
        ...cur.state,
        mode: ludoState.mode,
        entryFee: ludoState.entryFee,
        potCoins,
        roundNumber: nextRound,
        turnSeatIndex: 0,
        turnPhase: 'roll',
        diceValue: 6,
        consecutiveSixes: 0,
        tokens: nextTokens,
        winnerProfileId: '',
        winnerName: '',
        lastEventText: `Round ${nextRound} started with ${lobby.players.length} real player(s)! ${lobby.players[0].name}'s roll.`,
      },
      chat: [
        ...cur.chat.slice(-28),
        {
          id: `lchat_${Date.now()}`,
          senderProfileId: activeProfile.profileId,
          senderName: activeProfile.name,
          text: `Started Round ${nextRound}${
            ludoState.mode === 'coins' ? ` (Pot: ${potCoins} Coins)` : ' (Free Match)'
          }!`,
          createdAt: new Date().toISOString(),
        },
      ],
    }));
    if (updated) {
      setLobby(updated);
      realtimeArenaService.sendGameSync(updated.roomCode, {status: updated.status});
      soundService.playPopupOpen();
    }
  };

  const mySeatIndex = useMemo(() => {
    if (!lobby) return -1;
    return lobby.players.findIndex((p) => p.profileId === activeProfile.profileId);
  }, [lobby, activeProfile.profileId]);

  const currentTurnPlayer = useMemo(() => {
    if (!lobby || !ludoState || lobby.players.length === 0) return null;
    return lobby.players[ludoState.turnSeatIndex % lobby.players.length] || null;
  }, [lobby, ludoState]);

  const isMyTurn = Boolean(
    lobby?.status === 'playing' &&
      currentTurnPlayer &&
      currentTurnPlayer.profileId === activeProfile.profileId
  );

  const myTokens = useMemo<[number, number, number, number]>(() => {
    if (!ludoState) return [-1, -1, -1, -1];
    return ludoState.tokens[activeProfile.profileId] || [-1, -1, -1, -1];
  }, [ludoState, activeProfile.profileId]);

  const movableIndices = useMemo(() => {
    if (!isMyTurn || !ludoState || ludoState.turnPhase !== 'move') return [];
    return getMovableTokenIndices(myTokens, ludoState.diceValue);
  }, [isMyTurn, ludoState, myTokens]);

  const handleMoveToken = useCallback(
    async (tokenIndex: number, overrideDice?: number) => {
      if (!lobby || !ludoState || lobby.status !== 'playing') return;
      const seatIdx = ludoState.turnSeatIndex % lobby.players.length;
      const actor = lobby.players[seatIdx];
      if (!actor || actor.profileId !== activeProfile.profileId) return;

      const dice = overrideDice ?? ludoState.diceValue;
      const actorTokens: [number, number, number, number] = [
        ...(ludoState.tokens[actor.profileId] || [-1, -1, -1, -1]),
      ] as [number, number, number, number];

      const currentPos = actorTokens[tokenIndex];
      const nextPos = currentPos === -1 ? 0 : currentPos + dice;
      if (currentPos === 56 || (currentPos === -1 && dice !== 6) || nextPos > 56) {
        return;
      }
      actorTokens[tokenIndex] = nextPos;

      const nextTokensMap: Record<string, [number, number, number, number]> = {
        ...ludoState.tokens,
        [actor.profileId]: actorTokens,
      };

      // Check Captures on shared main track (steps 0..50) outside Safe Stars
      let capturedText = '';
      let bonusRoll = dice === 6 || nextPos === 56;
      const landedGlobal = toGlobalTrackIndex(seatIdx, nextPos);

      if (landedGlobal !== null && !SAFE_TRACK_INDICES.has(landedGlobal)) {
        for (let otherSeat = 0; otherSeat < lobby.players.length; otherSeat++) {
          if (otherSeat === seatIdx) continue;
          const otherPlayer = lobby.players[otherSeat];
          const otherArr: [number, number, number, number] = [
            ...(nextTokensMap[otherPlayer.profileId] || [-1, -1, -1, -1]),
          ] as [number, number, number, number];
          let knocked = false;
          for (let t = 0; t < 4; t++) {
            const otherGlobal = toGlobalTrackIndex(otherSeat, otherArr[t]);
            if (otherGlobal === landedGlobal) {
              otherArr[t] = -1;
              knocked = true;
            }
          }
          if (knocked) {
            nextTokensMap[otherPlayer.profileId] = otherArr;
            capturedText = ` Captured ${otherPlayer.name}'s token!`;
            bonusRoll = true;
          }
        }
      }

      const allHome = actorTokens.every((p) => p === 56);
      const nextSeat =
        bonusRoll && !allHome ? seatIdx : (seatIdx + 1) % lobby.players.length;
      const nextPlayer = lobby.players[nextSeat];

      const eventNote = allHome
        ? `🏆 ${actor.name} brought all 4 tokens Home and WON the Ludo match!`
        : `${actor.name} moved token #${tokenIndex + 1} (${dice}).${capturedText} ${
            bonusRoll ? 'Bonus Roll!' : `Next: ${nextPlayer.name}`
          }`;

      const updated = await updateGameLobby(lobby.roomCode, (cur) => ({
        status: allHome ? 'finished' : 'playing',
        state: {
          ...cur.state,
          tokens: nextTokensMap,
          turnSeatIndex: nextSeat,
          turnPhase: allHome ? 'finished' : 'roll',
          consecutiveSixes: bonusRoll ? ludoState.consecutiveSixes : 0,
          winnerProfileId: allHome ? actor.profileId : '',
          winnerName: allHome ? actor.name : '',
          lastEventText: eventNote,
        },
        chat:
          capturedText || allHome
            ? [
                ...cur.chat.slice(-28),
                {
                  id: `lchat_${Date.now()}`,
                  senderProfileId: actor.profileId,
                  senderName: actor.name,
                  text: eventNote,
                  createdAt: new Date().toISOString(),
                },
              ]
            : cur.chat,
      }));
      if (updated) {
        setLobby(updated);
        realtimeArenaService.sendGameSync(updated.roomCode, {status: updated.status});
        if (allHome || capturedText) {
          soundService.playReward();
        } else {
          soundService.playClick();
        }
      }
    },
    [lobby, ludoState, activeProfile.profileId]
  );

  const handleRollDice = async () => {
    if (!lobby || !ludoState || !isMyTurn || ludoState.turnPhase !== 'roll' || rollingAnim) {
      return;
    }
    setRollingAnim(true);
    soundService.playClick();
    await new Promise((r) => window.setTimeout(r, 320));
    setRollingAnim(false);

    const roll = Math.floor(Math.random() * 6) + 1;
    const seatIdx = ludoState.turnSeatIndex % lobby.players.length;
    const actor = lobby.players[seatIdx];
    const nextSixStreak = roll === 6 ? ludoState.consecutiveSixes + 1 : 0;

    // 3 consecutive sixes forfeit turn
    if (nextSixStreak >= 3) {
      const nextSeat = (seatIdx + 1) % lobby.players.length;
      const nextPlayer = lobby.players[nextSeat];
      const msg = `${actor.name} rolled three 6s in a row — turn passes to ${nextPlayer.name}!`;
      const updated = await updateGameLobby(lobby.roomCode, (cur) => ({
        state: {
          ...cur.state,
          diceValue: roll,
          consecutiveSixes: 0,
          turnSeatIndex: nextSeat,
          turnPhase: 'roll',
          lastEventText: msg,
        },
        chat: [
          ...cur.chat.slice(-28),
          {
            id: `lchat_${Date.now()}`,
            senderProfileId: actor.profileId,
            senderName: actor.name,
            text: msg,
            createdAt: new Date().toISOString(),
          },
        ],
      }));
      if (updated) {
        setLobby(updated);
        soundService.playError();
      }
      return;
    }

    const movable = getMovableTokenIndices(myTokens, roll);
    if (movable.length === 0) {
      const nextSeat = (seatIdx + 1) % lobby.players.length;
      const nextPlayer = lobby.players[nextSeat];
      const msg = `${actor.name} rolled ${roll} (no valid move). Turn -> ${nextPlayer.name}.`;
      const updated = await updateGameLobby(lobby.roomCode, (cur) => ({
        state: {
          ...cur.state,
          diceValue: roll,
          consecutiveSixes: 0,
          turnSeatIndex: nextSeat,
          turnPhase: 'roll',
          lastEventText: msg,
        },
      }));
      if (updated) setLobby(updated);
      return;
    }

    // If only 1 valid move exists (e.g. only 1 unlocked token or bringing first token out on 6), move smoothly!
    if (movable.length === 1) {
      const onlyIdx = movable[0];
      await updateGameLobby(lobby.roomCode, (cur) => ({
        state: {
          ...cur.state,
          diceValue: roll,
          consecutiveSixes: nextSixStreak,
          turnPhase: 'move',
          lastEventText: `${actor.name} rolled ${roll}!`,
        },
      }));
      await handleMoveToken(onlyIdx, roll);
      return;
    }

    const updated = await updateGameLobby(lobby.roomCode, (cur) => ({
      state: {
        ...cur.state,
        diceValue: roll,
        consecutiveSixes: nextSixStreak,
        turnPhase: 'move',
        lastEventText: `${actor.name} rolled ${roll} — choose a glowing token!`,
      },
    }));
    if (updated) {
      setLobby(updated);
      realtimeArenaService.sendGameSync(updated.roomCode, {status: updated.status});
    }
  };

  const postChatMessage = async (textRaw: string) => {
    const clean = textRaw.trim().slice(0, 220);
    if (!clean || !lobby) return;
    const updated = await updateGameLobby(lobby.roomCode, (cur) => ({
      chat: [
        ...cur.chat.slice(-28),
        {
          id: `lchat_${Date.now()}`,
          senderProfileId: activeProfile.profileId,
          senderName: activeProfile.name,
          text: clean,
          createdAt: new Date().toISOString(),
        },
      ],
    }));
    if (updated) setLobby(updated);
  };

  const handleSendChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    const msg = chatText;
    setChatText('');
    await postChatMessage(msg);
  };

  const handleSendTableGift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lobby) return;
    const targetPlayer =
      lobby.players.find((p) => p.profileId === giftRecipientId) ||
      lobby.players.find((p) => p.profileId !== activeProfile.profileId) ||
      lobby.players[0];
    if (!targetPlayer) return;

    setGiftBusy(true);
    setGiftFeedback(null);
    try {
      const res = await sendGiftAction(memberToken, {
        recipientId: targetPlayer.profileId,
        giftKey,
        quantity: giftQty,
        isPrivate: false,
        customMessage: `Sent inside Live Ludo Table ${lobby.roomCode}!`,
      });
      onStateUpdate(res.state);
      soundService.playReward();
      const giftLabel = `${giftQty}x ${res.summary.giftName}`;
      setGiftFeedback(`Sent ${giftLabel} to ${targetPlayer.name}!`);
      await postChatMessage(`🎁 ${activeProfile.name} sent ${giftLabel} to ${targetPlayer.name}!`);
    } catch (err) {
      soundService.playError();
      setGiftFeedback(err instanceof Error ? err.message : 'Gift send failed.');
    } finally {
      setGiftBusy(false);
    }
  };

  // Precompute all 225 grid cells of 15x15 track once
  const trackCellMap = useMemo(() => {
    const map = new Map<string, {trackIndex: number; isStar: boolean; seatStart?: SeatTheme}>();
    MAIN_TRACK.forEach(([r, c], idx) => {
      const seatStart = SEATS.find((s) => s.startTrackIndex === idx);
      map.set(`${r}_${c}`, {
        trackIndex: idx,
        isStar: STAR_INDICES.has(idx),
        seatStart,
      });
    });
    return map;
  }, []);

  const homeColCellMap = useMemo(() => {
    const map = new Map<string, SeatTheme>();
    SEATS.forEach((seat) => {
      seat.homeColumn.forEach(([r, c]) => {
        map.set(`${r}_${c}`, seat);
      });
    });
    return map;
  }, []);

  // Build renderable token markers with micro-stack offsets when sharing a square
  const tokenMarkers = useMemo(() => {
    if (!lobby || !ludoState) return [];
    const grouped = new Map<
      string,
      Array<{
        player: GameLobbyPlayer;
        seatIndex: number;
        seat: SeatTheme;
        tokenIndex: number;
        step: number;
        row: number;
        col: number;
        canMove: boolean;
      }>
    >();

    lobby.players.forEach((player, seatIndex) => {
      const seat = SEATS[seatIndex % 4];
      const arr = ludoState.tokens[player.profileId] || [-1, -1, -1, -1];
      arr.forEach((step, tokenIndex) => {
        const [row, col] = getBoardCoordForToken(seatIndex, tokenIndex, step);
        const canMove =
          player.profileId === activeProfile.profileId &&
          isMyTurn &&
          ludoState.turnPhase === 'move' &&
          movableIndices.includes(tokenIndex);
        const key = `${row.toFixed(1)}_${col.toFixed(1)}`;
        const bucket = grouped.get(key) || [];
        bucket.push({
          player,
          seatIndex,
          seat,
          tokenIndex,
          step,
          row,
          col,
          canMove,
        });
        grouped.set(key, bucket);
      });
    });

    const flat: Array<{
      id: string;
      player: GameLobbyPlayer;
      seat: SeatTheme;
      tokenIndex: number;
      step: number;
      leftPct: number;
      topPct: number;
      canMove: boolean;
      countInStack: number;
    }> = [];

    for (const bucket of grouped.values()) {
      bucket.forEach((item, idx) => {
        const spread = bucket.length > 1 ? 0.16 : 0;
        const angle = (idx / Math.max(1, bucket.length)) * Math.PI * 2;
        const dx = Math.cos(angle) * spread;
        const dy = Math.sin(angle) * spread;
        flat.push({
          id: `${item.player.profileId}_t${item.tokenIndex}`,
          player: item.player,
          seat: item.seat,
          tokenIndex: item.tokenIndex,
          step: item.step,
          leftPct: ((item.col + 0.5 + dx) / 15) * 100,
          topPct: ((item.row + 0.5 + dy) / 15) * 100,
          canMove: item.canMove,
          countInStack: bucket.length,
        });
      });
    }
    return flat;
  }, [lobby, ludoState, activeProfile.profileId, isMyTurn, movableIndices]);

  const opponents = useMemo(
    () =>
      lobby
        ? lobby.players.filter((p) => p.profileId !== activeProfile.profileId)
        : [],
    [lobby, activeProfile.profileId]
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="4-Player Real-Time Ludo Arena"
      className="popup-backdrop fixed inset-0 z-50 bg-[#172337]/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
    >
      <div className="popup-dialog-panel relative bg-[#F1F3F6] border border-slate-300 rounded-2xl shadow-2xl max-w-5xl w-full max-h-[94dvh] overflow-hidden flex flex-col">
        <LiveWallpaper
          settings={wallpaperSettings || PAGE_WALLPAPER_MAP.popup_game}
          embedded
          subtleOverlay
          className="opacity-20"
        />

        {/* Locked Top Match Header */}
        <div className="relative z-10 fk-topbar text-white px-3.5 sm:px-5 py-3 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#FFE500] text-slate-950 flex items-center justify-center shrink-0 shadow">
              <Dice5 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-extrabold truncate flex items-center gap-2">
                <span>4-Player Live Ludo</span>
                {lobby && (
                  <span className="px-2 py-0.5 rounded bg-white/20 font-mono text-[10px] text-[#FFE500]">
                    {lobby.roomCode}
                  </span>
                )}
              </div>
              <div className="text-[10px] sm:text-xs text-blue-100 truncate">
                {lobby && ludoState
                  ? `${lobby.players.length}/4 Real Players · ${
                      ludoState.mode === 'coins'
                        ? `Coin Pot: ${ludoState.potCoins.toLocaleString()} Coins`
                        : 'Free Match (+35 Winner Coins)'
                    }`
                  : `Coins: ${activeProfile.orangeCoins.toLocaleString()} · Gold: ${activeProfile.gold.toLocaleString()}`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {lobby && (
              <>
                <button
                  type="button"
                  onClick={() => void handleToggleMic()}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                    micJoined
                      ? 'bg-emerald-500 text-white'
                      : 'bg-white/15 hover:bg-white/25 text-white'
                  }`}
                >
                  {micJoined ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{micJoined ? 'Mic On' : 'Voice'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleDeafen}
                  aria-label={deafened ? 'Unmute Table Audio' : 'Mute Table Audio'}
                  className={`p-1.5 rounded-lg cursor-pointer ${
                    deafened ? 'bg-rose-500 text-white' : 'bg-white/15 text-white hover:bg-white/25'
                  }`}
                >
                  {deafened ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Ludo Arena"
              className="btn-3d-white w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Inner Content */}
        <div className="relative z-10 flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 bg-[#F1F3F6]/95 space-y-3">
          {lobbyError && (
            <div
              role="alert"
              className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-center justify-between gap-2"
            >
              <span>{lobbyError}</span>
              <button
                type="button"
                onClick={() => setLobbyError(null)}
                className="text-[11px] underline cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {micError && (
            <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
              {micError}
            </div>
          )}

          {walletNotice && (
            <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{walletNotice}</span>
            </div>
          )}

          {!lobby || !ludoState ? (
            /* =================== LOBBY FINDER / WAGER SETUP =================== */
            <div className="max-w-2xl mx-auto space-y-3">
              <div className="fk-card p-4 rounded-2xl bg-white space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold text-[#172337]">
                      Create a 4-Player Real-Time Ludo Table
                    </h3>
                    <p className="text-xs text-slate-500">
                      Invite up to 4 real friends — play free or wager Orange Coins with live voice chat &amp; gifts.
                    </p>
                  </div>
                  <div className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-mono font-bold text-[#FB641B] tabular-nums">
                    Your Coins: {activeProfile.orangeCoins.toLocaleString()}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Choose Entry Mode (Free or Coin Wager)
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                    {WAGER_PRESETS.map((fee) => {
                      const active = selectedEntryFee === fee;
                      const affordable = activeProfile.orangeCoins >= fee;
                      return (
                        <button
                          key={fee}
                          type="button"
                          disabled={!affordable}
                          onClick={() => setSelectedEntryFee(fee)}
                          className={`py-2 px-2 rounded-xl text-xs font-extrabold border cursor-pointer disabled:opacity-40 ${
                            active
                              ? 'bg-[#2874F0] text-white border-[#2874F0] shadow-sm'
                              : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-[#2874F0]'
                          }`}
                        >
                          {fee === 0 ? 'FREE Play' : `🪙 ${fee}`}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <button
                    type="button"
                    disabled={lobbyBusy}
                    onClick={() => void handleCreateLudoTable()}
                    className="btn-3d-orange flex-1 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-extrabold text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4" />
                    <span>
                      {lobbyBusy
                        ? 'Creating Table...'
                        : selectedEntryFee > 0
                          ? `Host ${selectedEntryFee} Coins Ludo Table`
                          : 'Host Free 4P Ludo Table'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="fk-card p-4 rounded-2xl bg-white space-y-3">
                <div className="text-xs font-extrabold text-[#172337] flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#2874F0]" />
                  <span>Join Existing Ludo Table by Room Code</span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="Enter 6-char Room Code (e.g. X7K9MP)"
                    maxLength={10}
                    className="flex-1 min-w-0 px-3 py-2 text-xs font-mono uppercase bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
                  />
                  <button
                    type="button"
                    disabled={lobbyBusy}
                    onClick={() => void handleJoinLudoTable()}
                    className="btn-3d-blue px-4 py-2 rounded-xl text-xs font-extrabold text-white cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    Join Table
                  </button>
                </div>

                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Live Open Ludo Tables ({openLobbies.length})
                  </div>
                  {openLobbies.length === 0 ? (
                    <div className="p-3 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-500 text-center">
                      No open Ludo tables right now — create one above and share the code with up to 3 friends!
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {openLobbies.slice(0, 8).map((rm) => {
                        const fee = Number(rm.state?.entryFee || 0);
                        const isFull = rm.players.length >= 4;
                        return (
                          <button
                            key={rm.roomCode}
                            type="button"
                            disabled={isFull && !rm.players.some((p) => p.profileId === activeProfile.profileId)}
                            onClick={() => void handleJoinLudoTable(rm.roomCode, fee)}
                            className="p-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 hover:border-[#2874F0] text-left flex items-center justify-between gap-2 cursor-pointer disabled:opacity-50"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-[#172337] truncate">
                                {rm.hostName}&apos;s Table
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono">
                                {rm.roomCode} · {fee > 0 ? `🪙 ${fee} Stake` : 'FREE'}
                              </div>
                            </div>
                            <span className="px-2 py-1 rounded-lg bg-[#2874F0]/10 text-[#2874F0] text-[11px] font-extrabold shrink-0">
                              {rm.players.length}/4
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* =================== LIVE 4-PLAYER BOARD & SOCIAL HUB =================== */
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_325px] gap-3 items-start">
              {/* LEFT: Seats + Board + Dice Controls */}
              <div className="space-y-2.5 min-w-0">
                {/* 4-Seat Bar */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {SEATS.map((seat, idx) => {
                    const occupant = lobby.players[idx];
                    const isTurn =
                      lobby.status === 'playing' && ludoState.turnSeatIndex === idx;
                    const tokensArr = occupant
                      ? ludoState.tokens[occupant.profileId] || [-1, -1, -1, -1]
                      : [-1, -1, -1, -1];
                    const homeCount = tokensArr.filter((s) => s === 56).length;
                    const voicePeer = occupant
                      ? voiceParticipants.find((v) => v.profileId === occupant.profileId)
                      : undefined;
                    const speakingNow =
                      occupant?.profileId === activeProfile.profileId
                        ? isSpeaking
                        : Boolean(voicePeer?.isSpeaking);

                    return (
                      <div
                        key={seat.color}
                        className={`p-2 rounded-xl border transition-all flex items-center justify-between gap-1.5 min-w-0 ${
                          occupant ? seat.softBgClass : 'bg-white/75 border-dashed border-slate-300'
                        } ${isTurn ? `ring-2 ${seat.ringClass} shadow-sm` : ''}`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-white text-[11px] font-extrabold shrink-0 relative ${
                              seat.bgClass
                            } ${speakingNow ? 'ring-2 ring-emerald-400 animate-pulse' : ''}`}
                          >
                            {occupant?.avatarUrl ? (
                              <img
                                src={occupant.avatarUrl}
                                alt={occupant.name}
                                className="w-full h-full rounded-full object-cover"
                              />
                            ) : (
                              (occupant?.name || seat.label).slice(0, 1).toUpperCase()
                            )}
                            {voicePeer?.micActive && (
                              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border border-white flex items-center justify-center">
                                <Mic className="w-2 h-2 text-white" />
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className={`text-[11px] font-extrabold truncate ${seat.textClass}`}>
                              {occupant ? occupant.name : `Open (${seat.label})`}
                            </div>
                            <div className="text-[10px] text-slate-500 font-mono">
                              {occupant
                                ? `🏠 ${homeCount}/4${
                                    occupant.profileId === activeProfile.profileId ? ' · You' : ''
                                  }`
                                : 'Empty Seat'}
                            </div>
                          </div>
                        </div>

                        {occupant && occupant.profileId !== activeProfile.profileId && (
                          <button
                            type="button"
                            onClick={() => {
                              setGiftRecipientId(occupant.profileId);
                              setRightTab('gift');
                            }}
                            title={`Send Gift to ${occupant.name}`}
                            className="p-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#FB641B] text-[#FB641B] cursor-pointer shrink-0"
                          >
                            <Gift className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Top Table Control Strip (Copy Code / Start Match / Leave) */}
                <div className="fk-card px-3 py-2 rounded-xl bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono font-extrabold text-[#2874F0]">
                      Room: {lobby.roomCode}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="btn-3d-white inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer"
                    >
                      {copiedCode ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedCode ? 'Copied' : 'Copy'}</span>
                    </button>
                    <span className="text-[11px] font-semibold text-slate-600 truncate">
                      {ludoState.mode === 'coins'
                        ? `🪙 Stake ${ludoState.entryFee} · Pot ${ludoState.potCoins}`
                        : 'Free Match'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {lobby.status === 'waiting' && (
                      <button
                        type="button"
                        onClick={() => void handleStartMatch(false)}
                        className="btn-3d-orange px-3 py-1 rounded-lg text-[11px] font-extrabold text-white cursor-pointer"
                      >
                        Start Match ({lobby.players.length}/4)
                      </button>
                    )}
                    {lobby.status === 'finished' && (
                      <button
                        type="button"
                        onClick={() => void handleStartMatch(true)}
                        className="btn-3d-blue px-3 py-1 rounded-lg text-[11px] font-extrabold text-white cursor-pointer"
                      >
                        Play Next Round
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleLeaveTable()}
                      className="btn-3d-white px-2.5 py-1 rounded-lg text-[11px] font-bold text-rose-700 cursor-pointer"
                    >
                      Leave
                    </button>
                  </div>
                </div>

                {/* Winner Celebration Banner */}
                {lobby.status === 'finished' && ludoState.winnerName && (
                  <div className="p-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Crown className="w-5 h-5 text-[#FFE500] shrink-0" />
                      <div className="text-xs sm:text-sm font-extrabold">
                        {ludoState.winnerName} Won the Ludo Match!{' '}
                        {ludoState.mode === 'coins'
                          ? `(+${ludoState.potCoins.toLocaleString()} Coins Pot)`
                          : `(+${game.coinReward || 35} Winner Coins)`}
                      </div>
                    </div>
                  </div>
                )}

                {/* 15x15 CLASSIC INTERACTIVE LUDO BOARD */}
                <div className="relative aspect-square w-full max-w-[430px] mx-auto bg-white rounded-2xl border-2 border-slate-300 shadow-lg overflow-hidden select-none">
                  {/* Underlying 15x15 Track Cells */}
                  <div className="grid grid-cols-[repeat(15,minmax(0,1fr))] grid-rows-[repeat(15,minmax(0,1fr))] w-full h-full">
                    {Array.from({length: 225}, (_, cellIdx) => {
                      const r = Math.floor(cellIdx / 15);
                      const c = cellIdx % 15;
                      const key = `${r}_${c}`;
                      const trackMeta = trackCellMap.get(key);
                      const homeSeat = homeColCellMap.get(key);

                      let cellBg = 'bg-white';
                      if (homeSeat) cellBg = homeSeat.bgClass;
                      else if (trackMeta?.seatStart) cellBg = trackMeta.seatStart.bgClass;
                      else if (trackMeta?.isStar) cellBg = 'bg-amber-100';

                      return (
                        <div
                          key={key}
                          className={`border-[0.5px] border-slate-300/80 flex items-center justify-center ${cellBg}`}
                        >
                          {(trackMeta?.isStar || trackMeta?.seatStart) && (
                            <span
                              className={`text-[10px] sm:text-xs font-bold leading-none ${
                                trackMeta.seatStart ? 'text-white' : 'text-amber-600'
                              }`}
                            >
                              ★
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* 4 Corner Colored Home Yards */}
                  {SEATS.map((seat, idx) => {
                    const posClasses =
                      idx === 0
                        ? 'top-0 left-0 bg-rose-600'
                        : idx === 1
                          ? 'top-0 right-0 bg-emerald-600'
                          : idx === 2
                            ? 'bottom-0 right-0 bg-amber-500'
                            : 'bottom-0 left-0 bg-blue-600';
                    const occupant = lobby.players[idx];
                    return (
                      <div
                        key={`yard_${seat.color}`}
                        className={`absolute w-[40%] h-[40%] p-2 sm:p-3 border border-slate-400/60 ${posClasses}`}
                      >
                        <div className="w-full h-full bg-white rounded-xl border border-black/10 grid grid-cols-2 grid-rows-2 gap-1.5 sm:gap-2 p-2 sm:p-2.5 place-items-center relative">
                          {YARD_OFFSETS.map((_, slotIdx) => (
                            <div
                              key={slotIdx}
                              className="w-5 h-5 sm:w-7 sm:h-7 rounded-full border-2 border-slate-300 bg-slate-100/80"
                            />
                          ))}
                          {occupant && (
                            <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-slate-900/85 text-white text-[9px] font-bold whitespace-nowrap max-w-[92%] truncate">
                              {occupant.name}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {/* Center 3x3 Winner Trophy Zone */}
                  <div className="absolute left-[40%] top-[40%] w-[20%] h-[20%] border border-slate-400 bg-gradient-to-br from-rose-500 via-amber-400 to-blue-600 flex items-center justify-center shadow-inner">
                    <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-white/95 shadow flex items-center justify-center">
                      <Trophy className="w-5 h-5 sm:w-6 sm:h-6 text-amber-500" />
                    </div>
                  </div>

                  {/* Interactive Player Tokens Overlay */}
                  {tokenMarkers.map((tm) => (
                    <button
                      key={tm.id}
                      type="button"
                      disabled={!tm.canMove}
                      onClick={() => tm.canMove && void handleMoveToken(tm.tokenIndex)}
                      aria-label={`${tm.player.name} ${tm.seat.label} token ${tm.tokenIndex + 1}`}
                      style={{
                        left: `${tm.leftPct}%`,
                        top: `${tm.topPct}%`,
                        backgroundColor: tm.seat.tokenBg,
                        borderColor: tm.seat.tokenBorder,
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 shadow-md transition-all duration-200 flex items-center justify-center text-[9px] font-extrabold text-white ${
                        tm.countInStack > 1 ? 'w-4 h-4 sm:w-5 sm:h-5' : 'w-5 h-5 sm:w-6 sm:h-6'
                      } ${
                        tm.canMove
                          ? 'z-30 ring-4 ring-[#FFE500] scale-125 animate-bounce cursor-pointer'
                          : 'z-20 cursor-default'
                      }`}
                    >
                      {tm.tokenIndex + 1}
                    </button>
                  ))}
                </div>

                {/* Turn & Dice Control Deck */}
                <div className="fk-card p-3 rounded-xl bg-white flex flex-wrap items-center justify-between gap-2.5">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-xs font-extrabold text-[#172337] flex items-center gap-1.5">
                      {currentTurnPlayer && (
                        <span
                          className={`inline-block w-2.5 h-2.5 rounded-full ${
                            SEATS[(ludoState.turnSeatIndex || 0) % 4].bgClass
                          }`}
                        />
                      )}
                      <span className="truncate">
                        {lobby.status === 'waiting'
                          ? 'Waiting in Lobby — Host can start match!'
                          : lobby.status === 'finished'
                            ? `Winner: ${ludoState.winnerName}`
                            : isMyTurn
                              ? ludoState.turnPhase === 'move'
                                ? 'Your Turn — Tap a Glowing Token!'
                                : 'Your Turn — Roll the Dice!'
                              : `${currentTurnPlayer?.name || 'Player'}'s Turn...`}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 truncate">
                      {ludoState.lastEventText}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-300 text-[#2874F0] flex items-center justify-center shadow-inner">
                      {renderDiceIcon(ludoState.diceValue, rollingAnim)}
                    </div>
                    <button
                      type="button"
                      disabled={
                        lobby.status !== 'playing' ||
                        !isMyTurn ||
                        ludoState.turnPhase !== 'roll' ||
                        rollingAnim
                      }
                      onClick={() => void handleRollDice()}
                      className="btn-3d-blue px-4 py-2.5 rounded-xl text-xs font-extrabold text-white cursor-pointer disabled:opacity-45"
                    >
                      {rollingAnim
                        ? 'Rolling...'
                        : ludoState.turnPhase === 'move' && isMyTurn
                          ? 'Pick Token'
                          : 'Roll Dice'}
                    </button>
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: Voice Controls + Live Table Chat + In-Match Gifts */}
              <div className="space-y-2.5 min-w-0">
                {/* Live Voice Audio Card */}
                <div className="fk-card p-3 rounded-xl bg-white space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-extrabold text-[#172337] flex items-center gap-1.5">
                      <Mic className="w-4 h-4 text-[#2874F0]" />
                      <span>Table Voice Chat</span>
                    </div>
                    <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                      {connectedVoicePeers.length} Live Link(s)
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleMic()}
                      className={`flex-1 py-1.5 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        micJoined
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                      }`}
                    >
                      {micJoined ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                      <span>{micJoined ? 'Mute Mic' : 'Turn Mic On'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleDeafen}
                      className={`py-1.5 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                        deafened
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                      }`}
                    >
                      {deafened ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                      <span>{deafened ? 'Muted' : 'Audio'}</span>
                    </button>
                  </div>
                  {micJoined && (
                    <div className="space-y-1">
                      <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 transition-all duration-150"
                          style={{width: `${Math.max(6, speakingLevel)}%`}}
                        />
                      </div>
                      <div className="text-[10px] text-emerald-700 font-semibold">
                        {isSpeaking ? 'Speaking live to table...' : 'Mic live & listening'}
                      </div>
                    </div>
                  )}
                </div>

                {/* Chat / In-Table Gift Switcher */}
                <div className="fk-card rounded-xl bg-white overflow-hidden">
                  <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50">
                    <button
                      type="button"
                      onClick={() => setRightTab('chat')}
                      className={`py-2 text-xs font-extrabold cursor-pointer ${
                        rightTab === 'chat'
                          ? 'bg-white text-[#2874F0] border-b-2 border-[#2874F0]'
                          : 'text-slate-600'
                      }`}
                    >
                      💬 Table Chat ({lobby.chat.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setRightTab('gift')}
                      className={`py-2 text-xs font-extrabold cursor-pointer ${
                        rightTab === 'gift'
                          ? 'bg-white text-[#FB641B] border-b-2 border-[#FB641B]'
                          : 'text-slate-600'
                      }`}
                    >
                      🎁 Send Table Gift
                    </button>
                  </div>

                  {rightTab === 'chat' ? (
                    <div className="p-3 space-y-2.5">
                      <div className="h-44 overflow-y-auto space-y-1.5 pr-1 text-xs">
                        {lobby.chat.map((c) => (
                          <div
                            key={c.id}
                            className="p-2 rounded-lg bg-slate-50 border border-slate-200/80 leading-snug break-words"
                          >
                            <span className="font-extrabold text-[#2874F0]">
                              {c.senderName}:{' '}
                            </span>
                            <span className="text-slate-700">{c.text}</span>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {['🎲 Good Roll!', '🔥 Nice Capture!', '👏 GG!'].map((phrase) => (
                          <button
                            key={phrase}
                            type="button"
                            onClick={() => void postChatMessage(phrase)}
                            className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-[10px] font-bold text-slate-700 cursor-pointer"
                          >
                            {phrase}
                          </button>
                        ))}
                      </div>

                      <form onSubmit={(e) => void handleSendChatSubmit(e)} className="flex gap-1.5">
                        <input
                          type="text"
                          value={chatText}
                          onChange={(e) => setChatText(e.target.value)}
                          placeholder="Chat with table players..."
                          maxLength={200}
                          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#2874F0]"
                        />
                        <button
                          type="submit"
                          className="btn-3d-blue px-3 py-1.5 rounded-lg text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    </div>
                  ) : (
                    <form onSubmit={(e) => void handleSendTableGift(e)} className="p-3 space-y-2.5">
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                        <span>Your Gold:</span>
                        <span className="font-mono text-[#FB641B]">
                          {activeProfile.gold.toLocaleString()} Gold
                        </span>
                      </div>

                      {opponents.length === 0 ? (
                        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 text-center">
                          Waiting for another real player to join this Ludo table so you can gift them!
                        </div>
                      ) : (
                        <>
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                              Gift Recipient
                            </label>
                            <select
                              value={giftRecipientId}
                              onChange={(e) => setGiftRecipientId(e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg font-bold text-slate-800"
                            >
                              {opponents.map((op) => (
                                <option key={op.profileId} value={op.profileId}>
                                  {op.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-0.5">
                            {GIFT_CATALOG.slice(0, 8).map((g) => (
                              <button
                                key={g.key}
                                type="button"
                                onClick={() => setGiftKey(g.key)}
                                className={`p-2 rounded-lg border text-left cursor-pointer ${
                                  giftKey === g.key
                                    ? 'bg-amber-50 border-[#FB641B] ring-1 ring-[#FB641B]'
                                    : 'bg-slate-50 border-slate-200'
                                }`}
                              >
                                <div className="text-[11px] font-bold text-slate-900 truncate">
                                  {g.name}
                                </div>
                                <div className="text-[10px] font-mono font-bold text-[#FB641B]">
                                  {g.goldCost.toLocaleString()} Gold
                                </div>
                              </button>
                            ))}
                          </div>

                          <div className="flex items-center gap-1.5">
                            {[1, 5, 10].map((q) => (
                              <button
                                key={q}
                                type="button"
                                onClick={() => setGiftQty(q)}
                                className={`flex-1 py-1 rounded-lg text-xs font-mono font-bold cursor-pointer ${
                                  giftQty === q
                                    ? 'bg-[#2874F0] text-white'
                                    : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {q}x
                              </button>
                            ))}
                          </div>

                          {giftFeedback && (
                            <div className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                              {giftFeedback}
                            </div>
                          )}

                          <button
                            type="submit"
                            disabled={giftBusy}
                            className="btn-3d-orange w-full py-2 rounded-xl text-xs font-extrabold text-white cursor-pointer disabled:opacity-50"
                          >
                            {giftBusy ? 'Sending Gift...' : 'Send Gift to Table Player'}
                          </button>
                        </>
                      )}
                    </form>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
