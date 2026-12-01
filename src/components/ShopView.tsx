import {Check, Coins, Info, ShoppingBag, Sparkles} from 'lucide-react';
import React, {useState} from 'react';
import {SHOP_ITEMS, ShopItem} from '../data/weplayCatalog.ts';
import {buyShopItem, equipShopItem} from '../services/memberService.ts';
import {soundService} from '../services/soundService.ts';
import {SocialStatePayload} from '../types.ts';

interface ShopViewProps {
  socialState: SocialStatePayload;
  memberToken: string | null;
  initialTab?: ShopItem['tab'];
  onStateUpdate: (state: SocialStatePayload) => void;
}

const SHOP_TABS: Array<ShopItem['tab']> = [
  'Relationship',
  'Decorations',
  'Voice Room',
  'Room Decor',
  'Items',
  'Gold Shop',
];

export function ShopView({
  socialState,
  memberToken,
  initialTab = 'Relationship',
  onStateUpdate,
}: ShopViewProps) {
  const {activeProfile, ownedItems} = socialState;
  const [tab, setTab] = useState<ShopItem['tab']>(initialTab);
  const [relSubTab, setRelSubTab] = useState<'all' | 'ring' | 'token'>('all');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ownedKeys = new Set(ownedItems.map((o) => o.itemKey));
  const items = SHOP_ITEMS.filter((i) => {
    if (i.tab !== tab) return false;
    if (tab === 'Relationship' && relSubTab !== 'all') {
      return i.subType === relSubTab;
    }
    return true;
  });

  const handleBuy = async (item: ShopItem) => {
    setBusyKey(item.key);
    setNotice(null);
    setError(null);
    try {
      const res = await buyShopItem(memberToken, item.key);
      soundService.playReward();
      onStateUpdate(res.state);
      setNotice(res.message);
    } catch (err) {
      soundService.playError();
      setError(err instanceof Error ? err.message : 'Purchase failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleEquip = async (item: ShopItem) => {
    setBusyKey(item.key);
    setNotice(null);
    setError(null);
    try {
      const res = await equipShopItem(memberToken, item.key);
      soundService.playSuccess();
      onStateUpdate(res.state);
      setNotice(`Equipped "${item.name}".`);
    } catch (err) {
      soundService.playError();
      setError(err instanceof Error ? err.message : 'Could not equip item.');
    } finally {
      setBusyKey(null);
    }
  };

  const isEquipped = (item: ShopItem) =>
    activeProfile.equippedFrame === item.name ||
    activeProfile.equippedBubble === item.name ||
    activeProfile.equippedBg === item.name;

  return (
    <section className="w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5 pb-24 overflow-x-hidden box-border">
      {/* Header & Balances */}
      <div className="fk-card rounded-2xl overflow-hidden">
        <div className="fk-topbar text-white px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShoppingBag className="w-5 h-5 text-[#FFE500] shrink-0" />
            <div className="min-w-0">
              <h1 className="text-base sm:text-xl font-bold truncate">
                RAINAKSH Store, Rings, Tokens &amp; Gold Shop
              </h1>
              <p className="text-[11px] sm:text-xs text-blue-100">
                Buy Relationship Rings, Relationship Tokens, Frames, Bubbles, Room Decor &amp; Gold
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs bg-[#172337] px-3 py-2 rounded-xl border border-white/15 shrink-0">
            <span>
              Gold:{' '}
              <strong className="text-[#FFE500]">
                {activeProfile.gold.toLocaleString()}
              </strong>
            </span>
            <span className="text-slate-500">·</span>
            <span>
              Orange:{' '}
              <strong className="text-[#FB641B]">
                {activeProfile.orangeCoins.toLocaleString()}
              </strong>
            </span>
            <span className="text-slate-500">·</span>
            <span>
              Blue:{' '}
              <strong className="text-sky-300">
                {activeProfile.blueCoins.toLocaleString()}
              </strong>
            </span>
          </div>
        </div>

        <div className="px-3 sm:px-4 py-2.5 bg-[#F1F3F6] flex flex-wrap gap-2">
          {SHOP_TABS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-3.5 py-1.5 text-xs font-extrabold rounded-xl whitespace-nowrap cursor-pointer ${
                tab === t
                  ? 'btn-3d-blue'
                  : 'btn-3d-white text-[#172337]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {tab === 'Relationship' && (
          <div className="px-3 sm:px-4 py-2.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {[
                {id: 'all' as const, label: 'All Rings & Tokens'},
                {id: 'ring' as const, label: 'Rings Buy'},
                {id: 'token' as const, label: 'Tokens Buy'},
              ].map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setRelSubTab(sub.id)}
                  className={`px-3 py-1.5 text-[11px] sm:text-xs font-extrabold rounded-xl cursor-pointer whitespace-nowrap ${
                    relSubTab === sub.id
                      ? 'btn-3d-orange'
                      : 'btn-3d-white text-[#172337]'
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setTab('Gold Shop')}
              className="btn-3d-yellow px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer sm:whitespace-nowrap text-center max-w-full"
            >
              Need Gold/Coins? Open Gold Shop →
            </button>
          </div>
        )}
      </div>

      {notice && (
        <div
          role="status"
          className="p-3.5 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl"
        >
          {notice}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="p-3.5 text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-xl"
        >
          {error}
        </div>
      )}

      {/* Gold Shop Special Layout */}
      {tab === 'Gold Shop' ? (
        <div className="space-y-5">
          {/* Top Dual Recharge Promo Banners */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-gradient-to-r from-[#FF6A1A] via-[#FF8522] to-[#FFA236] text-white p-5 shadow-xs flex items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-100">
                  Starter Offer · Bonus Included
                </div>
                <div className="text-lg font-extrabold leading-tight">
                  First Recharge Benefits
                </div>
                <p className="text-xs font-bold text-[#FFE500]">
                  600 Gold + Visitor Logbook (30 Days)
                </p>
              </div>
              <Coins className="w-11 h-11 text-[#FFE500] shrink-0" />
            </div>

            <div className="rounded-2xl bg-gradient-to-r from-[#172337] via-[#1f3150] to-[#2b3f66] text-white p-5 shadow-xs flex items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 text-xs font-bold text-[#FFE500]">
                  <span>Max 10% Return</span>
                </div>
                <div className="text-lg font-extrabold">
                  Recharge to earn points
                </div>
                <p className="text-xs text-slate-300">
                  Top 10 privileges, including Return luck &amp; premium resources.
                </p>
              </div>
              <Sparkles className="w-10 h-10 text-[#FFE500] shrink-0" />
            </div>
          </div>

          {/* 3-Column Coral-Orange Gold Pack Cards + Currency Coin Packs */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {items
              .filter((i) => i.subType === 'gold_pack')
              .map((item) => (
                <div
                  key={item.key}
                  className="relative rounded-2xl bg-gradient-to-b from-[#FF9933] via-[#FF7326] to-[#FF4F4F] text-white p-4 pt-9 flex flex-col items-center justify-between gap-3 shadow-sm"
                >
                  {item.extraGold ? (
                    <span className="absolute top-0 left-0 px-2.5 py-1 text-[11px] font-bold bg-[#FFE680] text-amber-950 rounded-tl-2xl rounded-br-xl tabular-nums">
                      Extra +{item.extraGold.toLocaleString()}
                    </span>
                  ) : null}

                  <div className="flex flex-col items-center text-center gap-1.5">
                    <div className="w-12 h-12 rounded-2xl bg-amber-300/20 border border-amber-200/40 flex items-center justify-center">
                      <Coins className="w-7 h-7 text-[#FFE500]" />
                    </div>
                    {item.key === 'gold_pack_50000' && (
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#FFE500]">
                        Gift Broadcast Pack
                      </div>
                    )}
                    <div className="font-mono text-2xl font-extrabold tracking-tight tabular-nums">
                      {(item.goldBonus! - (item.extraGold || 0)).toLocaleString()}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busyKey === item.key}
                    onClick={() => void handleBuy(item)}
                    className="btn-3d-white w-full py-2 px-3 rounded-xl font-extrabold text-xs sm:text-sm text-[#FB641B] disabled:opacity-50 cursor-pointer tabular-nums"
                  >
                    {busyKey === item.key ? 'Adding...' : item.displayPrice}
                  </button>
                </div>
              ))}
          </div>

          {/* Convert Gold to Orange Coins Currency Bundles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {items
              .filter((i) => i.subType === 'coin_pack')
              .map((item) => (
                <div
                  key={item.key}
                  className="fk-card fk-card-hover rounded-2xl p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 sm:gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-[#2874F0] uppercase">
                      Currency Exchange
                    </div>
                    <div className="text-base font-extrabold text-slate-900 break-words">
                      {item.name}
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 break-words">{item.note}</p>
                  </div>
                  <button
                    type="button"
                    disabled={busyKey === item.key}
                    onClick={() => void handleBuy(item)}
                    className="btn-3d-orange px-4 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                  >
                    {busyKey === item.key ? 'Converting...' : item.displayPrice}
                  </button>
                </div>
              ))}
          </div>

          {/* Official Notes & Buy on Web Footer */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-start gap-2.5 text-xs text-slate-600 leading-relaxed">
              <Info className="w-4 h-4 text-[#2874F0] shrink-0 mt-0.5" />
              <ol className="list-decimal list-inside space-y-1">
                <li>
                  If you encounter recharge issues such as gold coins not arriving
                  immediately, please contact customer service.
                </li>
                <li>
                  Private trading of Gold and recharge through unofficial channels
                  are prohibited. Once found, the account will be banned.
                </li>
                <li>
                  If you are under 18, please obtain consent from your legal
                  guardian before making a purchase. Preview wallet packs apply
                  instantly inside RAINAKSH WORLD.
                </li>
              </ol>
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Coins className="w-5 h-5 text-[#FF9F00]" />
                <span>Balance:</span>
                <span className="font-mono text-[#FB641B]">
                  {activeProfile.gold.toLocaleString()} Gold
                </span>
              </div>
              <button
                type="button"
                disabled={busyKey === 'gold_pack_600'}
                onClick={() => {
                  const first = items[0];
                  if (first) void handleBuy(first);
                }}
                className="btn-3d-blue px-5 sm:px-6 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold cursor-pointer sm:whitespace-nowrap text-center"
              >
                Buy on web (+600 Gold)
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Standard Shop Items Grid */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => {
            const owned = ownedKeys.has(item.key);
            const equipped = isEquipped(item);
            const equippable =
              item.subType === 'frame' ||
              item.subType === 'bubble' ||
              item.subType === 'room_bg';

            return (
              <div
                key={item.key}
                className="fk-card fk-card-hover rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] uppercase font-semibold">
                    <span className="text-[#2874F0]">
                      {item.subType.replace('_', ' ')}
                    </span>
                    {equipped ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <Check className="w-3.5 h-3.5" />
                        Equipped
                      </span>
                    ) : owned ? (
                      <span className="text-slate-600">Owned</span>
                    ) : null}
                  </div>
                  <h2 className="text-base font-bold text-slate-900">
                    {item.name}
                  </h2>
                  <p className="text-xs text-slate-600">{item.note}</p>
                </div>

                <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-200">
                  <span className="font-mono text-sm font-bold text-[#FB641B]">
                    {item.displayPrice}
                  </span>

                  {owned && equippable ? (
                    <button
                      type="button"
                      disabled={busyKey === item.key || equipped}
                      onClick={() => void handleEquip(item)}
                      className={`px-4 py-2 text-xs font-extrabold uppercase rounded-xl cursor-pointer whitespace-nowrap shrink-0 ${
                        equipped
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'btn-3d-blue'
                      }`}
                    >
                      {equipped ? 'Active' : 'Equip'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyKey === item.key}
                      onClick={() => void handleBuy(item)}
                      className="btn-3d-orange inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold uppercase rounded-xl disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {item.currency === 'activity' ? 'Claim' : 'Buy Now'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
