import {
  Check,
  Copy,
  Gift,
  Link2,
  MessageCircle,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import React, {useCallback, useEffect, useState} from 'react';
import {
  addFriendByIdentifier,
  fetchInviteSummary,
} from '../services/memberService.ts';
import {soundService} from '../services/soundService.ts';
import {
  InviteSummaryPayload,
  MemberRecord,
  SocialProfile,
  SocialStatePayload,
  WallpaperSettings,
} from '../types.ts';
import {PopupDialog} from './PopupDialog.tsx';

interface InviteFriendsModalProps {
  open: boolean;
  onClose: () => void;
  memberToken: string;
  ownMember: MemberRecord;
  socialState: SocialStatePayload;
  wallpaperSettings?: WallpaperSettings;
  onStateUpdate: (state: SocialStatePayload) => void;
  onOpenChat: (profile: SocialProfile) => void;
}

export function InviteFriendsModal({
  open,
  onClose,
  memberToken,
  ownMember,
  socialState,
  wallpaperSettings,
  onStateUpdate,
  onOpenChat,
}: InviteFriendsModalProps) {
  const [summary, setSummary] = useState<InviteSummaryPayload | null>(null);
  const [loading, setLoading] = useState(false);

  const [friendIdentifier, setFriendIdentifier] = useState('');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [addNotice, setAddNotice] = useState<string | null>(null);

  const [copiedKey, setCopiedKey] = useState<'id' | 'username' | 'link' | null>(
    null
  );

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchInviteSummary(memberToken);
      setSummary(data);
    } catch {
      // silent fallback to ownMember values
    } finally {
      setLoading(false);
    }
  }, [memberToken]);

  useEffect(() => {
    if (open) {
      setAddError(null);
      setAddNotice(null);
      void loadSummary();
    }
  }, [open, loadSummary]);

  const inviteLink =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?ref=${encodeURIComponent(ownMember.customUserId)}`
      : `/?ref=${ownMember.customUserId}`;

  const copyValue = (key: 'id' | 'username' | 'link', text: string) => {
    void navigator.clipboard.writeText(text);
    soundService.playSuccess();
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = friendIdentifier.trim();
    if (!cleaned) return;
    setAdding(true);
    setAddError(null);
    setAddNotice(null);
    try {
      const res = await addFriendByIdentifier(memberToken, cleaned);
      soundService.playSuccess();
      onStateUpdate(res.state);
      setAddNotice(res.message);
      setFriendIdentifier('');
      await loadSummary();
    } catch (err) {
      soundService.playError();
      setAddError(
        err instanceof Error ? err.message : 'Could not add member by ID/Username.'
      );
    } finally {
      setAdding(false);
    }
  };

  return (
    <PopupDialog
      open={open}
      onClose={onClose}
      title="Invite Friends & Add Member by ID"
      subtitle="Share your personal User ID / Username or connect directly with any registered player"
      maxWidthClass="max-w-3xl"
      headerAccent="blue"
      wallpaperContext="popup_invite"
      wallpaperSettings={wallpaperSettings}
    >
      <div className="p-5 sm:p-6 space-y-5">
        {/* 1. Personal Invite Pass */}
        <div className="fk-plus-banner text-white rounded-2xl p-5 border border-[#2874F0]/40 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-[#FFE500] flex items-center gap-1.5">
                <Gift className="w-3.5 h-3.5" />
                Your Personal Invite Pass
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                Friends who register with your User ID or Username get +150 Gold
                &amp; +100 Orange Coins, and you earn +250 Gold &amp; +150 Orange
                Coins!
              </p>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-white/10 text-xs font-mono font-bold text-[#FFE500]">
              {summary ? `${summary.invitedCount} Joined` : '...'}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-white/10 border border-white/15 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] text-slate-300">Your User ID</div>
                <div className="font-mono text-lg font-extrabold tracking-widest text-[#FFE500] truncate">
                  {ownMember.customUserId}
                </div>
              </div>
              <button
                type="button"
                onClick={() => copyValue('id', ownMember.customUserId)}
                className="btn-3d-gold px-3 py-1.5 rounded-xl text-xs font-bold text-[#FFE500] inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                {copiedKey === 'id' ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedKey === 'id' ? 'Copied' : 'Copy ID'}
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-white/10 border border-white/15 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] text-slate-300">Your Username</div>
                <div className="font-mono text-base font-bold text-white truncate">
                  {ownMember.username}
                </div>
              </div>
              <button
                type="button"
                onClick={() => copyValue('username', ownMember.username)}
                className="btn-3d-slate px-3 py-1.5 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                {copiedKey === 'username' ? (
                  <Check className="w-3.5 h-3.5 text-[#FFE500]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedKey === 'username' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
            <div className="flex-1 px-3 py-2 rounded-xl bg-black/35 border border-white/10 font-mono text-xs text-sky-200 truncate">
              {inviteLink}
            </div>
            <button
              type="button"
              onClick={() => copyValue('link', inviteLink)}
              className="btn-3d-blue px-4 py-2 rounded-xl text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              {copiedKey === 'link' ? 'Invite Link Copied!' : 'Copy Invite Link'}
            </button>
          </div>
        </div>

        {/* 2. Add Member Directly by User ID or Username */}
        <form
          onSubmit={handleAddMember}
          className="fk-card p-5 space-y-3.5"
        >
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#FB641B]" />
            <h3 className="text-sm font-bold text-slate-900">
              Add Registered Member to Squad
            </h3>
          </div>
          <p className="text-xs text-slate-500">
            Already know a friend&apos;s RAINAKSH WORLD User ID or Username? Enter it
            below to connect instantly for Chats, Gifts &amp; 3D Space.
          </p>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              required
              maxLength={32}
              value={friendIdentifier}
              onChange={(e) => setFriendIdentifier(e.target.value)}
              placeholder="Enter friend's User ID (e.g. NOVA777) or Username"
              className="flex-1 min-h-[44px] px-3.5 py-2 font-mono text-sm text-slate-900 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
            />
            <button
              type="submit"
              disabled={adding}
              className="btn-3d-orange px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              {adding ? 'Connecting...' : 'Add Member'}
            </button>
          </div>

          {addError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800"
            >
              {addError}
            </div>
          )}

          {addNotice && (
            <div
              role="status"
              className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800"
            >
              {addNotice}
            </div>
          )}
        </form>

        {/* 3. Connected Squad Members & Invite History */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="fk-card p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#2874F0]" />
                Connected Squad ({summary?.connectedMembers.length ?? 0})
              </h4>
            </div>
            {loading && !summary ? (
              <p className="text-xs text-slate-500">Loading connections...</p>
            ) : !summary || summary.connectedMembers.length === 0 ? (
              <p className="text-xs text-slate-500">
                No members added yet. Enter a friend&apos;s User ID or Username
                above!
              </p>
            ) : (
              <div className="space-y-2 max-h-52 overflow-y-auto">
                {summary.connectedMembers.map((friend) => {
                  const profileMatch = socialState.profiles.find(
                    (p) => p.profileId === friend.profileId
                  );
                  return (
                    <div
                      key={friend.uid}
                      className="p-2.5 rounded-xl bg-[#F1F3F6] border border-slate-200/80 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {friend.fullName}
                        </div>
                        <div className="font-mono text-[11px] text-[#2874F0] truncate">
                          {friend.customUserId} · @{friend.username}
                        </div>
                      </div>
                      {profileMatch && (
                        <button
                          type="button"
                          onClick={() => {
                            onOpenChat(profileMatch);
                            onClose();
                          }}
                          className="btn-3d-blue inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer"
                        >
                          <MessageCircle className="w-3 h-3" />
                          Chat
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="fk-card p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700 flex items-center gap-1.5">
                <Gift className="w-3.5 h-3.5 text-[#FB641B]" />
                Joined via Your Invite ({summary?.invitedMembers.length ?? 0})
              </h4>
            </div>
            {!summary || summary.invitedMembers.length === 0 ? (
              <p className="text-xs text-slate-500">
                Share your User ID ({ownMember.customUserId}) or invite link to
                recruit new players.
              </p>
            ) : (
              <div className="space-y-2 max-h-52 overflow-y-auto">
                {summary.invitedMembers.map((inv) => (
                  <div
                    key={inv.uid}
                    className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {inv.fullName}
                      </div>
                      <div className="font-mono text-[11px] text-amber-800 truncate">
                        {inv.customUserId} · @{inv.username}
                      </div>
                    </div>
                    <span className="text-[11px] font-mono font-bold text-emerald-700 shrink-0">
                      +250G
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </PopupDialog>
  );
}
