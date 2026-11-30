import { useEffect, useState } from "react";
import { Link } from "wouter";
import { PlayCircle, RotateCcw } from "lucide-react";
import { getContinueWatching, type VideoProgress } from "@/lib/streak";

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export default function ContinueWatching({ className = "" }: { className?: string }) {
  const [items, setItems] = useState<VideoProgress[]>(() => getContinueWatching());

  useEffect(() => {
    const refresh = () => setItems(getContinueWatching());
    window.addEventListener("tnc-watched-videos-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("tnc-watched-videos-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  if (!items.length) return null;

  return (
    <section className={className} aria-labelledby="continue-watching-title">
      <div className="mb-4 flex items-center gap-2">
        <RotateCcw size={18} className="text-blue-600" />
        <h2 id="continue-watching-title" className="text-base font-bold text-gray-900">Continue watching</h2>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const percent = item.duration > 0 ? Math.min((item.seconds / item.duration) * 100, 100) : 0;
          return (
            <Link
              key={item.sessionId}
              href={`/watch/${item.sessionId}`}
              className="group rounded-2xl border border-gray-100 bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <PlayCircle size={20} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-gray-900">{item.title}</p>
                  <p className="mt-0.5 text-xs text-gray-500">
                    Resume at {formatTime(item.seconds)}
                    {item.duration > 0 ? ` · ${formatTime(item.duration)}` : ""}
                  </p>
                </div>
              </div>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${percent}%` }} />
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
