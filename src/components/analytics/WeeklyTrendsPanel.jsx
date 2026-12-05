import { useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useTaskStore } from '../../store/useTaskStore';
import { FocusHeatmap } from './FocusHeatmap';
import { WeeklyCategoryGoals } from './WeeklyCategoryGoals';
import { WeeklyTrendsChart } from './WeeklyTrendsChart';

export function WeeklyTrendsPanel() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const tasks = useTaskStore((s) => s.tasks);
  const selectedDate = useTaskStore((s) => s.selectedDate);
  const multiDayAnalytics = useTaskStore((s) => s.multiDayAnalytics);
  const isLoadingAnalytics = useTaskStore((s) => s.isLoadingAnalytics);
  const categoryGoals = useTaskStore((s) => s.categoryGoals);
  const loadWeeklyAnalytics = useTaskStore((s) => s.loadWeeklyAnalytics);
  const saveCategoryGoals = useTaskStore((s) => s.saveCategoryGoals);

  // Compute dependency key from focused seconds + count so stats update live after focus sessions
  const taskDigest = tasks.reduce(
    (sum, t) => sum + (Number(t.actualTimeSpentSeconds) || 0) + (t.status === 'completed' ? 1 : 0),
    tasks.length
  );

  useEffect(() => {
    loadWeeklyAnalytics(90);
  }, [loadWeeklyAnalytics, isAuthenticated, selectedDate, taskDigest]);

  if (isLoadingAnalytics && !multiDayAnalytics) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200/80 bg-white py-16 text-xs font-medium text-indigo-600">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>Loading 90-day focus analytics...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <FocusHeatmap
        heatmap={multiDayAnalytics?.heatmap || []}
        streaks={multiDayAnalytics?.streaks || {}}
      />

      <WeeklyTrendsChart
        last7Days={multiDayAnalytics?.last7Days || []}
        estimationAccuracy={multiDayAnalytics?.estimationAccuracy || []}
      />

      <WeeklyCategoryGoals
        categoryGoals={categoryGoals}
        weeklyCategorySeconds={multiDayAnalytics?.weeklyCategorySeconds || {}}
        weekStartKey={multiDayAnalytics?.range?.weekStartKey}
        onSaveGoals={saveCategoryGoals}
      />
    </div>
  );
}
