export default function CourseProgressRing({
  completed,
  total,
  size = 48,
  stroke = 5,
}: {
  completed: number;
  total: number;
  size?: number;
  stroke?: number;
}) {
  const safeTotal = Math.max(total, 0);
  const ratio = safeTotal > 0 ? Math.min(completed / safeTotal, 1) : 0;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - ratio);
  const percent = Math.round(ratio * 100);

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }} title={`${completed} of ${safeTotal} lessons`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="currentColor" strokeWidth={stroke} className="text-gray-200" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="text-emerald-500 transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      <span className="absolute text-[10px] font-bold text-gray-700">{percent}%</span>
    </div>
  );
}
