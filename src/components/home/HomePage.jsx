import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  Check,
  Cloud,
  Flame,
  Headphones,
  Layers,
  ListChecks,
  LogIn,
  Moon,
  Sparkles,
  Timer,
  Wand2,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import {
  MagneticButton,
  RevealWords,
  SpotlightCard,
  TiltShowcase3D,
} from '../common/MotionPrimitives';

const PREVIEW_MODES = [
  { id: 'timeline', label: 'Timeline Plan', icon: CalendarClock },
  { id: 'focus', label: 'Focus Sanctuary', icon: Timer },
  { id: 'analytics', label: 'Daily Summary', icon: BarChart3 },
];

const WORKFLOW_STEPS = [
  {
    num: '01',
    title: 'Capture effortlessly',
    desc: 'Drop unfiltered thoughts into your Brain Dump drawer or type shorthand like "Design 2pm 45m #deep !p1".',
  },
  {
    num: '02',
    title: 'Shape your timeline',
    desc: 'Drag and resize 15-minute blocks onto your proportional hour grid or run Smart Auto-Plan around open gaps.',
  },
  {
    num: '03',
    title: 'Enter quiet focus',
    desc: 'Lock into an audio-first sanctuary with brown noise, soft rain, and a guided End-of-Day Shutdown ritual.',
  },
];

const MINI_HEATMAP = [
  0, 1, 2, 1, 3, 2, 0,
  1, 2, 3, 2, 4, 3, 1,
  0, 1, 3, 4, 2, 3, 2,
  1, 2, 2, 3, 4, 4, 3,
  2, 3, 4, 3, 2, 4, 4,
];

const HEATMAP_COLORS = [
  'bg-[#FFF2F6] border-rose-200/50',
  'bg-rose-100 border-rose-200/70',
  'bg-rose-300 border-rose-300/80',
  'bg-rose-500 border-rose-500',
  'bg-[#BE185D] border-[#BE185D]',
];

export function HomePage() {
  const [previewMode, setPreviewMode] = useState('timeline');

  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);
  const setAppScreen = useAuthStore((s) => s.setAppScreen);
  const openAuthModal = useAuthStore((s) => s.openAuthModal);
  const enterWorkspaceAsGuest = useAuthStore((s) => s.enterWorkspaceAsGuest);

  const handleOpenWorkspace = () => {
    if (isAuthenticated) {
      setAppScreen('app');
    } else {
      enterWorkspaceAsGuest();
    }
  };

  return (
    <div className="relative min-h-dvh overflow-x-clip bg-[#FFF9FB] text-[#2A1822]">
      {/* Ambient Rose-Blush Mesh Aura */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="cadence-aurora-slow absolute left-[18%] top-[12%] h-[460px] w-[520px] rounded-full blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(244, 63, 94, 0.14) 0%, rgba(251, 207, 232, 0.1) 46%, transparent 74%)',
          }}
        />
        <div
          className="cadence-aurora-slow-alt absolute left-[82%] top-[18%] h-[440px] w-[480px] rounded-full blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(251, 146, 60, 0.11) 0%, rgba(244, 114, 182, 0.11) 45%, transparent 74%)',
          }}
        />
      </div>

      {/* Floating Glass Navigation Bar */}
      <header className="sticky top-3 z-40 mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-900/[0.08] bg-[#FFF9FB]/82 px-3.5 py-2.5 shadow-[var(--cadence-shadow-sm)] backdrop-blur-xl sm:px-5">
          <a
            href="#top"
            className="flex items-center gap-2.5 text-left transition-opacity hover:opacity-85"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#F43F5E] to-[#DB2777] text-white shadow-[0_3px_10px_-2px_rgba(225,29,72,0.42)]">
              <Layers className="h-4 w-4" />
            </div>
            <div className="flex items-center gap-2">
              <span className="font-[family-name:var(--font-display)] text-base font-bold tracking-[-0.025em] text-[#2A1822]">
                Cadence
              </span>
              <span className="hidden rounded-full border border-rose-200/80 bg-[#FFF2F6] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#E11D48] sm:inline-block">
                Atelier
              </span>
            </div>
          </a>

          <nav
            aria-label="Primary landing navigation"
            className="hidden items-center gap-7 text-xs font-semibold text-[#6E5361] md:flex"
          >
            <a href="#features" className="transition hover:text-[#2A1822]">
              Features
            </a>
            <a href="#workflow" className="transition hover:text-[#2A1822]">
              Workflow
            </a>
            <a href="#analytics" className="transition hover:text-[#2A1822]">
              Analytics
            </a>
          </nav>

          <div className="flex items-center gap-2">
            {isAuthenticated && user ? (
              <button
                type="button"
                onClick={() => setAppScreen('app')}
                className="hidden items-center gap-1.5 rounded-full border border-rose-200/80 bg-[#FFF2F6] px-3 py-1.5 text-xs font-semibold text-[#2A1822] transition hover:border-rose-300 sm:inline-flex"
              >
                <Cloud className="h-3.5 w-3.5 text-[#E11D48]" />
                <span className="max-w-[110px] truncate">{user.name}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="inline-flex items-center gap-1.5 rounded-full border border-rose-900/[0.1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#2A1822] shadow-2xs transition hover:border-rose-300 hover:bg-[#FFF2F6]"
              >
                <LogIn className="h-3.5 w-3.5 text-[#E11D48]" />
                <span>Sign In</span>
              </button>
            )}

            <MagneticButton
              onClick={handleOpenWorkspace}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#2A1822] px-4 py-1.5 text-xs font-semibold text-white shadow-[0_6px_16px_-4px_rgba(42,24,34,0.32)] transition hover:bg-[#E11D48]"
            >
              <span>Open Workspace</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </MagneticButton>
          </div>
        </div>
      </header>

      {/* Main Editorial Hero */}
      <main id="top" className="relative z-10">
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 lg:pb-24 lg:pt-16">
          <div className="mx-auto max-w-3xl text-center">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="inline-flex items-center gap-2 rounded-full border border-rose-200/80 bg-[#FFF2F6]/90 px-3.5 py-1 text-xs font-semibold text-[#9D174D] shadow-2xs"
            >
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#E11D48]" />
              <span>Intentional time-blocking crafted for calm minds</span>
            </motion.div>

            <h1 className="mt-6 font-[family-name:var(--font-display)] text-4xl font-bold leading-[1.08] tracking-[-0.03em] text-[#2A1822] sm:text-5xl lg:text-[3.5rem]">
              <RevealWords
                text="Design days that flow with calm, unhurried precision."
                highlightWords={['calm,', 'unhurried']}
                delay={0.08}
              />
            </h1>

            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-[#6E5361] sm:text-base"
            >
              Structure complex goals into calm micro-steps, arrange 15-minute blocks across your
              hourly timeline, and protect deep work inside an audio-first Focus Sanctuary.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.38, ease: [0.22, 1, 0.36, 1] }}
              className="mt-8 flex flex-wrap items-center justify-center gap-3"
            >
              <MagneticButton
                onClick={handleOpenWorkspace}
                className="inline-flex items-center gap-2 rounded-full bg-[#2A1822] px-6 py-3 text-sm font-semibold text-white shadow-[0_12px_28px_-6px_rgba(225,29,72,0.34)] transition hover:bg-[#E11D48]"
              >
                <span>Open Workspace</span>
                <ArrowRight className="h-4 w-4" />
              </MagneticButton>

              {!isAuthenticated && (
                <button
                  type="button"
                  onClick={() => openAuthModal('register')}
                  className="inline-flex items-center gap-2 rounded-full border border-rose-900/[0.1] bg-white px-6 py-3 text-sm font-semibold text-[#2A1822] shadow-[var(--cadence-shadow-sm)] transition hover:border-rose-300 hover:bg-[#FFF2F6]"
                >
                  <Sparkles className="h-4 w-4 text-[#E11D48]" />
                  <span>Create Cloud Account</span>
                </button>
              )}
            </motion.div>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.52 }}
              className="mt-4 text-[11px] font-medium text-[#6E5361]"
            >
              Start immediately in Guest Mode or sign in to sync across devices · Offline-ready PWA
            </motion.p>
          </div>

          {/* 3D-Tilt Interactive Product Showcase */}
          <motion.div
            initial={{ opacity: 0, y: 26, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 200, damping: 24, delay: 0.36 }}
            className="mx-auto mt-12 max-w-5xl"
          >
            <TiltShowcase3D>
              <div className="cadence-surface-elevated overflow-hidden rounded-3xl bg-white/92 p-2.5 shadow-[0_28px_70px_-18px_rgba(190,24,93,0.16)] backdrop-blur-xl sm:p-4">
                {/* Mock Window Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-900/[0.06] bg-[#FFF2F6]/85 px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-300" />
                    <span className="h-2.5 w-2.5 rounded-full bg-pink-200" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-200" />
                    <span className="ml-2 hidden font-[family-name:var(--font-mono)] text-[11px] font-medium text-[#6E5361] sm:inline">
                      cadence.studio · Sunday Rhythm
                    </span>
                  </div>

                  {/* Interactive Preview Mode Switcher */}
                  <div
                    role="tablist"
                    aria-label="Hero showcase preview mode"
                    className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-rose-900/[0.07] bg-white/80 p-1"
                  >
                    {PREVIEW_MODES.map((mode) => {
                      const Icon = mode.icon;
                      const active = previewMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setPreviewMode(mode.id)}
                          className={`relative flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            active ? 'text-[#2A1822]' : 'text-[#6E5361] hover:text-[#2A1822]'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="heroShowcaseTab"
                              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                              className="cadence-surface absolute inset-0 rounded-lg"
                            />
                          )}
                          <Icon
                            className={`relative z-10 h-3 w-3 ${
                              active ? 'text-[#E11D48]' : 'text-[#6E5361]'
                            }`}
                          />
                          <span className="relative z-10">{mode.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Showcase Canvas */}
                <div className="mt-3 min-h-[290px] rounded-2xl border border-rose-900/[0.06] bg-[#FFF9FB]/75 p-4 sm:p-6">
                  <AnimatePresence mode="wait" initial={false}>
                    {previewMode === 'timeline' && (
                      <motion.div
                        key="preview-timeline"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.18 }}
                        className="grid grid-cols-1 gap-4 md:grid-cols-[1.35fr_0.9fr]"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#2A1822]">
                              Today&apos;s Time-Blocks
                            </span>
                            <span className="font-[family-name:var(--font-mono)] text-[11px] text-[#E11D48]">
                              3h 45m planned
                            </span>
                          </div>

                          <div className="cadence-surface flex items-center justify-between gap-3 rounded-xl border-l-4 border-l-[#E11D48] px-3.5 py-2.5">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold text-[#BE185D]">
                                  P1
                                </span>
                                <span className="truncate text-xs font-semibold text-[#2A1822]">
                                  Editorial Design System Overhaul
                                </span>
                              </div>
                              <div className="mt-1 font-[family-name:var(--font-mono)] text-[11px] text-[#6E5361] tabular-nums">
                                09:00 AM – 10:30 AM · 3/4 sub-tasks
                              </div>
                            </div>
                            <span className="shrink-0 rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-[#E11D48]">
                              In Focus
                            </span>
                          </div>

                          <div className="cadence-busy-stripe flex items-center justify-between rounded-xl border border-rose-200/70 px-3.5 py-2 text-xs text-[#6E5361]">
                            <span>Weekly Design Sync · Google Calendar</span>
                            <span className="font-[family-name:var(--font-mono)] text-[10px]">
                              10:45 – 11:15 AM
                            </span>
                          </div>

                          <div className="cadence-surface flex items-center justify-between gap-3 rounded-xl border-l-4 border-l-pink-400 px-3.5 py-2.5 opacity-90">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white">
                                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                                </span>
                                <span className="truncate text-xs font-semibold text-[#6E5361] line-through">
                                  Morning Sprint &amp; Energy Triage
                                </span>
                              </div>
                              <div className="mt-1 font-[family-name:var(--font-mono)] text-[11px] text-[#6E5361] tabular-nums">
                                08:00 AM – 08:45 AM · 100% done
                              </div>
                            </div>
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                              Completed
                            </span>
                          </div>
                        </div>

                        <div className="cadence-surface-blush flex flex-col justify-between rounded-2xl p-4">
                          <div>
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-[#9D174D]">
                                Active Sanctuary
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#E11D48]">
                                <Headphones className="h-3 w-3" /> Soft Rain
                              </span>
                            </div>
                            <div className="mt-4 flex items-center gap-4">
                              <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
                                <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64">
                                  <circle
                                    cx="32"
                                    cy="32"
                                    r="27"
                                    fill="none"
                                    stroke="rgba(225,29,72,0.14)"
                                    strokeWidth="5"
                                  />
                                  <circle
                                    cx="32"
                                    cy="32"
                                    r="27"
                                    fill="none"
                                    stroke="#E11D48"
                                    strokeWidth="5"
                                    strokeLinecap="round"
                                    strokeDasharray={170}
                                    strokeDashoffset={48}
                                  />
                                </svg>
                                <span className="font-[family-name:var(--font-mono)] text-xs font-bold text-[#2A1822]">
                                  24:18
                                </span>
                              </div>
                              <div>
                                <div className="text-xs font-semibold text-[#2A1822]">
                                  25 / 5 Rhythm
                                </div>
                                <p className="mt-0.5 text-[11px] text-[#6E5361]">
                                  Drift-free timestamp lock active
                                </p>
                              </div>
                            </div>
                          </div>

                          <div className="mt-4 flex items-center justify-between border-t border-rose-900/[0.08] pt-3 text-[11px]">
                            <span className="text-[#6E5361]">Drag blocks to snap 15m</span>
                            <button
                              type="button"
                              onClick={handleOpenWorkspace}
                              className="font-semibold text-[#E11D48] hover:underline"
                            >
                              Try live →
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}

                    {previewMode === 'focus' && (
                      <motion.div
                        key="preview-focus"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.18 }}
                        className="flex flex-col items-center justify-between gap-6 py-2 sm:flex-row"
                      >
                        <div className="flex items-center gap-5">
                          <div className="relative flex h-32 w-32 items-center justify-center rounded-full bg-white shadow-[0_12px_32px_-8px_rgba(225,29,72,0.22)]">
                            <svg className="h-32 w-32 -rotate-90" viewBox="0 0 120 120">
                              <circle
                                cx="60"
                                cy="60"
                                r="50"
                                fill="none"
                                stroke="rgba(225,29,72,0.12)"
                                strokeWidth="6"
                              />
                              <circle
                                cx="60"
                                cy="60"
                                r="50"
                                fill="none"
                                stroke="#E11D48"
                                strokeWidth="6"
                                strokeLinecap="round"
                                strokeDasharray={314}
                                strokeDashoffset={88}
                              />
                            </svg>
                            <div className="text-center">
                              <div className="font-[family-name:var(--font-mono)] text-2xl font-bold text-[#2A1822]">
                                32:40
                              </div>
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#E11D48]">
                                Deep Focus
                              </div>
                            </div>
                          </div>

                          <div className="space-y-2 text-left">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#E11D48]">
                              <span className="flex h-3 items-end gap-0.5">
                                <span className="cadence-eq-bar h-3 w-0.5 rounded-full bg-[#E11D48]" />
                                <span
                                  className="cadence-eq-bar h-3 w-0.5 rounded-full bg-[#E11D48]"
                                  style={{ animationDelay: '0.2s' }}
                                />
                                <span
                                  className="cadence-eq-bar h-3 w-0.5 rounded-full bg-[#E11D48]"
                                  style={{ animationDelay: '0.4s' }}
                                />
                              </span>
                              Brown Noise Active
                            </span>
                            <h3 className="font-[family-name:var(--font-display)] text-base font-bold text-[#2A1822]">
                              Ship Q3 Design Architecture
                            </h3>
                            <p className="max-w-xs text-xs text-[#6E5361]">
                              Check off sub-tasks inside Focus Mode or jot stray thoughts into the
                              frosted Distraction Scratchpad.
                            </p>
                          </div>
                        </div>

                        <div className="cadence-surface w-full rounded-2xl p-3.5 sm:w-64">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-[#9D174D]">
                            Distraction Scratchpad
                          </div>
                          <div className="mt-2 rounded-xl bg-[#FFF2F6] px-3 py-2 text-xs text-[#2A1822]">
                            Send invite for Friday typography critique
                          </div>
                          <div className="mt-2 flex justify-end">
                            <span className="rounded-lg bg-white px-2 py-1 text-[10px] font-semibold text-[#E11D48] shadow-2xs">
                              Queued to Inbox ✓
                            </span>
                          </div>
                        </div>
                      </motion.div>
                    )}

                    {previewMode === 'analytics' && (
                      <motion.div
                        key="preview-analytics"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.18 }}
                        className="grid grid-cols-1 gap-4 md:grid-cols-2"
                      >
                        <div className="cadence-surface rounded-2xl p-4">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-[#2A1822]">
                              90-Day Rose Consistency
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#E11D48]">
                              <Flame className="h-3 w-3" /> 14d streak
                            </span>
                          </div>
                          <div className="mt-4 grid grid-cols-7 gap-1.5">
                            {MINI_HEATMAP.map((lvl, idx) => (
                              <span
                                key={idx}
                                className={`h-4 rounded-[4px] border ${HEATMAP_COLORS[lvl]}`}
                              />
                            ))}
                          </div>
                        </div>

                        <div className="cadence-surface-blush flex flex-col justify-between rounded-2xl p-4">
                          <div>
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#9D174D]">
                              <Moon className="h-3.5 w-3.5" /> Win of the Day Reflection
                            </span>
                            <p className="mt-2 text-xs leading-relaxed text-[#2A1822]">
                              &ldquo;Completed all three morning focus blocks ahead of schedule and
                              rolled unfinished admin tasks cleanly to tomorrow.&rdquo;
                            </p>
                          </div>
                          <div className="mt-4 flex items-center justify-between text-[11px] font-semibold text-[#E11D48]">
                            <span>92% planned-to-actual accuracy</span>
                            <span>JSON / CSV / .ics Ready</span>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </TiltShowcase3D>
          </motion.div>
        </section>

        {/* 3-Step Workflow Strip */}
        <section id="workflow" className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {WORKFLOW_STEPS.map((step, idx) => (
              <motion.div
                key={step.num}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{
                  type: 'spring',
                  stiffness: 260,
                  damping: 26,
                  delay: idx * 0.08,
                }}
                className="cadence-surface rounded-2xl p-5"
              >
                <span className="font-[family-name:var(--font-mono)] text-xs font-bold text-[#E11D48]">
                  {step.num}
                </span>
                <h2 className="mt-2 font-[family-name:var(--font-display)] text-base font-bold text-[#2A1822]">
                  {step.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#6E5361]">{step.desc}</p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Animated Bento Feature Grid */}
        <section id="features" className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-widest text-[#E11D48]">
                Crafted Capabilities
              </span>
              <h2 className="mt-1 font-[family-name:var(--font-display)] text-2xl font-bold text-[#2A1822] sm:text-3xl">
                Every detail tuned for quiet momentum
              </h2>
            </div>
            <p className="max-w-md text-xs leading-relaxed text-[#6E5361]">
              Move effortlessly from capture to deep execution without cluttering tabs or noisy
              dashboards.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Tile 1 */}
            <SpotlightCard
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ type: 'spring', stiffness: 260, damping: 26 }}
              className="rounded-3xl p-6 lg:col-span-7"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF2F6] px-3 py-1 text-[11px] font-semibold text-[#9D174D]">
                  <Wand2 className="h-3.5 w-3.5 text-[#E11D48]" />
                  Proportional Timeline &amp; Auto-Plan
                </span>
                <span className="font-[family-name:var(--font-mono)] text-[11px] text-[#6E5361]">
                  15m Snap
                </span>
              </div>
              <h3 className="mt-4 font-[family-name:var(--font-display)] text-lg font-bold text-[#2A1822]">
                Drag blocks cleanly across Day &amp; Week horizons
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#6E5361]">
                Reschedule on a true hourly canvas, resize durations on the fly, overlay read-only
                Google Calendar free/busy events, or auto-fill open slots by priority and energy.
              </p>

              <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <div className="rounded-xl border border-rose-200/70 bg-[#FFF2F6] p-2.5 text-[11px]">
                  <div className="font-semibold text-[#2A1822]">Deep Work</div>
                  <div className="font-[family-name:var(--font-mono)] text-[#E11D48]">
                    09:00 · 90m
                  </div>
                </div>
                <div className="rounded-xl border border-rose-200/70 bg-white p-2.5 text-[11px]">
                  <div className="font-semibold text-[#2A1822]">Auto-Planned</div>
                  <div className="font-[family-name:var(--font-mono)] text-[#6E5361]">
                    11:30 · 45m
                  </div>
                </div>
                <div className="cadence-busy-stripe col-span-2 rounded-xl border border-rose-200/60 p-2.5 text-[11px] text-[#6E5361] sm:col-span-1">
                  <div className="font-semibold">Google Busy</div>
                  <div className="font-[family-name:var(--font-mono)]">13:00 · 30m</div>
                </div>
              </div>
            </SpotlightCard>

            {/* Tile 2 */}
            <SpotlightCard
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ type: 'spring', stiffness: 260, damping: 26, delay: 0.06 }}
              className="rounded-3xl p-6 lg:col-span-5"
            >
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF2F6] px-3 py-1 text-[11px] font-semibold text-[#9D174D]">
                <Timer className="h-3.5 w-3.5 text-[#E11D48]" />
                Focus Mode Sanctuary
              </span>
              <h3 className="mt-4 font-[family-name:var(--font-display)] text-lg font-bold text-[#2A1822]">
                Drift-free countdown + ambient audio
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#6E5361]">
                Switch seamlessly between Continuous, 25/5 Pomodoro, or 45/5 cycles with built-in
                Brown Noise, White Noise, and Soft Rain synthesis.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <span className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-[11px] font-semibold text-[#E11D48]">
                  25 / 5 Cycle
                </span>
                <span className="rounded-full border border-rose-200/70 bg-white px-3 py-1 text-[11px] font-medium text-[#6E5361]">
                  Soft Rain
                </span>
                <span className="rounded-full border border-rose-200/70 bg-white px-3 py-1 text-[11px] font-medium text-[#6E5361]">
                  Scratchpad
                </span>
              </div>
            </SpotlightCard>

            {/* Tile 3 */}
            <SpotlightCard
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ type: 'spring', stiffness: 260, damping: 26, delay: 0.1 }}
              className="rounded-3xl p-6 lg:col-span-5"
            >
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF2F6] px-3 py-1 text-[11px] font-semibold text-[#9D174D]">
                <ListChecks className="h-3.5 w-3.5 text-[#E11D48]" />
                Quick-Add &amp; Breakdown
              </span>
              <h3 className="mt-4 font-[family-name:var(--font-display)] text-lg font-bold text-[#2A1822]">
                Smart shorthand meets tactile sub-tasks
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#6E5361]">
                Type natural phrasing in the command bar and watch time, duration, category,
                priority, and energy tags spring cleanly into place.
              </p>
              <div className="mt-5 rounded-xl border border-rose-200/70 bg-[#FFF9FB] p-3">
                <div className="font-[family-name:var(--font-mono)] text-[11px] text-[#2A1822]">
                  Design critique 2pm 45m #deep !p1
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-[#BE185D]">
                    2:00 PM · 45m
                  </span>
                  <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-[#E11D48]">
                    Deep Work
                  </span>
                  <span className="rounded-full bg-pink-100 px-2 py-0.5 text-[10px] font-bold text-[#9D174D]">
                    P1
                  </span>
                </div>
              </div>
            </SpotlightCard>

            {/* Tile 4: Analytics */}
            <SpotlightCard
              id="analytics"
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ type: 'spring', stiffness: 260, damping: 26, delay: 0.14 }}
              className="rounded-3xl p-6 lg:col-span-7"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF2F6] px-3 py-1 text-[11px] font-semibold text-[#9D174D]">
                  <BarChart3 className="h-3.5 w-3.5 text-[#E11D48]" />
                  90-Day Heatmap &amp; Shutdown Ritual
                </span>
                <span className="font-[family-name:var(--font-mono)] text-[11px] text-[#E11D48]">
                  .ics · JSON · CSV
                </span>
              </div>
              <h3 className="mt-4 font-[family-name:var(--font-display)] text-lg font-bold text-[#2A1822]">
                Understand your real rhythm over weeks
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#6E5361]">
                Compare planned budgets against actual logged focus time, track category hour
                goals, capture your daily win in a 3-step Shutdown Ritual, and export full backups.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-2">
                {HEATMAP_COLORS.map((cls, i) => (
                  <span key={i} className={`h-4 w-4 rounded-[4px] border ${cls}`} />
                ))}
                <span className="ml-2 text-xs font-medium text-[#6E5361]">
                  Live streaks, estimation variance &amp; daily reflections
                </span>
              </div>
            </SpotlightCard>
          </div>
        </section>

        {/* Bottom Editorial CTA */}
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-4 sm:px-6">
          <div className="cadence-surface-blush flex flex-col items-start justify-between gap-6 rounded-3xl p-7 sm:flex-row sm:items-center sm:p-10">
            <div>
              <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold text-[#2A1822] sm:text-3xl">
                Ready for calmer, structured days?
              </h2>
              <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-[#6E5361] sm:text-sm">
                Jump straight into your Guest Workspace now or create a cloud account to keep your
                timeline synced everywhere.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <MagneticButton
                onClick={handleOpenWorkspace}
                className="inline-flex items-center gap-2 rounded-full bg-[#2A1822] px-6 py-3 text-xs font-semibold text-white shadow-[0_10px_24px_-6px_rgba(225,29,72,0.34)] transition hover:bg-[#E11D48]"
              >
                <span>Open Workspace</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </MagneticButton>
              {!isAuthenticated && (
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="rounded-full border border-rose-900/[0.1] bg-white px-5 py-3 text-xs font-semibold text-[#2A1822] transition hover:border-rose-300"
                >
                  Sign In
                </button>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-rose-900/[0.08] px-4 pb-12 pt-6 text-xs text-[#6E5361] sm:px-6">
        <div className="flex items-center gap-2 font-medium text-[#2A1822]">
          <Layers className="h-4 w-4 text-[#E11D48]" />
          <span>Cadence</span>
        </div>
        <span>Intentional Time-Blocking, Focus Sanctuary &amp; Analytics</span>
      </footer>
    </div>
  );
}
