import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { Gauge, TrendingDown, TrendingUp } from 'lucide-react';
import { getCategoryStyle } from '../../constants/defaults';
import { formatDuration } from '../../utils/timeUtils';

export function WeeklyTrendsChart({ last7Days = [], estimationAccuracy = [] }) {
  const maxMinutes = useMemo(() => {
    const peak = last7Days.reduce(
      (acc, d) => Math.max(acc, d.plannedMinutes || 0, d.actualMinutes || 0),
      0
    );
    return Math.max(peak, 60);
  }, [last7Days]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* 7-Day Planned vs Actual Bar Chart */}
      <section className="cadence-surface rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-[family-name:var(--font-display)] text-sm font-bold text-slate-900">
              Last 7 Days · Planned vs. Actual
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Daily planned budget compared with logged focus time
            </p>
          </div>

          <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-slate-200" />
              Planned
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-indigo-500" />
              Actual
            </span>
          </div>
        </div>

        <div className="mt-6 grid h-48 grid-cols-7 items-end gap-2 sm:gap-3">
          {last7Days.map((day, idx) => {
            const plannedPct = Math.round(((day.plannedMinutes || 0) / maxMinutes) * 100);
            const actualPct = Math.round(((day.actualMinutes || 0) / maxMinutes) * 100);
            const plannedHeight = `${day.plannedMinutes > 0 ? Math.max(6, plannedPct) : 2}%`;
            const actualHeight = `${day.actualMinutes > 0 ? Math.max(6, actualPct) : 2}%`;

            return (
              <div
                key={day.dateKey}
                className="group flex h-full flex-col items-center justify-end"
                title={`${day.shortDay}, ${day.shortDate} · Planned: ${formatDuration(
                  day.plannedMinutes
                )} · Actual: ${formatDuration(day.actualMinutes)}`}
              >
                <div className="mb-1.5 rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 opacity-0 transition-opacity group-hover:opacity-100 tabular-nums">
                  {day.actualMinutes > 0 ? `${day.actualMinutes}m` : '0m'}
                </div>

                <div className="flex h-36 w-full items-end justify-center gap-1 sm:gap-1.5">
                  <motion.div
                    initial={{ height: '0%' }}
                    animate={{ height: plannedHeight }}
                    transition={{
                      duration: 0.45,
                      delay: idx * 0.04,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="w-3 rounded-t-md bg-slate-200/90 transition-colors duration-200 group-hover:bg-slate-300 sm:w-4"
                  />
                  <motion.div
                    initial={{ height: '0%' }}
                    animate={{ height: actualHeight }}
                    transition={{
                      duration: 0.5,
                      delay: idx * 0.04 + 0.05,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="w-3 rounded-t-md bg-indigo-500 shadow-[0_2px_8px_rgba(99,102,241,0.22)] transition-colors duration-200 group-hover:bg-indigo-600 sm:w-4"
                  />
                </div>

                <div className="mt-2 text-center">
                  <div className="text-[11px] font-semibold text-slate-700">{day.shortDay}</div>
                  <div className="text-[10px] text-slate-400">{day.shortDate}</div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Estimation Accuracy Insights */}
      <section className="cadence-surface rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-[family-name:var(--font-display)] text-sm font-bold text-slate-900">
              Estimation Accuracy Insights
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              How actual focus duration compares against your planned time blocks
            </p>
          </div>
          <Gauge className="h-4.5 w-4.5 text-indigo-500" />
        </div>

        {estimationAccuracy.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-center text-xs text-slate-400">
            Complete or log focus time on scheduled tasks to unlock per-category estimation trends.
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {estimationAccuracy.map((item) => {
              const catStyle = getCategoryStyle(item.category);
              const isOver = item.variancePercent > 5;
              const isUnder = item.variancePercent < -5;

              return (
                <div
                  key={item.category}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/60 bg-slate-50/70 px-3.5 py-2.5 transition-all duration-150 hover:bg-white hover:shadow-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`h-2 w-2 rounded-full ${catStyle.dot}`} />
                      <span className="text-xs font-semibold text-slate-900">
                        {item.insightText}
                      </span>
                    </div>
                    <p className="mt-0.5 pl-4 text-[11px] text-slate-500 tabular-nums">
                      {formatDuration(item.totalActualMinutes)} actual vs.{' '}
                      {formatDuration(item.totalPlannedMinutes)} planned · {item.sampleCount} block
                      {item.sampleCount === 1 ? '' : 's'}
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                      isOver
                        ? 'border-amber-200 bg-amber-50 text-amber-800'
                        : isUnder
                        ? 'border-sky-200 bg-sky-50 text-sky-700'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {item.variancePercent > 0 ? (
                      <TrendingUp className="h-3 w-3" />
                    ) : item.variancePercent < 0 ? (
                      <TrendingDown className="h-3 w-3" />
                    ) : null}
                    {item.variancePercent > 0 ? `+${item.variancePercent}%` : `${item.variancePercent}%`}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
