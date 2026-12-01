import React, {useEffect, useRef} from 'react';
import {
  WallpaperMotionStyle,
  WallpaperPresetId,
  WallpaperSettings,
} from '../types.ts';

export interface WallpaperPresetMeta {
  id: WallpaperPresetId;
  label: string;
  subtitle: string;
  category: 'nature' | 'cosmic' | 'neon';
  defaultMotion: WallpaperMotionStyle;
  bgTop: string;
  bgBottom: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
}

export const WALLPAPER_PRESETS: WallpaperPresetMeta[] = [
  {
    id: 'royal_aurora',
    label: 'Royal Aurora',
    subtitle: 'Northern Lights Navy & Gold Waves',
    category: 'cosmic',
    defaultMotion: 'aurora',
    bgTop: '#060D1E',
    bgBottom: '#10244D',
    primaryHex: '#2874F0',
    secondaryHex: '#FB641B',
    accentHex: '#FFE500',
  },
  {
    id: 'koi_pond',
    label: 'Zen Koi Pond',
    subtitle: 'Swimming Koi Fish & Lotus Water Ripples',
    category: 'nature',
    defaultMotion: 'ripples',
    bgTop: '#041C24',
    bgBottom: '#093845',
    primaryHex: '#0EA5E9',
    secondaryHex: '#FB641B',
    accentHex: '#FDE68A',
  },
  {
    id: 'neon_butterfly',
    label: 'Glowing Butterflies',
    subtitle: 'Bioluminescent Twilight Flutter',
    category: 'cosmic',
    defaultMotion: 'butterflies',
    bgTop: '#100724',
    bgBottom: '#1F1042',
    primaryHex: '#EC4899',
    secondaryHex: '#38BDF8',
    accentHex: '#FDE047',
  },
  {
    id: 'galaxy_nebula',
    label: 'Cosmic Nebula',
    subtitle: 'Swirling Galaxy, Stars & Shooting Meteors',
    category: 'cosmic',
    defaultMotion: 'nebula',
    bgTop: '#050412',
    bgBottom: '#170E3B',
    primaryHex: '#6366F1',
    secondaryHex: '#EC4899',
    accentHex: '#FFE500',
  },
  {
    id: 'sakura_breeze',
    label: 'Sakura Blossom',
    subtitle: 'Drifting Cherry Petals Under Dusk Sky',
    category: 'nature',
    defaultMotion: 'sakura',
    bgTop: '#181029',
    bgBottom: '#2B193D',
    primaryHex: '#F472B6',
    secondaryHex: '#FB7185',
    accentHex: '#FDE68A',
  },
  {
    id: 'liquid_fluid',
    label: '3D Liquid Silk',
    subtitle: 'Morphing Holographic Plasma Waves',
    category: 'neon',
    defaultMotion: 'fluid',
    bgTop: '#070917',
    bgBottom: '#18143A',
    primaryHex: '#06B6D4',
    secondaryHex: '#A855F7',
    accentHex: '#F43F5E',
  },
  {
    id: 'cyber_grid',
    label: 'Cyber Neon Grid',
    subtitle: 'Electric Cobalt & Synthwave Horizon',
    category: 'neon',
    defaultMotion: 'geometric',
    bgTop: '#040814',
    bgBottom: '#0B1D3E',
    primaryHex: '#0EA5E9',
    secondaryHex: '#2874F0',
    accentHex: '#38BDF8',
  },
  {
    id: 'rainy_neon',
    label: 'Rainy Cyber Night',
    subtitle: 'Neon City Rain & Glowing Bokeh',
    category: 'neon',
    defaultMotion: 'rain',
    bgTop: '#060A14',
    bgBottom: '#101B2E',
    primaryHex: '#38BDF8',
    secondaryHex: '#FB641B',
    accentHex: '#FFE500',
  },
  {
    id: 'golden_arena',
    label: 'Volcanic Ember',
    subtitle: 'Rising Molten Gold & Magma Sparks',
    category: 'neon',
    defaultMotion: 'ember',
    bgTop: '#120905',
    bgBottom: '#2B1408',
    primaryHex: '#FF9F00',
    secondaryHex: '#FB641B',
    accentHex: '#FFE500',
  },
  {
    id: 'emerald_nexus',
    label: 'Digital Matrix',
    subtitle: 'Cascading Emerald Cyber Streams',
    category: 'neon',
    defaultMotion: 'matrix',
    bgTop: '#02120E',
    bgBottom: '#072921',
    primaryHex: '#10B981',
    secondaryHex: '#0EA5E9',
    accentHex: '#6EE7B7',
  },
  {
    id: 'underwater_coral',
    label: 'Abyssal Jellyfish',
    subtitle: 'Bioluminescent Reef & Ocean Bubbles',
    category: 'nature',
    defaultMotion: 'ocean',
    bgTop: '#021226',
    bgBottom: '#07274D',
    primaryHex: '#06B6D4',
    secondaryHex: '#818CF8',
    accentHex: '#67E8F9',
  },
  {
    id: 'waterfall_zen',
    label: 'Mystic Fireflies',
    subtitle: 'Forest Waterfall Mist & Golden Fireflies',
    category: 'nature',
    defaultMotion: 'fireflies',
    bgTop: '#041410',
    bgBottom: '#0C2B22',
    primaryHex: '#34D399',
    secondaryHex: '#10B981',
    accentHex: '#FDE047',
  },
];

export const DEFAULT_WALLPAPER_SETTINGS: WallpaperSettings = {
  preset: 'royal_aurora',
  motionStyle: 'aurora',
  accentHex: '#2874F0',
  speed: 1,
  density: 1,
  glow: 1,
  customImageUrl: '',
  imageDim: 0.55,
};

const STORAGE_KEY = 'questkart_wallpaper_prefs_v1';

const VALID_MOTIONS = new Set<WallpaperMotionStyle>([
  'aurora',
  'starfield',
  'geometric',
  'ember',
  'matrix',
  'ripples',
  'butterflies',
  'nebula',
  'sakura',
  'fluid',
  'rain',
  'ocean',
  'fireflies',
]);

export function loadSavedWallpaperSettings(): WallpaperSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_WALLPAPER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<WallpaperSettings>;
    const validPreset = WALLPAPER_PRESETS.some((p) => p.id === parsed.preset)
      ? (parsed.preset as WallpaperPresetId)
      : DEFAULT_WALLPAPER_SETTINGS.preset;
    const validMotion = VALID_MOTIONS.has(parsed.motionStyle as WallpaperMotionStyle)
      ? (parsed.motionStyle as WallpaperMotionStyle)
      : DEFAULT_WALLPAPER_SETTINGS.motionStyle;
    const accentHex =
      typeof parsed.accentHex === 'string' && /^#[0-9A-Fa-f]{6}$/.test(parsed.accentHex)
        ? parsed.accentHex
        : DEFAULT_WALLPAPER_SETTINGS.accentHex;
    const customImageUrl =
      typeof parsed.customImageUrl === 'string' &&
      parsed.customImageUrl.startsWith('data:image/')
        ? parsed.customImageUrl
        : '';

    return {
      preset: validPreset,
      motionStyle: validMotion,
      accentHex,
      speed: clampNum(parsed.speed, 0.3, 2.0, DEFAULT_WALLPAPER_SETTINGS.speed),
      density: clampNum(parsed.density, 0.3, 1.5, DEFAULT_WALLPAPER_SETTINGS.density),
      glow: clampNum(parsed.glow, 0.2, 1.4, DEFAULT_WALLPAPER_SETTINGS.glow),
      customImageUrl,
      imageDim: clampNum(parsed.imageDim, 0.15, 0.85, DEFAULT_WALLPAPER_SETTINGS.imageDim),
    };
  } catch {
    return DEFAULT_WALLPAPER_SETTINGS;
  }
}

export function saveWallpaperSettings(settings: WallpaperSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || Number.isNaN(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 40;
  const g = parseInt(clean.slice(2, 4), 16) || 116;
  const b = parseInt(clean.slice(4, 6), 16) || 240;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  rot: number;
  rotSpeed: number;
  tone: 'primary' | 'secondary' | 'accent';
}

interface RippleWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  speed: number;
}

interface KoiFish {
  x: number;
  y: number;
  angle: number;
  speed: number;
  size: number;
  color: string;
  phase: number;
}

interface ShootingMeteor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  life: number;
  maxLife: number;
}

export function LiveWallpaper({
  settings,
  subtleOverlay = false,
  embedded = false,
  className = '',
}: {
  settings: WallpaperSettings;
  subtleOverlay?: boolean;
  embedded?: boolean;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({x: 0.5, y: 0.5});

  const preset =
    WALLPAPER_PRESETS.find((p) => p.id === settings.preset) ||
    WALLPAPER_PRESETS[0];

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (embedded && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          pointerRef.current.x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          pointerRef.current.y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
        }
        return;
      }
      pointerRef.current.x = e.clientX / Math.max(1, window.innerWidth);
      pointerRef.current.y = e.clientY / Math.max(1, window.innerHeight);
    };
    window.addEventListener('pointermove', onMove, {passive: true});
    return () => window.removeEventListener('pointermove', onMove);
  }, [embedded]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (embedded && containerRef.current) {
        width = Math.max(240, containerRef.current.clientWidth || 600);
        height = Math.max(200, containerRef.current.clientHeight || 420);
      } else {
        width = window.innerWidth;
        height = window.innerHeight;
      }
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    const resizeObs =
      embedded && containerRef.current && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(resize)
        : null;
    if (resizeObs && containerRef.current) {
      resizeObs.observe(containerRef.current);
    }

    const motion = settings.motionStyle;
    const primaryHex = settings.accentHex || preset.primaryHex;

    const count = Math.round(
      (motion === 'butterflies'
        ? 18
        : motion === 'ocean'
          ? 36
          : motion === 'rain'
            ? 85
            : motion === 'sakura'
              ? 46
              : 56) * settings.density
    );

    const particles: Particle[] = Array.from({length: count}, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx:
        motion === 'rain'
          ? -1.8 - Math.random() * 1.2
          : motion === 'sakura'
            ? 0.45 + Math.random() * 0.65
            : (Math.random() - 0.5) * 0.52,
      vy:
        motion === 'ember' || motion === 'ocean'
          ? -(0.45 + Math.random() * 0.9)
          : motion === 'rain'
            ? 7.5 + Math.random() * 5.0
            : motion === 'sakura'
              ? 0.7 + Math.random() * 0.9
              : (Math.random() - 0.5) * 0.48,
      size:
        motion === 'butterflies'
          ? 7 + Math.random() * 7
          : motion === 'sakura'
            ? 4.5 + Math.random() * 4.5
            : 1.6 + Math.random() * 3.4,
      phase: (i * 0.618) % (Math.PI * 2),
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.04,
      tone: i % 5 === 0 ? 'accent' : i % 3 === 0 ? 'secondary' : 'primary',
    }));

    const ripples: RippleWave[] = Array.from(
      {length: Math.max(4, Math.round(6 * settings.density))},
      (_, idx) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        radius: idx * 24,
        maxRadius: 95 + Math.random() * 85,
        speed: 22 + Math.random() * 16,
      })
    );

    const koiList: KoiFish[] = Array.from(
      {length: Math.max(3, Math.round(5 * settings.density))},
      (_, idx) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        angle: Math.random() * Math.PI * 2,
        speed: 34 + Math.random() * 20,
        size: 16 + (idx % 3) * 5,
        color: idx % 2 === 0 ? '#FB641B' : '#FDE68A',
        phase: idx * 1.4,
      })
    );

    const matrixCols = Math.max(12, Math.floor((width / 26) * settings.density));
    const matrixDrops = Array.from({length: matrixCols}, () =>
      Math.random() * height
    );
    const matrixGlyphs = '01℟RAINAKSH⚡◆✦';

    const meteors: ShootingMeteor[] = [];
    let meteorCooldown = 1.2;

    const pickColor = (tone: Particle['tone'], alpha: number) => {
      if (tone === 'accent') return hexToRgba(preset.accentHex, alpha);
      if (tone === 'secondary') return hexToRgba(preset.secondaryHex, alpha);
      return hexToRgba(primaryHex, alpha);
    };

    let rafId = 0;
    let t = 0;

    const renderFrame = (dt: number) => {
      t += dt * settings.speed;
      ctx.clearRect(0, 0, width, height);

      const px = (pointerRef.current.x - 0.5) * 36;
      const py = (pointerRef.current.y - 0.5) * 24;

      // Flowing ambient lighting orbs (foundation across every scene)
      const glowAlpha = Math.min(0.48, 0.25 * settings.glow);
      const orb1X = width * 0.24 + Math.sin(t * 0.45) * 90 + px;
      const orb1Y = height * 0.28 + Math.cos(t * 0.38) * 65 + py;
      const grad1 = ctx.createRadialGradient(
        orb1X,
        orb1Y,
        10,
        orb1X,
        orb1Y,
        Math.max(width, height) * 0.46
      );
      grad1.addColorStop(0, hexToRgba(primaryHex, glowAlpha));
      grad1.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad1;
      ctx.fillRect(0, 0, width, height);

      const orb2X = width * 0.78 + Math.cos(t * 0.34) * 100 - px * 0.8;
      const orb2Y = height * 0.72 + Math.sin(t * 0.41) * 70 - py * 0.8;
      const grad2 = ctx.createRadialGradient(
        orb2X,
        orb2Y,
        10,
        orb2X,
        orb2Y,
        Math.max(width, height) * 0.44
      );
      grad2.addColorStop(0, hexToRgba(preset.secondaryHex, glowAlpha * 0.88));
      grad2.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad2;
      ctx.fillRect(0, 0, width, height);

      // Specialized Scene Physics Renderers
      if (motion === 'aurora') {
        ctx.save();
        for (let w = 0; w < 3; w++) {
          ctx.beginPath();
          const baseY = height * (0.32 + w * 0.17);
          for (let x = 0; x <= width; x += 26) {
            const y =
              baseY +
              Math.sin(x * 0.0042 + t * (0.7 + w * 0.18) + w) * 46 +
              Math.cos(x * 0.0021 - t * 0.4) * 22;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle =
            w === 0
              ? hexToRgba(primaryHex, 0.24 * settings.glow)
              : w === 1
                ? hexToRgba(preset.accentHex, 0.18 * settings.glow)
                : hexToRgba(preset.secondaryHex, 0.2 * settings.glow);
          ctx.lineWidth = 2.6;
          ctx.stroke();
        }
        ctx.restore();
      } else if (motion === 'fluid') {
        ctx.save();
        for (let band = 0; band < 4; band++) {
          ctx.beginPath();
          const baseY = height * (0.25 + band * 0.18);
          ctx.moveTo(0, height);
          for (let x = 0; x <= width; x += 28) {
            const y =
              baseY +
              Math.sin(x * 0.003 + t * (0.55 + band * 0.14) + band * 1.3) * 58 +
              Math.cos(x * 0.0055 - t * 0.45) * 28;
            ctx.lineTo(x, y);
          }
          ctx.lineTo(width, height);
          ctx.closePath();
          const color =
            band % 3 === 0
              ? primaryHex
              : band % 3 === 1
                ? preset.secondaryHex
                : preset.accentHex;
          ctx.fillStyle = hexToRgba(color, 0.075 * settings.glow);
          ctx.fill();
        }
        ctx.restore();
      } else if (motion === 'geometric') {
        ctx.save();
        ctx.strokeStyle = hexToRgba(primaryHex, 0.11 * settings.glow);
        ctx.lineWidth = 1;
        const step = 76;
        const offsetX = (t * 14) % step;
        const offsetY = (t * 10) % step;
        for (let x = -step + offsetX; x < width + step; x += step) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, height);
          ctx.stroke();
        }
        for (let y = -step + offsetY; y < height + step; y += step) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
          ctx.stroke();
        }
        ctx.restore();
      } else if (motion === 'matrix') {
        ctx.save();
        ctx.font = '600 13px "JetBrains Mono", monospace';
        const colSpacing = width / Math.max(1, matrixCols);
        for (let c = 0; c < matrixCols; c++) {
          const x = c * colSpacing + 6;
          if (!reduceMotion) {
            matrixDrops[c] += dt * settings.speed * (72 + (c % 5) * 24);
            if (matrixDrops[c] > height + 90) {
              matrixDrops[c] = -Math.random() * 140;
            }
          }
          const headY = matrixDrops[c];
          for (let trail = 0; trail < 6; trail++) {
            const charY = headY - trail * 18;
            if (charY < -20 || charY > height + 20) continue;
            const ch =
              matrixGlyphs[(c + trail + Math.floor(t * 4)) % matrixGlyphs.length];
            ctx.fillStyle =
              trail === 0
                ? hexToRgba(preset.accentHex, 0.72 * settings.glow)
                : hexToRgba(primaryHex, (0.42 - trail * 0.06) * settings.glow);
            ctx.fillText(ch, x, charY);
          }
        }
        ctx.restore();
      } else if (motion === 'ripples') {
        // Swimming Koi Fish + Concentric Lotus Water Ripples
        ctx.save();
        for (const koi of koiList) {
          if (!reduceMotion) {
            koi.angle += Math.sin(t * 0.7 + koi.phase) * dt * 0.55;
            koi.x += Math.cos(koi.angle) * koi.speed * dt * settings.speed;
            koi.y += Math.sin(koi.angle) * koi.speed * dt * settings.speed;
            if (koi.x < -50) koi.x = width + 50;
            if (koi.x > width + 50) koi.x = -50;
            if (koi.y < -50) koi.y = height + 50;
            if (koi.y > height + 50) koi.y = -50;
          }
          ctx.save();
          ctx.translate(koi.x, koi.y);
          ctx.rotate(koi.angle);
          const tailSwing = Math.sin(t * 5.2 + koi.phase) * 0.35;
          // Body
          ctx.beginPath();
          ctx.ellipse(0, 0, koi.size, koi.size * 0.38, 0, 0, Math.PI * 2);
          ctx.fillStyle = hexToRgba(koi.color, 0.52 * settings.glow);
          ctx.fill();
          // Tail fin
          ctx.rotate(tailSwing);
          ctx.beginPath();
          ctx.moveTo(-koi.size * 0.85, 0);
          ctx.lineTo(-koi.size * 1.45, -koi.size * 0.36);
          ctx.lineTo(-koi.size * 1.45, koi.size * 0.36);
          ctx.closePath();
          ctx.fillStyle = hexToRgba(koi.color, 0.38 * settings.glow);
          ctx.fill();
          ctx.restore();
        }

        for (const r of ripples) {
          if (!reduceMotion) {
            r.radius += r.speed * dt * settings.speed;
            if (r.radius > r.maxRadius) {
              r.radius = 2;
              r.x = Math.random() * width;
              r.y = Math.random() * height;
            }
          }
          const alpha = (1 - r.radius / r.maxRadius) * 0.38 * settings.glow;
          ctx.beginPath();
          ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
          ctx.strokeStyle = hexToRgba(preset.accentHex, alpha);
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        ctx.restore();
      } else if (motion === 'nebula') {
        // Rotating Spiral Nebula Glow + Shooting Meteors
        ctx.save();
        const cx = width * 0.56 + px;
        const cy = height * 0.44 + py;
        for (let arm = 0; arm < 3; arm++) {
          ctx.beginPath();
          for (let step = 0; step < 38; step++) {
            const r = step * 8.5;
            const ang = arm * ((Math.PI * 2) / 3) + step * 0.18 + t * 0.18;
            const sx = cx + Math.cos(ang) * r;
            const sy = cy + Math.sin(ang) * r * 0.62;
            if (step === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          }
          ctx.strokeStyle = hexToRgba(
            arm % 2 === 0 ? primaryHex : preset.secondaryHex,
            0.16 * settings.glow
          );
          ctx.lineWidth = 10;
          ctx.lineCap = 'round';
          ctx.stroke();
        }

        if (!reduceMotion) {
          meteorCooldown -= dt * settings.speed;
          if (meteorCooldown <= 0) {
            meteorCooldown = 1.8 + Math.random() * 2.2;
            meteors.push({
              x: Math.random() * width * 0.8 + width * 0.15,
              y: -20,
              vx: -360 - Math.random() * 180,
              vy: 240 + Math.random() * 140,
              len: 65 + Math.random() * 55,
              life: 0,
              maxLife: 0.9,
            });
          }
          for (let m = meteors.length - 1; m >= 0; m--) {
            const met = meteors[m];
            met.life += dt;
            met.x += met.vx * dt;
            met.y += met.vy * dt;
            if (met.life >= met.maxLife) {
              meteors.splice(m, 1);
              continue;
            }
            const alpha = (1 - met.life / met.maxLife) * 0.85 * settings.glow;
            ctx.beginPath();
            ctx.moveTo(met.x, met.y);
            ctx.lineTo(met.x - met.vx * 0.14, met.y - met.vy * 0.14);
            ctx.strokeStyle = hexToRgba(preset.accentHex, alpha);
            ctx.lineWidth = 2.2;
            ctx.stroke();
          }
        }
        ctx.restore();
      } else if (motion === 'ocean') {
        // Bioluminescent drifting jellyfish silhouettes
        ctx.save();
        for (let j = 0; j < 3; j++) {
          const jx = ((width * (0.2 + j * 0.3) + Math.sin(t * 0.3 + j) * 45) % width);
          const jy =
            height -
            (((t * 22 + j * 210) % (height + 140)) - 70);
          const pulse = 1 + Math.sin(t * 2.8 + j * 1.7) * 0.14;
          ctx.beginPath();
          ctx.arc(jx, jy, 20 * pulse, Math.PI, 0);
          ctx.fillStyle = hexToRgba(
            j % 2 === 0 ? primaryHex : preset.secondaryHex,
            0.24 * settings.glow
          );
          ctx.fill();
          for (let tent = -2; tent <= 2; tent++) {
            ctx.beginPath();
            ctx.moveTo(jx + tent * 6, jy);
            ctx.quadraticCurveTo(
              jx + tent * 6 + Math.sin(t * 3 + tent) * 7,
              jy + 22,
              jx + tent * 7,
              jy + 42
            );
            ctx.strokeStyle = hexToRgba(preset.accentHex, 0.25 * settings.glow);
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }
        }
        ctx.restore();
      } else if (motion === 'fireflies') {
        // Misty waterfall veil lines in background
        ctx.save();
        for (let col = 0; col < 5; col++) {
          const vx = width * (0.14 + col * 0.18);
          ctx.strokeStyle = hexToRgba('#A7F3D0', 0.08 * settings.glow);
          ctx.lineWidth = 24;
          ctx.beginPath();
          ctx.moveTo(vx, 0);
          ctx.lineTo(vx + Math.sin(t * 0.4 + col) * 16, height);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Render Particles (customized cleanly per motion style)
      const linkDist = motion === 'geometric' ? 145 : 108;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!reduceMotion) {
          p.x += p.vx * settings.speed;
          p.y += p.vy * settings.speed;
          p.rot += p.rotSpeed * settings.speed;
          if (motion === 'sakura') {
            p.x += Math.sin(t * 1.4 + p.phase) * 0.4;
          }
          if (p.x < -30) p.x = width + 30;
          if (p.x > width + 30) p.x = -30;
          if (p.y < -30) p.y = height + 30;
          if (p.y > height + 30) p.y = -30;
        }

        const pulse = 0.58 + 0.42 * Math.sin(t * 2.2 + p.phase);
        const alpha = Math.min(0.92, 0.34 + pulse * 0.48 * settings.glow);

        if (motion === 'butterflies') {
          const flap = Math.abs(Math.sin(t * 7.5 + p.phase)) * 0.85 + 0.15;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(Math.atan2(p.vy, p.vx) + Math.PI / 2);
          ctx.fillStyle = pickColor(p.tone, alpha * 0.82);
          // Left & right glowing wings
          ctx.beginPath();
          ctx.ellipse(-p.size * 0.45 * flap, -p.size * 0.25, p.size * 0.52 * flap, p.size * 0.38, -0.4, 0, Math.PI * 2);
          ctx.ellipse(p.size * 0.45 * flap, -p.size * 0.25, p.size * 0.52 * flap, p.size * 0.38, 0.4, 0, Math.PI * 2);
          ctx.ellipse(-p.size * 0.35 * flap, p.size * 0.28, p.size * 0.36 * flap, p.size * 0.28, 0.4, 0, Math.PI * 2);
          ctx.ellipse(p.size * 0.35 * flap, p.size * 0.28, p.size * 0.36 * flap, p.size * 0.28, -0.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (motion === 'sakura') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
          ctx.fillStyle = pickColor(p.tone, alpha * 0.78);
          ctx.fill();
          ctx.restore();
        } else if (motion === 'rain') {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.vx * 2.2, p.y + p.vy * 2.2);
          ctx.strokeStyle = pickColor(p.tone, alpha * 0.65);
          ctx.lineWidth = 1.4;
          ctx.stroke();
        } else if (motion === 'ocean') {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 1.1, 0, Math.PI * 2);
          ctx.strokeStyle = pickColor(p.tone, alpha * 0.75);
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.85 + pulse * 0.25), 0, Math.PI * 2);
          ctx.fillStyle = pickColor(p.tone, alpha);
          ctx.fill();
        }

        if (motion === 'geometric' || motion === 'starfield') {
          for (let j = i + 1; j < particles.length; j++) {
            const q = particles[j];
            const dx = p.x - q.x;
            const dy = p.y - q.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < linkDist * linkDist) {
              const dist = Math.sqrt(distSq);
              const lineAlpha = (1 - dist / linkDist) * 0.2 * settings.glow;
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(q.x, q.y);
              ctx.strokeStyle = hexToRgba(primaryHex, lineAlpha);
              ctx.lineWidth = 1;
              ctx.stroke();
            }
          }
        }
      }
    };

    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!document.hidden) {
        renderFrame(dt);
      }
      if (!reduceMotion) {
        rafId = window.requestAnimationFrame(loop);
      }
    };

    renderFrame(0.016);
    if (!reduceMotion) {
      rafId = window.requestAnimationFrame(loop);
    }

    return () => {
      window.removeEventListener('resize', resize);
      resizeObs?.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [
    embedded,
    settings.preset,
    settings.motionStyle,
    settings.accentHex,
    settings.speed,
    settings.density,
    settings.glow,
    preset.primaryHex,
    preset.secondaryHex,
    preset.accentHex,
  ]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`${embedded ? 'absolute' : 'fixed'} inset-0 z-0 pointer-events-none overflow-hidden ${className}`}
      style={{
        background: `linear-gradient(155deg, ${preset.bgTop} 0%, ${preset.bgBottom} 100%)`,
      }}
    >
      {settings.customImageUrl && (
        <img
          src={settings.customImageUrl}
          alt=""
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}

      {settings.customImageUrl && (
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: `rgba(6, 13, 30, ${settings.imageDim})`,
          }}
        />
      )}

      <canvas
        ref={canvasRef}
        className={`absolute inset-0 w-full h-full ${
          subtleOverlay ? (embedded ? 'opacity-55' : 'opacity-25') : 'opacity-100'
        }`}
      />
    </div>
  );
}
