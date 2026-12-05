import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Edit3, Target, X } from 'lucide-react';
import { CATEGORY_PRESETS, getCategoryStyle } from '../../constants/defaults';

function formatHoursLabel(seconds) {
  const hours = (seconds || 0) / 3600;
  if (hours === 0) return '0h';
  if (hours < 0.1) return `${Math.round((seconds || 0) / 60)}m`;
  return `${Math.round(hours * 10) / 10}h`;
}

export function WeeklyCategoryGoals({
  categoryGoals = {},
  weeklyCategorySeconds = {},
  weekStartKey,
  onSaveGoals,
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftGoals, setDraftGoals] = useState({});
  const [isSaving, setIsSaving] = useState(false);

  const categories = useMemo(() => {
    const presetLabels = CATEGORY_PRESETS.map((c) => c.label);
    const extraKeys = Object.keys(categoryGoals || {}).concat(
      Object.keys(weeklyCategorySeconds || {})
    );
    return Array.from(new Set([...presetLabels, ...extraKeys]));
  }, [categoryGoals, weeklyCategorySeconds]);

  useEffect(() => {
    if (!isEditing) {
      const next = {};
      for (const cat of categories) {
        next[cat] = categoryGoals[cat] ? String(categoryGoals[cat]) : '';
      }
      setDraftGoals(next);
    }
  }, [categoryGoals, categories, isEditing]);

  const handleSave = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    const parsed = {};
    for (const cat of categories) {
      const val = Number(draftGoals[cat]);
      if (Number.isFinite(val) && val > 0 && val <= 168) {
        parsed[cat] = Math.round(val * 10) / 10;
      }
    }
    await onSaveGoals(parsed);
    setIsSaving(false);
    setIsEditing(false);
  };

  return (
    <section className="cadence-surface rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Target className="h-4.5 w-4.5 text-[#E11D48]" />
            <h3 className="font-[family-name:var(--font-display)] text-sm font-bold text-[#2A1822]">
              Weekly Category Goals
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-[#6E5361]">
            Live focus hours logged this week{weekStartKey ? ` (since ${weekStartKey})` : ''} against
            your optional weekly targets
          </p>
        </div>

        {!isEditing ? (
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-900/[0.1] bg-white px-3 py-1.5 text-xs font-semibold text-[#2A1822] transition hover:border-rose-300 hover:text-[#E11D48]"
          >
            <Edit3 className="h-3.5 w-3.5 text-[#E11D48]" />
            <span>Edit Targets</span>
          </button>
        ) : null}
      </div>

      {isEditing ? (
        <form onSubmit={handleSave} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((cat) => {
              const style = getCategoryStyle(cat);
              return (
                <label
                  key={cat}
                  className="flex items-center justify-between gap-3 rounded-xl border border-rose-900/[0.08] bg-[#FFF2F6]/65 px-3 py-2"
                >
                  <span className="flex items-center gap-2 text-xs font-semibold text-[#2A1822]">
                    <span className={`h-2.5 w-2.5 rounded-full ${style.dot}`} />
                    {cat}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="0"
                      max="168"
                      step="0.5"
                      placeholder="0"
                      aria-label={`Weekly target hours for ${cat}`}
                      value={draftGoals[cat] ?? ''}
                      onChange={(e) =>
                        setDraftGoals((prev) => ({ ...prev, [cat]: e.target.value }))
                      }
                      className="w-16 rounded-lg border border-rose-900/[0.1] bg-white px-2 py-1 text-right text-xs font-semibold text-[#2A1822] outline-none focus:border-rose-400"
                    />
                    <span className="text-[11px] text-[#6E5361]">h/wk</span>
                  </div>
                </label>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="inline-flex items-center gap-1 rounded-xl border border-rose-900/[0.1] bg-white px-3 py-1.5 text-xs font-semibold text-[#6E5361] hover:bg-[#FFF2F6]"
            >
              <X className="h-3.5 w-3.5" />
              <span>Cancel</span>
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2A1822] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#E11D48] disabled:opacity-60"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{isSaving ? 'Saving...' : 'Save Targets'}</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {categories.map((cat) => {
            const style = getCategoryStyle(cat);
            const focusedSeconds = weeklyCategorySeconds[cat] || 0;
            const focusedHours = focusedSeconds / 3600;
            const targetHours = Number(categoryGoals[cat]) || 0;
            const hasTarget = targetHours > 0;
            const rawPercent = hasTarget ? Math.round((focusedHours / targetHours) * 100) : 0;
            const clampedBar = hasTarget ? Math.min(100, rawPercent) : 0;
            const met = hasTarget && rawPercent >= 100;

            return (
              <div
                key={cat}
                className="rounded-xl border border-rose-900/[0.07] bg-[#FFF2F6]/50 px-3.5 py-3 transition-all duration-150 hover:bg-white hover:shadow-xs"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-2 font-semibold text-[#2A1822]">
                    <span className={`h-2.5 w-2.5 rounded-full ${style.dot}`} />
                    {cat}
                  </span>

                  <div className="tabular-nums">
                    <strong className="font-semibold text-[#2A1822]">
                      {formatHoursLabel(focusedSeconds)}
                    </strong>
                    {hasTarget ? (
                      <span className="text-[#6E5361]">
                        {' '}
                        / {targetHours}h{' '}
                        <span
                          className={`ml-1 font-semibold ${
                            met ? 'text-emerald-600' : 'text-[#E11D48]'
                          }`}
                        >
                          ({rawPercent}%)
                        </span>
                      </span>
                    ) : (
                      <span className="text-[11px] text-[#9D7688]"> · No target set</span>
                    )}
                  </div>
                </div>

                <div className="mt-2 h-2 overflow-hidden rounded-full bg-rose-100/75">
                  {hasTarget ? (
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{
                        width: `${Math.max(focusedSeconds > 0 ? 4 : 0, clampedBar)}%`,
                      }}
                      transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                      className={`h-full rounded-full ${
                        met
                          ? 'cadence-progress-shimmer bg-emerald-500'
                          : style.bar
                      }`}
                    />
                  ) : (
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: focusedSeconds > 0 ? '25%' : '0%' }}
                      transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                      className={`h-full rounded-full opacity-40 ${style.bar}`}
                    />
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
