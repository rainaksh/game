import {
  Castle,
  Disc3,
  Film,
  Gift,
  Heart,
  Lock,
  Mic,
  MicOff,
  Music,
  Radio,
  Send,
  Sparkles,
  Tv,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  CloudDirectInboxItem,
  CloudLiveParticipant,
  removeCloudLiveParticipant,
  sendCloudDirectMessage,
  sendCloudRoomMessage,
  sendCloudRtcSignal,
  subscribeCloudDirectInbox,
  subscribeCloudDirectMessages,
  subscribeCloudRoomMessages,
  subscribeCloudRoomParticipants,
  subscribeCloudRtcSignals,
  upsertCloudLiveParticipant,
} from '../services/cloudRealtimeService.ts';
import {placeBffBid, sendChatMsg} from '../services/memberService.ts';
import {realtimeArenaService} from '../services/realtimeArenaService.ts';
import {voiceRtcService} from '../services/voiceRtcService.ts';
import {ChatMessageRecord, SocialProfile, SocialStatePayload} from '../types.ts';

type RoomThemeMode = 'castle' | 'heart' | 'wedding' | 'video' | 'club';

export function VoiceRoomView({
  socialState,
  memberToken,
  onOpenGift,
  onOpenProfile,
  onOpenMusicPlaylist,
  onStateUpdate,
}: {
  socialState: SocialStatePayload;
  memberToken: string | null;
  onOpenGift: (profile: SocialProfile) => void;
  onOpenProfile: (profile: SocialProfile) => void;
  onOpenMusicPlaylist?: () => void;
  onStateUpdate: (state: SocialStatePayload) => void;
}) {
  const {activeProfile, profiles} = socialState;
  const [roomMode, setRoomMode] = useState<RoomThemeMode>('castle');
  const [micJoined, setMicJoined] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [deafened, setDeafened] = useState(false);
  const [clubLocked, setClubLocked] = useState(false);
  const [luckyNumber, setLuckyNumber] = useState<number | null>(null);
  const [heartFilter, setHeartFilter] = useState<
    'All' | 'Chat' | 'Game' | 'Gift' | 'Contest'
  >('All');
  const [selectedVideo, setSelectedVideo] = useState<{
    title: string;
    duration: string;
    host: string;
  } | null>(null);
  const [customVideoTitle, setCustomVideoTitle] = useState('');
  const [flowerCount, setFlowerCount] = useState(0);
  const [roomMsg, setRoomMsg] = useState('');
  const [roomMessages, setRoomMessages] = useState<
    Array<{id: string; sender: string; text: string; kind?: 'system' | 'gift' | 'chat'}>
  >([]);
  const [liveParticipants, setLiveParticipants] = useState<CloudLiveParticipant[]>([]);
  const [connectedVoicePeers, setConnectedVoicePeers] = useState<string[]>([]);
  const [bidNotice, setBidNotice] = useState<string | null>(null);
  const [speakingLevel, setSpeakingLevel] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const particleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const voiceEnergyRef = useRef<number>(0.1);

  const roomKey = `voice_${roomMode}`;
  const stableClientId = useMemo(
    () =>
      `v_${activeProfile.profileId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)}_${realtimeArenaService
        .getClientId()
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 16)}`,
    [activeProfile.profileId]
  );

  // Real WebRTC Mic + Dual Signaling (WebSocket + Firestore signals fallback)
  useEffect(() => {
    voiceRtcService.configure(
      stableClientId,
      (toClientId, kind, payload) => {
        const sentWs = realtimeArenaService.sendRtcSignal(toClientId, kind, payload);
        if (!sentWs) {
          void sendCloudRtcSignal(roomKey, {
            fromClientId: stableClientId,
            fromProfileId: activeProfile.profileId,
            fromName: activeProfile.name,
            toClientId,
            kind,
            payload,
          });
        }
      },
      (micActive, speaking, level) => {
        setSpeakingLevel(level);
        setIsSpeaking(speaking);
        voiceEnergyRef.current = micActive ? Math.max(0.14, level / 100) : 0.08;
        realtimeArenaService.sendVoiceState(micActive, speaking, level);
        void upsertCloudLiveParticipant(roomKey, {
          clientId: stableClientId,
          profileId: activeProfile.profileId,
          name: activeProfile.name,
          badge: activeProfile.badge,
          level: activeProfile.level,
          avatarUrl: activeProfile.avatarUrl || '',
          micActive,
          isSpeaking: speaking,
          audioLevel: level,
          x: 0,
          z: 0,
          rotationY: 0,
          action: micActive ? 'mic_live' : 'listening',
        });
      },
      (peerIds) => {
        setConnectedVoicePeers(peerIds);
      }
    );

    const unsubWsRtc = realtimeArenaService.subscribeRtcSignals((sig) => {
      void voiceRtcService.handleSignal(sig.fromClientId, sig.kind, sig.payload);
    });

    const unsubCloudRtc = subscribeCloudRtcSignals(roomKey, stableClientId, (sig) => {
      void voiceRtcService.handleSignal(sig.fromClientId, sig.kind, sig.payload);
    });

    const unsubWsVoice = realtimeArenaService.subscribeVoiceState((evt) => {
      setLiveParticipants((prev) =>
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
      unsubWsRtc();
      unsubCloudRtc();
      unsubWsVoice();
    };
  }, [roomKey, stableClientId, activeProfile]);

  // Cleanup microphone and participant presence when switching room or leaving Voice Room
  useEffect(() => {
    return () => {
      voiceRtcService.disconnectAll();
      setMicJoined(false);
      void removeCloudLiveParticipant(roomKey, stableClientId);
    };
  }, [roomKey, stableClientId]);

  const handleToggleMic = async () => {
    setMicError(null);
    if (micJoined) {
      voiceRtcService.stopMic();
      setMicJoined(false);
      setSpeakingLevel(0);
      setIsSpeaking(false);
      realtimeArenaService.sendVoiceState(false, false, 0);
      await upsertCloudLiveParticipant(roomKey, {
        clientId: stableClientId,
        profileId: activeProfile.profileId,
        name: activeProfile.name,
        badge: activeProfile.badge,
        level: activeProfile.level,
        avatarUrl: activeProfile.avatarUrl || '',
        micActive: false,
        isSpeaking: false,
        audioLevel: 0,
        x: 0,
        z: 0,
        rotationY: 0,
        action: 'listening',
      });
      return;
    }

    const res = await voiceRtcService.startMic();
    if (!res.ok) {
      setMicError(res.error || 'Could not enable microphone.');
      return;
    }
    setMicJoined(true);
    await sendCloudRoomMessage(
      roomKey,
      activeProfile,
      `${activeProfile.name} stepped onto a live voice mic seat.`,
      'system'
    ).catch(() => {});
  };

  const handleToggleDeafen = () => {
    const next = !deafened;
    setDeafened(next);
    voiceRtcService.setDeafened(next);
  };

  // Room Connection + Cloud Live Participants + Messages Subscriptions
  useEffect(() => {
    realtimeArenaService.connect(activeProfile, roomKey);

    const publishPresence = () => {
      void upsertCloudLiveParticipant(roomKey, {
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
        action: voiceRtcService.isMicOn() ? 'mic_live' : 'listening',
      });
    };

    publishPresence();
    const hb = window.setInterval(publishPresence, 15000);

    const unsubParticipants = subscribeCloudRoomParticipants(roomKey, (list) => {
      setLiveParticipants(list);
      voiceRtcService.syncPeers(list.map((p) => p.clientId));
    });

    const unsubCloudMsgs = subscribeCloudRoomMessages(roomKey, (cloudMsgs) => {
      setRoomMessages((prev) => {
        const merged = new Map<
          string,
          {id: string; sender: string; text: string; kind?: 'system' | 'gift' | 'chat'}
        >();
        for (const m of prev) merged.set(m.id, m);
        for (const cm of cloudMsgs) {
          merged.set(cm.id, {
            id: cm.id,
            sender: cm.senderName,
            text: cm.text,
            kind: cm.kind,
          });
        }
        return Array.from(merged.values()).slice(-60);
      });
    });

    const unsubWsChat = realtimeArenaService.subscribeRoomChat((evt) => {
      if (evt.roomKey !== roomKey) return;
      setRoomMessages((prev) => {
        if (prev.some((m) => m.id === evt.id)) return prev;
        return [
          ...prev.slice(-59),
          {
            id: evt.id,
            sender: evt.sender,
            text: evt.text,
            kind: evt.kind || 'chat',
          },
        ];
      });
    });

    return () => {
      window.clearInterval(hb);
      unsubParticipants();
      unsubCloudMsgs();
      unsubWsChat();
      void removeCloudLiveParticipant(roomKey, stableClientId);
    };
  }, [activeProfile, roomKey, stableClientId]);

  // Subtle Canvas Particle System responding to active speaking volume
  useEffect(() => {
    const canvas = particleCanvasRef.current;
    const host = stageRef.current;
    if (!canvas || !host) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = Math.max(300, host.clientWidth);
    let h = Math.max(220, host.clientHeight);
    const resize = () => {
      w = Math.max(300, host.clientWidth);
      h = Math.max(220, host.clientHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(host);

    const particles = Array.from({length: 30}, (_, i) => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.45,
      vy: -(0.3 + Math.random() * 0.55),
      r: 1.5 + (i % 4) * 1.1,
      phase: i * 0.7,
      hue: i % 3 === 0 ? '#FFE500' : i % 2 === 0 ? '#EC4899' : '#38BDF8',
    }));

    let raf = 0;
    const render = (now: number) => {
      const energy = voiceEnergyRef.current;
      ctx.clearRect(0, 0, w, h);
      const t = now * 0.001;

      for (const p of particles) {
        const speedBoost = 1 + energy * 3.8;
        p.x += p.vx * speedBoost + Math.sin(t * 2 + p.phase) * energy * 0.9;
        p.y += p.vy * speedBoost;
        if (p.y < -12) {
          p.y = h + 12;
          p.x = Math.random() * w;
        }
        if (p.x < -12) p.x = w + 12;
        if (p.x > w + 12) p.x = -12;

        const radius = p.r * (0.85 + energy * 1.65);
        const alpha = Math.min(0.82, 0.16 + energy * 0.65);
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = p.hue;
        ctx.globalAlpha = alpha;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = window.requestAnimationFrame(render);
    };
    raf = window.requestAnimationFrame(render);

    return () => {
      ro?.disconnect();
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [roomMode]);

  const handlePostRoomChat = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = roomMsg.trim();
    if (!clean) return;
    realtimeArenaService.sendRoomChat(roomKey, clean, 'chat');
    void sendCloudRoomMessage(roomKey, activeProfile, clean, 'chat').catch(() => {});
    setRoomMsg('');
  };

  const otherPlayers = profiles.filter((p) => p.profileId !== activeProfile.profileId);

  const handleAuctionBid = async () => {
    setBidNotice(null);
    const partner = otherPlayers[0];
    if (!partner) {
      setBidNotice('Invite or connect with another real player first to place a BFF Bid!');
      return;
    }
    try {
      const res = await placeBffBid(memberToken, partner.name, 'Besties');
      onStateUpdate(res.state);
      setBidNotice(res.message);
      const noticeText = `${activeProfile.name} placed a BFF Auction Bid with ${partner.name}!`;
      realtimeArenaService.sendRoomChat(roomKey, noticeText, 'gift');
      void sendCloudRoomMessage(roomKey, activeProfile, noticeText, 'gift').catch(() => {});
    } catch (err) {
      setBidNotice(err instanceof Error ? err.message : 'Bid failed.');
    }
  };

  const handleSendFlowers = () => {
    setFlowerCount((c) => c + 1);
    const txt = `${activeProfile.name} sent Wedding Flowers to the stage!`;
    realtimeArenaService.sendRoomChat(roomKey, txt, 'gift');
    void sendCloudRoomMessage(roomKey, activeProfile, txt, 'gift').catch(() => {});
  };

  const handleLuckyNumber = () => {
    const num = Math.floor(Math.random() * 99) + 1;
    setLuckyNumber(num);
    const txt = `${activeProfile.name} rolled Lucky Number #${num}!`;
    realtimeArenaService.sendRoomChat(roomKey, txt, 'system');
    void sendCloudRoomMessage(roomKey, activeProfile, txt, 'system').catch(() => {});
  };

  const themeBg =
    roomMode === 'castle'
      ? 'bg-gradient-to-b from-[#0b1536] via-[#1b295a] to-[#1a183b] text-white border-indigo-900'
      : roomMode === 'heart'
        ? 'bg-gradient-to-b from-[#4c0d99] via-[#7c1de2] to-[#390c78] text-white border-purple-700'
        : roomMode === 'wedding'
          ? 'bg-gradient-to-b from-[#a5c8ff] via-[#cfe3ff] to-[#87b5ff] text-slate-900 border-blue-200'
          : roomMode === 'video'
            ? 'bg-gradient-to-b from-[#071535] via-[#0c275e] to-[#0a1d47] text-white border-sky-900'
            : 'bg-gradient-to-b from-[#080915] via-[#121024] to-[#080915] text-white border-slate-800';

  const visibleMessages =
    roomMode === 'heart' && heartFilter !== 'All'
      ? roomMessages.filter((m) =>
          heartFilter === 'Gift'
            ? m.kind === 'gift'
            : heartFilter === 'Chat'
              ? m.kind !== 'system'
              : true
        )
      : roomMessages;

  // Build seat cards exclusively from real joined live participants in this room
  const dedupedSeats = useMemo(() => {
    const map = new Map<string, CloudLiveParticipant>();
    for (const p of liveParticipants) {
      map.set(p.profileId || p.clientId, p);
    }
    if (!map.has(activeProfile.profileId)) {
      map.set(activeProfile.profileId, {
        clientId: stableClientId,
        profileId: activeProfile.profileId,
        name: activeProfile.name,
        badge: activeProfile.badge,
        level: activeProfile.level,
        avatarUrl: activeProfile.avatarUrl || '',
        roomKey,
        micActive: micJoined,
        isSpeaking,
        audioLevel: speakingLevel,
        x: 0,
        z: 0,
        rotationY: 0,
        action: micJoined ? 'mic_live' : 'listening',
        lastSeenMs: Date.now(),
      });
    }
    return Array.from(map.values()).slice(0, roomMode === 'video' ? 12 : 7);
  }, [liveParticipants, activeProfile, stableClientId, roomKey, micJoined, isSpeaking, speakingLevel, roomMode]);

  return (
    <section className="w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-5 space-y-5 pb-24 overflow-x-hidden box-border">
      {/* Room Theme Switcher Bar */}
      <div className="fk-card rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              {id: 'castle', label: 'Castle Night', icon: Castle},
              {id: 'heart', label: 'Love Heart', icon: Heart},
              {id: 'wedding', label: 'Party Stage', icon: Users},
              {id: 'video', label: 'Video Watch Party', icon: Tv},
              {id: 'club', label: 'Music Club', icon: Disc3},
            ] as const
          ).map((mode) => {
            const Icon = mode.icon;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setRoomMode(mode.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold rounded-xl cursor-pointer whitespace-nowrap ${
                  roomMode === mode.id
                    ? 'btn-3d-blue'
                    : 'btn-3d-white text-[#172337]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {mode.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-600 font-medium">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold">
            <Radio className="w-3 h-3 animate-pulse" />
            {dedupedSeats.length} Real Player{dedupedSeats.length === 1 ? '' : 's'} Live
          </span>
          {connectedVoicePeers.length > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-[#2874F0] font-bold">
              {connectedVoicePeers.length} Voice Connected
            </span>
          )}
        </div>
      </div>

      {/* Main Immersive Stage */}
      <div
        ref={stageRef}
        className={`relative overflow-hidden border rounded-2xl shadow-sm p-5 sm:p-6 space-y-5 ${themeBg}`}
      >
        <canvas
          ref={particleCanvasRef}
          aria-hidden="true"
          className="absolute inset-0 z-0 pointer-events-none opacity-85"
        />
        <div className="relative z-10 space-y-5">
          {/* Stage Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-white/15 pb-4">
            <div className="space-y-1">
              {roomMode === 'club' ? (
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl border border-pink-400/60 bg-pink-500/15">
                  <span className="text-xs font-extrabold tracking-widest text-pink-300">
                    RAINAKSH CLUB
                  </span>
                  <button
                    type="button"
                    onClick={() => setClubLocked((l) => !l)}
                    className="text-white/80 hover:text-white"
                    title="Toggle Room Lock"
                  >
                    <Lock className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[11px] text-sky-200">
                    {clubLocked ? 'Locked' : 'Open'}
                  </span>
                </div>
              ) : roomMode === 'wedding' ? (
                <div className="inline-block px-4 py-1.5 rounded-xl bg-blue-600/80 text-white font-bold text-sm">
                  Celebration Stage · Real Players Live
                </div>
              ) : (
                <div className="text-xs font-semibold text-[#FFE500]">
                  {roomMode === 'castle'
                    ? 'Starry Castle Live Voice Stage'
                    : roomMode === 'heart'
                      ? 'Love Heart Stage · Real Players Only'
                      : 'Watch Party Live Voice Stage'}
                </div>
              )}
              <h1 className="text-xl font-bold">
                {roomMode === 'wedding'
                  ? 'Ceremonial Stage & BFF Vows'
                  : roomMode === 'club'
                    ? 'Night Music & Rose Spotlight'
                    : roomMode === 'video'
                      ? 'Watch Clips Together on Live Voice'
                      : 'RAINAKSH WORLD Live WebRTC Voice Room'}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onOpenMusicPlaylist && (
                <button
                  type="button"
                  onClick={onOpenMusicPlaylist}
                  className="btn-3d-amber inline-flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Music className="w-3.5 h-3.5" />
                  <span>Playlist &amp; Upload</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleDeafen}
                className="btn-3d-white inline-flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                title={deafened ? 'Unmute Incoming Voice Audio' : 'Mute Incoming Voice Audio'}
              >
                {deafened ? (
                  <VolumeX className="w-3.5 h-3.5 text-rose-500" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-[#2874F0]" />
                )}
                <span>{deafened ? 'Audio Muted' : 'Speaker On'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleToggleMic()}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold rounded-xl cursor-pointer whitespace-nowrap shrink-0 ${
                  micJoined ? 'btn-3d-emerald' : 'btn-3d-blue'
                }`}
              >
                {micJoined ? (
                  <Mic className="w-3.5 h-3.5 text-[#FFE500]" />
                ) : (
                  <MicOff className="w-3.5 h-3.5" />
                )}
                {micJoined ? `Live Mic · ${speakingLevel}%` : 'Turn On Mic'}
              </button>

              <button
                type="button"
                onClick={() => void handleAuctionBid()}
                className="btn-3d-orange inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#FFE500]" />
                BFF Bid
              </button>
            </div>
          </div>

          {micError && (
            <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-400 text-rose-100 text-xs font-semibold">
              {micError}
            </div>
          )}

          {/* Heart Room Category Tabs */}
          {roomMode === 'heart' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {(['All', 'Chat', 'Game', 'Gift', 'Contest'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setHeartFilter(t)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    heartFilter === t
                      ? 'bg-white text-[#4c0d99] shadow-xs'
                      : 'bg-white/15 text-white hover:bg-white/25'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          )}

          {/* Video Watch Room Screen */}
          {roomMode === 'video' && (
            <div className="bg-black/60 border border-white/15 rounded-2xl p-5 space-y-3 text-center">
              {selectedVideo ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-sky-200">
                    <span className="inline-flex items-center gap-1.5 font-bold">
                      <Film className="w-4 h-4 text-rose-400" />
                      Now Playing: {selectedVideo.title} ({selectedVideo.duration})
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedVideo(null)}
                      className="text-white/80 hover:underline cursor-pointer"
                    >
                      Change Video
                    </button>
                  </div>
                  <div className="h-24 rounded-xl bg-gradient-to-r from-sky-900/80 via-indigo-900/80 to-blue-900/80 flex items-center justify-center border border-white/10">
                    <div className="text-sm font-bold text-white">
                      Sync Watch Active · Hosted by {selectedVideo.host}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs sm:text-sm text-sky-100">
                    Enter a clip or topic name to host a live Watch Party with real room players
                  </p>
                  <div className="flex flex-wrap sm:flex-nowrap max-w-md mx-auto gap-2 pt-1">
                    <input
                      type="text"
                      value={customVideoTitle}
                      onChange={(e) => setCustomVideoTitle(e.target.value)}
                      placeholder="Enter watch party title..."
                      className="flex-1 min-w-[160px] px-3 py-1.5 text-xs rounded-xl bg-white/10 border border-white/20 text-white placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-[#FFE500]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!customVideoTitle.trim()) return;
                        setSelectedVideo({
                          title: customVideoTitle.trim(),
                          duration: 'LIVE',
                          host: activeProfile.name,
                        });
                        setCustomVideoTitle('');
                      }}
                      className="btn-3d-blue px-4 py-1.5 text-xs font-extrabold rounded-xl text-white cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Host Clip
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Celebration Special Top Bar */}
          {roomMode === 'wedding' && (
            <div className="bg-white/85 backdrop-blur-xs rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 border border-blue-200/80">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <div className="px-3 py-1.5 rounded-xl bg-blue-100 text-blue-900 font-bold">
                  Host: {activeProfile.name}
                </div>
                {otherPlayers[0] && (
                  <div className="px-3 py-1.5 rounded-xl bg-rose-100 text-rose-900 font-bold">
                    Co-Host: {otherPlayers[0].name}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={handleSendFlowers}
                className="btn-3d-orange inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
              >
                <Heart className="w-3.5 h-3.5" />
                <span className="tabular-nums">Flowers ({flowerCount})</span>
              </button>
            </div>
          )}

          {/* Club Lucky Roll */}
          {roomMode === 'club' && (
            <div className="bg-white/5 border border-pink-500/30 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-pink-500/20 border border-pink-400/50 flex items-center justify-center text-2xl">
                  🌹
                </div>
                <div>
                  <div className="text-sm font-bold text-pink-200">
                    Center Stage Live Spotlight
                  </div>
                  <div className="text-xs text-slate-300">
                    Speak on live mic or roll a lucky number for the whole room.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLuckyNumber}
                className="btn-3d-yellow px-4 py-2 text-xs font-extrabold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
              >
                {luckyNumber ? `Lucky #${luckyNumber} (Roll Again)` : 'Lucky Number'}
              </button>
            </div>
          )}

          {bidNotice && (
            <div className="p-3 text-xs font-semibold bg-black/40 border border-[#FFE500] text-[#FFE500] rounded-xl">
              {bidNotice}
            </div>
          )}

          {/* Live Stage Mic Seats (Real Joined Players Only) */}
          <div
            className={`grid gap-3 ${
              roomMode === 'video'
                ? 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-6'
                : 'grid-cols-2 sm:grid-cols-4'
            }`}
          >
            {dedupedSeats.map((p, idx) => {
              const isLightWedding = roomMode === 'wedding';
              const isSelf = p.profileId === activeProfile.profileId;
              const matchedProfile = profiles.find((pr) => pr.profileId === p.profileId);
              const targetProfile: SocialProfile = matchedProfile || {
                ...activeProfile,
                profileId: p.profileId,
                memberUid: p.profileId.replace(/^prof_/, ''),
                name: p.name,
                badge: p.badge,
                level: p.level,
                avatarUrl: p.avatarUrl,
              };
              const isPeerSpeaking = p.micActive && (p.isSpeaking || p.audioLevel > 8);

              return (
                <div
                  key={p.profileId}
                  className={`p-3.5 rounded-2xl border flex flex-col justify-between gap-2.5 transition-all ${
                    isPeerSpeaking
                      ? 'ring-2 ring-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.45)] '
                      : ''
                  }${
                    isLightWedding
                      ? 'bg-white/90 border-blue-200 text-slate-900 shadow-xs'
                      : 'bg-white/10 border-white/15 text-white'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] gap-1">
                    <span className={`font-mono ${isLightWedding ? 'text-slate-600' : 'text-blue-100/85'}`}>
                      Seat #{idx + 1}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                        p.micActive
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
                          : isLightWedding
                            ? 'bg-slate-200 text-slate-600'
                            : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {p.micActive ? (
                        <Mic className="w-2.5 h-2.5" />
                      ) : (
                        <MicOff className="w-2.5 h-2.5" />
                      )}
                      {p.micActive ? 'LIVE' : 'MUTE'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 rounded-full overflow-hidden bg-gradient-to-br from-[#2874F0] to-cyan-500 text-white text-[11px] font-extrabold flex items-center justify-center shrink-0">
                      {p.avatarUrl ? (
                        <img src={p.avatarUrl} alt={p.name} className="w-full h-full object-cover" />
                      ) : (
                        p.name.slice(0, 2).toUpperCase()
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenProfile(targetProfile)}
                      className="text-left text-sm font-bold hover:underline truncate cursor-pointer"
                    >
                      {p.name} {isSelf ? '(You)' : ''}
                    </button>
                  </div>

                  <div
                    className={`flex items-center justify-between gap-2 pt-1.5 border-t text-xs ${
                      isLightWedding ? 'border-slate-200' : 'border-white/15'
                    }`}
                  >
                    <span
                      className={`font-mono text-[11px] ${
                        isLightWedding ? 'text-amber-700' : 'text-[#FFE500]'
                      }`}
                    >
                      Lv.{p.level} · {p.badge}
                    </span>
                    {!isSelf && (
                      <button
                        type="button"
                        onClick={() => onOpenGift(targetProfile)}
                        className={`inline-flex items-center gap-1 font-extrabold hover:underline cursor-pointer ${
                          isLightWedding ? 'text-[#FB641B]' : 'text-[#FFE500]'
                        }`}
                      >
                        <Gift className="w-3.5 h-3.5" />
                        Gift
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {roomMode !== 'video' && (
              <button
                type="button"
                onClick={() => void handleToggleMic()}
                className={`p-3.5 rounded-2xl border border-dashed flex flex-col items-center justify-center text-center gap-1 transition-colors cursor-pointer ${
                  roomMode === 'wedding'
                    ? 'bg-white/60 border-blue-400 text-slate-800 hover:bg-white/85'
                    : 'bg-white/5 border-white/30 text-white hover:bg-white/10'
                }`}
              >
                <span className="font-mono text-[11px] opacity-80">Voice Controls</span>
                <span className="text-xs font-bold">
                  {micJoined ? 'Mute My Mic' : '+ Turn On Live Mic'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Live Room Chat */}
      <div className="fk-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
          <h2 className="text-sm font-bold text-slate-900">
            Voice Room Live Chat ({visibleMessages.length})
          </h2>
          <span className="text-xs text-slate-500">
            Real-time sync active across all devices in this room
          </span>
        </div>

        <div className="space-y-2 max-h-60 overflow-y-auto">
          {visibleMessages.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500">
              Room chat is clear. Say hello or turn on your microphone to talk live!
            </div>
          ) : (
            visibleMessages.map((msg) => (
              <div
                key={msg.id}
                className={`p-2.5 rounded-xl border text-xs break-words ${
                  msg.kind === 'gift'
                    ? 'bg-amber-50 border-amber-200 text-amber-950'
                    : msg.kind === 'system'
                      ? 'bg-blue-50/70 border-blue-200 text-slate-700'
                      : 'bg-[#F1F3F6] border-slate-200 text-slate-800'
                }`}
              >
                <strong className="text-[#2874F0] mr-1.5">{msg.sender}:</strong>
                <span>{msg.text}</span>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handlePostRoomChat} className="flex gap-2">
          <input
            type="text"
            value={roomMsg}
            onChange={(e) => setRoomMsg(e.target.value)}
            placeholder="Say something to real players in the Voice Room..."
            className="flex-1 min-w-0 min-h-[42px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
          />
          <button
            type="submit"
            className="btn-3d-blue px-5 py-2 text-xs font-extrabold uppercase rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            Send
          </button>
        </form>
      </div>
    </section>
  );
}

export function ChatsView({
  socialState,
  memberToken,
  initialThread,
  onOpenGift,
  onOpenProfile,
  onOpenInvite,
  onStateUpdate,
}: {
  socialState: SocialStatePayload;
  memberToken: string | null;
  initialThread?: SocialProfile | null;
  onOpenGift: (profile: SocialProfile) => void;
  onOpenProfile: (profile: SocialProfile) => void;
  onOpenInvite?: () => void;
  onStateUpdate: (state: SocialStatePayload) => void;
}) {
  const {activeProfile, profiles, chats, connectedProfileIds = []} = socialState;
  const connectedSet = new Set(connectedProfileIds);
  const [inboxThreads, setInboxThreads] = useState<CloudDirectInboxItem[]>([]);
  const [liveThreadMessages, setLiveThreadMessages] = useState<ChatMessageRecord[]>([]);

  // Combine real profiles + anyone who sent us a direct message in Cloud Inbox
  const friends = useMemo(() => {
    const map = new Map<string, SocialProfile>();
    for (const p of profiles) {
      if (p.profileId !== activeProfile.profileId) {
        map.set(p.profileId, p);
      }
    }
    for (const item of inboxThreads) {
      if (item.peerProfileId !== activeProfile.profileId && !map.has(item.peerProfileId)) {
        map.set(item.peerProfileId, {
          ...activeProfile,
          profileId: item.peerProfileId,
          memberUid: item.peerProfileId.replace(/^prof_/, ''),
          name: item.peerName,
          avatarUrl: item.peerAvatarUrl,
          badge: 'PLAYER',
          level: 1,
          onlineStatus: 'Online',
        });
      }
    }
    return Array.from(map.values());
  }, [profiles, inboxThreads, activeProfile]);

  const [selectedThreadId, setSelectedThreadId] = useState<string>(
    initialThread?.profileId || ''
  );
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (initialThread?.profileId) {
      setSelectedThreadId(initialThread.profileId);
    } else if (!selectedThreadId && friends[0]?.profileId) {
      setSelectedThreadId(friends[0].profileId);
    }
  }, [initialThread, friends, selectedThreadId]);

  const activeFriend =
    friends.find((f) => f.profileId === selectedThreadId) || friends[0] || null;

  // Live subscribe to user's DM Inbox + currently selected conversation
  useEffect(() => {
    const unsubInbox = subscribeCloudDirectInbox(activeProfile.profileId, (items) => {
      setInboxThreads(items);
    });
    return unsubInbox;
  }, [activeProfile.profileId]);

  useEffect(() => {
    if (!activeFriend) {
      setLiveThreadMessages([]);
      return;
    }
    const unsubCloud = subscribeCloudDirectMessages(
      activeProfile.profileId,
      activeFriend.profileId,
      (msgs) => {
        setLiveThreadMessages(msgs);
      }
    );
    const unsubWs = realtimeArenaService.subscribeDirectMessages((evt) => {
      if (
        (evt.senderProfileId === activeFriend.profileId &&
          evt.recipientProfileId === activeProfile.profileId) ||
        (evt.senderProfileId === activeProfile.profileId &&
          evt.recipientProfileId === activeFriend.profileId)
      ) {
        setLiveThreadMessages((prev) => {
          if (prev.some((m) => m.id === evt.id)) return prev;
          return [
            ...prev,
            {
              id: evt.id,
              threadProfileId: activeFriend.profileId,
              senderName: evt.senderName,
              body: evt.body,
              isGiftNote: false,
              createdAt: evt.createdAt,
            },
          ];
        });
      }
    });
    return () => {
      unsubCloud();
      unsubWs();
    };
  }, [activeProfile.profileId, activeFriend]);

  // Merge cloud live thread messages + any local/API thread messages without duplicates
  const threadMessages = useMemo(() => {
    if (!activeFriend) return [];
    const map = new Map<string, ChatMessageRecord>();
    for (const c of chats) {
      if (c.threadProfileId === activeFriend.profileId) {
        map.set(c.id, c);
      }
    }
    for (const m of liveThreadMessages) {
      map.set(m.id, m);
    }
    return Array.from(map.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [chats, liveThreadMessages, activeFriend]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFriend || !messageText.trim()) return;
    const cleanText = messageText.trim();
    setSending(true);
    try {
      const [cloudRes, apiRes] = await Promise.allSettled([
        sendCloudDirectMessage(activeProfile, activeFriend, cleanText, false),
        sendChatMsg(memberToken, activeFriend.profileId, cleanText),
      ]);
      if (apiRes.status === 'fulfilled') {
        onStateUpdate(apiRes.value.state);
      } else if (cloudRes.status === 'fulfilled') {
        setLiveThreadMessages((prev) => [...prev, cloudRes.value]);
      }
      setMessageText('');
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 overflow-x-hidden box-border">
      <div className="fk-card rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[480px]">
        {/* Friends Thread List */}
        <aside className="md:col-span-4 border-b md:border-b-0 md:border-r border-slate-200 bg-[#F1F3F6] divide-y divide-slate-200">
          <div className="fk-topbar px-4 py-3 text-white font-bold text-sm flex items-center justify-between gap-2">
            <span>Real Players &amp; Chats ({friends.length})</span>
            {onOpenInvite && (
              <button
                type="button"
                onClick={onOpenInvite}
                className="btn-3d-orange inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-3 h-3" />
                Add ID
              </button>
            )}
          </div>
          {friends.length === 0 ? (
            <div className="p-5 text-center space-y-3">
              <p className="text-xs text-slate-600 leading-relaxed">
                No other real registered players connected yet. Add a friend using their permanent User ID or share your invite code!
              </p>
              {onOpenInvite && (
                <button
                  type="button"
                  onClick={onOpenInvite}
                  className="btn-3d-blue inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Connect by User ID
                </button>
              )}
            </div>
          ) : (
            friends.map((friend) => (
              <button
                key={friend.profileId}
                type="button"
                onClick={() => setSelectedThreadId(friend.profileId)}
                className={`w-full p-3.5 text-left transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                  activeFriend?.profileId === friend.profileId
                    ? 'bg-white border-r-2 border-[#2874F0]'
                    : 'hover:bg-white/70'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 truncate flex items-center gap-1.5">
                    <span className="truncate">{friend.name}</span>
                    {connectedSet.has(friend.profileId) && (
                      <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-emerald-100 text-emerald-800 shrink-0">
                        Squad
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    Lv.{friend.level} · {friend.onlineStatus}
                  </div>
                </div>
                <span className="font-mono text-[11px] text-[#2874F0] shrink-0">
                  {friend.badge}
                </span>
              </button>
            ))
          )}
        </aside>

        {/* Active Conversation Panel */}
        {activeFriend ? (
          <div className="md:col-span-8 flex flex-col justify-between bg-white">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {activeFriend.name}
                </h2>
                <div className="text-xs text-slate-500 font-mono">
                  ID: {activeFriend.numericId} · {activeFriend.onlineStatus}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenProfile(activeFriend)}
                  className="btn-3d-white px-3 py-1.5 text-xs font-extrabold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  Profile
                </button>
                <button
                  type="button"
                  onClick={() => onOpenGift(activeFriend)}
                  className="btn-3d-orange inline-flex items-center gap-1 px-3 py-1.5 text-xs font-extrabold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Gift className="w-3.5 h-3.5" />
                  Send Gift
                </button>
              </div>
            </div>

            <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-96 bg-[#F8FAFC]/50">
              {threadMessages.length === 0 ? (
                <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center gap-2 text-slate-500">
                  <Sparkles className="w-6 h-6 text-[#2874F0] opacity-75" />
                  <p className="text-xs sm:text-sm font-medium">
                    Say hello or send a gift to start live chatting with{' '}
                    <strong className="text-slate-800">{activeFriend.name}</strong>.
                  </p>
                </div>
              ) : (
                threadMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`p-3 sm:p-3.5 rounded-xl border text-xs break-words ${
                      msg.isGiftNote
                        ? 'bg-amber-50 border-amber-200 text-amber-950'
                        : msg.senderName === activeProfile.name
                          ? 'bg-blue-50 border-blue-200 text-slate-900 ml-3 sm:ml-8'
                          : 'bg-white border-slate-200 text-slate-900 mr-3 sm:mr-8'
                    }`}
                  >
                    <div className="font-bold text-[#2874F0] mb-0.5">
                      {msg.senderName}
                    </div>
                    <div className="leading-relaxed">{msg.body}</div>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleSend}
              className="p-3 sm:p-4 border-t border-slate-200 flex gap-2 bg-white"
            >
              <input
                type="text"
                required
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                placeholder={`Message ${activeFriend.name}...`}
                className="flex-1 min-w-0 min-h-[42px] px-3.5 py-2 text-sm bg-[#F8FAFC] border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
              />
              <button
                type="submit"
                disabled={sending}
                className="btn-3d-blue px-5 py-2 text-xs font-extrabold uppercase rounded-xl disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                Send
              </button>
            </form>
          </div>
        ) : (
          <div className="md:col-span-8 flex flex-col items-center justify-center p-8 text-center bg-white text-slate-500">
            <Sparkles className="w-8 h-8 text-[#2874F0] mb-2 opacity-80" />
            <div className="text-sm font-bold text-slate-800">
              Select a player or add a friend to chat live
            </div>
            <p className="text-xs text-slate-500 mt-1 max-w-sm">
              Real-time messaging works seamlessly across browsers and mobile devices as soon as players register.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
