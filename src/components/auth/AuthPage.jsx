import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarCheck2,
  Check,
  Cloud,
  Eye,
  EyeOff,
  Headphones,
  Layers,
  Loader2,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import { storageService } from '../../services/storageService';
import { useAuthStore } from '../../store/useAuthStore';
import { useTaskStore } from '../../store/useTaskStore';
import { MagneticButton, SpotlightCard } from '../common/MotionPrimitives';

export function AuthPage() {
  const authModalMode = useAuthStore((s) => s.authModalMode);
  const isSubmitting = useAuthStore((s) => s.isSubmitting);
  const authError = useAuthStore((s) => s.authError);
  const setAuthModalMode = useAuthStore((s) => s.setAuthModalMode);
  const setAppScreen = useAuthStore((s) => s.setAppScreen);
  const enterWorkspaceAsGuest = useAuthStore((s) => s.enterWorkspaceAsGuest);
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
    <div className="grid min-h-dvh grid-cols-1 bg-[#FFF9FB] text-[#2A1822] lg:grid-cols-[1.06fr_1fr]">
      {/* Left Editorial Blush Showcase Panel (Desktop) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-rose-900/[0.08] bg-gradient-to-br from-[#FFF2F6] via-[#FCE7F3]/80 to-[#FFF7ED] p-10 lg:flex xl:p-14">
        {/* Soft Rose Ambient Mesh */}
        <div
          aria-hidden="true"
          className="cadence-aurora-slow pointer-events-none absolute left-[24%] top-[24%] h-80 w-80 rounded-full blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(244, 63, 94, 0.2) 0%, rgba(244, 114, 182, 0.12) 55%, transparent 75%)',
          }}
        />
        <div
          aria-hidden="true"
          className="cadence-aurora-slow-alt pointer-events-none absolute left-[78%] top-[78%] h-72 w-72 rounded-full blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(251, 146, 60, 0.16) 0%, rgba(236, 72, 153, 0.14) 55%, transparent 75%)',
          }}
        />

        {/* Top Brand + Back to Home */}
        <div className="relative z-10 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setAppScreen('home')}
            className="flex items-center gap-2.5 text-left transition-opacity hover:opacity-80"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#F43F5E] to-[#DB2777] text-white shadow-[0_3px_10px_-2px_rgba(225,29,72,0.4)]">
              <Layers className="h-4.5 w-4.5" />
            </div>
            <span className="font-[family-name:var(--font-display)] text-lg font-bold tracking-[-0.025em] text-[#2A1822]">
              Cadence
            </span>
          </button>

          <button
            type="button"
            onClick={() => setAppScreen('home')}
            className="inline-flex items-center gap-1.5 rounded-full border border-rose-900/[0.1] bg-white/85 px-3.5 py-1.5 text-xs font-semibold text-[#2A1822] shadow-2xs backdrop-blur-sm transition hover:bg-white"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#E11D48]" />
            <span>Back to Home</span>
          </button>
        </div>

        {/* Middle Editorial Copy + Floating Glass Preview Cards */}
        <div className="relative z-10 my-auto py-8">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200/80 bg-white/80 px-3 py-1 text-[11px] font-semibold text-[#9D174D] shadow-2xs">
            <Cloud className="h-3.5 w-3.5 text-[#E11D48]" />
            Cloud Sync · Offline Queue · Sanctuary Timer
          </span>

          <h2 className="mt-5 max-w-md font-[family-name:var(--font-display)] text-3xl font-bold leading-tight text-[#2A1822] xl:text-4xl">
            Time feels spacious when every block has an intention.
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-[#6E5361]">
            Keep your schedule, nested sub-tasks, templates, reflections, and 90-day focus heatmap
            seamlessly synchronized across devices.
          </p>

          {/* Floating Glassmorphic Preview Cards */}
          <div className="mt-9 max-w-md space-y-3">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 240, damping: 24, delay: 0.12 }}
            >
              <SpotlightCard className="rounded-2xl bg-white/88 p-4 backdrop-blur-xl">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center">
                      <svg className="h-12 w-12 -rotate-90" viewBox="0 0 48 48">
                        <circle
                          cx="24"
                          cy="24"
                          r="20"
                          fill="none"
                          stroke="rgba(225,29,72,0.14)"
                          strokeWidth="4"
                        />
                        <circle
                          cx="24"
                          cy="24"
                          r="20"
                          fill="none"
                          stroke="#E11D48"
                          strokeWidth="4"
                          strokeLinecap="round"
                          strokeDasharray={126}
                          strokeDashoffset={34}
                        />
                      </svg>
                      <span className="font-[family-name:var(--font-mono)] text-[10px] font-bold text-[#2A1822]">
                        18:40
                      </span>
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[#2A1822]">Focus Mode · Deep Work</div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#6E5361]">
                        <Headphones className="h-3 w-3 text-[#E11D48]" />
                        <span>Soft Rain ambient active</span>
                      </div>
                    </div>
                  </div>
                  <span className="rounded-full bg-rose-50 px-2.5 py-0.5 font-[family-name:var(--font-mono)] text-[10px] font-semibold text-[#E11D48]">
                    45 / 5
                  </span>
                </div>
              </SpotlightCard>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 240, damping: 24, delay: 0.22 }}
              className="pl-8"
            >
              <SpotlightCard className="rounded-2xl bg-white/92 p-4 backdrop-blur-xl">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white shadow-[0_2px_8px_rgba(16,185,129,0.35)]">
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                    <div>
                      <div className="text-xs font-semibold text-[#2A1822]">
                        Architecture &amp; Typography Spec
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 font-[family-name:var(--font-mono)] text-[11px] text-[#6E5361]">
                        <CalendarCheck2 className="h-3 w-3 text-[#E11D48]" />
                        <span>10:00 – 11:30 AM · 4/4 complete</span>
                      </div>
                    </div>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                    Synced
                  </span>
                </div>
              </SpotlightCard>
            </motion.div>
          </div>
        </div>

        {/* Footer Note */}
        <div className="relative z-10 text-xs font-medium text-[#6E5361]">
          Calm productivity is built one intentional block at a time.
        </div>
      </aside>

      {/* Right Spacious Auth Form Panel */}
      <section className="flex flex-col justify-between px-5 py-6 sm:px-10 lg:px-14 xl:px-20">
        {/* Top Mobile Brand Bar + Desktop Back to Home */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setAppScreen('home')}
            className="flex items-center gap-2 lg:hidden"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#F43F5E] to-[#DB2777] text-white">
              <Layers className="h-4 w-4" />
            </div>
            <span className="font-[family-name:var(--font-display)] text-base font-bold text-[#2A1822]">
              Cadence
            </span>
          </button>

          <button
            type="button"
            onClick={() => setAppScreen('home')}
            className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-rose-900/[0.08] bg-white px-3 py-1.5 text-xs font-semibold text-[#6E5361] shadow-2xs transition hover:border-rose-300 hover:text-[#2A1822]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </button>
        </div>

        {/* Centered Minimal Form */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 28 }}
          className="mx-auto my-auto w-full max-w-[410px] py-8"
        >
          <div className="mb-6">
            <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.025em] text-[#2A1822] sm:text-[1.75rem]">
              {isRegister ? 'Create your Cadence account' : 'Welcome back to Cadence'}
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6E5361] sm:text-sm">
              {isRegister
                ? 'Start syncing your time-blocks, goals, and focus sessions to the cloud.'
                : 'Sign in to access your synced schedule, analytics, and reflections.'}
            </p>
          </div>

          {/* Sliding Tab Morph Switcher */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 rounded-xl border border-rose-900/[0.08] bg-[#FFF2F6] p-1"
          >
            {[
              { id: 'login', label: 'Sign In' },
              { id: 'register', label: 'Create Account' },
            ].map((tab) => {
              const active = authModalMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleModeSwitch(tab.id)}
                  className={`relative rounded-lg py-2 text-xs font-semibold transition-colors ${
                    active ? 'text-[#2A1822]' : 'text-[#6E5361] hover:text-[#2A1822]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="authPageModePill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="cadence-surface absolute inset-0 rounded-lg"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {authError && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-4 flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E11D48]" />
              <span>{authError}</span>
            </motion.div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <AnimatePresence initial={false}>
              {isRegister && (
                <motion.div
                  key="auth-name-field"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <label className="block text-xs font-semibold text-[#2A1822]">Full Name</label>
                  <div className="relative mt-1.5">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9D7688]" />
                    <input
                      type="text"
                      required={isRegister}
                      maxLength={80}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Alex Rivera"
                      className="w-full rounded-xl border border-rose-900/[0.11] bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#2A1822] shadow-2xs placeholder:text-[#9D7688] transition focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none"
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div>
              <label className="block text-xs font-semibold text-[#2A1822]">Email Address</label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9D7688]" />
                <input
                  type="email"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-rose-900/[0.11] bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#2A1822] shadow-2xs placeholder:text-[#9D7688] transition focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2A1822]">Password</label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9D7688]" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={isRegister ? 8 : undefined}
                  maxLength={128}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isRegister ? 'Minimum 8 characters' : 'Enter your password'}
                  className="w-full rounded-xl border border-rose-900/[0.11] bg-white py-2.5 pl-10 pr-10 text-sm text-[#2A1822] shadow-2xs placeholder:text-[#9D7688] transition focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#9D7688] transition hover:text-[#2A1822]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {isRegister && (
                <p className="mt-1.5 text-[11px] text-[#6E5361]">
                  Use 8–128 characters to protect your account.
                </p>
              )}
            </div>

            {localTaskCount > 0 && (
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-rose-200/80 bg-[#FFF2F6] px-3.5 py-2.5 text-xs text-[#2A1822]">
                <input
                  type="checkbox"
                  checked={importGuestTasks}
                  onChange={(e) => setImportGuestTasks(e.target.checked)}
                  className="h-4 w-4 rounded border-rose-300 text-[#E11D48] focus:ring-rose-500"
                />
                <span>
                  Import my <strong>{localTaskCount}</strong> local browser task
                  {localTaskCount === 1 ? '' : 's'} into cloud sync
                </span>
              </label>
            )}

            <MagneticButton
              type="submit"
              disabled={isSubmitting}
              className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-[#2A1822] py-3 text-sm font-semibold text-white shadow-[0_10px_24px_-6px_rgba(225,29,72,0.34)] transition hover:bg-[#E11D48] disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{isRegister ? 'Creating Account...' : 'Signing In...'}</span>
                </>
              ) : (
                <>
                  <span>{isRegister ? 'Create Account & Enter' : 'Sign In to Workspace'}</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </MagneticButton>
          </form>

          <div className="mt-6 flex items-center gap-3">
            <span className="h-px flex-1 bg-rose-900/[0.08]" />
            <span className="text-[11px] font-medium text-[#6E5361]">or</span>
            <span className="h-px flex-1 bg-rose-900/[0.08]" />
          </div>

          <button
            type="button"
            onClick={enterWorkspaceAsGuest}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-rose-900/[0.1] bg-white py-2.5 text-xs font-semibold text-[#2A1822] shadow-2xs transition hover:border-rose-300 hover:bg-[#FFF2F6]"
          >
            <span>Continue as Guest (Local Storage Only)</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#E11D48]" />
          </button>
        </motion.div>

        <div className="text-center text-[11px] text-[#6E5361]">
          Offline-capable · Export JSON, CSV, or .ics anytime
        </div>
      </section>
    </div>
  );
}
