import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useGetCourses, useGetPromoStatus, useGetUserPurchases, getGetUserPurchasesQueryKey } from "@/lib/api-client";
import { Video, Lock, PlayCircle, Search, BookOpen, ChevronRight, ArrowRight, History, Trash2 } from "lucide-react";
import Layout from "@/components/Layout";
import { useSeo } from "@/lib/seo";
import ContinueWatching from "@/components/ContinueWatching";
import { getUser } from "@/lib/auth";
import { clearWatchedVideos, getWatchedVideos, type WatchedVideo } from "@/lib/streak";
import { motion } from "framer-motion";
import CoursePrice from "@/components/CoursePrice";
import { BATCH_THUMBNAIL_URL } from "@/lib/course-media";

export default function VideosPage() {
  useSeo({
    title: "Nursing Video Lectures — NORCET, AIIMS & CHO Preparation",
    description: "Watch HD nursing video lectures for NORCET, AIIMS, CHO and ESIC exams. Resume where you left off with continue watching and track your study streak.",
    path: "/videos",
  });
  const user = getUser();
  const [search, setSearch] = useState("");
  const [watchedVideos, setWatchedVideos] = useState<WatchedVideo[]>(getWatchedVideos);

  useEffect(() => {
    const refresh = () => setWatchedVideos(getWatchedVideos());
    window.addEventListener("tnc-watched-videos-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("tnc-watched-videos-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const { data: courses, isLoading, isError, refetch } = useGetCourses();
  const { data: promo } = useGetPromoStatus();
  const { data: purchases } = useGetUserPurchases(user?.userId ?? "", {
    query: { enabled: !!user, queryKey: getGetUserPurchasesQueryKey(user?.userId ?? "") },
  });

  const courseList = Array.isArray(courses) ? courses : [];
  const purchasedIds = new Set((Array.isArray(purchases) ? purchases : []).map((p) => p.courseId));

  function isUnlocked(courseRowId: string) {
    return promo?.enabled || purchasedIds.has(courseRowId);
  }

  const batchAllowed = (course: { allowed?: boolean }) => course.allowed !== false;

  const filtered = courseList.filter((c) =>
    c.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <Layout>
      <div className="tnc-brand-gradient text-white py-10 px-4">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
              <Video size={22} />
            </div>
            <h1 className="text-2xl md:text-3xl font-black">Video Lectures</h1>
          </div>
          <p className="text-white/70 text-sm ml-[52px]">
            {courseList.length > 0 ? `${courseList.length} courses — thousands of HD video lectures` : "Browse video lectures by course"}
          </p>
        </div>
      </div>

      <div className="bg-white border-b sticky top-16 z-30">
        <div className="max-w-5xl mx-auto px-4 py-3">
          <div className="relative max-w-md">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search courses..."
              className="w-full pl-9 pr-4 py-2 text-sm border rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              data-testid="input-search-videos"
            />
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 py-8">
        <ContinueWatching className="mb-9" />
        {watchedVideos.length > 0 && (
          <section className="mb-9" aria-labelledby="recently-watched-title">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <History size={18} className="text-blue-600" />
                <h2 id="recently-watched-title" className="text-base font-bold text-gray-900">Recently watched</h2>
              </div>
              <button
                type="button"
                onClick={() => clearWatchedVideos()}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-red-600"
                aria-label="Clear watch history"
              >
                <Trash2 size={14} /> Clear history
              </button>
            </div>
            <div className="divide-y divide-gray-100 border-y border-gray-100">
              {watchedVideos.slice(0, 6).map((watched) => (
                <Link key={watched.sessionId} href={`/watch/${watched.sessionId}`} className="flex items-center gap-3 py-3 hover:bg-blue-50/60">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600"><PlayCircle size={18} /></span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-800">{watched.title}</span>
                  <span className="shrink-0 text-xs text-gray-400">{new Date(watched.watchedAt).toLocaleDateString()}</span>
                  <ChevronRight size={15} className="shrink-0 text-gray-400" />
                </Link>
              ))}
            </div>
          </section>
        )}
        <p className="text-xs text-gray-500 mb-5 font-medium uppercase tracking-wide">Select a course to browse its videos</p>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="bg-white rounded-2xl overflow-hidden border">
                <div className="h-40 skeleton" />
                <div className="p-4 space-y-2">
                  <div className="h-4 skeleton rounded w-3/4" />
                  <div className="h-3 skeleton rounded w-full" />
                  <div className="h-9 skeleton rounded mt-3" />
                </div>
              </div>
            ))}
          </div>
        ) : isError ? (
          <div className="text-center py-20 text-gray-500">
            <Video size={48} className="mx-auto text-red-200 mb-3" />
            <p className="font-medium">Courses could not be loaded</p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Try again
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20 text-gray-500">
            <Video size={48} className="mx-auto text-gray-200 mb-3" />
            <p className="font-medium">{search.trim() ? "No matching courses" : "No courses available yet"}</p>
            {!search.trim() && (
              <button
                type="button"
                onClick={() => void refetch()}
                className="mt-4 rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
              >
                Refresh
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((course, i) => {
              const allowed = batchAllowed(course);
              const unlocked = allowed && isUnlocked(course.rowId);
              return (
                <motion.div
                  key={course.rowId}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.06 }}
                  data-testid={`card-video-course-${course.rowId}`}
                >
                  <div className="bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-lg transition-shadow border border-gray-100 group flex flex-col h-full">
                    <div className="relative h-40 overflow-hidden bg-gradient-to-br from-blue-900 to-indigo-900">
                      <img
                        src={BATCH_THUMBNAIL_URL}
                        alt={course.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-black/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <div className="w-12 h-12 rounded-full bg-white/90 flex items-center justify-center">
                          <PlayCircle size={24} className="text-blue-700" />
                        </div>
                      </div>
                      {!allowed && (
                        <span className="absolute top-2 left-2 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white">NOT APPROVED</span>
                      )}
                      <div className={`absolute top-2 right-2 flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        unlocked ? "bg-green-500 text-white" : "bg-gray-900/70 text-white"
                      }`}>
                        {unlocked ? "Unlocked" : <><Lock size={9} /> Locked</>}
                      </div>
                    </div>
                    <div className="p-4 flex flex-col flex-1">
                      <h3 className="font-bold text-gray-900 text-sm leading-snug mb-1 line-clamp-2">{course.name}</h3>
                      {course.description && course.description !== "Description" && (
                        <p className="text-xs text-gray-500 line-clamp-2 mb-2">{course.description}</p>
                      )}
                      <CoursePrice price={course.price} />
                      <div className="flex gap-2 mt-auto pt-3">
                        <Link
                          href={`/courses/${course.rowId}`}
                          className="flex-1 flex items-center justify-center gap-1 py-2 px-3 rounded-lg text-xs font-semibold text-white tnc-brand-gradient hover:opacity-90 transition-opacity"
                          data-testid={`btn-view-videos-${course.rowId}`}
                        >
                          <PlayCircle size={13} /> Watch Videos <ChevronRight size={13} />
                        </Link>
                        {!unlocked && (
                          <Link
                            href="/buy"
                            className="flex items-center justify-center px-3 py-2 rounded-lg text-xs font-semibold border border-amber-500 text-amber-600 hover:bg-amber-50 transition-colors"
                            data-testid={`btn-buy-video-${course.rowId}`}
                          >
                            Buy
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}

        <div className="mt-12 bg-blue-50 rounded-2xl p-5 border border-blue-100 flex items-center justify-between gap-4">
          <div>
            <p className="font-bold text-gray-900 text-sm">Want all videos?</p>
            <p className="text-xs text-gray-500 mt-0.5">Enroll in a course to get full access to all video lectures</p>
          </div>
          <Link href="/buy" className="flex items-center gap-1 px-4 py-2 rounded-xl tnc-brand-gradient text-white text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap">
            Buy Now <ArrowRight size={13} />
          </Link>
        </div>
      </div>
    </Layout>
  );
}
