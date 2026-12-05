import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Cloud,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
  X,
} from 'lucide-react';
import { storageService } from '../../services/storageService';
import { useAuthStore } from '../../store/useAuthStore';
import { useTaskStore } from '../../store/useTaskStore';

export function AuthModal() {
  const authModalOpen = useAuthStore((s) => s.authModalOpen);
  const authModalMode = useAuthStore((s) => s.authModalMode);
  const isSubmitting = useAuthStore((s) => s.isSubmitting);
  const authError = useAuthStore((s) => s.authError);
  const closeAuthModal = useAuthStore((s) => s.closeAuthModal);
  const setAuthModalMode = useAuthStore((s) => s.setAuthModalMode);
  const login = useAuthStore((s) => s.login);
  const register = useAuthStore((s) => s.register);
  const loadTasksForDate = useTaskStore((s) => s.loadTasksForDate);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [importGuestTasks, setImportGuestTasks] = useState(
    () => authModalMode === 'register'
  );

  if (!authModalOpen) return null;

  const isRegister = authModalMode === 'register';
  const localTaskCount = storageService.peekExistingLocalTasks().length;

  const handleModeSwitch = (nextMode) => {
    setAuthModalMode(nextMode);
    setImportGuestTasks(nextMode === 'register');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isRegister) {
      const res = await register({ name, email, password, importGuestTasks });
      if (res.ok) {
        await loadTasksForDate();
      }
    } else {
      const res = await login({ email, password, importGuestTasks });
      if (res.ok) {
        await loadTasksForDate();
      }
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/20 p-4 backdrop-blur-sm"
      onClick={closeAuthModal}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 6 }}
        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
        className="cadence-surface-elevated w-full max-w-md rounded-2xl p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-slate-900">
                {isRegister ? 'Create Cloud Account' : 'Sign In to Cadence'}
              </h2>
              <p className="text-xs text-slate-500">
                Sync time-blocks, sub-tasks, and focus analytics across devices.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close authentication modal"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="mt-5 grid grid-cols-2 rounded-xl border border-slate-200/80 bg-slate-50 p-1">
          <button
            type="button"
            onClick={() => handleModeSwitch('login')}
            className={`rounded-lg py-1.5 text-xs font-semibold transition ${
              !isRegister
                ? 'bg-white text-indigo-700 shadow-2xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => handleModeSwitch('register')}
            className={`rounded-lg py-1.5 text-xs font-semibold transition ${
              isRegister
                ? 'bg-white text-indigo-700 shadow-2xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Create Account
          </button>
        </div>

        {authError && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{authError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {isRegister && (
            <div>
              <label className="block text-xs font-semibold text-slate-700">Full Name</label>
              <div className="relative mt-1">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">Email Address</label>
            <div className="relative mt-1">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Password</label>
            <div className="relative mt-1">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isRegister ? 'Minimum 6 characters' : 'Enter your password'}
                className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {localTaskCount > 0 && (
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={importGuestTasks}
                onChange={(e) => setImportGuestTasks(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>
                Import my <strong>{localTaskCount}</strong> local browser task
                {localTaskCount === 1 ? '' : 's'} into cloud sync
              </span>
            </label>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{isRegister ? 'Creating Account...' : 'Signing In...'}</span>
              </>
            ) : (
              <span>{isRegister ? 'Create Account & Sync' : 'Sign In'}</span>
            )}
          </button>
        </form>

        <div className="mt-4 border-t border-slate-100 pt-3 text-center">
          <button
            type="button"
            onClick={closeAuthModal}
            className="text-xs font-medium text-slate-500 transition hover:text-slate-800"
          >
            Continue in Guest Mode (localStorage only)
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
