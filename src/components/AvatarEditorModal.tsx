import {
  Camera,
  Check,
  ImagePlus,
  Link2,
  Move,
  RotateCcw,
  RotateCw,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {customizeSocialProfile} from '../services/memberService.ts';
import {soundService} from '../services/soundService.ts';
import {SocialProfile, SocialStatePayload} from '../types.ts';

interface AvatarEditorModalProps {
  open: boolean;
  onClose: () => void;
  profile: SocialProfile;
  socialState: SocialStatePayload;
  memberToken: string | null;
  onStateUpdate: (state: SocialStatePayload) => void;
}

const PRESET_AVATARS: Array<{
  id: string;
  label: string;
  bg: string;
  dataUrl: string;
}> = [
  {
    id: 'av_boy_lime',
    label: 'Ace Boy',
    bg: '#84CC16',
    dataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><rect width="256" height="256" fill="#84CC16"/><circle cx="128" cy="128" r="98" fill="#A3E635"/><ellipse cx="128" cy="236" rx="76" ry="52" fill="#FFFFFF"/><path d="M98 184l30 28 30-28z" fill="#374151"/><ellipse cx="128" cy="126" rx="54" ry="60" fill="#FDE6C4"/><path d="M68 118c4-56 116-56 120 0-8-20-34-34-60-34s-52 14-60 34z" fill="#6D4C41"/><circle cx="106" cy="124" r="6" fill="#1E293B"/><circle cx="150" cy="124" r="6" fill="#1E293B"/><path d="M114 150q14 10 28 0" fill="none" stroke="#EA580C" stroke-width="5" stroke-linecap="round"/></svg>`
      ),
  },
  {
    id: 'av_girl_pink',
    label: 'Sakura',
    bg: '#F472B6',
    dataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><rect width="256" height="256" fill="#F472B6"/><circle cx="128" cy="128" r="98" fill="#F9A8D4"/><ellipse cx="128" cy="236" rx="74" ry="50" fill="#FFF1F2"/><path d="M72 130c0-66 112-66 112 0v62H72z" fill="#78350F"/><ellipse cx="128" cy="124" rx="50" ry="54" fill="#FEE2C5"/><circle cx="108" cy="124" r="6" fill="#1E293B"/><circle cx="148" cy="124" r="6" fill="#1E293B"/><circle cx="96" cy="136" r="7" fill="#FB7185" opacity="0.45"/><circle cx="160" cy="136" r="7" fill="#FB7185" opacity="0.45"/><path d="M116 146q12 9 24 0" fill="none" stroke="#E11D48" stroke-width="4.5" stroke-linecap="round"/></svg>`
      ),
  },
  {
    id: 'av_cool_sky',
    label: 'Cyber Pro',
    bg: '#38BDF8',
    dataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><rect width="256" height="256" fill="#0EA5E9"/><circle cx="128" cy="128" r="98" fill="#38BDF8"/><ellipse cx="128" cy="238" rx="78" ry="52" fill="#0F172A"/><ellipse cx="128" cy="124" rx="52" ry="58" fill="#FDE6C4"/><path d="M74 114c4-54 104-54 108 0z" fill="#1E293B"/><rect x="86" y="114" width="36" height="18" rx="7" fill="#0F172A"/><rect x="134" y="114" width="36" height="18" rx="7" fill="#0F172A"/><line x1="122" y1="122" x2="134" y2="122" stroke="#0F172A" stroke-width="4"/><path d="M116 150q12 8 24 0" fill="none" stroke="#B45309" stroke-width="4.5" stroke-linecap="round"/></svg>`
      ),
  },
  {
    id: 'av_peach_cute',
    label: '5X Pink',
    bg: '#FB7185',
    dataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><rect width="256" height="256" fill="#FDA4AF"/><circle cx="128" cy="136" r="82" fill="#FB7185"/><circle cx="96" cy="120" r="24" fill="#FFFFFF"/><circle cx="160" cy="120" r="24" fill="#FFFFFF"/><circle cx="101" cy="120" r="10" fill="#111827"/><circle cx="155" cy="120" r="10" fill="#111827"/><circle cx="104" cy="116" r="3.5" fill="#FFFFFF"/><circle cx="158" cy="116" r="3.5" fill="#FFFFFF"/><path d="M110 156q18 16 36 0" fill="none" stroke="#881337" stroke-width="6" stroke-linecap="round"/></svg>`
      ),
  },
  {
    id: 'av_royal_gold',
    label: 'Royal King',
    bg: '#7C3AED',
    dataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><rect width="256" height="256" fill="#6D28D9"/><circle cx="128" cy="128" r="96" fill="#8B5CF6"/><ellipse cx="128" cy="236" rx="76" ry="52" fill="#1E1B4B"/><ellipse cx="128" cy="130" rx="52" ry="56" fill="#FED7AA"/><polygon points="82,82 96,42 128,70 160,42 174,82" fill="#FACC15"/><circle cx="108" cy="126" r="6" fill="#1E293B"/><circle cx="148" cy="126" r="6" fill="#1E293B"/><path d="M114 152q14 9 28 0" fill="none" stroke="#9A3412" stroke-width="5" stroke-linecap="round"/></svg>`
      ),
  },
  {
    id: 'av_emerald_fox',
    label: 'VIP Star',
    bg: '#10B981',
    dataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><rect width="256" height="256" fill="#059669"/><circle cx="128" cy="128" r="96" fill="#34D399"/><polygon points="64,90 88,42 114,82" fill="#FB923C"/><polygon points="192,90 168,42 142,82" fill="#FB923C"/><circle cx="128" cy="138" r="58" fill="#FB923C"/><ellipse cx="128" cy="152" rx="44" ry="34" fill="#FFF7ED"/><circle cx="106" cy="132" r="6.5" fill="#1E293B"/><circle cx="150" cy="132" r="6.5" fill="#1E293B"/><polygon points="122,150 134,150 128,158" fill="#1E293B"/></svg>`
      ),
  },
];

const FRAME_OPTIONS = [
  {id: 'Fiery Gold', swatch: 'from-amber-400 via-orange-500 to-yellow-300'},
  {id: 'Royal Cobalt', swatch: 'from-blue-500 via-indigo-600 to-cyan-400'},
  {id: 'Sakura Pink', swatch: 'from-pink-400 via-rose-500 to-fuchsia-400'},
  {id: 'Emerald Neon', swatch: 'from-emerald-400 via-teal-500 to-lime-300'},
  {id: 'Starlight Silver', swatch: 'from-slate-300 via-white to-sky-300'},
];

export function AvatarEditorModal({
  open,
  onClose,
  profile,
  socialState,
  memberToken,
  onStateUpdate,
}: AvatarEditorModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasPreviewRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);

  const [sourceUrl, setSourceUrl] = useState<string>(profile.avatarUrl || '');
  const [urlDraft, setUrlDraft] = useState<string>('');
  const [showUrlInput, setShowUrlInput] = useState(false);

  const [zoom, setZoom] = useState<number>(1.05);
  const [rotation, setRotation] = useState<number>(0);
  const [offsetX, setOffsetX] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);
  const [selectedFrame, setSelectedFrame] = useState<string>(
    profile.equippedFrame || 'Fiery Gold'
  );
  const [previewShape, setPreviewShape] = useState<'circle' | 'squircle'>('circle');

  const [imageReady, setImageReady] = useState<boolean>(false);
  const [corsBlocked, setCorsBlocked] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const dragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({dragging: false, startX: 0, startY: 0, originX: 0, originY: 0});

  useEffect(() => {
    if (!open) return;
    setSourceUrl(profile.avatarUrl || PRESET_AVATARS[0].dataUrl);
    setSelectedFrame(profile.equippedFrame || 'Fiery Gold');
    setZoom(1.05);
    setRotation(0);
    setOffsetX(0);
    setOffsetY(0);
    setErrorMsg(null);
    setCorsBlocked(false);
    setShowUrlInput(false);
  }, [open, profile.avatarUrl, profile.equippedFrame]);

  const drawToCanvas = useCallback(
    (targetCanvas: HTMLCanvasElement | null, size: number) => {
      if (!targetCanvas) return;
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(0, 0, size, size);

      const img = loadedImageRef.current;
      if (!img || !imageReady) return;

      const iw = img.naturalWidth || img.width || 256;
      const ih = img.naturalHeight || img.height || 256;
      const baseScale = Math.max(size / iw, size / ih);
      const scale = baseScale * zoom;

      const ratio = size / 224;
      ctx.save();
      ctx.translate(size / 2 + offsetX * ratio, size / 2 + offsetY * ratio);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(scale, scale);
      ctx.drawImage(img, -iw / 2, -ih / 2, iw, ih);
      ctx.restore();
    },
    [imageReady, zoom, rotation, offsetX, offsetY]
  );

  // Load image whenever sourceUrl changes
  useEffect(() => {
    if (!open) return;
    if (!sourceUrl) {
      loadedImageRef.current = null;
      setImageReady(false);
      drawToCanvas(canvasPreviewRef.current, 224);
      return;
    }

    let cancelled = false;
    setImageReady(false);
    setCorsBlocked(false);

    const img = new Image();
    if (!sourceUrl.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      if (cancelled) return;
      loadedImageRef.current = img;
      setImageReady(true);
    };
    img.onerror = () => {
      if (cancelled) return;
      // Retry without crossOrigin if remote server disallows CORS
      if (!sourceUrl.startsWith('data:')) {
        const plainImg = new Image();
        plainImg.onload = () => {
          if (cancelled) return;
          loadedImageRef.current = plainImg;
          setCorsBlocked(true);
          setImageReady(true);
        };
        plainImg.onerror = () => {
          if (cancelled) return;
          setErrorMsg('Could not load that image. Please upload a photo from your device.');
        };
        plainImg.src = sourceUrl;
      } else {
        setErrorMsg('Could not read the selected image.');
      }
    };
    img.src = sourceUrl;

    return () => {
      cancelled = true;
    };
  }, [open, sourceUrl, drawToCanvas]);

  useEffect(() => {
    if (!open) return;
    drawToCanvas(canvasPreviewRef.current, 224);
  }, [open, drawToCanvas]);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select an image file (PNG, JPG, WebP).');
      return;
    }
    setErrorMsg(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSourceUrl(reader.result);
        setZoom(1.05);
        setRotation(0);
        setOffsetX(0);
        setOffsetY(0);
        soundService.playClick();
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragStateRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: offsetX,
      originY: offsetY,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStateRef.current.dragging) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    setOffsetX(Math.max(-140, Math.min(140, dragStateRef.current.originX + dx)));
    setOffsetY(Math.max(-140, Math.min(140, dragStateRef.current.originY + dy)));
  };

  const handlePointerUp = () => {
    dragStateRef.current.dragging = false;
  };

  const handleSaveAvatar = async () => {
    setSaving(true);
    setErrorMsg(null);

    let finalAvatarUrl = sourceUrl;
    if (sourceUrl && imageReady && !corsBlocked && loadedImageRef.current) {
      try {
        const exportCanvas = document.createElement('canvas');
        exportCanvas.width = 256;
        exportCanvas.height = 256;
        drawToCanvas(exportCanvas, 256);
        finalAvatarUrl = exportCanvas.toDataURL('image/jpeg', 0.88);
      } catch {
        // fallback cleanly to original sourceUrl if tainted canvas
        finalAvatarUrl = sourceUrl;
      }
    }

    try {
      const res = await customizeSocialProfile(memberToken, {
        avatarUrl: finalAvatarUrl,
        equippedFrame: selectedFrame,
      });
      onStateUpdate(res.state);
      soundService.playSuccess();
      onClose();
    } catch {
      // optimistic fallback on cloud session
      onStateUpdate({
        ...socialState,
        activeProfile: {
          ...socialState.activeProfile,
          avatarUrl: finalAvatarUrl,
          equippedFrame: selectedFrame,
        },
      });
      soundService.playSuccess();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setSaving(true);
    try {
      const res = await customizeSocialProfile(memberToken, {avatarUrl: ''});
      onStateUpdate(res.state);
      soundService.playClick();
      onClose();
    } catch {
      onStateUpdate({
        ...socialState,
        activeProfile: {...socialState.activeProfile, avatarUrl: ''},
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Edit and Adjust Profile Picture"
      className="popup-backdrop fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-5 bg-[#0B1424]/75 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="popup-dialog-panel w-full max-w-lg max-h-[92vh] flex flex-col rounded-3xl overflow-hidden bg-white text-slate-900 shadow-2xl border border-slate-200">
        {/* Clean White Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
              <Camera className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight">
                Edit &amp; Adjust Profile Pic
              </h2>
              <p className="text-[11px] text-slate-500">
                Upload photo, drag to center, zoom &amp; rotate
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Avatar Editor"
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4 text-slate-600" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {errorMsg && (
            <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {errorMsg}
            </div>
          )}

          {/* Interactive Drag/Zoom Crop Area */}
          <div className="flex flex-col items-center gap-3">
            <div className="relative w-44 h-44 sm:w-56 sm:h-56 max-w-full rounded-2xl overflow-hidden border-2 border-slate-200 bg-slate-100 shadow-inner select-none">
              <canvas
                ref={canvasPreviewRef}
                width={224}
                height={224}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="w-full h-full cursor-grab active:cursor-grabbing touch-none"
              />
              {/* Mask Guide Overlay */}
              <div
                className={`pointer-events-none absolute inset-0 border-[14px] border-slate-900/35 ${
                  previewShape === 'circle' ? 'rounded-full' : 'rounded-3xl'
                }`}
              />
              <span className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-black/55 text-white text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap">
                <Move className="w-3 h-3" /> Drag photo to adjust
              </span>
            </div>

            {/* Shape preview switcher + Upload trigger */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3.5 py-2 rounded-xl bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <ImagePlus className="w-4 h-4" />
                <span>Upload Photo</span>
              </button>

              <button
                type="button"
                onClick={() => setShowUrlInput((v) => !v)}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Photo URL</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setPreviewShape((s) => (s === 'circle' ? 'squircle' : 'circle'))
                }
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                {previewShape === 'circle' ? 'Circle Mask' : 'Square Mask'}
              </button>
            </div>

            {showUrlInput && (
              <div className="w-full flex items-center gap-2">
                <input
                  type="url"
                  value={urlDraft}
                  onChange={(e) => setUrlDraft(e.target.value)}
                  placeholder="https://example.com/my-avatar.jpg"
                  className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (urlDraft.trim().startsWith('https://')) {
                      setSourceUrl(urlDraft.trim());
                      setErrorMsg(null);
                    } else {
                      setErrorMsg('Please enter a valid https:// image URL.');
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                >
                  Apply
                </button>
              </div>
            )}
          </div>

          {/* Precision Zoom, Rotate & Reset Controls */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                <span>Zoom</span>
                <span className="font-mono text-sky-600 tabular-nums">
                  {zoom.toFixed(2)}x
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)))}
                  aria-label="Zoom out"
                  className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5 text-slate-600" />
                </button>
                <input
                  type="range"
                  min={0.7}
                  max={3}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  aria-label="Avatar zoom level"
                  className="flex-1 accent-[#0EA5E9] cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, +(z + 0.15).toFixed(2)))}
                  aria-label="Zoom in"
                  className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5 text-slate-600" />
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                <span>Rotate</span>
                <span className="font-mono text-sky-600 tabular-nums">{rotation}°</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r - 90 < -180 ? r + 270 : r - 90))}
                  aria-label="Rotate left 90 degrees"
                  className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-slate-600" />
                </button>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  value={rotation}
                  onChange={(e) => setRotation(Number(e.target.value))}
                  aria-label="Avatar rotation"
                  className="flex-1 accent-[#0EA5E9] cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90 > 180 ? r - 270 : r + 90))}
                  aria-label="Rotate right 90 degrees"
                  className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5 text-slate-600" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1.05);
                    setRotation(0);
                    setOffsetX(0);
                    setOffsetY(0);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Reset
                </button>
              </div>
            </div>
          </div>

          {/* Preset Avatars Gallery (WePlay Character Style) */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-700 flex items-center justify-between">
              <span>Quick Character Avatars</span>
              <span className="text-[11px] font-normal text-slate-400">
                1-Tap Select
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {PRESET_AVATARS.map((av) => (
                <button
                  key={av.id}
                  type="button"
                  onClick={() => {
                    setSourceUrl(av.dataUrl);
                    setZoom(1);
                    setRotation(0);
                    setOffsetX(0);
                    setOffsetY(0);
                    soundService.playClick();
                  }}
                  title={av.label}
                  className={`aspect-square rounded-full overflow-hidden border-2 transition-transform hover:scale-105 cursor-pointer ${
                    sourceUrl === av.dataUrl
                      ? 'border-[#0EA5E9] ring-2 ring-sky-200'
                      : 'border-slate-200'
                  }`}
                >
                  <img
                    src={av.dataUrl}
                    alt={av.label}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Avatar Ring Frame Style */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>Profile Frame Ring</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {FRAME_OPTIONS.map((f) => {
                const active = selectedFrame === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedFrame(f.id)}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                      active
                        ? 'border-[#0EA5E9] bg-sky-50 text-sky-900'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    <span
                      className={`w-3 h-3 rounded-full bg-gradient-to-tr ${f.swatch}`}
                    />
                    <span>{f.id}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleRemoveAvatar()}
            disabled={saving}
            className="px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Use Initials</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSaveAvatar()}
              disabled={saving}
              className="px-5 py-2 rounded-full bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Profile Pic'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
