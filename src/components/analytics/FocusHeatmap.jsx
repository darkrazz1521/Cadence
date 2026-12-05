import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { CalendarDays, Flame, Trophy } from 'lucide-react';
import { formatDuration } from '../../utils/timeUtils';

const LEVEL_CLASSES = [
  'bg-slate-100/90 border-slate-200/60',
  'bg-indigo-100 border-indigo-200/70',
  'bg-indigo-300 border-indigo-300/80',
  'bg-indigo-500 border-indigo-500 shadow-[0_1px_4px_rgba(99,102,241,0.28)]',
  'bg-indigo-700 border-indigo-700 shadow-[0_1px_6px_rgba(67,56,202,0.35)]',
];

function getWeekdayIndexMonFirst(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 Sun .. 6 Sat
  return utcDay === 0 ? 6 : utcDay - 1; // 0 Mon .. 6 Sun
}

function formatReadableDateKey(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function formatFocusedDisplay(bucket) {
  if (!bucket || bucket.focusedSeconds <= 0) return '0m';
  if (bucket.focusedSeconds < 60) return `${bucket.focusedSeconds}s`;
  return formatDuration(bucket.focusedMinutes);
}

export function FocusHeatmap({ heatmap = [], streaks = {} }) {
  const [hoveredBucket, setHoveredBucket] = useState(null);

  const weekColumns = useMemo(() => {
    if (!heatmap.length) return [];
    const leadingBlanks = getWeekdayIndexMonFirst(heatmap[0].dateKey);
    const padded = [...Array(leadingBlanks).fill(null), ...heatmap];
    const cols = [];
    for (let i = 0; i < padded.length; i += 7) {
      const slice = padded.slice(i, i + 7);
      while (slice.length < 7) slice.push(null);
      cols.push(slice);
    }
    return cols;
  }, [heatmap]);

  const activeBucket = hoveredBucket || heatmap[heatmap.length - 1] || null;

  return (
    <section className="cadence-surface rounded-2xl p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="font-[family-name:var(--font-display)] text-sm font-bold text-slate-900">
            90-Day Focus Consistency
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Daily focused execution across your last 90 days
          </p>
        </div>

        {/* Streak & Total Counters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-1.5 text-xs font-semibold text-amber-800">
            <Flame className="h-3.5 w-3.5 text-amber-500" />
            <span className="tabular-nums">{streaks.currentStreak || 0}d</span>
            <span className="font-normal text-amber-700">current streak</span>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200/80 bg-indigo-50/60 px-3 py-1.5 text-xs font-semibold text-indigo-800">
            <Trophy className="h-3.5 w-3.5 text-indigo-500" />
            <span className="tabular-nums">{streaks.longestStreak || 0}d</span>
            <span className="font-normal text-indigo-700">best streak</span>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
            <CalendarDays className="h-3.5 w-3.5 text-slate-500" />
            <span className="tabular-nums">{streaks.activeDays || 0}</span>
            <span className="font-normal text-slate-500">active days</span>
          </div>
        </div>
      </div>

      {/* Heatmap Matrix */}
      <div className="mt-5 overflow-x-auto pb-1">
        <div className="inline-flex items-start gap-2">
          <div className="grid grid-rows-7 gap-1.5 pt-0.5 pr-1 text-[10px] font-medium text-slate-400">
            <span className="h-3.5 leading-[14px]">Mon</span>
            <span className="h-3.5" />
            <span className="h-3.5 leading-[14px]">Wed</span>
            <span className="h-3.5" />
            <span className="h-3.5 leading-[14px]">Fri</span>
            <span className="h-3.5" />
            <span className="h-3.5 leading-[14px]">Sun</span>
          </div>

          <div className="flex gap-1.5" role="grid" aria-label="90-day focus heatmap">
            {weekColumns.map((col, colIdx) => (
              <div key={`wk_${colIdx}`} className="grid grid-rows-7 gap-1.5">
                {col.map((cell, rowIdx) =>
                  cell ? (
                    <button
                      key={cell.dateKey}
                      type="button"
                      onMouseEnter={() => setHoveredBucket(cell)}
                      onFocus={() => setHoveredBucket(cell)}
                      onMouseLeave={() => setHoveredBucket(null)}
                      aria-label={`${cell.dateKey}: ${formatFocusedDisplay(cell)} focused`}
                      title={`${formatReadableDateKey(cell.dateKey)} — ${formatFocusedDisplay(
                        cell
                      )} focused (${cell.completedTasks}/${cell.totalTasks} done)`}
                      className={`h-3.5 w-3.5 rounded-[4px] border transition-all duration-150 hover:z-10 hover:scale-125 hover:shadow-xs focus:z-10 focus:scale-125 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-offset-1 ${
                        activeBucket?.dateKey === cell.dateKey
                          ? 'ring-1 ring-indigo-400/70 ring-offset-1'
                          : ''
                      } ${LEVEL_CLASSES[cell.level] || LEVEL_CLASSES[0]}`}
                    />
                  ) : (
                    <span key={`pad_${colIdx}_${rowIdx}`} className="h-3.5 w-3.5" />
                  )
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive Day Tooltip Strip + Scale Legend */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs">
        <motion.div
          key={activeBucket?.dateKey || 'empty'}
          initial={{ opacity: 0.65, y: 2 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.14 }}
          className="text-slate-600"
        >
          {activeBucket ? (
            <span>
              <strong className="font-semibold text-slate-900">
                {formatReadableDateKey(activeBucket.dateKey)}
              </strong>{' '}
              · <span className="font-semibold text-indigo-600 tabular-nums">{formatFocusedDisplay(activeBucket)}</span>{' '}
              focused · <span className="tabular-nums">{formatDuration(activeBucket.plannedMinutes)}</span> planned ·{' '}
              <span className="tabular-nums">
                {activeBucket.completedTasks}/{activeBucket.totalTasks}
              </span>{' '}
              completed
            </span>
          ) : (
            <span>Hover or focus any square to inspect daily activity.</span>
          )}
        </motion.div>

        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
          <span>Less</span>
          {LEVEL_CLASSES.map((cls, i) => (
            <span
              key={`legend_${i}`}
              className={`inline-block h-3 w-3 rounded-[3px] border ${cls}`}
            />
          ))}
          <span>More</span>
        </div>
      </div>
    </section>
  );
}
