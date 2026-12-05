import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { CalendarDays, Flame, Trophy } from 'lucide-react';
import { formatDuration } from '../../utils/timeUtils';

const LEVEL_CLASSES = [
  'bg-[#FFF2F6] border-rose-200/60',
  'bg-rose-100 border-rose-200/80',
  'bg-rose-300 border-rose-300/85',
  'bg-rose-500 border-rose-500 shadow-[0_1px_4px_rgba(225,29,72,0.28)]',
  'bg-[#BE185D] border-[#BE185D] shadow-[0_1px_6px_rgba(190,24,93,0.35)]',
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
          <h3 className="font-[family-name:var(--font-display)] text-sm font-bold text-[#2A1822]">
            90-Day Focus Consistency
          </h3>
          <p className="mt-0.5 text-xs text-[#6E5361]">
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

          <div className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200/80 bg-[#FFF2F6] px-3 py-1.5 text-xs font-semibold text-[#9D174D]">
            <Trophy className="h-3.5 w-3.5 text-[#E11D48]" />
            <span className="tabular-nums">{streaks.longestStreak || 0}d</span>
            <span className="font-normal text-[#BE185D]">best streak</span>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-xl border border-rose-900/[0.08] bg-white px-3 py-1.5 text-xs font-semibold text-[#2A1822]">
            <CalendarDays className="h-3.5 w-3.5 text-[#9D7688]" />
            <span className="tabular-nums">{streaks.activeDays || 0}</span>
            <span className="font-normal text-[#6E5361]">active days</span>
          </div>
        </div>
      </div>

      {/* Heatmap Matrix */}
      <div className="mt-5 overflow-x-auto pb-1">
        <div className="inline-flex items-start gap-2">
          <div className="grid grid-rows-7 gap-1.5 pt-0.5 pr-1 text-[10px] font-medium text-[#9D7688]">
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
                      className={`h-3.5 w-3.5 rounded-[4px] border transition-all duration-150 hover:z-10 hover:scale-125 hover:shadow-xs focus:z-10 focus:scale-125 focus:outline-none focus:ring-2 focus:ring-rose-400 focus:ring-offset-1 ${
                        activeBucket?.dateKey === cell.dateKey
                          ? 'ring-1 ring-rose-400/75 ring-offset-1'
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
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-rose-100/80 pt-3 text-xs">
        <motion.div
          key={activeBucket?.dateKey || 'empty'}
          initial={{ opacity: 0.65, y: 2 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.14 }}
          className="text-[#6E5361]"
        >
          {activeBucket ? (
            <span>
              <strong className="font-semibold text-[#2A1822]">
                {formatReadableDateKey(activeBucket.dateKey)}
              </strong>{' '}
              · <span className="font-semibold text-[#E11D48] tabular-nums">{formatFocusedDisplay(activeBucket)}</span>{' '}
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

        <div className="flex items-center gap-1.5 text-[11px] text-[#9D7688]">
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
