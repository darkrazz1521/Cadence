import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  HardDrive,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useTaskStore } from '../../store/useTaskStore';

const AUTH_TABS = [
  { id: 'profile', label: 'Profile & Security', icon: ShieldCheck },
  { id: 'data', label: 'Data & Restore', icon: Download },
  { id: 'danger', label: 'Danger Zone', icon: AlertTriangle },
];

export function AccountSettingsModal() {
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isSubmitting = useAuthStore((s) => s.isSubmitting);
  const accountSettingsOpen = useAuthStore((s) => s.accountSettingsOpen);
  const accountSettingsTab = useAuthStore((s) => s.accountSettingsTab);
  const setAccountSettingsTab = useAuthStore((s) => s.setAccountSettingsTab);
  const closeAccountSettings = useAuthStore((s) => s.closeAccountSettings);
  const changePassword = useAuthStore((s) => s.changePassword);
  const deleteAccount = useAuthStore((s) => s.deleteAccount);
  const openAuthModal = useAuthStore((s) => s.openAuthModal);

  const exportAllBackup = useTaskStore((s) => s.exportAllBackup);
  const restoreJsonBackup = useTaskStore((s) => s.restoreJsonBackup);
  const resetToGuestTasks = useTaskStore((s) => s.resetToGuestTasks);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [pwStatus, setPwStatus] = useState(null); // { type: 'success' | 'error', text }

  const [isExporting, setIsExporting] = useState('');
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreStatus, setRestoreStatus] = useState(null); // { type, text, summary }
  const fileInputRef = useRef(null);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeletePw, setShowDeletePw] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  if (!accountSettingsOpen) return null;

  const activeTab = isAuthenticated ? accountSettingsTab : 'data';

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPwStatus(null);

    if (newPassword.length < 8 || newPassword.length > 128) {
      setPwStatus({
        type: 'error',
        text: 'New password must be between 8 and 128 characters long.',
      });
      return;
    }

    const res = await changePassword({ currentPassword, newPassword });
    if (res.ok) {
      setCurrentPassword('');
      setNewPassword('');
      setPwStatus({
        type: 'success',
        text: 'Password updated cleanly. Older sessions have been signed out and your current session stays active.',
      });
    } else {
      setPwStatus({
        type: 'error',
        text: res.error || 'Could not update password.',
      });
    }
  };

  const handleExport = async (format) => {
    setIsExporting(format);
    setRestoreStatus(null);
    try {
      const result = await exportAllBackup(format);
      setRestoreStatus({
        type: 'success',
        text: `Downloaded ${result.filename} (${result.count} item${result.count === 1 ? '' : 's'}).`,
      });
    } catch (err) {
      setRestoreStatus({
        type: 'error',
        text: err.message || 'Export failed.',
      });
    } finally {
      setIsExporting('');
    }
  };

  const handleRestoreFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setRestoreStatus(null);
    if (file.size > 2 * 1024 * 1024) {
      setRestoreStatus({
        type: 'error',
        text: 'Backup file exceeds the 2 MB maximum size limit.',
      });
      return;
    }

    setIsRestoring(true);
    try {
      const rawText = await file.text();
      const result = await restoreJsonBackup(rawText);
      if (result.ok) {
        const s = result.summary;
        const parts = [];
        parts.push(`${s.tasksImported} task${s.tasksImported === 1 ? '' : 's'}`);
        if (s.templatesImported > 0) {
          parts.push(`${s.templatesImported} routine${s.templatesImported === 1 ? '' : 's'}`);
        }
        if (s.goalsImported > 0) {
          parts.push(`${s.goalsImported} goal${s.goalsImported === 1 ? '' : 's'}`);
        }
        if (s.reflectionsImported > 0) {
          parts.push(
            `${s.reflectionsImported} reflection${s.reflectionsImported === 1 ? '' : 's'}`
          );
        }
        setRestoreStatus({
          type: 'success',
          text: `Restored ${parts.join(', ')}.${
            s.skippedDuplicates > 0 ? ` Skipped ${s.skippedDuplicates} duplicate(s).` : ''
          }${s.skippedInvalid > 0 ? ` Ignored ${s.skippedInvalid} invalid entry.` : ''}`,
        });
      } else {
        setRestoreStatus({
          type: 'error',
          text: result.error || 'Could not restore backup file.',
        });
      }
    } catch (err) {
      setRestoreStatus({
        type: 'error',
        text: err.message || 'Failed to read backup file.',
      });
    } finally {
      setIsRestoring(false);
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    setDeleteError('');
    if (!deletePassword) {
      setDeleteError('Enter your account password to confirm deletion.');
      return;
    }

    const res = await deleteAccount({ password: deletePassword });
    if (res.ok) {
      resetToGuestTasks();
    } else {
      setDeleteError(res.error || 'Could not delete account.');
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-settings-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2A1822]/45 p-4 backdrop-blur-sm"
      onClick={closeAccountSettings}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 8 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        className="cadence-surface flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-[#FFFDFD]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-rose-900/[0.08] bg-gradient-to-r from-[#FFF2F6] to-[#FFFDFD] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#F43F5E] to-[#DB2777] text-white shadow-[0_3px_10px_-2px_rgba(225,29,72,0.38)]">
              {isAuthenticated ? (
                <Cloud className="h-5 w-5" />
              ) : (
                <HardDrive className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2
                id="account-settings-title"
                className="font-[family-name:var(--font-display)] text-base font-bold text-[#2A1822]"
              >
                {isAuthenticated ? 'Account & Data Settings' : 'Local Data & Backup'}
              </h2>
              <p className="text-xs text-[#6E5361]">
                {isAuthenticated && user
                  ? `${user.name} · ${user.email}`
                  : 'Guest Workspace · Export or restore JSON backups anytime'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeAccountSettings}
            aria-label="Close account settings"
            className="rounded-xl p-1.5 text-[#9D7688] transition hover:bg-rose-50 hover:text-[#2A1822]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs (Authenticated) */}
        {isAuthenticated && (
          <div className="border-b border-rose-900/[0.07] bg-[#FFF9FB] px-6 py-2.5">
            <div
              role="tablist"
              aria-label="Account setting sections"
              className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-rose-900/[0.08] bg-[#FFF2F6] p-1"
            >
              {AUTH_TABS.map((tab) => {
                const Icon = tab.icon;
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setAccountSettingsTab(tab.id)}
                    className={`relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      selected
                        ? tab.id === 'danger'
                          ? 'text-rose-700'
                          : 'text-[#2A1822]'
                        : 'text-[#6E5361] hover:text-[#2A1822]'
                    }`}
                  >
                    {selected && (
                      <motion.span
                        layoutId="accountSettingsTabPill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="cadence-surface absolute inset-0 rounded-lg"
                      />
                    )}
                    <Icon
                      className={`relative z-10 h-3.5 w-3.5 ${
                        selected
                          ? tab.id === 'danger'
                            ? 'text-rose-600'
                            : 'text-[#E11D48]'
                          : 'text-[#9D7688]'
                      }`}
                    />
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {activeTab === 'profile' && isAuthenticated && user && (
            <div className="space-y-5">
              {/* Profile Card */}
              <div className="rounded-2xl border border-rose-900/[0.08] bg-[#FFF9FB] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-100 text-[#BE185D]">
                      <User className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-[#2A1822]">{user.name}</div>
                      <div className="font-[family-name:var(--font-mono)] text-xs text-[#6E5361]">
                        {user.email}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                    <Cloud className="h-3 w-3" />
                    Cloud Sync Active
                  </span>
                </div>
              </div>

              {/* Change Password Form */}
              <form
                onSubmit={handlePasswordSubmit}
                className="rounded-2xl border border-rose-900/[0.08] bg-white p-5 shadow-2xs"
              >
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-[#E11D48]" />
                  <h3 className="text-sm font-bold text-[#2A1822]">Change Password</h3>
                </div>
                <p className="mt-1 text-xs text-[#6E5361]">
                  Updating your password automatically revokes previous active sessions and rotates your token.
                </p>

                {pwStatus && (
                  <div
                    className={`mt-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                      pwStatus.type === 'success'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-rose-300 bg-rose-50 text-rose-800'
                    }`}
                  >
                    {pwStatus.type === 'success' ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#E11D48]" />
                    )}
                    <span>{pwStatus.text}</span>
                  </div>
                )}

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="acct-current-password"
                      className="block text-xs font-semibold text-[#2A1822]"
                    >
                      Current Password
                    </label>
                    <div className="relative mt-1.5">
                      <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9D7688]" />
                      <input
                        id="acct-current-password"
                        type={showCurrentPw ? 'text' : 'password'}
                        required
                        maxLength={128}
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Enter current password"
                        className="w-full rounded-xl border border-rose-900/[0.12] bg-white py-2 pl-9 pr-9 text-xs text-[#2A1822] focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPw((v) => !v)}
                        aria-label={showCurrentPw ? 'Hide current password' : 'Show current password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#9D7688] hover:text-[#2A1822]"
                      >
                        {showCurrentPw ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="acct-new-password"
                      className="block text-xs font-semibold text-[#2A1822]"
                    >
                      New Password
                    </label>
                    <div className="relative mt-1.5">
                      <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9D7688]" />
                      <input
                        id="acct-new-password"
                        type={showNewPw ? 'text' : 'password'}
                        required
                        minLength={8}
                        maxLength={128}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
                        className="w-full rounded-xl border border-rose-900/[0.12] bg-white py-2 pl-9 pr-9 text-xs text-[#2A1822] focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPw((v) => !v)}
                        aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#9D7688] hover:text-[#2A1822]"
                      >
                        {showNewPw ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex justify-end">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#2A1822] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#E11D48] disabled:opacity-60"
                  >
                    {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Update Password</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'data' && (
            <div className="space-y-5">
              {restoreStatus && (
                <div
                  className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                    restoreStatus.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-300 bg-rose-50 text-rose-800'
                  }`}
                >
                  {restoreStatus.type === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#E11D48]" />
                  )}
                  <span>{restoreStatus.text}</span>
                </div>
              )}

              {/* Export Section */}
              <div className="rounded-2xl border border-rose-900/[0.08] bg-white p-5 shadow-2xs">
                <h3 className="text-sm font-bold text-[#2A1822]">Export Workspace Backups</h3>
                <p className="mt-1 text-xs text-[#6E5361]">
                  Download a complete JSON snapshot (tasks, inbox, templates, category goals, reflections) or a formula-safe CSV spreadsheet.
                </p>

                <div className="mt-4 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleExport('json')}
                    disabled={Boolean(isExporting)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#2A1822] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#E11D48] disabled:opacity-60"
                  >
                    {isExporting === 'json' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    <span>Export Full Backup (.json)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleExport('csv')}
                    disabled={Boolean(isExporting)}
                    className="inline-flex items-center gap-2 rounded-xl border border-rose-900/[0.12] bg-[#FFF9FB] px-4 py-2 text-xs font-semibold text-[#2A1822] transition hover:border-rose-300 hover:bg-[#FFF2F6] disabled:opacity-60"
                  >
                    {isExporting === 'csv' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileSpreadsheet className="h-3.5 w-3.5 text-[#E11D48]" />
                    )}
                    <span>Export Tasks (.csv)</span>
                  </button>
                </div>
              </div>

              {/* Restore Section */}
              <div className="rounded-2xl border border-rose-900/[0.08] bg-[#FFF9FB] p-5">
                <h3 className="text-sm font-bold text-[#2A1822]">Restore from JSON Backup</h3>
                <p className="mt-1 text-xs text-[#6E5361]">
                  Import a saved <code className="rounded bg-white px-1 py-0.5 text-[11px]">cadence-backup-*.json</code> file. All entries are schema-validated and deduplicated automatically so existing tasks aren&apos;t duplicated.
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleRestoreFileChange}
                  aria-label="Choose Cadence JSON backup file to restore"
                  className="hidden"
                />

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={isRestoring}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-xl border border-rose-300 bg-white px-4 py-2 text-xs font-semibold text-[#BE185D] shadow-2xs transition hover:bg-rose-50 disabled:opacity-60"
                  >
                    {isRestoring ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    <span>{isRestoring ? 'Validating & Restoring...' : 'Select Backup File (.json)'}</span>
                  </button>
                  <span className="text-[11px] text-[#6E5361]">Max 2 MB · Non-destructive merge</span>
                </div>
              </div>

              {!isAuthenticated && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200/80 bg-[#FFF2F6] p-4">
                  <div className="text-xs text-[#2A1822]">
                    <span className="font-semibold">Want cross-device Cloud Sync?</span> Sign in or create a free account to sync your schedule automatically.
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      closeAccountSettings();
                      openAuthModal('register');
                    }}
                    className="rounded-xl bg-[#2A1822] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#E11D48]"
                  >
                    Create Cloud Account
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === 'danger' && isAuthenticated && (
            <div className="rounded-2xl border border-rose-300 bg-rose-50/70 p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-rose-950">Permanently Delete Account</h3>
                  <p className="mt-1 text-xs leading-relaxed text-rose-800">
                    This action cannot be undone. Your account profile, all cloud tasks, inbox items, routine templates, weekly category goals, and daily reflections will be permanently erased. Export a JSON backup first if you want a local archive.
                  </p>
                </div>
              </div>

              <AnimatePresence initial={false}>
                {!confirmDeleteOpen ? (
                  <div className="mt-4 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-4 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-600 hover:text-white"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete My Account...</span>
                    </button>
                  </div>
                ) : (
                  <motion.form
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    onSubmit={handleDeleteAccount}
                    className="mt-4 space-y-3 rounded-xl border border-rose-200 bg-white p-4"
                  >
                    {deleteError && (
                      <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                        {deleteError}
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="acct-delete-password"
                        className="block text-xs font-semibold text-[#2A1822]"
                      >
                        Confirm with your current password
                      </label>
                      <div className="relative mt-1.5">
                        <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9D7688]" />
                        <input
                          id="acct-delete-password"
                          type={showDeletePw ? 'text' : 'password'}
                          required
                          maxLength={128}
                          value={deletePassword}
                          onChange={(e) => setDeletePassword(e.target.value)}
                          placeholder="Enter account password to confirm"
                          className="w-full rounded-xl border border-rose-900/[0.15] bg-white py-2 pl-9 pr-9 text-xs text-[#2A1822] focus:border-rose-500 focus:ring-4 focus:ring-rose-500/15 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowDeletePw((v) => !v)}
                          aria-label={showDeletePw ? 'Hide confirmation password' : 'Show confirmation password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#9D7688] hover:text-[#2A1822]"
                        >
                          {showDeletePw ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteOpen(false);
                          setDeletePassword('');
                          setDeleteError('');
                        }}
                        className="rounded-xl border border-rose-900/[0.1] bg-white px-3.5 py-2 text-xs font-semibold text-[#6E5361] transition hover:bg-rose-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
                      >
                        {isSubmitting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                        <span>Permanently Delete Account</span>
                      </button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
