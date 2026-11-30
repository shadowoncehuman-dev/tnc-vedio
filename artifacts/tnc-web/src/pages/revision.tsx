import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Bell, BellOff, CheckCircle2, Clock3, Download, Flame, ListChecks, PlayCircle, RefreshCw, Target } from "lucide-react";
import Layout from "@/components/Layout";
import StreakCalendar from "@/components/StreakCalendar";
import StudyEmptyState from "@/components/StudyEmptyState";
import { getStreakData } from "@/lib/streak";
import {
  downloadStudyExport,
  getRevisionList,
  getStudyPlan,
  setStudyPlan,
  type RevisionItem,
  type StudyPlan,
} from "@/lib/study-tools";

export default function RevisionPage() {
  const [items, setItems] = useState<RevisionItem[]>(() => getRevisionList());
  const [plan, setPlanState] = useState<StudyPlan>(() => getStudyPlan());
  const [streak, setStreak] = useState(() => getStreakData());
  const [permission, setPermission] = useState<NotificationPermission>(() =>
    typeof Notification !== "undefined" ? Notification.permission : "denied",
  );

  const refresh = () => {
    setItems(getRevisionList());
    setStreak(getStreakData());
  };

  useEffect(() => {
    window.addEventListener("tnc-watched-videos-updated", refresh);
    window.addEventListener("tnc-study-plan-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("tnc-watched-videos-updated", refresh);
      window.removeEventListener("tnc-study-plan-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  useEffect(() => {
    if (!plan.reminderEnabled || permission !== "granted") return;
    const [hours, minutes] = plan.reminderTime.split(":").map((value) => Number(value));
    if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return;
    const now = new Date();
    const target = new Date();
    target.setHours(hours, minutes, 0, 0);
    if (target.getTime() <= now.getTime()) target.setDate(target.getDate() + 1);
    const delay = target.getTime() - now.getTime();
    const timer = window.setTimeout(() => {
      if (Notification.permission === "granted") {
        new Notification("Time to study", {
          body: `You have ${items.length} lecture${items.length === 1 ? "" : "s"} left to revise. Keep your streak alive!`,
          icon: "/pwa-192.png",
        });
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [plan.reminderEnabled, plan.reminderTime, permission, items.length]);

  const todayVideos = streak.todayVideos;
  const todayQuizzes = streak.todayQuizzes;
  const todayTotal = todayVideos + todayQuizzes;
  const goalPercent = plan.dailyGoalMinutes > 0 ? Math.min(Math.round((todayTotal / plan.dailyGoalMinutes) * 100), 100) : 0;

  async function toggleReminder() {
    if (!plan.reminderEnabled && typeof Notification !== "undefined" && Notification.permission !== "granted") {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") return;
    }
    setPlanState(setStudyPlan({ reminderEnabled: !plan.reminderEnabled }));
  }

  return (
    <Layout>
      <div className="tnc-hero-gradient text-white">
        <div className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-8">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15"><ListChecks size={23} /></div>
          <div>
            <h1 className="text-2xl font-black">Revision & Study Plan</h1>
            <p className="mt-1 text-sm text-white/75">Finish what you started and keep your streak alive.</p>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-5xl px-4 py-7">
        <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
          <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm" aria-labelledby="plan-title">
            <div className="flex items-center gap-2">
              <Target size={18} className="text-blue-600" />
              <h2 id="plan-title" className="text-base font-bold text-gray-900">Daily study plan</h2>
            </div>
            <p className="mt-1 text-xs text-gray-500">Your progress is tracked locally on this device.</p>

            <div className="mt-4 grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-blue-50 p-3">
                <p className="text-xl font-black text-blue-700">{todayTotal}</p>
                <p className="text-[11px] text-blue-800/70">activities today</p>
              </div>
              <div className="rounded-xl bg-amber-50 p-3">
                <p className="inline-flex items-center gap-1 text-xl font-black text-amber-700"><Flame size={16} />{streak.currentStreak}</p>
                <p className="text-[11px] text-amber-800/70">day streak</p>
              </div>
              <div className="rounded-xl bg-emerald-50 p-3">
                <p className="text-xl font-black text-emerald-700">{streak.longestStreak}</p>
                <p className="text-[11px] text-emerald-800/70">best streak</p>
              </div>
            </div>

            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between text-xs text-gray-500">
                <span>Daily goal</span>
                <span>{todayTotal} / {plan.dailyGoalMinutes}</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
                <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${goalPercent}%` }} />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs text-gray-600">
                  Goal
                  <select
                    value={plan.dailyGoalMinutes}
                    onChange={(event) => setPlanState(setStudyPlan({ dailyGoalMinutes: Number(event.target.value) }))}
                    className="rounded-lg border border-gray-200 px-2 py-1 text-xs"
                  >
                    {[15, 30, 45, 60, 90].map((value) => (
                      <option key={value} value={value}>{value} items/day</option>
                    ))}
                  </select>
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs text-gray-600">
                  Reminder
                  <input
                    type="time"
                    value={plan.reminderTime}
                    onChange={(event) => setPlanState(setStudyPlan({ reminderTime: event.target.value }))}
                    className="rounded-lg border border-gray-200 px-2 py-1 text-xs"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => void toggleReminder()}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    plan.reminderEnabled ? "bg-emerald-600 text-white" : "border border-gray-200 text-gray-600"
                  }`}
                >
                  {plan.reminderEnabled ? <Bell size={13} /> : <BellOff size={13} />}
                  {plan.reminderEnabled ? "Reminder on" : "Enable reminder"}
                </button>
              </div>
              {plan.reminderEnabled && permission !== "granted" && (
                <p className="mt-2 text-xs text-amber-600">Allow browser notifications to receive reminders.</p>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <StreakCalendar />
            <button
              type="button"
              onClick={downloadStudyExport}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-600 hover:bg-gray-50"
            >
              <Download size={13} /> Export study data (JSON)
            </button>
          </section>
        </div>

        <section className="mt-7" aria-labelledby="revision-title">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <RefreshCw size={17} className="text-blue-600" />
              <h2 id="revision-title" className="text-base font-bold text-gray-900">Revision list</h2>
            </div>
            <span className="text-xs text-gray-500">{items.length} incomplete</span>
          </div>
          {items.length ? (
            <div className="divide-y divide-gray-100 border-y border-gray-100">
              {items.map((item) => (
                <Link key={item.sessionId} href={`/watch/${item.sessionId}`} className="group flex items-center gap-3 py-3.5 hover:bg-blue-50/50">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600"><PlayCircle size={18} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-gray-900">{item.title}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-xs text-gray-500"><Clock3 size={12} /> Started {new Date(item.watchedAt).toLocaleDateString()}</span>
                  </span>
                  <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">Revise</span>
                </Link>
              ))}
            </div>
          ) : (
            <StudyEmptyState title="Nothing to revise" message="Lectures you start but don't finish will appear here. Great work staying on top of it!" />
          )}
        </section>

        <p className="mt-6 flex items-center gap-1.5 text-xs text-gray-400"><CheckCircle2 size={13} /> Study plan, notes and streak data stay on this device.</p>
      </div>
    </Layout>
  );
}
