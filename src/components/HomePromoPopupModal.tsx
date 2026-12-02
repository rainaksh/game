import {ChevronLeft, ChevronRight, Sparkles, X} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {HomePromoSlide} from '../types.ts';

interface HomePromoPopupModalProps {
  slides: HomePromoSlide[];
  isHomeContext: boolean;
}

/**
 * Renders ONLY on the Home page AND ONLY if Admin has uploaded at least 1 photo.
 * Zero photos = returns null (no popup at all).
 * Popup container dynamically adapts to each photo's exact natural width & height
 * with a zoom-in-out transition.
 */
export function HomePromoPopupModal({
  slides,
  isHomeContext,
}: HomePromoPopupModalProps) {
  const activeSlides = useMemo(
    () => slides.filter((s) => s.enabled && Boolean(s.imageUrl)),
    [slides]
  );

  const [dismissed, setDismissed] = useState(false);
  const [index, setIndex] = useState(0);
  const [naturalDims, setNaturalDims] = useState<Record<number, {w: number; h: number}>>({});
  const [failedSlots, setFailedSlots] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (activeSlides.length > 0 && index >= activeSlides.length) {
      setIndex(0);
    }
  }, [activeSlides.length, index]);

  useEffect(() => {
    if (activeSlides.length <= 1 || !isHomeContext || dismissed) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % activeSlides.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [activeSlides.length, dismissed, isHomeContext]);

  if (!isHomeContext || activeSlides.length === 0 || dismissed) {
    return null;
  }

  const current = activeSlides[index % activeSlides.length];
  const resolvedImageUrl = current.imageUrl
    .replace('/src/assets/images/hero_rainaksh_arena_1795788443058.jpg', './images/hero-world-hub.jpg')
    .replace('/src/assets/images/card_3d_studio_1795788443701.jpg', './images/card-3d-studio.jpg')
    .replace('/src/assets/images/card_typing_academy_1795788444238.jpg', './images/card-typing-academy.jpg')
    .replace(/^\/images\//, './images/');
  const measured = naturalDims[current.slotIndex];
  const imgW = Math.max(220, measured?.w || current.width || 680);
  const imgH = Math.max(180, measured?.h || current.height || 480);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Home Promo Photo Popup"
      className="popup-backdrop fixed inset-0 z-50 bg-[#040814]/78 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setDismissed(true);
      }}
    >
      <div
        key={`${current.slotIndex}-${index}`}
        style={{
          width: `min(92vw, ${imgW}px)`,
        }}
        className="popup-zoom-in-out relative bg-[#0B1528] border border-white/25 rounded-2xl shadow-[0_28px_80px_-10px_rgba(0,0,0,0.8)] overflow-hidden flex flex-col max-h-[88dvh]"
      >
        {/* Top Floating Close + Indicator Strip */}
        <div className="fk-topbar flex items-center justify-between gap-2 px-3.5 py-2.5 text-white border-b border-white/15">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold min-w-0 truncate">
            <Sparkles className="w-3.5 h-3.5 text-[#FFE500] shrink-0" />
            <span className="truncate">
              {current.caption || `Spotlight ${index + 1} of ${activeSlides.length}`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Close Home Promo Popup"
            className="btn-3d-white w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Adaptive Image Frame Matching Photo Aspect Size */}
        <div className="relative bg-slate-950 flex items-center justify-center overflow-hidden min-h-[220px]">
          {!failedSlots[current.slotIndex] ? (
            <img
              src={resolvedImageUrl}
              alt={current.caption || `Rainaksh Home Slide ${current.slotIndex}`}
              referrerPolicy="no-referrer"
              onLoad={(e) => {
                const target = e.currentTarget;
                if (target.naturalWidth && target.naturalHeight) {
                  setNaturalDims((prev) => ({
                    ...prev,
                    [current.slotIndex]: {w: target.naturalWidth, h: target.naturalHeight},
                  }));
                }
              }}
              onError={() =>
                setFailedSlots((prev) => ({...prev, [current.slotIndex]: true}))
              }
              style={{
                maxHeight: `min(70dvh, ${imgH}px)`,
                maxWidth: '100%',
              }}
              className="w-auto h-auto object-contain block mx-auto select-none"
            />
          ) : (
            <div className="w-full py-14 px-6 flex flex-col items-center justify-center text-center text-white bg-gradient-to-br from-[#172337] via-[#2874F0] to-[#0B1730]">
              <Sparkles className="w-10 h-10 text-[#FFE500] mb-2" />
              <div className="font-display text-base font-extrabold">
                {current.caption || 'RAINAKSH WORLD Spotlight'}
              </div>
              <div className="text-xs text-blue-100 mt-1">
                Slide {index + 1} of {activeSlides.length}
              </div>
            </div>
          )}

          {activeSlides.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setIndex((prev) => (prev - 1 + activeSlides.length) % activeSlides.length)
                }
                aria-label="Previous slide"
                className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIndex((prev) => (prev + 1) % activeSlides.length)}
                aria-label="Next slide"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}
        </div>

        {/* Bottom Caption & Dots Bar */}
        <div className="px-3.5 py-2.5 bg-[#172337] text-white flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[11px] font-mono text-slate-300">
            {imgW} × {imgH}px · Slide {index + 1}/{activeSlides.length}
          </span>
          {activeSlides.length > 1 && (
            <div className="flex items-center gap-1.5">
              {activeSlides.map((s, sIdx) => (
                <button
                  key={s.slotIndex}
                  type="button"
                  onClick={() => setIndex(sIdx)}
                  aria-label={`View slide ${sIdx + 1}`}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    sIdx === index ? 'w-5 bg-[#FFE500]' : 'w-2 bg-white/30 hover:bg-white/60'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
