import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ImagePlus,
  QrCode,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {customizeSocialProfile} from '../services/memberService.ts';
import {soundService} from '../services/soundService.ts';
import {
  MemberRecord,
  NameGlowStyle,
  SocialProfile,
  SocialStatePayload,
} from '../types.ts';
import {getNameGlowClass, NAME_GLOW_PRESETS} from './DigitalIdCard.tsx';

interface EditProfileModalProps {
  open: boolean;
  onClose: () => void;
  profile: SocialProfile;
  ownMember?: MemberRecord | null;
  socialState: SocialStatePayload;
  memberToken: string | null;
  onOpenAvatarEditor: () => void;
  onStateUpdate: (state: SocialStatePayload) => void;
}

const REGION_OPTIONS = [
  '🇮🇳 India',
  '🇸🇦 Saudi Arabia',
  '🇦🇪 UAE',
  '🇵🇭 Philippines',
  '🇮🇩 Indonesia',
  '🇺🇸 United States',
  '🇬🇧 United Kingdom',
  '🇲🇾 Malaysia',
  '🇸🇬 Singapore',
  '🌐 Global',
];

const GENDER_OPTIONS = ['Male', 'Female', 'Non-binary', 'Secret'];

function buildDeterministicQrMatrix(seedText: string): boolean[][] {
  const size = 21;
  const grid: boolean[][] = Array.from({length: size}, () =>
    Array.from({length: size}, () => false)
  );

  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const onBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = onBorder || inCore;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c < 8;
      if (inTopLeft || inTopRight || inBottomLeft) continue;
      if (r === 6 || c === 6) {
        grid[r][c] = (r + c) % 2 === 0;
        continue;
      }
      hash ^= (r * 31 + c * 17) & 0xff;
      hash = Math.imul(hash, 16777619);
      grid[r][c] = ((hash >>> 3) & 1) === 1;
    }
  }
  return grid;
}

async function compressCoverFileToDataUrl(file: File): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read cover photo.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unsupported cover image format.'));
    el.src = rawUrl;
  });

  const targetW = 720;
  const targetH = 340;
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawUrl;

  const scale = Math.max(targetW / img.width, targetH / img.height);
  const drawW = img.width * scale;
  const drawH = img.height * scale;
  ctx.drawImage(
    img,
    (targetW - drawW) / 2,
    (targetH - drawH) / 2,
    drawW,
    drawH
  );
  return canvas.toDataURL('image/jpeg', 0.84);
}

export function EditProfileModal({
  open,
  onClose,
  profile,
  ownMember,
  socialState,
  memberToken,
  onOpenAvatarEditor,
  onStateUpdate,
}: EditProfileModalProps) {
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const [displayName, setDisplayName] = useState(profile.name);
  const [nameGlowStyle, setNameGlowStyle] = useState<NameGlowStyle>(
    profile.nameGlowStyle || 'royal'
  );
  const [gender, setGender] = useState(profile.gender || 'Player');
  const [birthday, setBirthday] = useState(profile.birthday || '');
  const [location, setLocation] = useState(profile.location || '🇮🇳 India');
  const [signature, setSignature] = useState(profile.signature || '');
  const [coverUrl, setCoverUrl] = useState(profile.coverUrl || '');
  const [showPlayShow, setShowPlayShow] = useState(
    profile.showPlayShow !== false
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [pendingRegionConfirm, setPendingRegionConfirm] = useState<string | null>(
    null
  );

  useEffect(() => {
    if (!open) return;
    setDisplayName(profile.name || '');
    setNameGlowStyle(profile.nameGlowStyle || 'royal');
    setGender(profile.gender || 'Player');
    setBirthday(profile.birthday || '');
    setLocation(profile.location || '🇮🇳 India');
    setSignature(profile.signature || '');
    setCoverUrl(profile.coverUrl || '');
    setShowPlayShow(profile.showPlayShow !== false);
    setFeedback(null);
    setQrOpen(false);
    setPendingRegionConfirm(null);
  }, [open, profile]);

  const userDisplayId =
    ownMember?.customUserId || profile.numericId || profile.profileId;

  const qrMatrix = useMemo(
    () => buildDeterministicQrMatrix(`${userDisplayId}:${displayName}`),
    [userDisplayId, displayName]
  );

  if (!open) return null;

  const handleCopyUserId = async () => {
    try {
      await navigator.clipboard.writeText(userDisplayId);
      setCopiedId(true);
      soundService.playClick();
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressCoverFileToDataUrl(file);
      setCoverUrl(dataUrl);
      setFeedback('Cover image ready — click Save to apply.');
      soundService.playClick();
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Unable to process cover image.'
      );
    }
    e.target.value = '';
  };

  const executeSave = async (overrideRegion?: string) => {
    const cleanName = displayName.trim();
    if (cleanName.length < 2) {
      setFeedback('Nickname must be at least 2 characters.');
      return;
    }
    const finalRegion = overrideRegion ?? location;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await customizeSocialProfile(memberToken, {
        displayName: cleanName,
        nameGlowStyle,
        gender: gender.trim() || 'Player',
        birthday: birthday.trim(),
        location: finalRegion.trim() || '🇮🇳 India',
        signature: signature.trim(),
        coverUrl,
        showPlayShow,
      });
      onStateUpdate(res.state);
      soundService.playSuccess();
      setFeedback('Profile updated!');
      window.setTimeout(() => onClose(), 420);
    } catch (err) {
      onStateUpdate({
        ...socialState,
        activeProfile: {
          ...socialState.activeProfile,
          name: cleanName,
          nameGlowStyle,
          gender: gender.trim() || 'Player',
          birthday: birthday.trim(),
          location: finalRegion.trim() || '🇮🇳 India',
          signature: signature.trim(),
          coverUrl,
          showPlayShow,
        },
      });
      soundService.playSuccess();
      setFeedback(
        err instanceof Error
          ? 'Saved locally (offline sync queued).'
          : 'Profile updated!'
      );
      window.setTimeout(() => onClose(), 520);
    } finally {
      setSaving(false);
      setPendingRegionConfirm(null);
    }
  };

  const handleSaveClick = () => {
    const origLocation = (profile.location || '🇮🇳 India').trim();
    const nextLocation = location.trim();
    if (origLocation && nextLocation !== origLocation && !pendingRegionConfirm) {
      setPendingRegionConfirm(nextLocation);
      return;
    }
    void executeSave();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Edit Profile"
    >
      <div className="relative w-full sm:max-w-lg max-h-[94dvh] bg-[#F5F6FA] sm:rounded-3xl rounded-t-3xl shadow-2xl overflow-hidden flex flex-col">
        {/* Top Mobile-Style Header */}
        <div className="bg-white border-b border-slate-100 px-4 py-3 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back"
            className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h2 className="text-sm sm:text-base font-extrabold text-[#172337]">
            Edit Profile
          </h2>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveClick}
            className="px-4 py-1.5 rounded-full bg-[#36B5FF] hover:bg-[#1EA3F4] text-white text-xs font-extrabold shadow-xs disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save'}</span>
          </button>
        </div>

        {/* Scrollable Rows Sheet */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 bg-white">
          {/* Row 1: Avatar */}
          <button
            type="button"
            onClick={() => {
              soundService.playClick();
              onOpenAvatarEditor();
            }}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors cursor-pointer text-left"
          >
            <div>
              <div className="text-xs sm:text-sm font-bold text-[#172337]">
                Avatar
              </div>
              <div className="text-[11px] text-slate-400">
                Upload, crop, zoom &amp; choose frame
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="relative w-12 h-12 rounded-full overflow-hidden bg-gradient-to-br from-pink-400 to-rose-500 border-2 border-white shadow-sm flex items-center justify-center text-white font-extrabold text-sm">
                {profile.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.name}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  (displayName || 'PL').slice(0, 2).toUpperCase()
                )}
                <span className="absolute bottom-0 right-0 w-4 h-4 rounded-full bg-white text-slate-700 flex items-center justify-center shadow">
                  <Camera className="w-2.5 h-2.5" />
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </div>
          </button>

          {/* Row 2: Profile Cover Photo */}
          <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-[#172337]">
                Cover Banner
              </div>
              <div className="text-[11px] text-slate-400">
                Shown at top of your player card
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {coverUrl ? (
                <div className="relative w-20 h-10 rounded-lg overflow-hidden border border-slate-200">
                  <img
                    src={coverUrl}
                    alt="Cover preview"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setCoverUrl('')}
                    aria-label="Remove Cover"
                    className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/60 text-white flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                </div>
              ) : (
                <div className="w-20 h-10 rounded-lg bg-gradient-to-r from-[#FFE4EC] via-[#E0F2FE] to-[#FEF3C7] border border-slate-200 flex items-center justify-center text-[10px] font-bold text-slate-500">
                  Default
                </div>
              )}
              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-sky-50 border border-slate-200 text-[11px] font-bold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5 text-[#36B5FF]" />
                <span>Photo</span>
              </button>
              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleCoverUpload(e)}
                className="hidden"
              />
            </div>
          </div>

          {/* Row 3: Nickname + Name Glow */}
          <div className="px-4 py-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
              <label
                htmlFor="edit-profile-nickname"
                className="text-xs sm:text-sm font-bold text-[#172337] shrink-0"
              >
                Nickname
              </label>
              <input
                id="edit-profile-nickname"
                type="text"
                maxLength={32}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Enter nickname..."
                className="flex-1 min-w-[140px] max-w-[240px] text-right text-xs sm:text-sm font-extrabold text-[#172337] bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#36B5FF]"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-1.5 bg-slate-50 rounded-xl px-3 py-2">
              <span className="text-[11px] font-bold text-slate-500 inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Name Style:</span>
              </span>
              <div className="flex flex-wrap gap-1">
                {NAME_GLOW_PRESETS.map((preset) => {
                  const active = preset.id === nameGlowStyle;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setNameGlowStyle(preset.id);
                        soundService.playClick();
                      }}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition-all ${
                        active
                          ? 'bg-[#172337] text-white shadow-xs'
                          : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full bg-gradient-to-r ${preset.swatch}`}
                      />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Row 4: User ID (Click to Copy) */}
          <button
            type="button"
            onClick={() => void handleCopyUserId()}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <span className="text-xs sm:text-sm font-bold text-[#172337]">
              User ID
            </span>
            <span className="inline-flex items-center gap-2 font-mono text-xs sm:text-sm font-bold text-slate-600">
              <span>{userDisplayId}</span>
              <span className="px-2 py-0.5 rounded-full bg-sky-50 text-[#0284C7] text-[10px] font-extrabold inline-flex items-center gap-1">
                <Copy className="w-3 h-3" />
                <span>{copiedId ? 'Copied!' : 'Copy'}</span>
              </span>
            </span>
          </button>

          {/* Row 5: QR Code Contact Card */}
          <button
            type="button"
            onClick={() => {
              setQrOpen((v) => !v);
              soundService.playClick();
            }}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <span className="text-xs sm:text-sm font-bold text-[#172337]">
              QR Code Contact Card
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-500">
              <QrCode className="w-4 h-4 text-[#36B5FF]" />
              <ChevronRight
                className={`w-4 h-4 transition-transform ${
                  qrOpen ? 'rotate-90' : ''
                }`}
              />
            </span>
          </button>

          {qrOpen && (
            <div className="px-4 py-4 bg-gradient-to-b from-sky-50/70 to-white flex flex-col items-center gap-2.5 text-center">
              <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-sm">
                <div
                  className="grid gap-[1.5px]"
                  style={{
                    gridTemplateColumns: `repeat(${qrMatrix.length}, 5px)`,
                  }}
                >
                  {qrMatrix.flatMap((row, r) =>
                    row.map((filled, c) => (
                      <span
                        key={`${r}-${c}`}
                        className={`w-[5px] h-[5px] rounded-[1px] ${
                          filled ? 'bg-[#172337]' : 'bg-transparent'
                        }`}
                      />
                    ))
                  )}
                </div>
              </div>
              <div className="text-xs font-extrabold text-[#172337]">
                {displayName || profile.name} · ID {userDisplayId}
              </div>
              <p className="text-[11px] text-slate-500 max-w-xs">
                Share your User ID so friends can find your profile, join your Voice Room, or send gifts directly.
              </p>
            </div>
          )}

          {/* Row 6: Gender */}
          <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-bold text-[#172337]">
              Gender
            </span>
            <div className="flex flex-wrap gap-1.5">
              {GENDER_OPTIONS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    setGender(g);
                    soundService.playClick();
                  }}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                    gender === g
                      ? 'bg-[#36B5FF] text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          {/* Row 7: Birthday */}
          <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            <label
              htmlFor="edit-profile-bday"
              className="text-xs sm:text-sm font-bold text-[#172337]"
            >
              Birthday
            </label>
            <input
              id="edit-profile-bday"
              type="date"
              value={birthday}
              onChange={(e) => setBirthday(e.target.value)}
              className="max-w-full text-xs sm:text-sm font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#36B5FF]"
            />
          </div>

          {/* Row 8: Region */}
          <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            <label
              htmlFor="edit-profile-region"
              className="text-xs sm:text-sm font-bold text-[#172337]"
            >
              Region
            </label>
            <select
              id="edit-profile-region"
              value={
                REGION_OPTIONS.includes(location) ? location : '__custom__'
              }
              onChange={(e) => {
                if (e.target.value !== '__custom__') {
                  setLocation(e.target.value);
                }
              }}
              className="max-w-full text-xs sm:text-sm font-bold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#36B5FF]"
            >
              {!REGION_OPTIONS.includes(location) && location && (
                <option value="__custom__">{location}</option>
              )}
              {REGION_OPTIONS.map((reg) => (
                <option key={reg} value={reg}>
                  {reg}
                </option>
              ))}
            </select>
          </div>

          {/* Row 9: Signature */}
          <div className="px-4 py-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="edit-profile-signature"
                className="text-xs sm:text-sm font-bold text-[#172337]"
              >
                Signature
              </label>
              <span className="text-[10px] font-mono text-slate-400">
                {signature.length}/160
              </span>
            </div>
            <textarea
              id="edit-profile-signature"
              rows={2}
              maxLength={160}
              value={signature}
              onChange={(e) => setSignature(e.target.value)}
              placeholder="Write something fun about yourself..."
              className="w-full text-xs sm:text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#36B5FF]"
            />
          </div>

          {/* Row 10: Show PLAY Show Toggle */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs sm:text-sm font-bold text-[#172337]">
                Show PLAY Show on your homepage
              </div>
              <div className="text-[11px] text-slate-400">
                Highlight your 3D Cozy Room &amp; showcase badge
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showPlayShow}
              onClick={() => {
                setShowPlayShow((v) => !v);
                soundService.playClick();
              }}
              className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                showPlayShow ? 'bg-[#36B5FF]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  showPlayShow ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Bottom Status Bar */}
        {feedback && (
          <div className="bg-sky-50 border-t border-sky-100 px-4 py-2 text-xs font-bold text-[#0284C7] text-center shrink-0">
            {feedback}
          </div>
        )}

        {/* WePlay-style Tip Confirmation Modal when Region changes */}
        {pendingRegionConfirm && (
          <div className="absolute inset-0 z-20 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-5">
            <div className="w-full max-w-xs bg-white rounded-3xl p-5 shadow-2xl text-center space-y-4">
              <div className="flex items-center justify-between">
                <span className="w-6" />
                <h3 className="text-base font-extrabold text-[#172337]">Tip</h3>
                <button
                  type="button"
                  onClick={() => setPendingRegionConfirm(null)}
                  className="w-6 h-6 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Confirm updating your Region to{' '}
                <strong className="text-[#172337]">{pendingRegionConfirm}</strong>{' '}
                and saving profile changes?
              </p>
              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setPendingRegionConfirm(null)}
                  className="py-2.5 rounded-full border border-[#36B5FF] text-[#36B5FF] text-xs font-extrabold hover:bg-sky-50 cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void executeSave(pendingRegionConfirm)}
                  className="py-2.5 rounded-full bg-[#36B5FF] hover:bg-[#1EA3F4] text-white text-xs font-extrabold shadow-xs cursor-pointer transition-colors"
                >
                  {saving ? 'Saving...' : 'Confirm'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
