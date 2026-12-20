import { useMemo } from "react";
import { getActivityCounts } from "@/lib/streak";

const WEEKS = 15;

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function level(count: number): string {
  if (count <= 0) return "bg-gray-100";
  if (count === 1) return "bg-emerald-200";
  if (count <= 3) return "bg-emerald-400";
  if (count <= 6) return "bg-emerald-500";
  return "bg-emerald-700";
}

export default function StreakCalendar({ className = "" }: { className?: string }) {
  const days = useMemo(() => {
    const counts = getActivityCounts();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const totalDays = WEEKS * 7;
    const cells: { date: string; count: number }[] = [];
    for (let i = totalDays - 1; i >= 0; i -= 1) {
      const day = new Date(today);
      day.setDate(today.getDate() - i);
      const key = isoDate(day);
      cells.push({ date: key, count: counts[key] ?? 0 });
    }
    return cells;
  }, []);

  const activeDays = days.filter((day) => day.count > 0).length;

  return (
    <div className={className}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <p className="text-sm font-semibold text-gray-800">Study activity</p>
        <p className="text-xs text-gray-500">{activeDays} active days in {WEEKS} weeks</p>
      </div>
      <div className="grid grid-cols-[repeat(15,minmax(0,1fr))] gap-[3px] pb-1">
        {Array.from({ length: WEEKS }).map((_, week) => (
          <div key={week} className="grid grid-rows-7 gap-[3px]">
            {days.slice(week * 7, week * 7 + 7).map((day) => (
              <div
                key={day.date}
                title={`${day.date}: ${day.count} ${day.count === 1 ? "activity" : "activities"}`}
                className={`aspect-square w-full max-w-3 rounded-[3px] ${level(day.count)}`}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-end gap-1.5 text-[10px] text-gray-400">
        <span>Less</span>
        <span className="h-2.5 w-2.5 rounded-[2px] bg-gray-100" />
        <span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-200" />
        <span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-400" />
        <span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-500" />
        <span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-700" />
        <span>More</span>
      </div>
    </div>
  );
}
