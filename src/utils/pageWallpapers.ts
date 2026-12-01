import {AppView, WallpaperSettings} from '../types.ts';

export type PopupWallpaperContext =
  | 'popup_register'
  | 'popup_login'
  | 'popup_admin'
  | 'popup_recover'
  | 'popup_more'
  | 'popup_menu'
  | 'popup_checkin'
  | 'popup_gift'
  | 'popup_invite'
  | 'popup_game'
  | 'popup_typing'
  | 'popup_wallpaper';

export type WallpaperPageContext = AppView | 'welcome' | PopupWallpaperContext;

const PER_PAGE_THEME_STORAGE_KEY = 'rainaksh_per_page_wallpaper_v1';

export const PAGE_WALLPAPER_MAP: Record<WallpaperPageContext, WallpaperSettings> = {
  welcome: {
    preset: 'royal_aurora',
    motionStyle: 'aurora',
    accentHex: '#2874F0',
    speed: 1.0,
    density: 1.0,
    glow: 1.1,
    customImageUrl: '',
    imageDim: 0.55,
  },
  home: {
    preset: 'cyber_grid',
    motionStyle: 'geometric',
    accentHex: '#38BDF8',
    speed: 1.0,
    density: 1.0,
    glow: 1.0,
    customImageUrl: '',
    imageDim: 0.55,
  },
  studio3d: {
    preset: 'galaxy_nebula',
    motionStyle: 'nebula',
    accentHex: '#A855F7',
    speed: 0.9,
    density: 1.0,
    glow: 1.1,
    customImageUrl: '',
    imageDim: 0.55,
  },
  typing: {
    preset: 'emerald_nexus',
    motionStyle: 'matrix',
    accentHex: '#10B981',
    speed: 1.05,
    density: 1.0,
    glow: 1.0,
    customImageUrl: '',
    imageDim: 0.55,
  },
  voice: {
    preset: 'neon_butterfly',
    motionStyle: 'butterflies',
    accentHex: '#EC4899',
    speed: 1.0,
    density: 0.95,
    glow: 1.05,
    customImageUrl: '',
    imageDim: 0.55,
  },
  chats: {
    preset: 'koi_pond',
    motionStyle: 'ripples',
    accentHex: '#0EA5E9',
    speed: 0.9,
    density: 1.0,
    glow: 1.0,
    customImageUrl: '',
    imageDim: 0.55,
  },
  discover: {
    preset: 'sakura_breeze',
    motionStyle: 'sakura',
    accentHex: '#F472B6',
    speed: 1.0,
    density: 1.0,
    glow: 1.0,
    customImageUrl: '',
    imageDim: 0.55,
  },
  shop: {
    preset: 'golden_arena',
    motionStyle: 'ember',
    accentHex: '#FF9F00',
    speed: 1.0,
    density: 1.0,
    glow: 1.05,
    customImageUrl: '',
    imageDim: 0.55,
  },
  tasks: {
    preset: 'waterfall_zen',
    motionStyle: 'fireflies',
    accentHex: '#34D399',
    speed: 0.95,
    density: 1.0,
    glow: 1.05,
    customImageUrl: '',
    imageDim: 0.55,
  },
  ranking: {
    preset: 'golden_arena',
    motionStyle: 'starfield',
    accentHex: '#FFE500',
    speed: 1.05,
    density: 1.1,
    glow: 1.15,
    customImageUrl: '',
    imageDim: 0.55,
  },
  profile: {
    preset: 'underwater_coral',
    motionStyle: 'ocean',
    accentHex: '#06B6D4',
    speed: 0.95,
    density: 1.0,
    glow: 1.0,
    customImageUrl: '',
    imageDim: 0.55,
  },
  status: {
    preset: 'liquid_fluid',
    motionStyle: 'fluid',
    accentHex: '#06B6D4',
    speed: 1.0,
    density: 1.0,
    glow: 1.0,
    customImageUrl: '',
    imageDim: 0.55,
  },
  register: {
    preset: 'golden_arena',
    motionStyle: 'ember',
    accentHex: '#FB641B',
    speed: 1.0,
    density: 0.9,
    glow: 1.0,
    customImageUrl: '',
    imageDim: 0.55,
  },
  login: {
    preset: 'cyber_grid',
    motionStyle: 'geometric',
    accentHex: '#2874F0',
    speed: 1.0,
    density: 0.9,
    glow: 1.0,
    customImageUrl: '',
    imageDim: 0.55,
  },
  recover: {
    preset: 'rainy_neon',
    motionStyle: 'rain',
    accentHex: '#38BDF8',
    speed: 1.0,
    density: 0.9,
    glow: 1.0,
    customImageUrl: '',
    imageDim: 0.55,
  },
  admin: {
    preset: 'liquid_fluid',
    motionStyle: 'fluid',
    accentHex: '#A855F7',
    speed: 0.95,
    density: 1.0,
    glow: 1.05,
    customImageUrl: '',
    imageDim: 0.55,
  },
  popup_register: {
    preset: 'golden_arena',
    motionStyle: 'ember',
    accentHex: '#FB641B',
    speed: 0.95,
    density: 0.85,
    glow: 0.95,
    customImageUrl: '',
    imageDim: 0.55,
  },
  popup_login: {
    preset: 'cyber_grid',
    motionStyle: 'geometric',
    accentHex: '#2874F0',
    speed: 0.9,
    density: 0.85,
    glow: 0.95,
    customImageUrl: '',
    imageDim: 0.55,
  },
  popup_admin: {
    preset: 'liquid_fluid',
    motionStyle: 'fluid',
    accentHex: '#A855F7',
    speed: 0.9,
    density: 0.85,
    glow: 0.95,
    customImageUrl: '',
    imageDim: 0.55,
  },
  popup_recover: {
    preset: 'rainy_neon',
    motionStyle: 'rain',
    accentHex: '#38BDF8',
    speed: 0.95,
    density: 0.85,
    glow: 0.95,
    customImageUrl: '',
    imageDim: 0.55,
  },
  popup_more: {
    preset: 'neon_butterfly',
    motionStyle: 'butterflies',
    accentHex: '#EC4899',
    speed: 1.0,
    density: 0.9,
    glow: 1.05,
    customImageUrl: '',
    imageDim: 0.55,
  },
  popup_menu: {
    preset: 'galaxy_nebula',
    motionStyle: 'nebula',
    accentHex: '#6366F1',
    speed: 0.95,
    density: 0.95,
    glow: 1.05,
    customImageUrl: '',
    imageDim: 0.55,
  },
  popup_checkin: {
    preset: 'sakura_breeze',
    motionStyle: 'sakura',
    accentHex: '#F472B6',
    speed: 0.95,
    density: 0.9,
    glow: 1.0,
    customImageUrl: '',
    imageDim: 0.55,
  },
  popup_gift: {
    preset: 'waterfall_zen',
    motionStyle: 'fireflies',
    accentHex: '#FDE047',
    speed: 0.95,
    density: 0.95,
    glow: 1.05,
    customImageUrl: '',
    imageDim: 0.55,
  },
  popup_invite: {
    preset: 'koi_pond',
    motionStyle: 'ripples',
    accentHex: '#0EA5E9',
    speed: 0.9,
    density: 0.9,
    glow: 1.0,
    customImageUrl: '',
    imageDim: 0.55,
  },
  popup_game: {
    preset: 'cyber_grid',
    motionStyle: 'starfield',
    accentHex: '#38BDF8',
    speed: 1.1,
    density: 0.95,
    glow: 1.05,
    customImageUrl: '',
    imageDim: 0.55,
  },
  popup_typing: {
    preset: 'emerald_nexus',
    motionStyle: 'matrix',
    accentHex: '#10B981',
    speed: 1.0,
    density: 0.9,
    glow: 1.0,
    customImageUrl: '',
    imageDim: 0.55,
  },
  popup_wallpaper: {
    preset: 'royal_aurora',
    motionStyle: 'aurora',
    accentHex: '#FFE500',
    speed: 0.95,
    density: 0.9,
    glow: 1.0,
    customImageUrl: '',
    imageDim: 0.55,
  },
};

export function loadPerPageThemeEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(PER_PAGE_THEME_STORAGE_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function savePerPageThemeEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(PER_PAGE_THEME_STORAGE_KEY, String(enabled));
  } catch {
    // ignore storage quota errors
  }
}

export function resolveWallpaperForContext(
  context: WallpaperPageContext,
  baseSettings: WallpaperSettings,
  perPageEnabled: boolean
): WallpaperSettings {
  if (!perPageEnabled) {
    return baseSettings;
  }
  const pagePreset = PAGE_WALLPAPER_MAP[context] || baseSettings;
  return {
    ...pagePreset,
    customImageUrl: baseSettings.customImageUrl || pagePreset.customImageUrl,
    imageDim: baseSettings.imageDim,
  };
}
