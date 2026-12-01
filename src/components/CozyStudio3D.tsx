import {
  Camera,
  ChevronDown,
  ChevronUp,
  Download,
  Hand,
  Heart,
  Laugh,
  Move,
  Music2,
  Palette,
  RotateCw,
  Save,
  Share2,
  Sliders,
  Sofa,
  Sparkles,
  Sun,
  Swords,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {
  DEFAULT_ROOM_LAYOUT,
  ROOM_DECOR_CATALOG,
} from '../data/weplayCatalog.ts';
import {saveRoomDecorLayout} from '../services/memberService.ts';
import {realtimeArenaService} from '../services/realtimeArenaService.ts';
import {soundService} from '../services/soundService.ts';
import {
  AppView,
  RoomDecorPlacement,
  RoomLightingPreset,
  SocialStatePayload,
} from '../types.ts';
import {
  AvatarAction,
  AvatarRig,
  JointOverrides,
  animateCompanionDuo,
  animateSoloCharacter,
  buildAvatarRig,
} from './three/avatarRig.ts';
import {
  buildCozyRoomShell,
  buildDecorItemMesh,
} from './three/roomFurniture.ts';
import {disposeObjectTree} from './three/texturesAndMaterials.ts';

interface CozyStudio3DProps {
  socialState: SocialStatePayload;
  memberToken: string | null;
  onStateUpdate: (state: SocialStatePayload) => void;
  onNavigate: (view: AppView) => void;
  onOpenShopDecor: () => void;
}

const DEFAULT_JOINTS: JointOverrides = {
  headYaw: 0,
  headPitch: 0,
  torsoLean: 0,
  torsoTwist: 0,
  leftShoulder: 0,
  rightShoulder: 0,
  leftElbow: 0,
  rightElbow: 0,
  leftHip: 0,
  rightHip: 0,
  leftKnee: 0,
  rightKnee: 0,
};

const POSE_PRESETS: Array<{label: string; joints: Partial<JointOverrides>}> = [
  {label: 'Neutral', joints: {}},
  {
    label: 'Hero Stance',
    joints: {
      headYaw: -0.18,
      torsoLean: -0.08,
      leftShoulder: 0.45,
      rightShoulder: 0.45,
      leftElbow: 1.05,
      rightElbow: 1.05,
      leftHip: 0.2,
      rightHip: -0.18,
      leftKnee: 0.18,
    },
  },
  {
    label: 'Double Wave',
    joints: {
      headPitch: -0.12,
      leftShoulder: 2.1,
      rightShoulder: 2.1,
      leftElbow: 0.65,
      rightElbow: 0.65,
    },
  },
  {
    label: 'High Kick',
    joints: {
      torsoLean: -0.25,
      torsoTwist: 0.28,
      leftShoulder: 1.15,
      rightShoulder: 1.15,
      leftElbow: 1.25,
      rightElbow: 1.25,
      rightHip: 1.45,
      rightKnee: 0.15,
    },
  },
  {
    label: 'Royal Bow',
    joints: {
      headPitch: 0.35,
      torsoLean: 0.52,
      leftShoulder: 0.35,
      rightShoulder: 0.9,
      rightElbow: 1.35,
      leftKnee: 0.15,
    },
  },
];

const SWATCH_COLORS = [
  '#2874F0',
  '#FB641B',
  '#FFE500',
  '#EC4899',
  '#10B981',
  '#8B5CF6',
  '#D97706',
  '#DBEAFE',
];

interface EmoteMeta {
  id: AvatarAction;
  label: string;
  moodLabel: string;
  moodHex: string;
  burstColor: number;
  emoji: string;
}

const EMOTE_META_MAP: Record<AvatarAction, EmoteMeta> = {
  idle: {
    id: 'idle',
    label: 'Relaxed',
    moodLabel: 'Calm Focus',
    moodHex: '#60A5FA',
    burstColor: 0x60a5fa,
    emoji: '✨',
  },
  walk: {
    id: 'walk',
    label: 'Walk',
    moodLabel: 'Active Stride',
    moodHex: '#38BDF8',
    burstColor: 0x38bdf8,
    emoji: '🚶',
  },
  wave: {
    id: 'wave',
    label: 'Wave',
    moodLabel: 'Friendly Greet',
    moodHex: '#38BDF8',
    burstColor: 0x38bdf8,
    emoji: '👋',
  },
  dance: {
    id: 'dance',
    label: 'Dance',
    moodLabel: 'Party Groove',
    moodHex: '#A855F7',
    burstColor: 0xa855f7,
    emoji: '💃',
  },
  laugh: {
    id: 'laugh',
    label: 'Laugh',
    moodLabel: 'Pure Joy',
    moodHex: '#FACC15',
    burstColor: 0xfacc15,
    emoji: '😂',
  },
  cheer: {
    id: 'cheer',
    label: 'Cheer',
    moodLabel: 'Victory Hype',
    moodHex: '#FB641B',
    burstColor: 0xfb641b,
    emoji: '🎉',
  },
  heart: {
    id: 'heart',
    label: 'Heart',
    moodLabel: 'Warm Affection',
    moodHex: '#F43F5E',
    burstColor: 0xf43f5e,
    emoji: '💖',
  },
  hug: {
    id: 'hug',
    label: 'Hug',
    moodLabel: 'Cozy Embrace',
    moodHex: '#F43F5E',
    burstColor: 0xf43f5e,
    emoji: '🤗',
  },
  kiss: {
    id: 'kiss',
    label: 'Kiss',
    moodLabel: 'Romantic Spark',
    moodHex: '#EC4899',
    burstColor: 0xec4899,
    emoji: '😘',
  },
  combat: {
    id: 'combat',
    label: 'Combat',
    moodLabel: 'Battle Mode',
    moodHex: '#EF4444',
    burstColor: 0xef4444,
    emoji: '⚔️',
  },
};

const RADIAL_EMOTES: AvatarAction[] = [
  'wave',
  'dance',
  'laugh',
  'cheer',
  'heart',
  'hug',
  'kiss',
  'combat',
];

const QUICK_ACCESS_EMOTES: Array<{id: AvatarAction; label: string}> = [
  {id: 'wave', label: 'Wave'},
  {id: 'dance', label: 'Dance'},
  {id: 'laugh', label: 'Laugh'},
  {id: 'cheer', label: 'Cheer'},
  {id: 'heart', label: 'Heart'},
  {id: 'hug', label: 'Hug'},
  {id: 'combat', label: 'Combat'},
  {id: 'idle', label: 'Idle'},
];

function createHeartParticleMesh(colorHex: number): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.06);
  shape.bezierCurveTo(0.08, 0.0, 0.09, 0.09, 0.04, 0.09);
  shape.bezierCurveTo(0.015, 0.09, 0, 0.06, 0, 0.045);
  shape.bezierCurveTo(0, 0.06, -0.015, 0.09, -0.04, 0.09);
  shape.bezierCurveTo(-0.09, 0.09, -0.08, 0.0, 0, -0.06);

  const geo = new THREE.ShapeGeometry(shape);
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
  });
  return new THREE.Mesh(geo, mat);
}

function EmoteIconBadge({id, className = 'w-4 h-4'}: {id: AvatarAction; className?: string}) {
  switch (id) {
    case 'wave':
      return <Hand className={className} />;
    case 'dance':
      return <Music2 className={className} />;
    case 'laugh':
      return <Laugh className={className} />;
    case 'cheer':
      return <Trophy className={className} />;
    case 'heart':
    case 'hug':
      return <Heart className={className} />;
    case 'combat':
      return <Swords className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

export function CozyStudio3D({
  socialState,
  memberToken,
  onStateUpdate,
  onOpenShopDecor,
}: CozyStudio3DProps) {
  const {activeProfile, profiles, ownedItems} = socialState;
  const ownedSet = useMemo(
    () => new Set(ownedItems.map((i) => i.itemKey)),
    [ownedItems]
  );

  const partnerChoices = useMemo(
    () => profiles.filter((p) => p.profileId !== activeProfile.profileId),
    [profiles, activeProfile.profileId]
  );

  const [partnerId, setPartnerId] = useState<string>(
    () => partnerChoices[0]?.profileId || 'prof_heart'
  );
  const [studioTab, setStudioTab] = useState<'interact' | 'joints' | 'decor'>(
    'interact'
  );
  const [action, setAction] = useState<AvatarAction>('idle');
  const [lastEmote, setLastEmote] = useState<AvatarAction>('wave');
  const [radialOpen, setRadialOpen] = useState(false);
  const [hudHiddenForCapture, setHudHiddenForCapture] = useState(false);
  const [snapshotUrl, setSnapshotUrl] = useState<string | null>(null);
  const [snapshotCopied, setSnapshotCopied] = useState(false);
  const [autoWaveBanner, setAutoWaveBanner] = useState<string | null>(null);

  const [joints, setJoints] = useState<JointOverrides>(DEFAULT_JOINTS);
  const [partnerJoints, setPartnerJoints] =
    useState<JointOverrides>(DEFAULT_JOINTS);
  const [poseTarget, setPoseTarget] = useState<'player' | 'partner'>('player');
  const [quality4K4D, setQuality4K4D] = useState<boolean>(true);
  const [lighting, setLighting] = useState<RoomLightingPreset>(
    activeProfile.roomLighting || 'cozy'
  );
  const [decorItems, setDecorItems] = useState<RoomDecorPlacement[]>(() =>
    activeProfile.roomDecorLayout?.length
      ? activeProfile.roomDecorLayout
      : DEFAULT_ROOM_LAYOUT
  );
  const [selectedDecorId, setSelectedDecorId] = useState<string | null>(
    decorItems[0]?.instanceId || null
  );
  const [floorPlaceMode, setFloorPlaceMode] = useState(false);
  const [dockExpanded, setDockExpanded] = useState(true);
  const [distanceMeters, setDistanceMeters] = useState<number>(1.35);
  const [savingRoom, setSavingRoom] = useState(false);
  const [roomStatusMsg, setRoomStatusMsg] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [arenaStats, setArenaStats] = useState<{
    onlinePlayers: number;
    activeShards: number;
    shardId?: string;
  }>({onlinePlayers: 1, activeShards: 1});

  useEffect(() => {
    realtimeArenaService.connect(activeProfile, 'studio3d');
    return realtimeArenaService.subscribeStats((st) => setArenaStats(st));
  }, [activeProfile]);

  const mountRef = useRef<HTMLDivElement | null>(null);

  // Refs for frame-rate-independent Three.js loop (zero React re-init)
  const actionRef = useRef<AvatarAction>(action);
  const lastEmoteRef = useRef<AvatarAction>(lastEmote);
  const jointsRef = useRef<JointOverrides>(joints);
  const partnerJointsRef = useRef<JointOverrides>(partnerJoints);
  const quality4K4DRef = useRef<boolean>(quality4K4D);
  const lightingRef = useRef<RoomLightingPreset>(lighting);
  const decorItemsRef = useRef<RoomDecorPlacement[]>(decorItems);
  const selectedDecorIdRef = useRef<string | null>(selectedDecorId);
  const floorPlaceModeRef = useRef<boolean>(floorPlaceMode);
  const keysPressedRef = useRef<Record<string, boolean>>({});
  const dpadMoveRef = useRef<{dx: number; dz: number}>({dx: 0, dz: 0});
  const walkToPartnerRef = useRef<boolean>(false);
  const companionEnteringRef = useRef<boolean>(false);
  const autoWaveTimeoutRef = useRef<number | null>(null);
  const mountSkippedRef = useRef<boolean>(false);

  actionRef.current = action;
  lastEmoteRef.current = lastEmote;
  jointsRef.current = joints;
  partnerJointsRef.current = partnerJoints;
  quality4K4DRef.current = quality4K4D;
  lightingRef.current = lighting;
  decorItemsRef.current = decorItems;
  selectedDecorIdRef.current = selectedDecorId;
  floorPlaceModeRef.current = floorPlaceMode;

  // Imperative scene callbacks synced via refs
  const syncDecorGroupRef = useRef<((items: RoomDecorPlacement[]) => void) | null>(
    null
  );
  const syncLightingRef = useRef<((preset: RoomLightingPreset) => void) | null>(
    null
  );
  const syncQualityRef = useRef<((ultra: boolean) => void) | null>(null);
  const resetPlayerPosRef = useRef<(() => void) | null>(null);
  const spawnBurstRef = useRef<((emoteId: AvatarAction) => void) | null>(null);
  const spawnCompanionEntranceRef = useRef<(() => void) | null>(null);
  const captureRenderRef = useRef<(() => string | null) | null>(null);

  const triggerEmote = useCallback((next: AvatarAction) => {
    if (autoWaveTimeoutRef.current !== null) {
      window.clearTimeout(autoWaveTimeoutRef.current);
      autoWaveTimeoutRef.current = null;
    }
    setAction(next);
    setLastEmote(next);
    setRadialOpen(false);
    spawnBurstRef.current?.(next);
    soundService.playClick();
    realtimeArenaService.sendMove(0, 0, 0, next);
  }, []);

  const triggerPartnerArrivalWave = useCallback((friendName: string) => {
    spawnCompanionEntranceRef.current?.();
    if (autoWaveTimeoutRef.current !== null) {
      window.clearTimeout(autoWaveTimeoutRef.current);
    }
    setAction('wave');
    setLastEmote('wave');
    spawnBurstRef.current?.('wave');
    setAutoWaveBanner(`${friendName} entered the space — Auto-Waved! 👋`);
    autoWaveTimeoutRef.current = window.setTimeout(() => {
      setAction((curr) => (curr === 'wave' ? 'idle' : curr));
      setAutoWaveBanner(null);
      autoWaveTimeoutRef.current = null;
    }, 2600);
  }, []);

  // Auto-wave whenever companion selection changes (skipping initial mount)
  useEffect(() => {
    if (!mountSkippedRef.current) {
      mountSkippedRef.current = true;
      return;
    }
    const partnerObj = partnerChoices.find((p) => p.profileId === partnerId);
    triggerPartnerArrivalWave(partnerObj?.name || 'Friend');
  }, [partnerId, partnerChoices, triggerPartnerArrivalWave]);

  // Keyboard hotkey 'E' to toggle Radial Emote Menu
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if (
        document.activeElement &&
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)
      ) {
        return;
      }
      if (e.code === 'KeyE') {
        e.preventDefault();
        setRadialOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setRadialOpen(false);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  // Sync decor objects whenever decorItems changes
  useEffect(() => {
    syncDecorGroupRef.current?.(decorItems);
  }, [decorItems]);

  // Sync lighting preset whenever lighting changes
  useEffect(() => {
    syncLightingRef.current?.(lighting);
  }, [lighting]);

  // Sync 4K Ultra-HD & 4D Depth quality mode
  useEffect(() => {
    syncQualityRef.current?.(quality4K4D);
  }, [quality4K4D]);

  // Initialize Three.js WebGL scene once on mount
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      const probeCanvas = document.createElement('canvas');
      const probeGl =
        probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      let isSoftwareGl = false;
      if (probeGl) {
        const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
        const rawRenderer = dbg
          ? String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
          : String(probeGl.getParameter(probeGl.RENDERER) || '');
        isSoftwareGl =
          /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
            rawRenderer
          );
      }

      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.shadowMap.enabled = !isSoftwareGl;
      if (!isSoftwareGl) {
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      }

      const initW = Math.max(300, container.clientWidth);
      const initH = Math.max(260, container.clientHeight);
      renderer.setPixelRatio(
        isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
      );
      renderer.setSize(initW, initH);
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#eef2f9');

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;

      const camera = new THREE.PerspectiveCamera(44, initW / initH, 0.1, 60);
      camera.position.set(3.8, 3.1, 4.9);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.target.set(0, 1.0, -0.35);
      controls.minDistance = 2.4;
      controls.maxDistance = 10.5;
      controls.maxPolarAngle = Math.PI / 2 - 0.06;

      // Room Lighting Rig
      const hemi = new THREE.HemisphereLight(0xfffbeb, 0xcbd5e1, 0.65);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.25);
      keyLight.position.set(4.5, 6.2, 4.2);
      if (!isSoftwareGl) {
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(1024, 1024);
        keyLight.shadow.camera.near = 0.5;
        keyLight.shadow.camera.far = 20;
        keyLight.shadow.camera.left = -5;
        keyLight.shadow.camera.right = 5;
        keyLight.shadow.camera.top = 5;
        keyLight.shadow.camera.bottom = -5;
        keyLight.shadow.normalBias = 0.02;
      }
      scene.add(keyLight);

      const lampPoint = new THREE.PointLight(0xffb74d, 1.8, 9, 1.8);
      lampPoint.position.set(-2.0, 1.9, -2.1);
      scene.add(lampPoint);

      // 4D Depth Volumetric Rim Light & Ambient Bokeh Orbs
      const rim4DLight = new THREE.DirectionalLight(0x60a5fa, 0.85);
      rim4DLight.position.set(-3.8, 4.2, -3.5);
      scene.add(rim4DLight);

      const depth4DGroup = new THREE.Group();
      scene.add(depth4DGroup);
      const orbGeo4D = new THREE.SphereGeometry(0.032, 10, 10);
      const depthOrbs: Array<{
        mesh: THREE.Mesh;
        radius: number;
        speed: number;
        phase: number;
        baseY: number;
      }> = [];
      for (let i = 0; i < 18; i++) {
        const orbMat = new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? 0xffe500 : i % 3 === 1 ? 0x38bdf8 : 0xf43f5e,
          transparent: true,
          opacity: 0.45,
        });
        const orb = new THREE.Mesh(orbGeo4D, orbMat);
        depth4DGroup.add(orb);
        depthOrbs.push({
          mesh: orb,
          radius: 1.6 + (i % 5) * 0.45,
          speed: 0.25 + (i % 4) * 0.08,
          phase: (i / 18) * Math.PI * 2,
          baseY: 0.65 + (i % 6) * 0.34,
        });
      }

      syncQualityRef.current = (ultra: boolean) => {
        renderer.setPixelRatio(
          isSoftwareGl
            ? 1
            : ultra
              ? Math.min((window.devicePixelRatio || 1) * 1.5, 3)
              : Math.min(window.devicePixelRatio || 1, 1.5)
        );
        rim4DLight.intensity = ultra ? 0.95 : 0.2;
        depth4DGroup.visible = ultra;
      };
      syncQualityRef.current(quality4K4DRef.current);

      // Room shell + dynamic decor container
      const {shell, floorPlaneMesh, neonWallMat} = buildCozyRoomShell();
      scene.add(shell);

      const decorGroup = new THREE.Group();
      scene.add(decorGroup);

      // Selection highlight ring
      const selectRing = new THREE.Mesh(
        new THREE.RingGeometry(0.68, 0.78, 32),
        new THREE.MeshBasicMaterial({
          color: 0xffe500,
          side: THREE.DoubleSide,
        })
      );
      selectRing.rotation.x = -Math.PI / 2;
      selectRing.position.y = 0.02;
      selectRing.visible = false;
      scene.add(selectRing);

      // Build Player Avatar & Companion Avatar
      const playerRig: AvatarRig = buildAvatarRig({
        shirtColor: 0x2874f0,
        pantsColor: 0x1e293b,
        skinColor: 0xfde2c8,
        hairColor: 0x172337,
        accentColor: 0xffe500,
        hasCrown: true,
      });
      playerRig.root.position.set(-0.75, 0, 0.85);
      playerRig.root.rotation.y = Math.PI * 0.55;
      scene.add(playerRig.root);

      // Mood Halo & Ground Aura Ring on Player Avatar
      const moodAuraMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      });
      const moodGroundAura = new THREE.Mesh(
        new THREE.TorusGeometry(0.58, 0.026, 12, 42),
        moodAuraMat
      );
      moodGroundAura.rotation.x = Math.PI / 2;
      moodGroundAura.position.y = 0.03;
      playerRig.root.add(moodGroundAura);

      const moodCrownHaloMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.65,
      });
      const moodCrownHalo = new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.016, 10, 32),
        moodCrownHaloMat
      );
      moodCrownHalo.rotation.x = Math.PI / 2;
      moodCrownHalo.position.y = 1.92;
      playerRig.root.add(moodCrownHalo);

      const companionRig: AvatarRig = buildAvatarRig({
        shirtColor: 0xec4899,
        pantsColor: 0x312e81,
        skinColor: 0xffebd6,
        hairColor: 0x5b21b6,
        accentColor: 0xfb641b,
        hasCrown: false,
      });
      companionRig.root.position.set(0.6, 0, 0.85);
      companionRig.root.rotation.y = -Math.PI * 0.55;
      scene.add(companionRig.root);

      // Pre-allocated Heart & Combat particles
      const heartPool: Array<{mesh: THREE.Mesh; phase: number; speed: number}> = [];
      for (let i = 0; i < 10; i++) {
        const mesh = createHeartParticleMesh(i % 2 === 0 ? 0xf43f5e : 0xfb7185);
        mesh.visible = false;
        scene.add(mesh);
        heartPool.push({
          mesh,
          phase: (i / 10) * Math.PI * 2,
          speed: 0.75 + (i % 3) * 0.25,
        });
      }

      const combatRingMat = new THREE.MeshBasicMaterial({
        color: 0xfb641b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      });
      const combatRing = new THREE.Mesh(
        new THREE.RingGeometry(0.18, 0.34, 24),
        combatRingMat
      );
      combatRing.visible = false;
      scene.add(combatRing);

      // Pre-allocated Emote Burst 3D Particle Pool (24 geometric sparkles)
      interface BurstParticle {
        mesh: THREE.Mesh;
        mat: THREE.MeshBasicMaterial;
        vx: number;
        vy: number;
        vz: number;
        life: number;
        maxLife: number;
      }
      const burstGeo = new THREE.OctahedronGeometry(0.055, 0);
      const burstPool: BurstParticle[] = Array.from({length: 24}, () => {
        const mat = new THREE.MeshBasicMaterial({
          color: 0xffe500,
          transparent: true,
          opacity: 0,
        });
        const mesh = new THREE.Mesh(burstGeo, mat);
        mesh.visible = false;
        scene.add(mesh);
        return {mesh, mat, vx: 0, vy: 0, vz: 0, life: 99, maxLife: 1.2};
      });

      spawnBurstRef.current = (emoteId: AvatarAction) => {
        const meta = EMOTE_META_MAP[emoteId] || EMOTE_META_MAP.idle;
        const origin = playerRig.root.position;
        burstPool.forEach((bp, idx) => {
          const angle = (idx / burstPool.length) * Math.PI * 2 + Math.random() * 0.35;
          const horizSpeed = 1.15 + Math.random() * 1.35;
          bp.vx = Math.cos(angle) * horizSpeed;
          bp.vy = 1.4 + Math.random() * 1.6;
          bp.vz = Math.sin(angle) * horizSpeed;
          bp.life = 0;
          bp.maxLife = 0.85 + Math.random() * 0.45;
          bp.mat.color.setHex(idx % 3 === 0 ? 0xffffff : meta.burstColor);
          bp.mat.opacity = 1;
          bp.mesh.position.set(origin.x, 1.05 + Math.random() * 0.45, origin.z);
          bp.mesh.scale.setScalar(1);
          bp.mesh.visible = true;
        });
      };

      const companionHome = new THREE.Vector3(0.6, 0, 0.85);
      spawnCompanionEntranceRef.current = () => {
        companionRig.root.position.set(2.8, 0, -2.5);
        companionEnteringRef.current = true;
      };

      captureRenderRef.current = () => {
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL('image/png');
      };

      // Lighting sync function
      syncLightingRef.current = (preset: RoomLightingPreset) => {
        if (preset === 'daylight') {
          scene.background = new THREE.Color('#eaf4ff');
          hemi.color.set(0xffffff);
          hemi.intensity = 0.95;
          keyLight.color.set(0xffffff);
          keyLight.intensity = 1.4;
          lampPoint.intensity = 0.5;
          neonWallMat.color.set(0x2874f0);
          neonWallMat.emissive.set(0x2874f0);
          neonWallMat.emissiveIntensity = 0.4;
          renderer.toneMappingExposure = 1.1;
        } else if (preset === 'neon') {
          scene.background = new THREE.Color('#13192b');
          hemi.color.set(0x818cf8);
          hemi.intensity = 0.45;
          keyLight.color.set(0x93c5fd);
          keyLight.intensity = 0.75;
          lampPoint.color.set(0xf43f5e);
          lampPoint.intensity = 2.6;
          neonWallMat.color.set(0xec4899);
          neonWallMat.emissive.set(0xec4899);
          neonWallMat.emissiveIntensity = 1.9;
          renderer.toneMappingExposure = 1.15;
        } else {
          scene.background = new THREE.Color('#f1f3f6');
          hemi.color.set(0xfffbeb);
          hemi.intensity = 0.65;
          keyLight.color.set(0xfff1d6);
          keyLight.intensity = 1.2;
          lampPoint.color.set(0xffb74d);
          lampPoint.intensity = 2.1;
          neonWallMat.color.set(0x2874f0);
          neonWallMat.emissive.set(0x2874f0);
          neonWallMat.emissiveIntensity = 0.85;
          renderer.toneMappingExposure = 1.05;
        }
      };
      syncLightingRef.current(lightingRef.current);

      // Decor mesh pool rebuild on item change
      const decorNodes = new Map<string, THREE.Group>();
      syncDecorGroupRef.current = (items: RoomDecorPlacement[]) => {
        for (const node of decorNodes.values()) {
          decorGroup.remove(node);
          disposeObjectTree(node);
        }
        decorNodes.clear();

        for (const item of items) {
          const meshGroup = buildDecorItemMesh(
            item.decorKey,
            item.colorHex,
            item.instanceId
          );
          meshGroup.position.set(item.x, 0, item.z);
          meshGroup.rotation.y = item.rotationY;
          decorGroup.add(meshGroup);
          decorNodes.set(item.instanceId, meshGroup);
        }
      };
      syncDecorGroupRef.current(decorItemsRef.current);

      resetPlayerPosRef.current = () => {
        playerRig.root.position.set(-0.75, 0, 0.85);
        companionRig.root.position.set(0.6, 0, 0.85);
        companionEnteringRef.current = false;
      };

      // Raycasting for selecting decor OR tapping floor to move selected furniture
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      let downX = 0;
      let downY = 0;

      const onPointerDown = (e: PointerEvent) => {
        downX = e.clientX;
        downY = e.clientY;
      };

      const onPointerUp = (e: PointerEvent) => {
        const moveDist = Math.hypot(e.clientX - downX, e.clientY - downY);
        if (moveDist > 6) return;

        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);

        if (floorPlaceModeRef.current && selectedDecorIdRef.current) {
          const floorHits = raycaster.intersectObject(floorPlaneMesh, false);
          if (floorHits.length > 0) {
            const pt = floorHits[0].point;
            const nx = Math.max(-3.5, Math.min(3.5, Number(pt.x.toFixed(2))));
            const nz = Math.max(-3.5, Math.min(3.5, Number(pt.z.toFixed(2))));
            setDecorItems((prev) =>
              prev.map((d) =>
                d.instanceId === selectedDecorIdRef.current
                  ? {...d, x: nx, z: nz}
                  : d
              )
            );
            return;
          }
        }

        const hits = raycaster.intersectObjects(decorGroup.children, true);
        if (hits.length > 0) {
          let curr: THREE.Object3D | null = hits[0].object;
          while (curr && !curr.userData?.instanceId) {
            curr = curr.parent;
          }
          if (curr?.userData?.instanceId) {
            setSelectedDecorId(String(curr.userData.instanceId));
            setStudioTab('decor');
          }
        }
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      const onKeyDown = (e: KeyboardEvent) => {
        if (
          document.activeElement &&
          ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)
        ) {
          return;
        }
        keysPressedRef.current[e.code] = true;
      };
      const onKeyUp = (e: KeyboardEvent) => {
        keysPressedRef.current[e.code] = false;
      };
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);

      const resizeObserver = new ResizeObserver(() => {
        const w = Math.max(300, container.clientWidth);
        const h = Math.max(260, container.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      });
      resizeObserver.observe(container);

      const clock = new THREE.Clock();
      const tmpDir = new THREE.Vector3();
      const tmpCompDir = new THREE.Vector3();
      const tmpMid = new THREE.Vector3();
      const targetMoodColor = new THREE.Color(0x38bdf8);
      let disposed = false;
      let rafId = 0;
      let timerId: number | null = null;
      let lastReportedDist = 0;
      const pixelBuf = new Uint8Array(4);

      const renderFrame = () => {
        if (disposed) return;

        const dt = Math.min(0.05, clock.getDelta() || 0.016);
        const elapsed = clock.elapsedTime;
        const currAction = actionRef.current;

        // Smooth Mood Halo Color Update from last triggered emote
        const moodMeta =
          EMOTE_META_MAP[lastEmoteRef.current] || EMOTE_META_MAP.idle;
        targetMoodColor.set(moodMeta.moodHex);
        moodAuraMat.color.lerp(targetMoodColor, Math.min(1, dt * 6));
        moodCrownHaloMat.color.lerp(targetMoodColor, Math.min(1, dt * 6));
        const haloPulse = 0.92 + Math.sin(elapsed * 3.8) * 0.09;
        moodGroundAura.scale.set(haloPulse, haloPulse, 1);
        moodAuraMat.opacity = 0.36 + Math.sin(elapsed * 3.8) * 0.14;
        moodCrownHalo.position.y = 1.9 + Math.sin(elapsed * 3.2) * 0.04;
        moodCrownHalo.rotation.z = elapsed * 0.8;

        // Movement input (Keyboard WASD/Arrows or On-screen D-Pad)
        let moveX = dpadMoveRef.current.dx;
        let moveZ = dpadMoveRef.current.dz;
        const keys = keysPressedRef.current;
        if (keys.KeyW || keys.ArrowUp) moveZ -= 1;
        if (keys.KeyS || keys.ArrowDown) moveZ += 1;
        if (keys.KeyA || keys.ArrowLeft) moveX -= 1;
        if (keys.KeyD || keys.ArrowRight) moveX += 1;

        let isPlayerMoving = false;
        if (Math.abs(moveX) > 0.01 || Math.abs(moveZ) > 0.01) {
          walkToPartnerRef.current = false;
          isPlayerMoving = true;
          tmpDir.set(moveX, 0, moveZ).normalize();
          playerRig.root.position.x = THREE.MathUtils.clamp(
            playerRig.root.position.x + tmpDir.x * dt * 2.4,
            -3.5,
            3.5
          );
          playerRig.root.position.z = THREE.MathUtils.clamp(
            playerRig.root.position.z + tmpDir.z * dt * 2.4,
            -3.5,
            3.5
          );
          playerRig.root.rotation.y = Math.atan2(tmpDir.x, tmpDir.z);
          realtimeArenaService.sendMove(
            playerRig.root.position.x,
            playerRig.root.position.z,
            playerRig.root.rotation.y,
            currAction
          );
        }

        // Companion Doorway Walk-In when new friend enters space
        let isCompanionMoving = false;
        if (companionEnteringRef.current) {
          tmpCompDir
            .subVectors(companionHome, companionRig.root.position)
            .setY(0);
          const rem = tmpCompDir.length();
          if (rem > 0.08) {
            isCompanionMoving = true;
            tmpCompDir.normalize();
            companionRig.root.position.addScaledVector(
              tmpCompDir,
              Math.min(rem, dt * 2.1)
            );
            companionRig.root.rotation.y = Math.atan2(tmpCompDir.x, tmpCompDir.z);
          } else {
            companionRig.root.position.copy(companionHome);
            companionRig.root.rotation.y = -Math.PI * 0.55;
            companionEnteringRef.current = false;
          }
        }

        const isDuoMode =
          currAction === 'hug' || currAction === 'kiss' || currAction === 'combat';

        const dist = playerRig.root.position.distanceTo(companionRig.root.position);
        const desiredDuoDist =
          currAction === 'kiss' ? 0.40 : currAction === 'hug' ? 0.46 : 0.96;

        if (isDuoMode && !isPlayerMoving) {
          tmpDir
            .subVectors(companionRig.root.position, playerRig.root.position)
            .setY(0);
          const d = tmpDir.length();
          if (d > 0.001) {
            tmpDir.normalize();
            playerRig.root.rotation.y = Math.atan2(tmpDir.x, tmpDir.z);
            companionRig.root.rotation.y = Math.atan2(-tmpDir.x, -tmpDir.z);

            if (Math.abs(d - desiredDuoDist) > 0.05) {
              const step =
                Math.sign(d - desiredDuoDist) *
                Math.min(Math.abs(d - desiredDuoDist), dt * 2.2);
              playerRig.root.position.addScaledVector(tmpDir, step);
              isPlayerMoving = true;
            }
          }
        }

        // 4D Depth Orbiting Bokeh Spheres
        if (depth4DGroup.visible) {
          for (const orb of depthOrbs) {
            const ang = elapsed * orb.speed + orb.phase;
            orb.mesh.position.set(
              Math.cos(ang) * orb.radius,
              orb.baseY + Math.sin(elapsed * 1.4 + orb.phase) * 0.22,
              Math.sin(ang) * orb.radius
            );
          }
        }

        if (isDuoMode && !isPlayerMoving && !isCompanionMoving) {
          animateCompanionDuo(playerRig, companionRig, currAction, elapsed, dt);
        } else {
          animateSoloCharacter(
            playerRig,
            currAction,
            elapsed,
            dt,
            jointsRef.current,
            isPlayerMoving
          );
          animateSoloCharacter(
            companionRig,
            isCompanionMoving ? 'walk' : 'idle',
            elapsed + 1.4,
            dt,
            partnerJointsRef.current,
            isCompanionMoving
          );
        }

        // Update Emote Burst Particle Pool
        for (const bp of burstPool) {
          if (!bp.mesh.visible) continue;
          bp.life += dt;
          if (bp.life >= bp.maxLife) {
            bp.mesh.visible = false;
            continue;
          }
          const progress = bp.life / bp.maxLife;
          bp.mesh.position.x += bp.vx * dt;
          bp.mesh.position.y += bp.vy * dt;
          bp.mesh.position.z += bp.vz * dt;
          bp.vy -= 2.4 * dt; // subtle gravity arc
          bp.mesh.rotation.x += dt * 4.5;
          bp.mesh.rotation.y += dt * 3.8;
          const sc = Math.max(0.05, 1 - progress * 0.85);
          bp.mesh.scale.setScalar(sc);
          bp.mat.opacity = Math.max(0, 1 - progress);
        }

        // Update duo particles (Hearts for Hug/Kiss, Impact Ring for Combat)
        tmpMid
          .addVectors(playerRig.root.position, companionRig.root.position)
          .multiplyScalar(0.5);

        const showHearts = (currAction === 'hug' || currAction === 'kiss') && !isPlayerMoving;
        for (let i = 0; i < heartPool.length; i++) {
          const hp = heartPool[i];
          hp.mesh.visible = showHearts;
          if (showHearts) {
            const t = ((elapsed * hp.speed + hp.phase) % 2) / 2;
            hp.mesh.position.set(
              tmpMid.x + Math.sin(elapsed * 2 + hp.phase) * 0.35,
              1.15 + t * 1.15,
              tmpMid.z + Math.cos(elapsed * 2 + hp.phase) * 0.25
            );
            hp.mesh.lookAt(camera.position);
            (hp.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t;
          }
        }

        if (currAction === 'combat' && !isPlayerMoving) {
          const strikeWave = (elapsed * 2.6) % 1;
          combatRing.visible = true;
          combatRing.position.set(tmpMid.x, 1.1, tmpMid.z);
          combatRing.lookAt(camera.position);
          const s = 0.6 + strikeWave * 1.4;
          combatRing.scale.set(s, s, s);
          combatRingMat.opacity = Math.max(0, 0.85 * (1 - strikeWave));
        } else {
          combatRing.visible = false;
        }

        // Highlight selected decor node
        const selNode = selectedDecorIdRef.current
          ? decorNodes.get(selectedDecorIdRef.current)
          : null;
        if (selNode) {
          selectRing.visible = true;
          selectRing.position.set(selNode.position.x, 0.025, selNode.position.z);
        } else {
          selectRing.visible = false;
        }

        if (Math.abs(dist - lastReportedDist) > 0.08) {
          lastReportedDist = dist;
          setDistanceMeters(Number(dist.toFixed(2)));
        }

        controls.update();
        renderer.render(scene, camera);

        if (isSoftwareGl) {
          const gl = renderer.getContext();
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixelBuf);
          timerId = window.setTimeout(renderFrame, 80);
        } else {
          rafId = window.requestAnimationFrame(renderFrame);
        }
      };

      renderFrame();

      return () => {
        disposed = true;
        if (rafId) window.cancelAnimationFrame(rafId);
        if (timerId !== null) window.clearTimeout(timerId);
        if (autoWaveTimeoutRef.current !== null) {
          window.clearTimeout(autoWaveTimeoutRef.current);
        }
        resizeObserver.disconnect();
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        controls.dispose();
        disposeObjectTree(scene);
        envTex.dispose();
        pmrem.dispose();
        renderer.dispose();
      };
    } catch (err) {
      setWebglError(
        err instanceof Error
          ? err.message
          : '3D WebGL viewport could not initialize on this browser.'
      );
    }
  }, []);

  const activePartner =
    partnerChoices.find((p) => p.profileId === partnerId) ||
    partnerChoices[0] ||
    activeProfile;

  const selectedPlacement =
    decorItems.find((d) => d.instanceId === selectedDecorId) || null;

  const handleCaptureSnapshot = () => {
    setHudHiddenForCapture(true);
    setRadialOpen(false);
    setSnapshotCopied(false);
    soundService.playSuccess();
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const dataUrl = captureRenderRef.current?.() || null;
        setHudHiddenForCapture(false);
        if (dataUrl) {
          setSnapshotUrl(dataUrl);
        }
      });
    });
  };

  const handleDownloadSnapshot = () => {
    if (!snapshotUrl) return;
    const a = document.createElement('a');
    a.href = snapshotUrl;
    a.download = `rainaksh-verse-studio-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    soundService.playReward();
  };

  const handleShareSnapshot = async () => {
    if (!snapshotUrl) return;
    try {
      const resp = await fetch(snapshotUrl);
      const blob = await resp.blob();
      if (navigator.share && typeof File !== 'undefined') {
        const file = new File([blob], 'rainaksh-verse-snapshot.png', {type: 'image/png'});
        if (!navigator.canShare || navigator.canShare({files: [file]})) {
          await navigator.share({
            title: `${activeProfile.name} in RAINAKSH WORLD 3D Studio`,
            text: `Mood: ${EMOTE_META_MAP[lastEmote].moodLabel}`,
            files: [file],
          });
          setSnapshotCopied(true);
          return;
        }
      }
      if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([new ClipboardItem({'image/png': blob})]);
        setSnapshotCopied(true);
        return;
      }
    } catch {
      // ignore fallback to download
    }
    handleDownloadSnapshot();
    setSnapshotCopied(true);
  };

  const handleAddDecorItem = (decorKey: string, defaultColor: string) => {
    const newId = `dec_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    const nextItem: RoomDecorPlacement = {
      instanceId: newId,
      decorKey,
      x: Number(((Math.random() - 0.5) * 2.4).toFixed(2)),
      z: Number(((Math.random() - 0.5) * 2.4).toFixed(2)),
      rotationY: 0,
      colorHex: defaultColor,
    };
    setDecorItems((prev) => [...prev, nextItem]);
    setSelectedDecorId(newId);
    setRoomStatusMsg(null);
  };

  const handleNudgeSelected = (dx: number, dz: number) => {
    if (!selectedDecorId) return;
    setDecorItems((prev) =>
      prev.map((d) =>
        d.instanceId === selectedDecorId
          ? {
              ...d,
              x: Math.max(-3.5, Math.min(3.5, Number((d.x + dx).toFixed(2)))),
              z: Math.max(-3.5, Math.min(3.5, Number((d.z + dz).toFixed(2)))),
            }
          : d
      )
    );
  };

  const handleRotateSelected = () => {
    if (!selectedDecorId) return;
    setDecorItems((prev) =>
      prev.map((d) =>
        d.instanceId === selectedDecorId
          ? {...d, rotationY: Number((d.rotationY + Math.PI / 4).toFixed(3))}
          : d
      )
    );
  };

  const handleTintSelected = (colorHex: string) => {
    if (!selectedDecorId) return;
    setDecorItems((prev) =>
      prev.map((d) =>
        d.instanceId === selectedDecorId ? {...d, colorHex} : d
      )
    );
  };

  const handleRemoveSelected = () => {
    if (!selectedDecorId) return;
    setDecorItems((prev) => prev.filter((d) => d.instanceId !== selectedDecorId));
    setSelectedDecorId(null);
  };

  const handleSaveRoom = async () => {
    setSavingRoom(true);
    setRoomStatusMsg(null);
    try {
      const res = await saveRoomDecorLayout(memberToken, lighting, decorItems);
      onStateUpdate(res.state);
      setRoomStatusMsg(res.message);
    } catch (err) {
      setRoomStatusMsg(
        err instanceof Error ? err.message : 'Could not save 3D room layout.'
      );
    } finally {
      setSavingRoom(false);
    }
  };

  const inRange = distanceMeters <= 1.75;
  const activeMoodMeta = EMOTE_META_MAP[lastEmote] || EMOTE_META_MAP.idle;

  return (
    <section className="w-full max-w-7xl mx-auto px-3 sm:px-6 pt-4 pb-24 space-y-4 overflow-x-hidden box-border">
      {/* Studio Top Bar */}
      <div className="fk-card rounded-2xl px-3.5 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-bold uppercase tracking-wide text-[#2874F0] break-words">
            3D &amp; 4D 4K Ultra-HD Interactive Studio
          </div>
          <h1 className="text-base sm:text-xl font-extrabold text-slate-900 break-words">
            {activeProfile.name} &amp; {activePartner.name} Studio
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setQuality4K4D((v) => !v)}
            className={`px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0 ${
              quality4K4D
                ? 'btn-3d-gold text-[#FFE500]'
                : 'btn-3d-white'
            }`}
          >
            {quality4K4D ? '4K · 4D Depth ON' : 'HD Mode'}
          </button>

          <span className="px-2.5 py-1 rounded-xl font-mono text-[11px] font-bold border bg-blue-50 text-[#2874F0] border-blue-200 tabular-nums">
            Live Shard: {arenaStats.shardId || 'studio3d-1'} · {arenaStats.onlinePlayers} Online
          </span>

          <span
            className={`px-2.5 py-1 rounded-xl font-mono text-xs font-bold border ${
              inRange
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            Dist: {distanceMeters.toFixed(2)}m {inRange ? '· In Range' : ''}
          </span>

          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-[#F1F3F6] px-2.5 py-1.5 rounded-xl border border-slate-200">
            <Users className="w-3.5 h-3.5 text-[#2874F0]" />
            <select
              value={partnerId}
              onChange={(e) => setPartnerId(e.target.value)}
              aria-label="Select 3D companion"
              className="bg-transparent font-bold text-slate-900 focus:outline-none max-w-[140px]"
            >
              {partnerChoices.map((p) => (
                <option key={p.profileId} value={p.profileId}>
                  {p.name} (Lv.{p.level})
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={() => triggerPartnerArrivalWave(activePartner.name)}
            className="btn-3d-blue inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
            title="Walk friend in from doorway & trigger Auto-Wave"
          >
            <UserPlus className="w-3.5 h-3.5 text-[#FFE500]" />
            <span>Call Friend In</span>
          </button>

          <button
            type="button"
            disabled={savingRoom}
            onClick={() => void handleSaveRoom()}
            className="btn-3d-orange inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-extrabold text-white disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingRoom ? 'Saving...' : 'Save Room'}</span>
          </button>
        </div>
      </div>

      {roomStatusMsg && (
        <div
          role="status"
          className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900"
        >
          {roomStatusMsg}
        </div>
      )}

      {/* Responsive CSS Grid (Zero overlap on mobile & desktop) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* 3D Viewport Container + Horizontal Quick-Access Emote Bar Below Viewport */}
        <div className="lg:col-span-8 flex flex-col gap-3">
          <div className="bg-[#172337] rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
            <div className="relative w-full h-[320px] sm:h-[460px] lg:h-[540px]">
              {webglError ? (
                <div className="w-full h-full flex items-center justify-center p-6 text-center text-white text-sm">
                  {webglError}
                </div>
              ) : (
                <div ref={mountRef} className="w-full h-full touch-none" />
              )}

              {/* Top-Left Emote Preview Floating 3D HUD */}
              {!hudHiddenForCapture && (
                <div className="absolute top-3 left-3 z-20 pointer-events-none flex flex-col gap-2">
                  <div className="pointer-events-auto flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-[#0B1730]/88 backdrop-blur-md border border-white/20 text-white shadow-xl">
                    <div
                      key={lastEmote}
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-lg shadow-inner border border-white/25 animate-bounce shrink-0"
                      style={{
                        background: `radial-gradient(circle at 30% 30%, ${activeMoodMeta.moodHex}aa, #0B1730)`,
                        boxShadow: `0 0 18px ${activeMoodMeta.moodHex}66`,
                      }}
                    >
                      <span>{activeMoodMeta.emoji}</span>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-sky-300">
                          Emote Preview
                        </span>
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-[9px] font-bold text-emerald-300">
                          Visible to Space
                        </span>
                      </div>
                      <div className="text-xs font-extrabold text-white truncate">
                        {activeMoodMeta.label} ·{' '}
                        <span style={{color: activeMoodMeta.moodHex}}>
                          {activeMoodMeta.moodLabel}
                        </span>
                      </div>
                    </div>
                  </div>

                  {autoWaveBanner && (
                    <div className="px-3 py-1.5 rounded-xl bg-sky-600/95 text-white text-[11px] font-bold border border-sky-300/40 shadow-lg">
                      {autoWaveBanner}
                    </div>
                  )}
                </div>
              )}

              {/* Top-Right Camera Snapshot & Radial Wheel Triggers */}
              {!hudHiddenForCapture && (
                <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRadialOpen((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0 ${
                      radialOpen
                        ? 'btn-3d-yellow'
                        : 'btn-3d-slate text-white'
                    }`}
                    title="Open Radial Emote Menu (Press E)"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Emotes (E)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCaptureSnapshot}
                    className="btn-3d-slate inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold text-white cursor-pointer whitespace-nowrap shrink-0"
                    title="Hide HUDs & capture high-res 3D Snapshot"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#FFE500]" />
                    <span>Snapshot</span>
                  </button>
                </div>
              )}

              {/* Radial Emote Menu Overlay */}
              {radialOpen && !hudHiddenForCapture && (
                <div
                  className="absolute inset-0 z-30 flex items-center justify-center bg-[#040814]/45 backdrop-blur-[2px]"
                  onClick={() => setRadialOpen(false)}
                >
                  <div
                    className="relative w-[270px] h-[270px] sm:w-[300px] sm:h-[300px] rounded-full bg-[#09152E]/85 border-2 border-white/25 shadow-[0_0_50px_rgba(40,116,240,0.45)] flex items-center justify-center"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => triggerEmote('idle')}
                      className="w-20 h-20 rounded-full bg-gradient-to-br from-[#2874F0] to-[#0B1730] border-2 border-[#FFE500] text-white flex flex-col items-center justify-center shadow-lg hover:scale-105 transition-transform cursor-pointer z-10"
                    >
                      <span className="text-lg">✨</span>
                      <span className="text-[10px] font-extrabold uppercase">Reset</span>
                    </button>

                    {RADIAL_EMOTES.map((emoteId, idx) => {
                      const angle = (idx / RADIAL_EMOTES.length) * Math.PI * 2 - Math.PI / 2;
                      const radius = 104;
                      const leftPct = 50 + (Math.cos(angle) * radius * 100) / 300;
                      const topPct = 50 + (Math.sin(angle) * radius * 100) / 300;
                      const meta = EMOTE_META_MAP[emoteId];
                      const active = action === emoteId;
                      return (
                        <button
                          key={emoteId}
                          type="button"
                          onClick={() => triggerEmote(emoteId)}
                          style={{
                            left: `${leftPct}%`,
                            top: `${topPct}%`,
                            borderColor: active ? '#FFE500' : meta.moodHex,
                          }}
                          className={`-translate-x-1/2 -translate-y-1/2 absolute w-14 h-14 rounded-full border-2 flex flex-col items-center justify-center text-white shadow-lg transition-transform hover:scale-110 cursor-pointer ${
                            active
                              ? 'bg-[#FB641B] scale-110'
                              : 'bg-[#102042]/95 hover:bg-[#17326B]'
                          }`}
                        >
                          <span className="text-base leading-none">{meta.emoji}</span>
                          <span className="text-[9px] font-bold mt-0.5">{meta.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Collapsible Non-Backdrop-Blurred Solid Bottom Action Dock */}
              {!hudHiddenForCapture && (
                <div className="absolute bottom-3 left-3 right-3 flex flex-col items-center pointer-events-none">
                  <div className="pointer-events-auto bg-[#172337] text-white border border-slate-700 rounded-xl shadow-lg px-2.5 py-2 max-w-full">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#FFE500] px-1.5">
                        Action: {action.toUpperCase()} · Mood: {activeMoodMeta.moodLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDockExpanded((v) => !v)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-300 hover:text-white px-1.5 py-0.5 cursor-pointer"
                      >
                        {dockExpanded ? (
                          <>
                            Hide <ChevronDown className="w-3.5 h-3.5" />
                          </>
                        ) : (
                          <>
                            Controls <ChevronUp className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                    </div>

                    {dockExpanded && (
                      <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                        {(
                          [
                            {id: 'idle', label: 'Idle'},
                            {id: 'wave', label: 'Wave'},
                            {id: 'dance', label: 'Dance'},
                            {id: 'laugh', label: 'Laugh'},
                            {id: 'hug', label: 'Hug'},
                            {id: 'kiss', label: 'Kiss'},
                            {id: 'combat', label: 'Combat'},
                          ] as Array<{id: AvatarAction; label: string}>
                        ).map((btn) => (
                          <button
                            key={btn.id}
                            type="button"
                            onClick={() => triggerEmote(btn.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                              action === btn.id
                                ? btn.id === 'hug' || btn.id === 'kiss'
                                  ? 'bg-rose-500 text-white'
                                  : btn.id === 'combat'
                                    ? 'bg-[#FB641B] text-white'
                                    : 'bg-[#2874F0] text-white'
                                : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                            }`}
                          >
                            {btn.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Horizontal Quick-Access Emote Bar Directly Below Viewport */}
          <div className="fk-card rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mr-1">
                Quick Emotes:
              </span>
              {QUICK_ACCESS_EMOTES.map((q) => {
                const meta = EMOTE_META_MAP[q.id];
                const isActive = action === q.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => triggerEmote(q.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'text-white shadow-md border-2'
                        : 'btn-3d-white'
                    }`}
                    style={
                      isActive
                        ? {
                            backgroundColor: meta.moodHex,
                            borderColor: '#172337',
                          }
                        : undefined
                    }
                  >
                    <EmoteIconBadge id={q.id} className="w-3.5 h-3.5" />
                    <span>{q.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setRadialOpen(true)}
              className="btn-3d-gold inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold text-[#FFE500] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Radial Wheel (E)
            </button>
          </div>
        </div>

        {/* Right / Below Inspector Panel (Flex/Grid, Responsive, No Overlap) */}
        <div className="lg:col-span-4 fk-card rounded-2xl overflow-hidden flex flex-col">
          {/* Inspector Tabs */}
          <div className="grid grid-cols-3 bg-[#F1F3F6] border-b border-slate-200 p-1.5 gap-1.5">
            <button
              type="button"
              onClick={() => setStudioTab('interact')}
              className={`py-2 px-2 text-xs font-bold rounded-xl inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                studioTab === 'interact'
                  ? 'btn-3d-blue text-white'
                  : 'btn-3d-white'
              }`}
            >
              <Heart className="w-3.5 h-3.5" />
              Interact
            </button>
            <button
              type="button"
              onClick={() => setStudioTab('joints')}
              className={`py-2 px-2 text-xs font-bold rounded-xl inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                studioTab === 'joints'
                  ? 'btn-3d-blue text-white'
                  : 'btn-3d-white'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              Rig Joints
            </button>
            <button
              type="button"
              onClick={() => setStudioTab('decor')}
              className={`py-2 px-2 text-xs font-bold rounded-xl inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                studioTab === 'decor'
                  ? 'btn-3d-blue text-white'
                  : 'btn-3d-white'
              }`}
            >
              <Sofa className="w-3.5 h-3.5" />
              Room Decor
            </button>
          </div>

          <div className="p-4 space-y-4 max-h-[540px] overflow-y-auto">
            {studioTab === 'interact' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-900">
                    Realistic Duo Interactions
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Selecting Hug, Kiss, or Combat smoothly steps your avatar
                    into realistic proximity with {activePartner.name}.
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => triggerEmote('hug')}
                      className={`p-3 rounded-xl text-center space-y-1 cursor-pointer ${
                        action === 'hug'
                          ? 'btn-3d-amber text-white'
                          : 'btn-3d-white'
                      }`}
                    >
                      <Heart className={`w-4 h-4 mx-auto ${action === 'hug' ? 'text-white' : 'text-rose-500'}`} />
                      <div className="text-xs font-bold">Hug</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerEmote('kiss')}
                      className={`p-3 rounded-xl text-center space-y-1 cursor-pointer ${
                        action === 'kiss'
                          ? 'btn-3d-blue text-white'
                          : 'btn-3d-white'
                      }`}
                    >
                      <Sparkles className={`w-4 h-4 mx-auto ${action === 'kiss' ? 'text-[#FFE500]' : 'text-pink-500'}`} />
                      <div className="text-xs font-bold">Kiss</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerEmote('combat')}
                      className={`p-3 rounded-xl text-center space-y-1 cursor-pointer ${
                        action === 'combat'
                          ? 'btn-3d-orange text-white'
                          : 'btn-3d-white'
                      }`}
                    >
                      <Swords className={`w-4 h-4 mx-auto ${action === 'combat' ? 'text-[#FFE500]' : 'text-[#FB641B]'}`} />
                      <div className="text-xs font-bold">Combat</div>
                    </button>
                  </div>
                </div>

                {/* Touch-Friendly Walk Pad + WASD Hint */}
                <div className="p-3 bg-[#F1F3F6] border border-slate-200 rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                    <span className="inline-flex items-center gap-1">
                      <Move className="w-3.5 h-3.5 text-[#2874F0]" />
                      Walk Avatar (or WASD / Arrows)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAction('idle');
                        resetPlayerPosRef.current?.();
                      }}
                      className="text-[11px] font-semibold text-[#2874F0] hover:underline cursor-pointer"
                    >
                      Reset Position
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 max-w-[168px] mx-auto">
                    <div />
                    <button
                      type="button"
                      onPointerDown={() => (dpadMoveRef.current = {dx: 0, dz: -1})}
                      onPointerUp={() => (dpadMoveRef.current = {dx: 0, dz: 0})}
                      onPointerLeave={() => (dpadMoveRef.current = {dx: 0, dz: 0})}
                      className="btn-3d-white py-2 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Up
                    </button>
                    <div />
                    <button
                      type="button"
                      onPointerDown={() => (dpadMoveRef.current = {dx: -1, dz: 0})}
                      onPointerUp={() => (dpadMoveRef.current = {dx: 0, dz: 0})}
                      onPointerLeave={() => (dpadMoveRef.current = {dx: 0, dz: 0})}
                      className="btn-3d-white py-2 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Left
                    </button>
                    <button
                      type="button"
                      onClick={() => setAction('idle')}
                      className="btn-3d-blue py-2 rounded-xl text-white text-[11px] font-bold cursor-pointer"
                    >
                      Idle
                    </button>
                    <button
                      type="button"
                      onPointerDown={() => (dpadMoveRef.current = {dx: 1, dz: 0})}
                      onPointerUp={() => (dpadMoveRef.current = {dx: 0, dz: 0})}
                      onPointerLeave={() => (dpadMoveRef.current = {dx: 0, dz: 0})}
                      className="btn-3d-white py-2 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Right
                    </button>
                    <div />
                    <button
                      type="button"
                      onPointerDown={() => (dpadMoveRef.current = {dx: 0, dz: 1})}
                      onPointerUp={() => (dpadMoveRef.current = {dx: 0, dz: 0})}
                      onPointerLeave={() => (dpadMoveRef.current = {dx: 0, dz: 0})}
                      className="btn-3d-white py-2 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Down
                    </button>
                    <div />
                  </div>
                </div>
              </div>
            )}

            {studioTab === 'joints' && (() => {
              const activeJointState =
                poseTarget === 'player' ? joints : partnerJoints;
              const setActiveJointState =
                poseTarget === 'player' ? setJoints : setPartnerJoints;
              const jointSections: Array<{
                title: string;
                items: Array<{
                  key: keyof JointOverrides;
                  label: string;
                  min: number;
                  max: number;
                }>;
              }> = [
                {
                  title: 'Head & Spine',
                  items: [
                    {key: 'headYaw', label: 'Head Turn (Left / Right)', min: -1.1, max: 1.1},
                    {key: 'headPitch', label: 'Head Nod (Up / Down)', min: -0.7, max: 0.7},
                    {key: 'torsoLean', label: 'Torso Lean (Back / Fwd)', min: -0.65, max: 0.75},
                    {key: 'torsoTwist', label: 'Waist Twist', min: -0.9, max: 0.9},
                  ],
                },
                {
                  title: 'Left & Right Arms',
                  items: [
                    {key: 'leftShoulder', label: 'Left Arm Raise', min: -0.5, max: 2.5},
                    {key: 'leftElbow', label: 'Left Elbow Bend', min: 0, max: 1.8},
                    {key: 'rightShoulder', label: 'Right Arm Raise', min: -0.5, max: 2.5},
                    {key: 'rightElbow', label: 'Right Elbow Bend', min: 0, max: 1.8},
                  ],
                },
                {
                  title: 'Left & Right Legs & Knees',
                  items: [
                    {key: 'leftHip', label: 'Left Leg Raise / Swing', min: -0.9, max: 1.65},
                    {key: 'leftKnee', label: 'Left Knee Bend', min: 0, max: 1.65},
                    {key: 'rightHip', label: 'Right Leg Raise / Swing', min: -0.9, max: 1.65},
                    {key: 'rightKnee', label: 'Right Knee Bend', min: 0, max: 1.65},
                  ],
                },
              ];

              return (
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-900">
                      All Body Parts Control (12 Joints)
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveJointState(DEFAULT_JOINTS)}
                      className="text-xs font-bold text-[#2874F0] hover:underline cursor-pointer"
                    >
                      Reset {poseTarget === 'player' ? 'My' : "Partner's"} Pose
                    </button>
                  </div>

                  {/* Player vs Partner Target Switcher */}
                  <div className="grid grid-cols-2 gap-1.5 bg-[#F1F3F6] p-1.5 rounded-xl border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setPoseTarget('player')}
                      className={`py-1.5 px-2 rounded-xl text-[11px] font-bold cursor-pointer ${
                        poseTarget === 'player'
                          ? 'btn-3d-blue text-white'
                          : 'btn-3d-white'
                      }`}
                    >
                      Control: {activeProfile.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPoseTarget('partner')}
                      className={`py-1.5 px-2 rounded-xl text-[11px] font-bold cursor-pointer ${
                        poseTarget === 'partner'
                          ? 'btn-3d-orange text-white'
                          : 'btn-3d-white'
                      }`}
                    >
                      Control: {activePartner.name}
                    </button>
                  </div>

                  {/* Quick Full-Body Pose Presets */}
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      1-Tap Body Pose Presets
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {POSE_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            if (
                              poseTarget === 'player' &&
                              (action === 'hug' || action === 'kiss' || action === 'combat')
                            ) {
                              setAction('idle');
                            }
                            setActiveJointState({
                              ...DEFAULT_JOINTS,
                              ...preset.joints,
                            });
                          }}
                          className="btn-3d-white px-2.5 py-1 rounded-xl text-[11px] font-bold cursor-pointer"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {jointSections.map((section) => (
                    <div
                      key={section.title}
                      className="p-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 space-y-2.5"
                    >
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#2874F0]">
                        {section.title}
                      </div>
                      {section.items.map((slider) => (
                        <label key={slider.key} className="block space-y-1">
                          <div className="flex justify-between text-[11px] font-semibold text-slate-700">
                            <span>{slider.label}</span>
                            <span className="font-mono text-[#2874F0]">
                              {activeJointState[slider.key].toFixed(2)} rad
                            </span>
                          </div>
                          <input
                            type="range"
                            min={slider.min}
                            max={slider.max}
                            step={0.05}
                            value={activeJointState[slider.key]}
                            onChange={(e) => {
                              if (
                                poseTarget === 'player' &&
                                (action === 'hug' || action === 'kiss' || action === 'combat')
                              ) {
                                setAction('idle');
                              }
                              setActiveJointState((prev) => ({
                                ...prev,
                                [slider.key]: Number(e.target.value),
                              }));
                            }}
                            className="w-full accent-[#2874F0] cursor-pointer"
                          />
                        </label>
                      ))}
                    </div>
                  ))}
                </div>
              );
            })()}

            {studioTab === 'decor' && (
              <div className="space-y-4">
                {/* Room Lighting Presets */}
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-slate-900 inline-flex items-center gap-1">
                    <Sun className="w-3.5 h-3.5 text-[#FF9F00]" />
                    Room Lighting Mood
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['cozy', 'daylight', 'neon'] as RoomLightingPreset[]).map(
                      (preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setLighting(preset)}
                          className={`py-1.5 text-xs font-bold capitalize rounded-xl cursor-pointer ${
                            lighting === preset
                              ? 'btn-3d-blue text-white'
                              : 'btn-3d-white'
                          }`}
                        >
                          {preset}
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* Selected Item Editor */}
                {selectedPlacement ? (
                  <div className="p-3 bg-[#F1F3F6] border border-slate-200 rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">
                        Selected:{' '}
                        {ROOM_DECOR_CATALOG.find(
                          (c) => c.key === selectedPlacement.decorKey
                        )?.name || selectedPlacement.decorKey}
                      </span>
                      <button
                        type="button"
                        onClick={handleRemoveSelected}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Remove
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setFloorPlaceMode((v) => !v)}
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-bold cursor-pointer ${
                          floorPlaceMode
                            ? 'btn-3d-emerald text-white'
                            : 'btn-3d-white'
                        }`}
                      >
                        {floorPlaceMode
                          ? 'Tap 3D Floor: ON'
                          : 'Tap 3D Floor to Move'}
                      </button>
                      <button
                        type="button"
                        onClick={handleRotateSelected}
                        className="btn-3d-white inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold cursor-pointer"
                      >
                        <RotateCw className="w-3 h-3" />
                        Rotate 45°
                      </button>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => handleNudgeSelected(-0.35, 0)}
                        className="btn-3d-white py-1 rounded-lg cursor-pointer"
                      >
                        X-
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNudgeSelected(0.35, 0)}
                        className="btn-3d-white py-1 rounded-lg cursor-pointer"
                      >
                        X+
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNudgeSelected(0, -0.35)}
                        className="btn-3d-white py-1 rounded-lg cursor-pointer"
                      >
                        Z-
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNudgeSelected(0, 0.35)}
                        className="btn-3d-white py-1 rounded-lg cursor-pointer"
                      >
                        Z+
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Palette className="w-3.5 h-3.5 text-slate-600 mr-1" />
                      {SWATCH_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => handleTintSelected(c)}
                          aria-label={`Color ${c}`}
                          style={{backgroundColor: c}}
                          className={`w-5 h-5 rounded-full border-2 ${
                            selectedPlacement.colorHex === c
                              ? 'border-slate-900 scale-110'
                              : 'border-white'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="p-2.5 text-xs text-slate-500 bg-[#F1F3F6] rounded-xl">
                    Tap any furniture piece in the 3D room to move, rotate, or
                    recolor it.
                  </div>
                )}

                {/* Furniture Catalog Drawer */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                    <span>Furniture Catalog</span>
                    <button
                      type="button"
                      onClick={onOpenShopDecor}
                      className="text-[11px] font-semibold text-[#2874F0] hover:underline"
                    >
                      Buy More in Shop →
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {ROOM_DECOR_CATALOG.map((cat) => {
                      const unlocked =
                        cat.starterUnlocked ||
                        (cat.shopItemKey ? ownedSet.has(cat.shopItemKey) : false);
                      return (
                        <div
                          key={cat.key}
                          className="fk-card fk-card-hover flex items-center justify-between gap-2 p-2.5 rounded-xl"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate">
                              {cat.name}
                            </div>
                            <div className="text-[10px] text-slate-500 truncate">
                              {cat.category} · {cat.description}
                            </div>
                          </div>
                          {unlocked ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleAddDecorItem(cat.key, cat.defaultColor)
                              }
                              className="btn-3d-blue px-3 py-1 rounded-xl text-white text-[11px] font-bold shrink-0 cursor-pointer"
                            >
                              + Place
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={onOpenShopDecor}
                              className="btn-3d-orange px-3 py-1 rounded-xl text-white text-[11px] font-bold shrink-0 cursor-pointer"
                            >
                              Shop
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Clean Snapshot Save / Share Preview Modal */}
      {snapshotUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="3D Studio Snapshot Preview"
          className="popup-backdrop fixed inset-0 z-50 bg-[#040814]/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="popup-dialog-panel fk-card rounded-2xl shadow-2xl max-w-2xl w-full overflow-hidden">
            <div className="fk-topbar text-white px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-[#FFE500]" />
                <span className="font-display text-sm font-extrabold">
                  3D Studio Snapshot Ready · {activeProfile.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSnapshotUrl(null)}
                aria-label="Close snapshot"
                className="btn-3d-white p-1.5 rounded-xl cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 bg-[#F1F3F6]">
              <div className="rounded-xl overflow-hidden border border-slate-300 bg-[#081226] shadow-inner">
                <img
                  src={snapshotUrl}
                  alt="Captured 3D Studio pose"
                  className="w-full max-h-[60vh] object-contain mx-auto"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-600">
                  Mood: <strong className="text-slate-900">{activeMoodMeta.moodLabel}</strong> · High-resolution PNG
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleShareSnapshot()}
                    className="btn-3d-blue inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    {snapshotCopied ? 'Shared / Copied!' : 'Share'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadSnapshot}
                    className="btn-3d-orange inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Save PNG
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
