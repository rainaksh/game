import {X} from 'lucide-react';
import React, {useEffect} from 'react';
import {WallpaperSettings} from '../types.ts';
import {PAGE_WALLPAPER_MAP, WallpaperPageContext} from '../utils/pageWallpapers.ts';
import {LiveWallpaper} from './LiveWallpaper.tsx';

interface PopupDialogProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  maxWidthClass?: string;
  hideDefaultClose?: boolean;
  headerAccent?: 'blue' | 'orange' | 'navy';
  wallpaperContext?: WallpaperPageContext;
  wallpaperSettings?: WallpaperSettings;
  children: React.ReactNode;
}

export function PopupDialog({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-4xl',
  hideDefaultClose = false,
  headerAccent = 'blue',
  wallpaperContext,
  wallpaperSettings,
  children,
}: PopupDialogProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const headerClasses =
    headerAccent === 'orange'
      ? 'bg-gradient-to-r from-[#E65100] via-[#FB641B] to-[#FF8A1E]'
      : headerAccent === 'navy'
        ? 'bg-gradient-to-r from-[#172337] via-[#1D3557] to-[#2874F0]'
        : 'bg-gradient-to-r from-[#1D5CD6] via-[#2874F0] to-[#3B82F6]';

  const bgConfig =
    wallpaperSettings ||
    (wallpaperContext ? PAGE_WALLPAPER_MAP[wallpaperContext] : undefined);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Dialog Window'}
      className="popup-backdrop fixed inset-0 z-50 bg-[#0B1424]/70 backdrop-blur-[3px] flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className={`popup-dialog-panel relative w-full ${maxWidthClass} max-h-[92dvh] flex flex-col rounded-2xl overflow-hidden border border-slate-200 shadow-[0_28px_80px_-14px_rgba(15,23,42,0.55)] bg-[#F1F3F6] my-auto`}
      >
        {bgConfig && (
          <div className="pointer-events-none opacity-25">
            <LiveWallpaper settings={bgConfig} embedded subtleOverlay />
          </div>
        )}

        {title && (
          <div
            className={`relative z-10 ${headerClasses} text-white px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-3 shrink-0 shadow-xs`}
          >
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-lg font-extrabold tracking-tight truncate">
                {title}
              </h2>
              {subtitle && (
                <p className="text-[11px] sm:text-xs text-white/90 truncate mt-0.5">
                  {subtitle}
                </p>
              )}
            </div>
            {!hideDefaultClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close popup"
                className="btn-3d-white w-9 h-9 rounded-xl flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4 text-[#172337]" />
              </button>
            )}
          </div>
        )}

        <div className="relative z-10 flex-1 overflow-y-auto bg-[#F1F3F6]">
          {children}
        </div>
      </div>
    </div>
  );
}
