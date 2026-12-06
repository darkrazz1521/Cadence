import { useEffect } from 'react';
import { useAuthStore } from '../store/useAuthStore';
import { useTaskStore } from '../store/useTaskStore';

function isEditableElement(target) {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

export function useGlobalShortcuts({
  isAppActive = true,
  editingTask,
  onCloseEditingTask,
  onFocusComposer,
  isFocusOverlayOpen,
}) {
  const isCommandPaletteOpen = useTaskStore((s) => s.isCommandPaletteOpen);
  const setCommandPaletteOpen = useTaskStore((s) => s.setCommandPaletteOpen);
  const isInboxOpen = useTaskStore((s) => s.isInboxOpen);
  const setInboxOpen = useTaskStore((s) => s.setInboxOpen);
  const isTemplatesOpen = useTaskStore((s) => s.isTemplatesOpen);
  const setTemplatesOpen = useTaskStore((s) => s.setTemplatesOpen);
  const isAutoPlanOpen = useTaskStore((s) => s.isAutoPlanOpen);
  const setAutoPlanOpen = useTaskStore((s) => s.setAutoPlanOpen);
  const isShutdownOpen = useTaskStore((s) => s.isShutdownOpen);
  const setShutdownOpen = useTaskStore((s) => s.setShutdownOpen);
  const setActiveView = useTaskStore((s) => s.setActiveView);

  const authModalOpen = useAuthStore((s) => s.authModalOpen);
  const accountSettingsOpen = useAuthStore((s) => s.accountSettingsOpen);
  const appScreen = useAuthStore((s) => s.appScreen);
  const closeAuthModal = useAuthStore((s) => s.closeAuthModal);
  const closeAccountSettings = useAuthStore((s) => s.closeAccountSettings);

  useEffect(() => {
    const handleKeyDown = (e) => {
      const lowerKey = e.key.toLowerCase();

      // Only handle global Workspace shortcuts when inside the Workspace screen
      if (!isAppActive) {
        if (e.key === 'Escape' && appScreen === 'auth') {
          e.preventDefault();
          closeAuthModal();
        }
        return;
      }

      // 1. Ctrl+K / Cmd+K toggles Command Palette globally inside Workspace
      if ((e.ctrlKey || e.metaKey) && !e.altKey && lowerKey === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(!isCommandPaletteOpen);
        return;
      }

      // 2. Escape closes topmost open modal or drawer cleanly
      if (e.key === 'Escape') {
        if (isCommandPaletteOpen) {
          e.preventDefault();
          setCommandPaletteOpen(false);
          return;
        }
        if (isAutoPlanOpen) {
          e.preventDefault();
          setAutoPlanOpen(false);
          return;
        }
        if (isShutdownOpen) {
          e.preventDefault();
          setShutdownOpen(false);
          return;
        }
        if (editingTask) {
          e.preventDefault();
          onCloseEditingTask?.();
          return;
        }
        if (isTemplatesOpen) {
          e.preventDefault();
          setTemplatesOpen(false);
          return;
        }
        if (accountSettingsOpen) {
          e.preventDefault();
          closeAccountSettings();
          return;
        }
        if (authModalOpen) {
          e.preventDefault();
          closeAuthModal();
          return;
        }
        if (isInboxOpen) {
          e.preventDefault();
          setInboxOpen(false);
        }
        return;
      }

      // Ignore single-key shortcuts while typing or while a modal/focus overlay is active
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableElement(e.target) || isEditableElement(document.activeElement)) return;
      if (
        isFocusOverlayOpen ||
        isCommandPaletteOpen ||
        isAutoPlanOpen ||
        isShutdownOpen ||
        Boolean(editingTask) ||
        isTemplatesOpen ||
        authModalOpen ||
        accountSettingsOpen
      ) {
        return;
      }

      if (lowerKey === 'n') {
        e.preventDefault();
        onFocusComposer?.();
      } else if (lowerKey === 'i') {
        e.preventDefault();
        setInboxOpen(!isInboxOpen);
      } else if (lowerKey === '1') {
        e.preventDefault();
        setActiveView('workspace');
      } else if (lowerKey === '2') {
        e.preventDefault();
        setActiveView('timeline');
      } else if (lowerKey === '3') {
        e.preventDefault();
        setActiveView('summary');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isCommandPaletteOpen,
    setCommandPaletteOpen,
    isInboxOpen,
    setInboxOpen,
    isTemplatesOpen,
    setTemplatesOpen,
    isAutoPlanOpen,
    setAutoPlanOpen,
    isShutdownOpen,
    setShutdownOpen,
    setActiveView,
    isAppActive,
    appScreen,
    authModalOpen,
    closeAuthModal,
    accountSettingsOpen,
    closeAccountSettings,
    editingTask,
    onCloseEditingTask,
    onFocusComposer,
    isFocusOverlayOpen,
  ]);
}
