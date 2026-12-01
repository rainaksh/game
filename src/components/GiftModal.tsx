import {AlertCircle, CheckCircle2, Gift, Lock, Sparkles, X} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import {ABOUT_GIFT_RULES, GIFT_CATALOG} from '../data/weplayCatalog.ts';
import {sendGiftAction} from '../services/memberService.ts';
import {soundService} from '../services/soundService.ts';
import {SocialProfile, SocialStatePayload, WallpaperSettings} from '../types.ts';
import {PAGE_WALLPAPER_MAP} from '../utils/pageWallpapers.ts';
import {LiveWallpaper} from './LiveWallpaper.tsx';

interface GiftModalProps {
  open: boolean;
  recipient: SocialProfile | null;
  activeProfile: SocialProfile;
  memberToken: string | null;
  wallpaperSettings?: WallpaperSettings;
  onClose: () => void;
  onStateUpdate: (state: SocialStatePayload) => void;
  onOpenShopGold: () => void;
}

const GIFT_TABS: Array<'Gift' | 'Package' | 'Special' | 'VIP'> = [
  'Package',
  'Gift',
  'Special',
  'VIP',
];

export function GiftModal({
  open,
  recipient,
  activeProfile,
  memberToken,
  wallpaperSettings,
  onClose,
  onStateUpdate,
  onOpenShopGold,
}: GiftModalProps) {
  const [tab, setTab] = useState<'Package' | 'Gift' | 'Special' | 'VIP'>('Gift');
  const [selectedKey, setSelectedKey] = useState<string>('golden_rose');
  const [quantity, setQuantity] = useState<number>(1);
  const [isPrivate, setIsPrivate] = useState<boolean>(false);
  const [customMessage, setCustomMessage] = useState<string>('');
  const [showRules, setShowRules] = useState<boolean>(false);
  const [sending, setSending] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    giftName: string;
    quantity: number;
    charmGained: number;
    starsGained: number;
    bonusGold: number;
    comboCoinsReturned?: number;
    comboGoldReturned?: number;
    customMessage?: string;
    isPrivate: boolean;
  } | null>(null);

  const itemsInTab = useMemo(
    () => GIFT_CATALOG.filter((g) => g.tab === tab),
    [tab]
  );

  const activeGift = useMemo(
    () =>
      GIFT_CATALOG.find((g) => g.key === selectedKey) ||
      itemsInTab[0] ||
      GIFT_CATALOG[0],
    [selectedKey, itemsInTab]
  );

  if (!open || !recipient) return null;

  const totalCost = activeGift.goldCost * quantity;
  const estCharm = activeGift.charmExcluded ? 0 : Math.floor(totalCost / 5);
  const estStars = quantity >= 30 ? 3 : quantity >= 10 ? 2 : 1;
  const estComboCoins =
    quantity >= 30
      ? Math.max(120, Math.round(totalCost * 0.35))
      : quantity >= 10
        ? Math.max(40, Math.round(totalCost * 0.2))
        : quantity >= 5
          ? Math.max(15, Math.round(totalCost * 0.1))
          : 0;
  const estComboGold =
    quantity >= 30
      ? Math.max(50, Math.round(totalCost * 0.05))
      : quantity >= 10
        ? 20
        : 0;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setReceipt(null);
    setSending(true);
    try {
      const res = await sendGiftAction(memberToken, {
        recipientId: recipient.profileId,
        giftKey: activeGift.key,
        quantity,
        isPrivate,
        customMessage: customMessage.trim() || undefined,
      });
      soundService.playReward();
      onStateUpdate(res.state);
      setReceipt(res.summary);
      setCustomMessage('');
    } catch (err) {
      soundService.playError();
      setError(err instanceof Error ? err.message : 'Gift send failed.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Send gift to ${recipient.name}`}
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
    >
      <div className="popup-dialog-panel relative bg-[#F1F3F6] border border-slate-300 rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden my-auto">
        <div className="pointer-events-none opacity-15">
          <LiveWallpaper
            settings={wallpaperSettings || PAGE_WALLPAPER_MAP.popup_gift}
            embedded
            subtleOverlay
          />
        </div>
        {/* Header */}
        <div className="relative z-10 fk-topbar text-white px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Gift className="w-5 h-5 text-[#FFE500] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">
                Send Gift to {recipient.name}
              </h2>
              <p className="text-[11px] sm:text-xs text-blue-100 font-mono truncate">
                ID: {recipient.numericId} · 5 Gold = 1 Charm
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowRules((v) => !v)}
              className="btn-3d-white px-3 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showRules ? 'Back' : 'Rules'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close gift panel"
              className="btn-3d-white w-8 h-8 rounded-lg flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Balances Bar */}
        <div className="relative z-10 bg-[#172337]/95 text-white px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3 font-mono">
            <span>
              Gold:{' '}
              <strong className="text-[#FFE500]">
                {activeProfile.gold.toLocaleString()}
              </strong>
            </span>
            <span className="text-slate-500">·</span>
            <span>
              Orange Coins:{' '}
              <strong className="text-[#FB641B]">
                {activeProfile.orangeCoins.toLocaleString()}
              </strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenShopGold();
            }}
            className="btn-3d-yellow px-3 py-1 rounded-lg text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0"
          >
            + Add Gold in Shop
          </button>
        </div>

        {showRules ? (
          <div className="relative z-10 p-4 sm:p-5 space-y-3 max-h-[65vh] overflow-y-auto bg-[#F1F3F6]/95 backdrop-blur-[2px]">
            <h3 className="text-sm font-bold text-slate-900">
              About Gift &amp; Charm Rules
            </h3>
            <div className="fk-card divide-y divide-slate-200 overflow-hidden">
              {ABOUT_GIFT_RULES.map((rule) => (
                <div key={rule.title} className="p-3 bg-white">
                  <div className="text-xs font-bold text-[#2874F0]">
                    {rule.title}
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    {rule.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSend} className="relative z-10 p-4 sm:p-5 space-y-3.5 bg-[#F1F3F6]/95 backdrop-blur-[2px]">
            {/* Gift Tabs */}
            <div className="flex flex-wrap items-center gap-1.5">
              {GIFT_TABS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTab(t);
                    const first = GIFT_CATALOG.find((g) => g.tab === t);
                    if (first) setSelectedKey(first.key);
                  }}
                  className={`flex-1 py-1.5 px-2.5 text-xs font-bold rounded-lg whitespace-nowrap cursor-pointer ${
                    tab === t ? 'btn-3d-blue' : 'btn-3d-white'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {/* Gift Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
              {itemsInTab.map((item) => {
                const selected = item.key === activeGift.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setSelectedKey(item.key)}
                    className={`fk-card fk-card-hover p-2.5 text-left cursor-pointer ${
                      selected
                        ? 'ring-2 ring-[#2874F0] bg-blue-50/75'
                        : ''
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900 truncate">
                      {item.name}
                    </div>
                    <div className="font-mono text-xs font-semibold text-[#FB641B] mt-0.5">
                      {item.goldCost.toLocaleString()} Gold
                    </div>
                    {item.surprisingEffect && (
                      <div className="text-[10px] text-[#2874F0] mt-0.5 truncate">
                        {item.surprisingEffect}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Quantity & Private Toggle */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-200">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-700 mr-1">
                  Combo:
                </span>
                {[1, 5, 10, 30, 99].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setQuantity(q)}
                    className={`px-2.5 py-1 font-mono text-xs font-bold rounded-lg cursor-pointer ${
                      quantity === q ? 'btn-3d-blue' : 'btn-3d-white'
                    }`}
                  >
                    {q}x
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#2874F0]"
                />
                <Lock className="w-3.5 h-3.5 text-slate-500" />
                <span>Send Privately</span>
              </label>
            </div>

            {/* Optional Custom Combo Gift Message */}
            <div>
              <input
                type="text"
                maxLength={140}
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                placeholder="Write a personal gift combo message (optional)..."
                className="w-full min-h-[40px] px-3.5 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:border-[#2874F0] focus:ring-2 focus:ring-[#2874F0]/20 outline-none"
              />
            </div>

            {/* Live Estimate Readout */}
            <div className="p-3 bg-white border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-700 tabular-nums">
              <span>
                Total: <strong className="font-mono text-slate-900">{totalCost.toLocaleString()} Gold</strong>
              </span>
              <span className="inline-flex items-center gap-1 flex-wrap">
                <Sparkles className="w-3.5 h-3.5 text-[#FF9F00] shrink-0" />
                <span>
                  Recipient gains <strong className="font-mono">+{estCharm} Charm</strong> ·{' '}
                  <strong className="font-mono">+{estStars} Star{estStars > 1 ? 's' : ''}</strong>
                  {activeGift.goldCost >= 100 && ' · Up to 5x Gold Drop'}
                </span>
              </span>
            </div>

            <div className="p-3 bg-amber-50/90 border border-amber-200 rounded-xl text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2 tabular-nums">
              <span className="font-semibold">
                Gift-Combo Coin Cashback ({quantity >= 30 ? '35% Mega' : quantity >= 10 ? '20% Super' : quantity >= 5 ? '10% Combo' : 'Use 5x+ Combo for Coins Return'})
              </span>
              <span className="font-mono font-bold text-[#FB641B]">
                {estComboCoins > 0
                  ? `+${estComboCoins.toLocaleString()} Orange Coins${estComboGold > 0 ? ` + ${estComboGold.toLocaleString()} Gold` : ''} Returned!`
                  : 'Select 5x+ Combo'}
              </span>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 p-3 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {receipt && (
              <div
                role="status"
                className="flex items-start gap-2 p-3 text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                <div className="space-y-1 tabular-nums">
                  <div>
                    Delivered <strong>{receipt.quantity}x {receipt.giftName}</strong>
                    {receipt.isPrivate ? ' privately' : ''}! +{receipt.charmGained} Charm, +{receipt.starsGained} Star{receipt.starsGained > 1 ? 's' : ''}
                    {receipt.bonusGold > 0
                      ? `, +${receipt.bonusGold.toLocaleString()} Bonus Gold`
                      : ''}
                  </div>
                  {receipt.comboCoinsReturned && receipt.comboCoinsReturned > 0 ? (
                    <div className="font-bold text-[#FB641B]">
                      Combo Reward Returned to You: +{receipt.comboCoinsReturned.toLocaleString()} Orange Coins
                      {receipt.comboGoldReturned ? ` & +${receipt.comboGoldReturned} Gold` : ''}!
                    </div>
                  ) : null}
                  {receipt.customMessage ? (
                    <div className="italic text-slate-700">
                      Message Sent: &ldquo;{receipt.customMessage}&rdquo;
                    </div>
                  ) : null}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="btn-3d-white px-4 py-2 text-xs font-bold rounded-xl cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={sending}
                className="btn-3d-orange px-5 py-2 text-xs font-extrabold uppercase tracking-wide rounded-xl disabled:opacity-50 cursor-pointer"
              >
                {sending
                  ? 'Sending...'
                  : `Send ${quantity}x ${activeGift.name}`}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
