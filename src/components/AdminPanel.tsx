import {
  Bell,
  Check,
  CheckCircle2,
  Cog,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Lock,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  Search,
  ShieldBan,
  ShieldCheck,
  Sparkles,
  Undo2,
  User,
  X,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {signOut} from 'firebase/auth';
import heroStudioSyncImg from '../assets/images/hero_studio_sync_1796090865183.jpg';
import {auth, BOOTSTRAP_ADMIN_EMAIL} from '../firebase.ts';
import {
  isCloudAdminToken,
  verifyOwnerEmailPopup,
} from '../services/cloudAdminService.ts';
import {
  adminBatchModerateMembers,
  adminEnrollMember,
  adminModerateMember,
  fetchAdminContactMessages,
  fetchAdminDirectory,
  fetchLocalAdminInbox,
  getAdminSetupStatus,
  loginAdmin,
  markLocalNotificationsRead,
} from '../services/memberService.ts';
import {soundService} from '../services/soundService.ts';
import {
  AdminNotificationRecord,
  AuditAction,
  AuditLogRecord,
  ContactMessageRecord,
  FormResponseRecord,
  MemberRecord,
  MemberStatus,
  MemberTier,
  PlatformConfigPayload,
} from '../types.ts';
import {
  generateMemorableUserIds,
  generateMemorableUsernames,
  validateCustomUserId,
  validateUsername,
} from '../utils/idValidation.ts';
import {AdminControlCenter} from './AdminControlCenter.tsx';
import {QuestKartLogo} from './QuestKartLogo.tsx';
import {StatusIndicator} from './StatusIndicator.tsx';

interface AdminPanelProps {
  adminToken: string | null;
  controlToken: string | null;
  platformConfig: PlatformConfigPayload | null;
  compactPopup?: boolean;
  onAdminAuth: (token: string) => void;
  onAdminSignOut: () => void;
  onControlUnlocked: (token: string) => void;
  onControlLock: () => void;
  onPlatformConfigUpdated: (config: PlatformConfigPayload) => void;
}

type StatusFilter = 'all' | MemberStatus;

interface ModerationPromptState {
  member: MemberRecord;
  action: Extract<AuditAction, 'approve' | 'reject' | 'ban' | 'unban'>;
  reason: string;
}

interface BatchPromptState {
  action: 'approve' | 'reject' | 'ban';
  reason: string;
}

export function AdminPanel({
  adminToken,
  controlToken,
  platformConfig,
  compactPopup = false,
  onAdminAuth,
  onAdminSignOut,
  onControlUnlocked,
  onControlLock,
  onPlatformConfigUpdated,
}: AdminPanelProps) {
  const [controlMode, setControlMode] = useState(false);
  const [adminTab, setAdminTab] = useState<'directory' | 'responses' | 'inbox' | 'contact'>('directory');
  const [adminIdInput, setAdminIdInput] = useState('ADMIN');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [ownerAuthSubmitting, setOwnerAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [cloudStatusInfo, setCloudStatusInfo] = useState<{
    cloudMode: boolean;
    hasCloudVault: boolean;
    firebaseAdminSignedIn: boolean;
  }>({cloudMode: false, hasCloudVault: false, firebaseAdminSignedIn: false});
  const [needsOwnerAuth, setNeedsOwnerAuth] = useState(false);

  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [localResponses, setLocalResponses] = useState<FormResponseRecord[]>([]);
  const [localNotifications, setLocalNotifications] = useState<AdminNotificationRecord[]>([]);
  const [contactMessages, setContactMessages] = useState<ContactMessageRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [liveAlertToast, setLiveAlertToast] = useState<AdminNotificationRecord | null>(null);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());

  const [responseReasonPrompt, setResponseReasonPrompt] = useState<{
    resp: FormResponseRecord;
    status: MemberStatus;
    reason: string;
  } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [moderationPrompt, setModerationPrompt] =
    useState<ModerationPromptState | null>(null);
  const [batchPrompt, setBatchPrompt] = useState<BatchPromptState | null>(null);
  const [selectedUids, setSelectedUids] = useState<Set<string>>(() => new Set());

  // Direct Admin Member Intake state
  const [showEnrollForm, setShowEnrollForm] = useState(false);
  const [enrollName, setEnrollName] = useState('');
  const [enrollEmail, setEnrollEmail] = useState('');
  const [enrollPhone, setEnrollPhone] = useState('');
  const [enrollUserId, setEnrollUserId] = useState('');
  const [enrollUsername, setEnrollUsername] = useState('');
  const [enrollPassword, setEnrollPassword] = useState('');
  const [enrollTier, setEnrollTier] = useState<MemberTier>('standard');
  const [enrollStatus, setEnrollStatus] = useState<'pending' | 'approved'>(
    'approved'
  );
  const [enrollSubmitting, setEnrollSubmitting] = useState(false);
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [enrolledCreds, setEnrolledCreds] = useState<{
    customUserId: string;
    username: string;
    tempPassword: string;
    recoveryCode: string;
  } | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  const loadDirectory = useCallback(async () => {
    if (!adminToken) return;
    setLoadingData(true);
    setActionError(null);
    try {
      const [dirData, inboxData, contactData] = await Promise.all([
        fetchAdminDirectory(adminToken),
        fetchLocalAdminInbox(adminToken).catch(() => ({
          responses: [] as FormResponseRecord[],
          notifications: [] as AdminNotificationRecord[],
          needsOwnerAuth: isCloudAdminToken(adminToken),
        })),
        fetchAdminContactMessages(adminToken).catch(() => ({
          messages: [] as ContactMessageRecord[],
        })),
      ]);
      setMembers(dirData.members);
      setAuditLogs(dirData.auditLogs);
      setLocalResponses(inboxData.responses);
      setLocalNotifications(inboxData.notifications);
      setContactMessages(contactData.messages);
      setNeedsOwnerAuth(
        Boolean(dirData.needsOwnerAuth || inboxData.needsOwnerAuth)
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to load directory.';
      if (
        msg.toLowerCase().includes('session') ||
        msg.toLowerCase().includes('authentication')
      ) {
        setAuthError('Administrator session expired. Sign in again.');
        onAdminSignOut();
      } else {
        setActionError(msg);
      }
    } finally {
      setLoadingData(false);
    }
  }, [adminToken, onAdminSignOut]);

  useEffect(() => {
    if (!adminToken) {
      void getAdminSetupStatus()
        .then((s) => {
          setCloudStatusInfo({
            cloudMode: Boolean(s.cloudMode),
            hasCloudVault: Boolean(s.hasCloudVault),
            firebaseAdminSignedIn: Boolean(s.firebaseAdminSignedIn),
          });
        })
        .catch(() => {});
      return;
    }
    void loadDirectory();
    const timer = window.setInterval(() => {
      void fetchLocalAdminInbox(adminToken)
        .then((inbox) => {
          setLocalResponses(inbox.responses);
          setLocalNotifications(inbox.notifications);
          setNeedsOwnerAuth(Boolean(inbox.needsOwnerAuth));
        })
        .catch(() => {});
    }, 15000);
    return () => window.clearInterval(timer);
  }, [adminToken, loadDirectory]);

  const mergedResponses = useMemo(() => {
    const map = new Map<string, FormResponseRecord>();
    for (const r of localResponses) {
      map.set(`${r.customUserId}:${r.email.toLowerCase()}`, r);
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
    );
  }, [localResponses]);

  const mergedNotifications = useMemo(() => {
    const map = new Map<string, AdminNotificationRecord>();
    for (const n of localNotifications) {
      map.set(n.notifId, n);
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [localNotifications]);

  const unreadNotifications = useMemo(
    () => mergedNotifications.filter((n) => !n.isRead),
    [mergedNotifications]
  );

  // Instant live registration sound + toast alert whenever a new unread notification appears
  useEffect(() => {
    if (!adminToken) return;
    for (const n of unreadNotifications) {
      if (!seenNotifIdsRef.current.has(n.notifId)) {
        seenNotifIdsRef.current.add(n.notifId);
        setLiveAlertToast(n);
        soundService.playReward();
        break;
      }
    }
  }, [adminToken, unreadNotifications]);

  const counts = useMemo(() => {
    const summary = {
      all: members.length,
      pending: 0,
      approved: 0,
      rejected: 0,
      banned: 0,
    };
    for (const m of members) {
      summary[m.status]++;
    }
    return summary;
  }, [members]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (!q) return true;
      return (
        m.customUserId.toLowerCase().includes(q) ||
        m.usernameLower.includes(q) ||
        m.fullName.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q)
      );
    });
  }, [members, statusFilter, searchQuery]);

  const selectedMembers = useMemo(
    () => members.filter((m) => selectedUids.has(m.uid)),
    [members, selectedUids]
  );

  const allFilteredSelected =
    filteredMembers.length > 0 &&
    filteredMembers.every((m) => selectedUids.has(m.uid));

  const someFilteredSelected =
    filteredMembers.some((m) => selectedUids.has(m.uid)) && !allFilteredSelected;

  const toggleSelectAllFiltered = () => {
    setSelectedUids((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        for (const m of filteredMembers) next.delete(m.uid);
      } else {
        for (const m of filteredMembers) next.add(m.uid);
      }
      return next;
    });
  };

  const toggleSelectRow = (uid: string) => {
    setSelectedUids((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) {
        next.delete(uid);
      } else {
        next.add(uid);
      }
      return next;
    });
  };

  const handleAdminLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const res = await loginAdmin(adminIdInput.trim(), passcodeInput.trim());
      soundService.playSuccess();
      setPasscodeInput('');
      onAdminAuth(res.token);
    } catch (err) {
      soundService.playError();
      setPasscodeInput('');
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Invalid Administrator User ID or password.'
      );
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleOwnerCloudVerify = async (unlockBoth = true) => {
    setAuthError(null);
    setOwnerAuthSubmitting(true);
    try {
      const res = await verifyOwnerEmailPopup();
      soundService.playSuccess();
      if (unlockBoth) {
        onAdminAuth(res.token);
        onControlUnlocked(res.controlToken);
      } else {
        setNeedsOwnerAuth(false);
        await loadDirectory();
      }
    } catch (err) {
      soundService.playError();
      const msg =
        err instanceof Error
          ? err.message
          : 'Owner verification popup was cancelled or failed.';
      if (adminToken) {
        setActionError(msg);
      } else {
        setAuthError(msg);
      }
    } finally {
      setOwnerAuthSubmitting(false);
    }
  };

  if (!adminToken) {
    return (
      <section className={compactPopup ? 'p-3 sm:p-5 bg-[#F1F3F6]' : 'max-w-4xl mx-auto px-3 sm:px-6 py-8 lg:py-10'}>
        <div className="fk-card rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 shadow-lg">
          <div className="md:col-span-5 relative overflow-hidden bg-[#172337] text-white p-6 sm:p-7 flex flex-col justify-between gap-6">
            <img
              src={heroStudioSyncImg}
              alt="Admin security control hub"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#172337]/92 via-[#1E3A8A]/88 to-[#0B1730]/96 pointer-events-none" />
            <div className="relative z-10 space-y-3 min-w-0">
              <QuestKartLogo
                size="md"
                branding={platformConfig?.branding}
                showSubtitle
              />
              <div className="inline-flex items-center gap-2 text-xs font-extrabold tracking-wide text-[#FFE500] pt-1">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Restricted Moderation Desk</span>
              </div>
              <h1 className="font-display text-[clamp(1.25rem,2.8vw,1.65rem)] font-extrabold tracking-tight leading-snug text-white [text-wrap:balance]">
                Admin Security Hub
              </h1>
              <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed">
                Platform-native Admin User ID &amp; Password access for member
                approvals, permanent registration ledger, and Master Control.
              </p>
            </div>
            <div className="relative z-10 space-y-2 pt-3 border-t border-white/15 text-xs text-blue-50">
              {[
                'Protected Admin User ID + Password login',
                'Permanent user data & approval ledger',
                'Real-time registration alert inbox',
              ].map((item) => (
                <div key={item} className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#FFE500] shrink-0" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="md:col-span-7 p-5 sm:p-8 bg-white flex flex-col justify-center space-y-5 min-w-0">
            <div className="border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#2874F0]">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Admin User ID &amp; Password Login</span>
              </div>
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#172337] mt-1">
                Unlock Administrator Desk
              </h2>
            </div>

            <form
              onSubmit={handleAdminLoginSubmit}
              autoComplete="off"
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-user-id"
                  className="block text-xs sm:text-sm font-bold text-[#172337]"
                >
                  Admin User ID
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#2874F0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-user-id"
                    type="text"
                    required
                    maxLength={24}
                    autoComplete="off"
                    value={adminIdInput}
                    onChange={(e) => setAdminIdInput(e.target.value.toUpperCase())}
                    placeholder="Enter Admin User ID (default: ADMIN)"
                    className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 font-mono uppercase tracking-wider text-sm text-[#172337] bg-[#F8FAFC] focus:bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2874F0] transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="admin-passcode"
                  className="block text-xs sm:text-sm font-bold text-[#172337]"
                >
                  Administrator Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#2874F0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-passcode"
                    type={showPasscode ? 'text' : 'password'}
                    required
                    autoComplete="off"
                    value={passcodeInput}
                    onChange={(e) => setPasscodeInput(e.target.value)}
                    placeholder="Enter administrator password"
                    className="w-full min-h-[46px] pl-10 pr-11 py-2.5 text-sm text-slate-900 bg-[#F8FAFC] focus:bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2874F0] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode((v) => !v)}
                    aria-label={showPasscode ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-[#172337] hover:bg-slate-100 cursor-pointer"
                  >
                    {showPasscode ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="p-3.5 text-xs sm:text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-xl font-medium"
                >
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authSubmitting || ownerAuthSubmitting}
                className="btn-3d-gold w-full min-h-[48px] px-5 py-2.5 text-sm font-extrabold uppercase tracking-wide text-[#FFE500] rounded-xl disabled:opacity-50 cursor-pointer"
              >
                {authSubmitting ? 'Verifying...' : 'Unlock Admin Panel'}
              </button>
            </form>

            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-600">
                <span>
                  {cloudStatusInfo.cloudMode
                    ? 'Static Cloud Host Detected — Owner Email Access'
                    : 'Optional Cloud Owner Verification'}
                </span>
                <span className="font-mono text-[#2874F0]">{BOOTSTRAP_ADMIN_EMAIL}</span>
              </div>
              <button
                type="button"
                disabled={authSubmitting || ownerAuthSubmitting}
                onClick={() => void handleOwnerCloudVerify(true)}
                className="btn-3d-blue w-full min-h-[42px] px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-white rounded-xl disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
              >
                <ShieldCheck className="w-4 h-4 text-[#FFE500] shrink-0" />
                <span>
                  {ownerAuthSubmitting
                    ? 'Opening Verification Popup...'
                    : `Verify Owner (${BOOTSTRAP_ADMIN_EMAIL})`}
                </span>
              </button>
              <p className="text-[11px] text-slate-500">
                {cloudStatusInfo.cloudMode && !cloudStatusInfo.hasCloudVault
                  ? 'First time on GitHub Pages? Click Verify Owner once to unlock and set your Cloud Admin Password inside Master Control -> Security.'
                  : 'Admin User ID & Password can be updated anytime inside Master Control -> Security after signing in.'}
              </p>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const executeModeration = async (
    member: MemberRecord,
    action: Extract<AuditAction, 'approve' | 'reject' | 'ban' | 'unban'>,
    reason: string
  ) => {
    setBusyUid(member.uid);
    setActionError(null);
    setActionNotice(null);
    try {
      await adminModerateMember(adminToken, member.uid, action, reason);
      soundService.playSuccess();
      setModerationPrompt(null);
      setActionNotice(
        `Updated ${member.customUserId} (${action.toUpperCase()}).`
      );
      await loadDirectory();
    } catch (err) {
      soundService.playError();
      setActionError(
        err instanceof Error ? err.message : 'Moderation update failed.'
      );
    } finally {
      setBusyUid(null);
    }
  };

  const executeBatchModeration = async () => {
    if (!batchPrompt || selectedMembers.length === 0) return;
    setBatchBusy(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const updatedCount = await adminBatchModerateMembers(
        adminToken,
        selectedMembers.map((m) => m.uid),
        batchPrompt.action,
        batchPrompt.reason
      );
      soundService.playSuccess();
      setSelectedUids(new Set());
      setBatchPrompt(null);
      setActionNotice(
        updatedCount > 0
          ? `Batch ${batchPrompt.action} completed for ${updatedCount} member${updatedCount === 1 ? '' : 's'}.`
          : 'No eligible members needed an update.'
      );
      await loadDirectory();
    } catch (err) {
      soundService.playError();
      setActionError(
        err instanceof Error ? err.message : 'Batch moderation failed.'
      );
    } finally {
      setBatchBusy(false);
    }
  };

  const handleEnrollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnrollError(null);

    const idRes = validateCustomUserId(enrollUserId);
    if (!idRes.valid) {
      soundService.playError();
      setEnrollError(idRes.error || 'Invalid symbol-free User ID.');
      return;
    }
    const userRes = validateUsername(enrollUsername);
    if (!userRes.valid) {
      soundService.playError();
      setEnrollError(userRes.error || 'Invalid symbol-free Username.');
      return;
    }

    setEnrollSubmitting(true);
    try {
      const res = await adminEnrollMember(adminToken, {
        customUserId: idRes.normalized,
        username: enrollUsername.trim(),
        fullName: enrollName,
        email: enrollEmail,
        phone: enrollPhone,
        tier: enrollTier,
        initialStatus: enrollStatus,
        password: enrollPassword.trim() || undefined,
      });
      soundService.playSuccess();
      setEnrolledCreds({
        customUserId: res.member.customUserId,
        username: res.member.username,
        tempPassword: res.tempPassword,
        recoveryCode: res.recoveryCode,
      });
      setCopiedCreds(false);
      setEnrollName('');
      setEnrollEmail('');
      setEnrollPhone('');
      setEnrollUserId('');
      setEnrollUsername('');
      setEnrollPassword('');
      setShowEnrollForm(false);
      await loadDirectory();
    } catch (err) {
      soundService.playError();
      setEnrollError(
        err instanceof Error ? err.message : 'Could not enroll member.'
      );
    } finally {
      setEnrollSubmitting(false);
    }
  };

  const formatTimestamp = (iso: string) => {
    if (!iso) return 'Just now';
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso;
    return dt.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleCloudResponseModeration = async (
    resp: FormResponseRecord,
    nextStatus: MemberStatus,
    reason: string
  ) => {
    setBusyUid(resp.responseId);
    setActionError(null);
    setActionNotice(null);
    try {
      const actionMap: Record<
        MemberStatus,
        Extract<AuditAction, 'approve' | 'reject' | 'ban' | 'unban'>
      > = {
        approved: 'approve',
        rejected: 'reject',
        banned: 'ban',
        pending: 'approve',
      };
      await adminModerateMember(
        adminToken,
        resp.uid,
        actionMap[nextStatus],
        reason
      );
      setResponseReasonPrompt(null);
      soundService.playSuccess();
      setActionNotice(
        `Ledger row ${resp.customUserId} updated to ${nextStatus.toUpperCase()} cleanly (data preserved permanently).`
      );
      await loadDirectory();
    } catch (err) {
      soundService.playError();
      setActionError(
        err instanceof Error ? err.message : 'Could not update form response.'
      );
    } finally {
      setBusyUid(null);
    }
  };

  const handleMarkNotifRead = async (notif: AdminNotificationRecord) => {
    if (liveAlertToast?.notifId === notif.notifId) {
      setLiveAlertToast(null);
    }
    setLocalNotifications((prev) =>
      prev.map((n) => (n.notifId === notif.notifId ? {...n, isRead: true} : n))
    );
    await markLocalNotificationsRead(adminToken, notif.notifId, false).catch(
      () => {}
    );
  };

  const handleMarkAllNotifsRead = async () => {
    setLiveAlertToast(null);
    setLocalNotifications((prev) => prev.map((n) => ({...n, isRead: true})));
    await markLocalNotificationsRead(adminToken, undefined, true).catch(() => {});
  };

  const handleExportResponsesCsv = () => {
    const header = [
      'Submitted At',
      'User ID',
      'Username',
      'Full Name',
      'Email',
      'Phone',
      'Tier',
      'Status',
      'Invite Ref',
      'Device',
      'Origin Host',
    ];
    const rows = mergedResponses.map((r) => [
      r.submittedAt,
      r.customUserId,
      r.username,
      r.fullName,
      r.email,
      r.phone,
      r.tier,
      r.status,
      r.inviteRef,
      r.deviceLabel,
      r.originHost,
    ]);
    const csv = [header, ...rows]
      .map((cols) =>
        cols.map((val) => `"${String(val || '').replace(/"/g, '""')}"`).join(',')
      )
      .join('\n');
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rainaksh_verse_responses_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    soundService.playSuccess();
  };

  return (
    <section className={compactPopup ? 'p-4 sm:p-6 space-y-6' : 'max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-6'}>
      {/* Google-Form Style Live Registration Alert Toast */}
      {liveAlertToast && (
        <div
          role="alert"
          className="fk-plus-banner text-white rounded-2xl p-4 shadow-md border border-[#FFE500]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-xl bg-[#FFE500] text-slate-950 flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </span>
            <div className="space-y-0.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#FFE500]">
                New Form Response Alert
              </div>
              <div className="text-sm font-bold">{liveAlertToast.title}</div>
              <div className="text-xs text-blue-100">{liveAlertToast.message}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setAdminTab('responses');
                void handleMarkNotifRead(liveAlertToast);
              }}
              className="btn-3d-yellow px-3.5 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer whitespace-nowrap"
            >
              View Response
            </button>
            <button
              type="button"
              onClick={() => void handleMarkNotifRead(liveAlertToast)}
              className="btn-3d-white p-1.5 rounded-xl cursor-pointer"
              aria-label="Dismiss alert"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Header Row */}
      <div className="fk-card rounded-2xl overflow-hidden">
        <div className="fk-plus-banner px-5 py-3.5 text-white flex flex-wrap items-center justify-between gap-3">
          <QuestKartLogo
            size="sm"
            branding={platformConfig?.branding}
            showSubtitle
          />
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/10 border border-white/20 text-[11px] font-extrabold uppercase tracking-wider text-[#FFE500]">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            Verified Administrator Console
          </span>
        </div>
        <div className="p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Member Approval, Permanent Responses &amp; Multi-Device Alerts
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setControlMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold uppercase tracking-wide rounded-xl cursor-pointer whitespace-nowrap shrink-0 ${
              controlMode
                ? 'btn-3d-gold text-[#FFE500]'
                : 'btn-3d-blue text-white'
            }`}
          >
            <Cog className="w-4 h-4" />
            <span>{controlMode ? 'Back to Inbox' : 'Control'}</span>
          </button>

          <button
            type="button"
            onClick={() => void loadDirectory()}
            disabled={loadingData}
            className="btn-3d-white inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`}
            />
            Refresh
          </button>
          {!controlMode && (
            <button
              type="button"
              onClick={() => {
                setShowEnrollForm((v) => !v);
                setEnrollError(null);
              }}
              className="btn-3d-orange inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-white rounded-xl cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{showEnrollForm ? 'Close Intake' : 'Enroll Member'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setControlMode(false);
              onControlLock();
              onAdminSignOut();
              void signOut(auth).catch(() => {});
            }}
            className="btn-3d-slate inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white rounded-xl cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            Lock Admin
          </button>
          </div>
        </div>
      </div>

      {needsOwnerAuth && (
        <div className="fk-card rounded-2xl p-4 bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 text-xs text-amber-950">
            <div className="font-extrabold">
              Owner Cloud Sync Verification Required ({BOOTSTRAP_ADMIN_EMAIL})
            </div>
            <div className="text-amber-800">
              Connect your verified owner email once on this browser to load &amp; approve permanent Cloud Registration Forms and Alerts.
            </div>
          </div>
          <button
            type="button"
            disabled={ownerAuthSubmitting}
            onClick={() => void handleOwnerCloudVerify(false)}
            className="btn-3d-blue px-4 py-2 rounded-xl text-xs font-extrabold text-white cursor-pointer shrink-0 disabled:opacity-50"
          >
            {ownerAuthSubmitting ? 'Verifying...' : 'Connect Owner Sync'}
          </button>
        </div>
      )}

      {/* Admin View Mode Switcher Tabs (Directory | Responses Ledger | Alert Inbox | Contact Inbox) */}
      {!controlMode && (
        <div className="fk-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAdminTab('directory')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                adminTab === 'directory'
                  ? 'btn-3d-blue text-white'
                  : 'btn-3d-white'
              }`}
            >
              Member Directory ({members.length})
            </button>
            <button
              type="button"
              onClick={() => setAdminTab('responses')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                adminTab === 'responses'
                  ? 'btn-3d-emerald text-white'
                  : 'btn-3d-white'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Response Ledger ({mergedResponses.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setAdminTab('inbox')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                adminTab === 'inbox'
                  ? 'btn-3d-blue text-white'
                  : 'btn-3d-white'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Alerts Inbox ({mergedNotifications.length})</span>
              {unreadNotifications.length > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-mono font-extrabold bg-[#FB641B] text-white rounded-md tabular-nums">
                  {unreadNotifications.length} New
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setAdminTab('contact')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                adminTab === 'contact'
                  ? 'btn-3d-blue text-white'
                  : 'btn-3d-white'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Contact Inbox ({contactMessages.length})</span>
            </button>
          </div>
        </div>
      )}

      {controlMode ? (
        <AdminControlCenter
          adminToken={adminToken}
          controlToken={controlToken}
          members={members}
          platformConfig={platformConfig}
          onControlUnlocked={onControlUnlocked}
          onControlLock={onControlLock}
          onPlatformConfigUpdated={onPlatformConfigUpdated}
          onMembersRefresh={loadDirectory}
        />
      ) : adminTab === 'responses' ? (
        <div className="space-y-4">
          <div className="fk-card rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                <span>
                  Permanent Registration Response Ledger ({mergedResponses.length})
                </span>
              </h2>
              <p className="text-xs text-slate-600">
                Every registration is archived permanently (zero-delete — approved, pending, rejected, and banned rows stay forever). Rejections immediately store the reason shown when that user logs in.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportResponsesCsv}
                className="btn-3d-emerald inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white rounded-xl cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV Ledger</span>
              </button>
            </div>
          </div>

          {responseReasonPrompt && (
            <div className="bg-white border-2 border-rose-400 rounded-xl p-4 space-y-3 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-slate-900">
                  {responseReasonPrompt.status === 'rejected'
                    ? `Reject ${responseReasonPrompt.resp.customUserId} (Row Preserved Forever)`
                    : `Ban ${responseReasonPrompt.resp.customUserId}`}
                </h3>
                <button
                  type="button"
                  onClick={() => setResponseReasonPrompt(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-600">
                Enter the exact reason that will appear as a popup whenever {responseReasonPrompt.resp.fullName} logs in:
              </p>
              <input
                type="text"
                maxLength={240}
                value={responseReasonPrompt.reason}
                onChange={(e) =>
                  setResponseReasonPrompt({...responseReasonPrompt, reason: e.target.value})
                }
                placeholder="Write clear reason shown to user..."
                className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#F8FAFC] focus:bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2874F0] transition-colors"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResponseReasonPrompt(null)}
                  className="btn-3d-white px-3.5 py-1.5 text-xs font-bold rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyUid === responseReasonPrompt.resp.responseId}
                  onClick={() =>
                    void handleCloudResponseModeration(
                      responseReasonPrompt.resp,
                      responseReasonPrompt.status,
                      responseReasonPrompt.reason
                    )
                  }
                  className="btn-3d-orange px-4 py-1.5 text-xs font-extrabold text-white rounded-xl cursor-pointer disabled:opacity-50"
                >
                  Confirm &amp; Save to Sheet
                </button>
              </div>
            </div>
          )}

          {/* Spreadsheet-style Permanent Table */}
          <div className="fk-card rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-emerald-50 border-b border-slate-300 text-[10px] font-mono text-emerald-900">
                    <th className="py-1.5 px-3 border-r border-slate-200">#</th>
                    <th className="py-1.5 px-3 border-r border-slate-200">A · Submitted</th>
                    <th className="py-1.5 px-3 border-r border-slate-200">B · Fixed User ID</th>
                    <th className="py-1.5 px-3 border-r border-slate-200">C · Name &amp; Contact</th>
                    <th className="py-1.5 px-3 border-r border-slate-200">D · Device &amp; Link Origin</th>
                    <th className="py-1.5 px-3 border-r border-slate-200">E · Sheet Status &amp; Reason</th>
                    <th className="py-1.5 px-3 text-right">F · Approve / Reject</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {mergedResponses.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500">
                        No registration form responses recorded yet. New submissions automatically appear in this permanent ledger.
                      </td>
                    </tr>
                  ) : (
                    mergedResponses.map((r, rowIdx) => (
                      <tr key={r.responseId} className="hover:bg-emerald-50/35">
                        <td className="py-3 px-3 border-r border-slate-200 font-mono text-[11px] text-slate-400">
                          {rowIdx + 1}
                        </td>
                        <td className="py-3 px-3 border-r border-slate-200 font-mono text-slate-600 whitespace-nowrap">
                          {formatTimestamp(r.submittedAt)}
                        </td>
                        <td className="py-3 px-3 border-r border-slate-200">
                          <div className="font-mono font-bold text-[#2874F0]">
                            {r.customUserId}
                          </div>
                          <div className="font-mono text-slate-700">
                            @{r.username} · {r.tier.toUpperCase()}
                          </div>
                        </td>
                        <td className="py-3 px-3 border-r border-slate-200">
                          <div className="font-bold text-slate-900">{r.fullName}</div>
                          <div className="text-slate-600 break-all">
                            {r.email}
                            {r.phone ? ` · ${r.phone}` : ''}
                          </div>
                          {r.inviteRef && (
                            <div className="text-[11px] font-mono text-amber-700">
                              Ref: {r.inviteRef}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 border-r border-slate-200">
                          <div className="font-semibold text-slate-800 max-w-[180px] break-words">
                            {r.deviceLabel}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 max-w-[180px] break-all">
                            {r.originHost}
                          </div>
                        </td>
                        <td className="py-3 px-3 border-r border-slate-200">
                          <StatusIndicator status={r.status} />
                          {r.statusReason && (
                            <div className="text-[11px] text-slate-600 mt-1 max-w-[200px] break-words">
                              {r.statusReason}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {r.status !== 'approved' && (
                              <button
                                type="button"
                                disabled={busyUid === r.responseId}
                                onClick={() =>
                                  void handleCloudResponseModeration(
                                    r,
                                    'approved',
                                    'Approved inside Live Registration Sheet.'
                                  )
                                }
                                className="btn-3d-emerald px-2.5 py-1 text-xs font-bold text-white rounded-lg cursor-pointer"
                              >
                                Approve
                              </button>
                            )}
                            {r.status !== 'rejected' && (
                              <button
                                type="button"
                                disabled={busyUid === r.responseId}
                                onClick={() =>
                                  setResponseReasonPrompt({
                                    resp: r,
                                    status: 'rejected',
                                    reason:
                                      r.statusReason ||
                                      'Registration details did not pass verification. Please review and contact support.',
                                  })
                                }
                                className="btn-3d-orange px-2.5 py-1 text-xs font-bold text-white rounded-lg cursor-pointer"
                              >
                                Reject
                              </button>
                            )}
                            {r.status !== 'banned' && (
                              <button
                                type="button"
                                disabled={busyUid === r.responseId}
                                onClick={() =>
                                  setResponseReasonPrompt({
                                    resp: r,
                                    status: 'banned',
                                    reason: 'Banned permanently from Response Sheet.',
                                  })
                                }
                                className="btn-3d-slate px-2.5 py-1 text-xs font-bold text-white rounded-lg cursor-pointer"
                              >
                                Ban
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : adminTab === 'contact' ? (
        <div className="fk-card rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Contact Us Form Messages ({contactMessages.length})
            </h2>
            <p className="text-xs text-slate-500">
              Submitted messages from visitors and members saved permanently.
            </p>
          </div>
          {contactMessages.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No support messages yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {contactMessages.map((msg) => (
                <div
                  key={msg.id}
                  className="p-4 rounded-xl bg-[#F1F3F6] border border-slate-200 space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      {msg.subject}
                    </span>
                    <span className="font-mono text-xs text-slate-500">
                      {formatTimestamp(msg.createdAt)}
                    </span>
                  </div>
                  <div className="text-xs font-mono text-[#2874F0]">
                    From: {msg.senderName} ({msg.senderEmail})
                  </div>
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed break-words">
                    {msg.message}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : adminTab === 'inbox' ? (
        <div className="fk-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Registration Alerts Inbox
              </h2>
              <p className="text-xs text-slate-500">
                Instant messages generated every time a user fills out registration on any device.
              </p>
            </div>
            {unreadNotifications.length > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllNotifsRead()}
                className="btn-3d-blue px-3.5 py-1.5 text-xs font-bold text-white rounded-xl cursor-pointer whitespace-nowrap"
              >
                Mark All {unreadNotifications.length} Read
              </button>
            )}
          </div>

          {mergedNotifications.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No notifications yet. New registration submissions immediately trigger an instant alert here.
            </p>
          ) : (
            <div className="space-y-2.5">
              {mergedNotifications.map((n) => (
                <div
                  key={n.notifId}
                  className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    n.isRead
                      ? 'bg-slate-50 border-slate-200'
                      : 'bg-blue-50/75 border-[#2874F0] shadow-xs'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {!n.isRead && (
                        <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase bg-[#FB641B] text-white rounded-md">
                          NEW
                        </span>
                      )}
                      <span className="text-sm font-bold text-slate-900">
                        {n.title}
                      </span>
                      <span className="font-mono text-xs text-slate-500">
                        {formatTimestamp(n.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700">{n.message}</p>
                    <div className="text-[11px] font-mono text-slate-500">
                      Email: {n.applicantEmail} · Device: {n.deviceLabel} · Host: {n.originHost}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setAdminTab('responses')}
                      className="btn-3d-blue px-3.5 py-1.5 text-xs font-bold text-white rounded-xl cursor-pointer whitespace-nowrap"
                    >
                      Open Sheet
                    </button>
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={() => void handleMarkNotifRead(n)}
                        className="btn-3d-white px-3.5 py-1.5 text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap"
                      >
                        Mark Read
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>

      {/* Newly Enrolled Member Temp Credentials Notice */}
      {enrolledCreds && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1 text-xs text-amber-950">
            <div className="font-bold text-sm">
              Member Enrolled: {enrolledCreds.customUserId} (
              {enrolledCreds.username})
            </div>
            <div className="font-mono">
              Temporary Password: <strong>{enrolledCreds.tempPassword}</strong>{' '}
              · Recovery Code: <strong>{enrolledCreds.recoveryCode}</strong>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(
                  `User ID: ${enrolledCreds.customUserId}\nUsername: ${enrolledCreds.username}\nPassword: ${enrolledCreds.tempPassword}\nRecovery Code: ${enrolledCreds.recoveryCode}`
                );
                soundService.playSuccess();
                setCopiedCreds(true);
              }}
              className="btn-3d-white inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl text-amber-900 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {copiedCreds ? 'Copied' : 'Copy Credentials'}
            </button>
            <button
              type="button"
              onClick={() => setEnrolledCreds(null)}
              aria-label="Dismiss enrollment summary"
              className="text-amber-800 hover:text-amber-950 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Optional Direct Admin Member Intake Drawer */}
      {showEnrollForm && (
        <form
          onSubmit={handleEnrollSubmit}
          className="fk-card rounded-2xl p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Direct Member Intake (Symbol-Free ID)
              </h2>
              <p className="text-xs text-slate-500">
                Create a member pass directly with temporary password &amp;
                recovery code.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const suggestedIds = generateMemorableUserIds(enrollName);
                const suggestedNames = generateMemorableUsernames(enrollName);
                setEnrollUserId(suggestedIds[0] || 'QUEST2026');
                setEnrollUsername(suggestedNames[0] || 'questplayer');
              }}
              className="btn-3d-blue inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white rounded-xl whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#FFE500]" />
              Generate Memorable ID
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#172337] mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={enrollName}
                onChange={(e) => setEnrollName(e.target.value)}
                placeholder="e.g. Aarav Mehta"
                className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#F8FAFC] focus:bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2874F0] transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#172337] mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={enrollEmail}
                onChange={(e) => setEnrollEmail(e.target.value)}
                placeholder="member@domain.com"
                className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#F8FAFC] focus:bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2874F0] transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#172337] mb-1">
                Mobile Number
              </label>
              <input
                type="tel"
                value={enrollPhone}
                onChange={(e) => setEnrollPhone(e.target.value)}
                placeholder="10-digit mobile number"
                className="w-full min-h-[42px] px-3.5 py-2 font-mono text-sm bg-[#F8FAFC] focus:bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2874F0] transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#172337] mb-1">
                Unique User ID (No Symbols)
              </label>
              <input
                type="text"
                required
                maxLength={16}
                value={enrollUserId}
                onChange={(e) => setEnrollUserId(e.target.value)}
                placeholder="e.g. AARAV777"
                className="w-full min-h-[42px] px-3.5 py-2 font-mono text-sm uppercase bg-[#F8FAFC] focus:bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2874F0] transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#172337] mb-1">
                Unique Username (No Symbols)
              </label>
              <input
                type="text"
                required
                maxLength={20}
                value={enrollUsername}
                onChange={(e) => setEnrollUsername(e.target.value)}
                placeholder="e.g. aaravmehta"
                className="w-full min-h-[42px] px-3.5 py-2 font-mono text-sm bg-[#F8FAFC] focus:bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2874F0] transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#172337] mb-1">
                Initial Password (Optional)
              </label>
              <input
                type="text"
                value={enrollPassword}
                onChange={(e) => setEnrollPassword(e.target.value)}
                placeholder="Auto-generated if blank"
                className="w-full min-h-[42px] px-3.5 py-2 font-mono text-sm bg-[#F8FAFC] focus:bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2874F0] transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#172337] mb-1">
                Tier
              </label>
              <select
                value={enrollTier}
                onChange={(e) => setEnrollTier(e.target.value as MemberTier)}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#F8FAFC] focus:bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2874F0] transition-colors"
              >
                <option value="standard">Standard</option>
                <option value="creator">Creator</option>
                <option value="vip">VIP</option>
                <option value="staff">Staff</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#172337] mb-1">
                Initial Status
              </label>
              <select
                value={enrollStatus}
                onChange={(e) =>
                  setEnrollStatus(e.target.value as 'pending' | 'approved')
                }
                className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#F8FAFC] focus:bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2874F0] transition-colors"
              >
                <option value="approved">Approved Immediately</option>
                <option value="pending">Pending Review</option>
              </select>
            </div>
          </div>

          {enrollError && (
            <p className="text-sm text-rose-700 font-medium">{enrollError}</p>
          )}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowEnrollForm(false)}
              className="btn-3d-white px-4 py-2 text-xs font-bold rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={enrollSubmitting}
              className="btn-3d-blue px-5 py-2 text-xs font-extrabold uppercase tracking-wide text-white rounded-xl disabled:opacity-50 cursor-pointer"
            >
              {enrollSubmitting ? 'Enrolling...' : 'Save & Issue User ID'}
            </button>
          </div>
        </form>
      )}

      {/* KPI Summary Strip */}
      <div className="fk-card grid grid-cols-2 sm:grid-cols-5 rounded-2xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <KpiCell label="Total Members" value={counts.all} />
        <KpiCell label="Pending Review" value={counts.pending} tone="amber" />
        <KpiCell label="Approved Active" value={counts.approved} tone="emerald" />
        <KpiCell label="Rejected" value={counts.rejected} tone="rose" />
        <KpiCell label="Banned IDs" value={counts.banned} tone="red" />
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="fk-card flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl w-fit">
          {(
            [
              {id: 'all', label: 'All'},
              {id: 'pending', label: 'Pending'},
              {id: 'approved', label: 'Approved'},
              {id: 'rejected', label: 'Rejected'},
              {id: 'banned', label: 'Banned'},
            ] as Array<{id: StatusFilter; label: string}>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl whitespace-nowrap cursor-pointer ${
                statusFilter === tab.id
                  ? 'btn-3d-blue text-white'
                  : 'btn-3d-white'
              }`}
            >
              {tab.label} ({counts[tab.id]})
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search ID, username, mobile, email..."
            className="w-full min-h-[42px] pl-10 pr-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
          />
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="p-3.5 text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-xl font-medium"
        >
          {actionError}
        </div>
      )}

      {actionNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 p-3.5 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl font-medium"
        >
          <span>{actionNotice}</span>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
            aria-label="Dismiss notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Bulk Action Bar */}
      {selectedMembers.length > 0 && (
        <div className="fk-card border-[#2874F0] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="font-mono text-sm font-bold text-[#2874F0]">
              {selectedMembers.length} selected
            </span>
            <span className="text-xs text-slate-400" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedUids(new Set());
                setBatchPrompt(null);
              }}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 underline-offset-2 hover:underline"
            >
              Clear selection
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={
                batchBusy ||
                selectedMembers.every((m) => m.status === 'approved')
              }
              onClick={() =>
                setBatchPrompt({
                  action: 'approve',
                  reason: 'Batch approved after administrator review.',
                })
              }
              className="btn-3d-emerald inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white rounded-xl disabled:opacity-45 whitespace-nowrap cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              Approve Selected
            </button>

            <button
              type="button"
              disabled={
                batchBusy ||
                selectedMembers.every((m) => m.status === 'rejected')
              }
              onClick={() =>
                setBatchPrompt({
                  action: 'reject',
                  reason: 'Batch rejected during administrator verification.',
                })
              }
              className="btn-3d-orange inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white rounded-xl disabled:opacity-45 whitespace-nowrap cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Reject Selected
            </button>

            <button
              type="button"
              disabled={
                batchBusy || selectedMembers.every((m) => m.status === 'banned')
              }
              onClick={() =>
                setBatchPrompt({
                  action: 'ban',
                  reason: 'Batch banned by administrator security action.',
                })
              }
              className="btn-3d-slate inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white rounded-xl disabled:opacity-45 whitespace-nowrap cursor-pointer"
            >
              <ShieldBan className="w-3.5 h-3.5" />
              Ban Selected IDs
            </button>
          </div>
        </div>
      )}

      {/* Batch Moderation Reason Prompt */}
      {batchPrompt && selectedMembers.length > 0 && (
        <div className="fk-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Confirm Batch {batchPrompt.action.toUpperCase()} (
                {
                  selectedMembers.filter((m) => {
                    const target =
                      batchPrompt.action === 'approve'
                        ? 'approved'
                        : batchPrompt.action === 'reject'
                          ? 'rejected'
                          : 'banned';
                    return m.status !== target;
                  }).length
                }{' '}
                eligible of {selectedMembers.length} selected)
              </h3>
              <p className="text-xs font-mono text-slate-500 mt-0.5 truncate max-w-2xl">
                {selectedMembers.map((m) => m.customUserId).join(' · ')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBatchPrompt(null)}
              className="text-slate-400 hover:text-slate-700"
              aria-label="Close batch confirmation"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <input
            type="text"
            maxLength={240}
            value={batchPrompt.reason}
            onChange={(e) =>
              setBatchPrompt({...batchPrompt, reason: e.target.value})
            }
            placeholder="Enter audit reason applied to all selected records..."
            className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#F8FAFC] focus:bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2874F0] transition-colors"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={batchBusy}
              onClick={() => setBatchPrompt(null)}
              className="btn-3d-white px-3.5 py-2 text-xs font-bold rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={batchBusy}
              onClick={() => void executeBatchModeration()}
              className={`px-4 py-2 text-xs font-extrabold uppercase text-white rounded-xl disabled:opacity-50 cursor-pointer ${
                batchPrompt.action === 'approve'
                  ? 'btn-3d-emerald'
                  : 'btn-3d-orange'
              }`}
            >
              {batchBusy
                ? 'Applying Batch...'
                : `Confirm Batch ${batchPrompt.action.toUpperCase()}`}
            </button>
          </div>
        </div>
      )}

      {/* Single Row Moderation Reason Prompt */}
      {moderationPrompt && (
        <div className="fk-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              {moderationPrompt.action === 'reject' &&
                `Reject Member ${moderationPrompt.member.customUserId}`}
              {moderationPrompt.action === 'ban' &&
                `Ban User ID ${moderationPrompt.member.customUserId}`}
              {moderationPrompt.action === 'unban' &&
                `Unban User ID ${moderationPrompt.member.customUserId}`}
            </h3>
            <button
              type="button"
              onClick={() => setModerationPrompt(null)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <input
            type="text"
            maxLength={240}
            value={moderationPrompt.reason}
            onChange={(e) =>
              setModerationPrompt({...moderationPrompt, reason: e.target.value})
            }
            placeholder="Enter audit reason for this action..."
            className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModerationPrompt(null)}
              className="btn-3d-white px-3.5 py-2 text-xs font-bold rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busyUid === moderationPrompt.member.uid}
              onClick={() =>
                void executeModeration(
                  moderationPrompt.member,
                  moderationPrompt.action,
                  moderationPrompt.reason
                )
              }
              className={`px-4 py-2 text-xs font-extrabold uppercase text-white rounded-xl cursor-pointer ${
                moderationPrompt.action === 'unban'
                  ? 'btn-3d-emerald'
                  : 'btn-3d-orange'
              }`}
            >
              Confirm {moderationPrompt.action.toUpperCase()}
            </button>
          </div>
        </div>
      )}

      {/* Member Directory Table */}
      <div className="fk-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-[#F1F3F6] text-xs font-semibold text-slate-700">
                <th className="py-3 px-4 w-11">
                  <input
                    type="checkbox"
                    aria-label="Select all visible members"
                    checked={allFilteredSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = someFilteredSelected;
                    }}
                    disabled={filteredMembers.length === 0 || batchBusy}
                    onChange={toggleSelectAllFiltered}
                    className="h-4 w-4 rounded border-slate-300 text-[#2874F0] focus:ring-2 focus:ring-[#2874F0] cursor-pointer"
                  />
                </th>
                <th className="py-3 px-4">User ID</th>
                <th className="py-3 px-4">Username</th>
                <th className="py-3 px-4">Player &amp; Contact</th>
                <th className="py-3 px-4">Tier</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Registered</th>
                <th className="py-3 px-4 text-right">Moderation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {loadingData ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    Loading member directory...
                  </td>
                </tr>
              ) : filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    No matching members found. Use Registration or Enroll Member
                    to add a unique User ID.
                  </td>
                </tr>
              ) : (
                filteredMembers.map((member) => {
                  const isBusy = busyUid === member.uid || batchBusy;
                  const isSelected = selectedUids.has(member.uid);
                  return (
                    <tr
                      key={member.uid}
                      className={`transition-colors ${
                        isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          aria-label={`Select member ${member.customUserId}`}
                          checked={isSelected}
                          disabled={batchBusy}
                          onChange={() => toggleSelectRow(member.uid)}
                          className="h-4 w-4 rounded border-slate-300 text-[#2874F0] focus:ring-2 focus:ring-[#2874F0] cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-[#2874F0] whitespace-nowrap">
                        {member.customUserId}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-800 whitespace-nowrap">
                        {member.username}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">
                          {member.fullName}
                        </div>
                        <div className="text-xs text-slate-500">
                          {member.email}
                          {member.phone ? ` · ${member.phone}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold uppercase text-slate-700 whitespace-nowrap">
                        {member.tier}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusIndicator status={member.status} />
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                        {formatTimestamp(member.createdAt)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {(member.status === 'pending' ||
                            member.status === 'rejected') && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void executeModeration(
                                  member,
                                  'approve',
                                  'Approved after ID & profile verification.'
                                )
                              }
                              className="btn-3d-emerald inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-white rounded-lg disabled:opacity-50 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Approve
                            </button>
                          )}

                          {member.status === 'pending' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                setModerationPrompt({
                                  member,
                                  action: 'reject',
                                  reason:
                                    'Registration details require correction.',
                                })
                              }
                              className="btn-3d-orange inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-white rounded-lg disabled:opacity-50 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          )}

                          {member.status !== 'banned' ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                setModerationPrompt({
                                  member,
                                  action: 'ban',
                                  reason:
                                    'User ID permanently banned for policy violation.',
                                })
                              }
                              className="btn-3d-slate inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-white rounded-lg disabled:opacity-50 cursor-pointer"
                            >
                              <ShieldBan className="w-3.5 h-3.5" />
                              Ban ID
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                setModerationPrompt({
                                  member,
                                  action: 'unban',
                                  reason:
                                    'Ban lifted by administrator review.',
                                })
                              }
                              className="btn-3d-white inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold rounded-lg disabled:opacity-50 cursor-pointer"
                            >
                              <Undo2 className="w-3.5 h-3.5" />
                              Unban
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Immutable Audit Log */}
      <div className="fk-card rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Security Audit Trail
            </h2>
            <p className="text-xs text-slate-500">
              Tamper-proof log of registration, recovery, approval, rejection,
              ban, and enrollment events.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500">
            {auditLogs.length} entries
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-[#F1F3F6] text-xs font-semibold text-slate-700">
                <th className="py-2.5 px-4">Time</th>
                <th className="py-2.5 px-4">Action</th>
                <th className="py-2.5 px-4">User ID</th>
                <th className="py-2.5 px-4">Reason</th>
                <th className="py-2.5 px-4">Actor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    No moderation actions recorded yet.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                      {formatTimestamp(log.createdAt)}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-semibold uppercase text-[#2874F0] whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {log.customUserId}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 max-w-md">
                      {log.reason}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                      {log.actorEmail}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      </>
      )}
    </section>
  );
}

function KpiCell({
  label,
  value,
  tone = 'slate',
}: {
  label: string;
  value: number;
  tone?: 'slate' | 'amber' | 'emerald' | 'rose' | 'red';
}) {
  const colorMap = {
    slate: 'text-slate-900',
    amber: 'text-amber-700',
    emerald: 'text-emerald-700',
    rose: 'text-rose-700',
    red: 'text-red-800',
  };
  return (
    <div className="p-4 sm:p-5">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`font-mono text-2xl font-bold mt-1 ${colorMap[tone]}`}>
        {value}
      </div>
    </div>
  );
}
