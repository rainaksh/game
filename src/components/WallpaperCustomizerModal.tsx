import {ImagePlus, Palette, RotateCcw, Sparkles, Trash2} from 'lucide-react';
import React, {useRef, useState} from 'react';
import {WallpaperMotionStyle, WallpaperSettings} from '../types.ts';
import {DEFAULT_WALLPAPER_SETTINGS, WALLPAPER_PRESETS} from './LiveWallpaper.tsx';
import {PopupDialog} from './PopupDialog.tsx';

interface WallpaperCustomizerModalProps {
  open: boolean;
  settings: WallpaperSettings;
  perPageEnabled?: boolean;
  onTogglePerPage?: (enabled: boolean) => void;
  onChange: (next: WallpaperSettings) => void;
  onClose: () => void;
}

export const ALL_WALLPAPER_MOTIONS: Array<{
  id: WallpaperMotionStyle;
  label: string;
  desc: string;
}> = [
  {id: 'aurora', label: 'Aurora Waves', desc: 'Flowing northern lights ribbons'},
  {id: 'ripples', label: 'Koi & Ripples', desc: 'Swimming Koi fish & lotus rings'},
  {id: 'butterflies', label: 'Butterflies', desc: 'Fluttering luminous wings'},
  {id: 'nebula', label: 'Cosmic Nebula', desc: 'Galaxy spiral & meteors'},
  {id: 'sakura', label: 'Sakura Petals', desc: 'Drifting cherry blossoms'},
  {id: 'fluid', label: '3D Liquid Silk', desc: 'Morphing holographic fluid'},
  {id: 'geometric', label: 'Cyber Grid', desc: 'Connected neon lattice'},
  {id: 'rain', label: 'Neon Rain', desc: 'Angled cyber city rain'},
  {id: 'ember', label: 'Volcanic Sparks', desc: 'Rising molten embers'},
  {id: 'matrix', label: 'Matrix Stream', desc: 'Cascading cyber glyph drops'},
  {id: 'ocean', label: 'Ocean Jellyfish', desc: 'Glowing reef & air bubbles'},
  {id: 'fireflies', label: 'Mystic Fireflies', desc: 'Waterfall mist & golden glow'},
  {id: 'starfield', label: 'Starfield Matrix', desc: 'Deep-space constellations'},
];

const ACCENT_SWATCHES = [
  '#2874F0',
  '#FB641B',
  '#FFE500',
  '#10B981',
  '#0EA5E9',
  '#EC4899',
  '#A855F7',
  '#F43F5E',
];

export function WallpaperCustomizerModal({
  open,
  settings,
  perPageEnabled = true,
  onTogglePerPage,
  onChange,
  onClose,
}: WallpaperCustomizerModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'nature' | 'cosmic' | 'neon'>('all');

  const visiblePresets =
    categoryFilter === 'all'
      ? WALLPAPER_PRESETS
      : WALLPAPER_PRESETS.filter((p) => p.category === categoryFilter);

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        onChange({...settings, customImageUrl: reader.result});
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <PopupDialog
      open={open}
      onClose={onClose}
      title="Customize Live Wallpaper"
      subtitle="Choose from 12 animated live wallpaper scenes, physics effects, glow colors & custom photos"
      maxWidthClass="max-w-3xl"
      headerAccent="navy"
      wallpaperContext="popup_wallpaper"
      wallpaperSettings={settings}
    >
      <div className="p-5 sm:p-6 space-y-6 bg-[#F1F3F6]/95">
        {onTogglePerPage && (
          <div className="fk-plus-banner p-3.5 rounded-xl text-white border border-[#2874F0]/40 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-extrabold text-[#FFE500] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Auto Per-Page &amp; Per-Popup Live Wallpapers
              </div>
              <p className="text-[11px] text-sky-100/90 mt-0.5">
                {perPageEnabled
                  ? 'Active: Every page & popup automatically displays its own signature animated live scene.'
                  : 'Unified: Using your single selected live wallpaper across every page and popup.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onTogglePerPage(!perPageEnabled)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0 ${
                perPageEnabled ? 'btn-3d-emerald' : 'btn-3d-white'
              }`}
            >
              {perPageEnabled ? 'Per-Page: ON' : 'Per-Page: OFF'}
            </button>
          </div>
        )}
        {/* 1. Theme Presets Gallery */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#2874F0]" />
              Live Wallpaper Gallery ({WALLPAPER_PRESETS.length} Scenes)
            </h3>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {(
                  [
                    {id: 'all', label: 'All'},
                    {id: 'nature', label: 'Nature'},
                    {id: 'cosmic', label: 'Cosmic'},
                    {id: 'neon', label: 'Neon'},
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id)}
                    className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer whitespace-nowrap ${
                      categoryFilter === cat.id ? 'btn-3d-blue' : 'btn-3d-white'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => onChange(DEFAULT_WALLPAPER_SETTINGS)}
                className="btn-3d-white px-2.5 py-1 rounded-lg inline-flex items-center gap-1 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {visiblePresets.map((preset) => {
              const selected = settings.preset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...settings,
                      preset: preset.id,
                      motionStyle: preset.defaultMotion,
                      accentHex: preset.primaryHex,
                    })
                  }
                  className={`p-3 rounded-xl border text-left transition-all flex items-center gap-3 cursor-pointer ${
                    selected
                      ? 'border-[#2874F0] bg-blue-50/75 ring-2 ring-[#2874F0]/25'
                      : 'border-slate-200 bg-[#F1F3F6] hover:border-slate-300'
                  }`}
                >
                  <span
                    className="w-11 h-11 rounded-xl shrink-0 border border-white/40 shadow-xs relative overflow-hidden"
                    style={{
                      background: `radial-gradient(circle at 30% 30%, ${preset.accentHex}88, transparent 55%), linear-gradient(145deg, ${preset.bgTop}, ${preset.primaryHex}, ${preset.secondaryHex})`,
                    }}
                  />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                      {preset.label}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {preset.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Live Motion Pattern */}
        <div className="space-y-2.5 pt-2 border-t border-slate-200">
          <h3 className="text-sm font-bold text-slate-900">
            Animation Physics &amp; Effect Style
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {ALL_WALLPAPER_MOTIONS.map((opt) => {
              const active = settings.motionStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChange({...settings, motionStyle: opt.id})}
                  className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#172337] text-white border-[#2874F0]'
                      : 'bg-[#F1F3F6] text-slate-800 border-slate-200 hover:border-[#2874F0]'
                  }`}
                >
                  <div className="text-xs font-bold">{opt.label}</div>
                  <div
                    className={`text-[10px] mt-0.5 leading-snug ${
                      active ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {opt.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Accent Color & Intensity Sliders */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2 border-t border-slate-200">
          <div className="space-y-2.5">
            <label className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Palette className="w-4 h-4 text-[#FB641B]" />
              Primary Glow Color
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {ACCENT_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onChange({...settings, accentHex: hex})}
                  aria-label={`Select color ${hex}`}
                  className={`w-8 h-8 rounded-lg border-2 transition-transform cursor-pointer ${
                    settings.accentHex.toLowerCase() === hex.toLowerCase()
                      ? 'border-slate-900 scale-110'
                      : 'border-white shadow-xs'
                  }`}
                  style={{backgroundColor: hex}}
                />
              ))}
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-[#F1F3F6] text-xs font-mono text-slate-700 cursor-pointer">
                <input
                  type="color"
                  value={settings.accentHex}
                  onChange={(e) => onChange({...settings, accentHex: e.target.value})}
                  className="w-5 h-5 border-0 bg-transparent p-0 cursor-pointer"
                />
                <span>{settings.accentHex.toUpperCase()}</span>
              </label>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>Motion Speed</span>
                <span className="font-mono">{settings.speed.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={0.3}
                max={2.0}
                step={0.1}
                value={settings.speed}
                onChange={(e) =>
                  onChange({...settings, speed: parseFloat(e.target.value)})
                }
                className="w-full accent-[#2874F0]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>Particle Density</span>
                <span className="font-mono">
                  {Math.round(settings.density * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.3}
                max={1.5}
                step={0.1}
                value={settings.density}
                onChange={(e) =>
                  onChange({...settings, density: parseFloat(e.target.value)})
                }
                className="w-full accent-[#2874F0]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>Glow Intensity</span>
                <span className="font-mono">{Math.round(settings.glow * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={1.4}
                step={0.1}
                value={settings.glow}
                onChange={(e) =>
                  onChange({...settings, glow: parseFloat(e.target.value)})
                }
                className="w-full accent-[#FB641B]"
              />
            </div>
          </div>
        </div>

        {/* 4. Optional Custom Image Backdrop */}
        <div className="p-4 rounded-xl bg-[#F1F3F6] border border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold text-slate-900">
                Custom Photo Wallpaper Layer (Optional)
              </h4>
              <p className="text-[11px] text-slate-500">
                Upload your own image to blend beneath the live animation.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleUploadImage}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-3d-blue inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                {settings.customImageUrl ? 'Change Image' : 'Upload Photo'}
              </button>
              {settings.customImageUrl && (
                <button
                  type="button"
                  onClick={() => onChange({...settings, customImageUrl: ''})}
                  className="btn-3d-white inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-rose-700 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear
                </button>
              )}
            </div>
          </div>

          {settings.customImageUrl && (
            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>Background Dimming Overlay</span>
                <span className="font-mono">
                  {Math.round(settings.imageDim * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.15}
                max={0.85}
                step={0.05}
                value={settings.imageDim}
                onChange={(e) =>
                  onChange({...settings, imageDim: parseFloat(e.target.value)})
                }
                className="w-full accent-[#2874F0]"
              />
            </div>
          )}
        </div>

        {/* Focused Context Action Button */}
        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="btn-3d-blue px-6 py-2.5 rounded-xl text-sm font-bold text-white cursor-pointer"
          >
            Apply Live Background
          </button>
        </div>
      </div>
    </PopupDialog>
  );
}
