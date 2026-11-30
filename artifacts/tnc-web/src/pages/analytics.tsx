import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { BarChart3, BookOpen, Brain, Clock3, FileText, Flame, Layers, StickyNote, TrendingUp, Trophy } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import Layout from "@/components/Layout";
import { useGetCourses } from "@/lib/api-client";
import { getActivityCounts, getStreakData, getWatchedVideos } from "@/lib/streak";
import { getBookmarks, getFlashcards, getNotes } from "@/lib/study-tools";

const BLUE = "#2563eb";
const EMERALD = "#059669";
const AMBER = "#d97706";
const INDIGO = "#4f46e5";

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function shortLabel(key: string): string {
  const date = new Date(`${key}T00:00:00`);
  return date.toLocaleDateString([], { day: "numeric", month: "short" });
}

export default function AnalyticsPage() {
  const { data: courses } = useGetCourses();
  const [streak, setStreak] = useState(() => getStreakData());
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const refresh = () => {
      setStreak(getStreakData());
      setTick((value) => value + 1);
    };
    window.addEventListener("tnc-watched-videos-updated", refresh);
    window.addEventListener("tnc-study-tools-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("tnc-watched-videos-updated", refresh);
      window.removeEventListener("tnc-study-tools-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const analytics = useMemo(() => {
    const counts = getActivityCounts();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const daily = Array.from({ length: 14 }).map((_, index) => {
      const day = new Date(today);
      day.setDate(today.getDate() - (13 - index));
      const key = isoDate(day);
      return { key, label: shortLabel(key), count: counts[key] ?? 0 };
    });

    const weekly = Array.from({ length: 8 }).map((_, index) => {
      const weekStart = new Date(today);
      weekStart.setDate(today.getDate() - (7 - index) * 7 - 6);
      let total = 0;
      for (let d = 0; d < 7; d += 1) {
        const day = new Date(weekStart);
        day.setDate(weekStart.getDate() + d);
        total += counts[isoDate(day)] ?? 0;
      }
      return { label: shortLabel(isoDate(weekStart)), count: total };
    });

    const courseNames = new Map((Array.isArray(courses) ? courses : []).map((course) => [course.rowId, course.name]));
    const perCourse = new Map<string, number>();
    for (const lecture of Object.values(streak.completedLectures)) {
      if (!lecture.courseId) continue;
      perCourse.set(lecture.courseId, (perCourse.get(lecture.courseId) ?? 0) + 1);
    }
    const courseProgress = [...perCourse.entries()]
      .map(([courseId, count]) => ({ courseId, name: courseNames.get(courseId) ?? "Course", count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const watched = getWatchedVideos();
    const buckets = [
      { label: "Night", range: "0–5h", count: 0 },
      { label: "Morning", range: "6–11h", count: 0 },
      { label: "Afternoon", range: "12–17h", count: 0 },
      { label: "Evening", range: "18–23h", count: 0 },
    ];
    for (const video of watched) {
      const hour = new Date(video.watchedAt).getHours();
      const index = Math.min(Math.floor(hour / 6), 3);
      buckets[index].count += 1;
    }

    const notes = getNotes();
    const flashcards = getFlashcards();
    const bookmarks = getBookmarks();

    const totalActivities = daily.reduce((sum, day) => sum + day.count, 0);

    return {
      daily,
      weekly,
      courseProgress,
      buckets,
      totals: {
        watched: watched.length,
        completed: Object.keys(streak.completedLectures).length,
        notes: notes.length,
        flashcards: flashcards.length,
        bookmarks: bookmarks.length,
        last14: totalActivities,
      },
    };
  }, [courses, streak, tick]);

  const statCards = [
    { label: "Videos watched", value: analytics.totals.watched, icon: BookOpen, tone: "bg-blue-50 text-blue-700" },
    { label: "Lectures completed", value: analytics.totals.completed, icon: Trophy, tone: "bg-emerald-50 text-emerald-700" },
    { label: "Current streak", value: streak.currentStreak, icon: Flame, tone: "bg-amber-50 text-amber-700" },
    { label: "Best streak", value: streak.longestStreak, icon: TrendingUp, tone: "bg-indigo-50 text-indigo-700" },
    { label: "Notes", value: analytics.totals.notes, icon: StickyNote, tone: "bg-sky-50 text-sky-700" },
    { label: "Flashcards", value: analytics.totals.flashcards, icon: Layers, tone: "bg-purple-50 text-purple-700" },
    { label: "Bookmarks", value: analytics.totals.bookmarks, icon: FileText, tone: "bg-rose-50 text-rose-700" },
    { label: "Activities (14d)", value: analytics.totals.last14, icon: BarChart3, tone: "bg-gray-100 text-gray-700" },
  ];

  return (
    <Layout>
      <div className="tnc-hero-gradient text-white">
        <div className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-8">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15"><BarChart3 size={23} /></div>
          <div>
            <h1 className="text-2xl font-black">Study Analytics</h1>
            <p className="mt-1 text-sm text-white/75">See your study rhythm, all computed on this device.</p>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-5xl px-4 py-7">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.label} className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                <div className={`mb-2 inline-flex h-9 w-9 items-center justify-center rounded-lg ${card.tone}`}><Icon size={18} /></div>
                <p className="text-xl font-black text-gray-900">{card.value}</p>
                <p className="text-[11px] text-gray-500">{card.label}</p>
              </div>
            );
          })}
        </div>

        <section className="mt-6 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Clock3 size={17} className="text-blue-600" />
            <h2 className="text-base font-bold text-gray-900">Last 14 days</h2>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.daily} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} interval={1} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} width={28} />
                <Tooltip cursor={{ fill: "rgba(37,99,235,0.06)" }} contentStyle={{ borderRadius: 10, border: "1px solid #e2e8f0", fontSize: 12 }} />
                <Bar dataKey="count" name="Activities" fill={BLUE} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center gap-2">
              <TrendingUp size={17} className="text-emerald-600" />
              <h2 className="text-base font-bold text-gray-900">Weekly momentum</h2>
            </div>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.weekly} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} width={28} />
                  <Tooltip cursor={{ fill: "rgba(5,150,105,0.06)" }} contentStyle={{ borderRadius: 10, border: "1px solid #e2e8f0", fontSize: 12 }} />
                  <Bar dataKey="count" name="Activities" fill={EMERALD} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center gap-2">
              <Brain size={17} className="text-amber-600" />
              <h2 className="text-base font-bold text-gray-900">When you study</h2>
            </div>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.buckets} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} width={28} />
                  <Tooltip cursor={{ fill: "rgba(217,119,6,0.06)" }} contentStyle={{ borderRadius: 10, border: "1px solid #e2e8f0", fontSize: 12 }} />
                  <Bar dataKey="count" name="Videos" radius={[4, 4, 0, 0]}>
                    {analytics.buckets.map((entry, index) => (
                      <Cell key={entry.label} fill={[INDIGO, AMBER, EMERALD, BLUE][index % 4]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>

        <section className="mt-5 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <BookOpen size={17} className="text-blue-600" />
            <h2 className="text-base font-bold text-gray-900">Completed lectures by course</h2>
          </div>
          {analytics.courseProgress.length ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.courseProgress} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} />
                  <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 10, fill: "#475569" }} tickLine={false} axisLine={false} />
                  <Tooltip cursor={{ fill: "rgba(37,99,235,0.06)" }} contentStyle={{ borderRadius: 10, border: "1px solid #e2e8f0", fontSize: 12 }} />
                  <Bar dataKey="count" name="Completed" fill={BLUE} radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-8 text-center text-sm text-gray-400">Complete lectures to see per-course progress here.</p>
          )}
        </section>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/revision" className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
            Open revision plan
          </Link>
          <Link href="/watched" className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            View study history
          </Link>
        </div>
      </div>
    </Layout>
  );
}
