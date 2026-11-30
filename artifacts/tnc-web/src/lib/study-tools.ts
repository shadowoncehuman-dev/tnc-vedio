import { getIncompleteLectures, getWatchedVideos, isVideoCompleted, type WatchedVideo } from "./streak";

const NOTES_KEY = "tnc_study_notes";
const BOOKMARKS_KEY = "tnc_session_bookmarks";
const FLASHCARDS_KEY = "tnc_flashcards";
const PLAN_KEY = "tnc_study_plan";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function notify(event: string) {
  window.dispatchEvent(new Event(event));
}

export interface SessionNote {
  id: string;
  sessionId: string;
  sessionTitle: string;
  courseId: string | null;
  text: string;
  createdAt: string;
  updatedAt: string;
}

export interface SessionBookmark {
  sessionId: string;
  title: string;
  courseId: string | null;
  timestamp: number;
  createdAt: string;
}

export interface Flashcard {
  id: string;
  sessionId: string;
  front: string;
  back: string;
  createdAt: string;
}

export interface StudyPlan {
  dailyGoalMinutes: number;
  reminderEnabled: boolean;
  reminderTime: string;
}

function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function getNotes(sessionId?: string): SessionNote[] {
  const notes = read<SessionNote[]>(NOTES_KEY, []);
  const filtered = sessionId ? notes.filter((note) => note.sessionId === sessionId) : notes;
  return [...filtered].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function addNote(sessionId: string, sessionTitle: string, courseId: string | null, text: string): SessionNote {
  const now = new Date().toISOString();
  const note: SessionNote = { id: newId(), sessionId, sessionTitle, courseId, text, createdAt: now, updatedAt: now };
  write(NOTES_KEY, [...read<SessionNote[]>(NOTES_KEY, []), note]);
  notify("tnc-study-tools-updated");
  return note;
}

export function updateNote(id: string, text: string) {
  const notes = read<SessionNote[]>(NOTES_KEY, []).map((note) =>
    note.id === id ? { ...note, text, updatedAt: new Date().toISOString() } : note,
  );
  write(NOTES_KEY, notes);
  notify("tnc-study-tools-updated");
}

export function deleteNote(id: string) {
  write(NOTES_KEY, read<SessionNote[]>(NOTES_KEY, []).filter((note) => note.id !== id));
  notify("tnc-study-tools-updated");
}

export function getBookmarks(sessionId?: string): SessionBookmark[] {
  const all = Object.values(read<Record<string, SessionBookmark>>(BOOKMARKS_KEY, {}));
  const filtered = sessionId ? all.filter((bookmark) => bookmark.sessionId === sessionId) : all;
  return filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function isBookmarked(sessionId: string, timestamp: number): boolean {
  const all = read<Record<string, SessionBookmark>>(BOOKMARKS_KEY, {});
  return Boolean(all[`${sessionId}@${Math.floor(timestamp)}`]);
}

export function toggleBookmark(sessionId: string, title: string, courseId: string | null, timestamp: number) {
  const all = read<Record<string, SessionBookmark>>(BOOKMARKS_KEY, {});
  const key = `${sessionId}@${Math.floor(timestamp)}`;
  if (all[key]) {
    delete all[key];
    write(BOOKMARKS_KEY, all);
    notify("tnc-study-tools-updated");
    return false;
  }
  all[key] = {
    sessionId,
    title,
    courseId,
    timestamp: Math.floor(timestamp),
    createdAt: new Date().toISOString(),
  };
  write(BOOKMARKS_KEY, all);
  notify("tnc-study-tools-updated");
  return true;
}

export function deleteBookmark(key: string) {
  const all = read<Record<string, SessionBookmark>>(BOOKMARKS_KEY, {});
  delete all[key];
  write(BOOKMARKS_KEY, all);
  notify("tnc-study-tools-updated");
}

export function getFlashcards(sessionId?: string): Flashcard[] {
  const cards = read<Flashcard[]>(FLASHCARDS_KEY, []);
  const filtered = sessionId ? cards.filter((card) => card.sessionId === sessionId) : cards;
  return [...filtered].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function addFlashcard(sessionId: string, front: string, back: string): Flashcard {
  const card: Flashcard = { id: newId(), sessionId, front, back, createdAt: new Date().toISOString() };
  write(FLASHCARDS_KEY, [...read<Flashcard[]>(FLASHCARDS_KEY, []), card]);
  notify("tnc-study-tools-updated");
  return card;
}

export function deleteFlashcard(id: string) {
  write(FLASHCARDS_KEY, read<Flashcard[]>(FLASHCARDS_KEY, []).filter((card) => card.id !== id));
  notify("tnc-study-tools-updated");
}

export function getStudyPlan(): StudyPlan {
  return read<StudyPlan>(PLAN_KEY, { dailyGoalMinutes: 30, reminderEnabled: false, reminderTime: "19:00" });
}

export function setStudyPlan(plan: Partial<StudyPlan>): StudyPlan {
  const next = { ...getStudyPlan(), ...plan };
  write(PLAN_KEY, next);
  notify("tnc-study-plan-updated");
  return next;
}

export interface RevisionItem extends WatchedVideo {
  completed: boolean;
}

export function getRevisionList(): RevisionItem[] {
  const completedIds = new Set(getWatchedVideos().filter((video) => video.completedAt).map((video) => video.sessionId));
  return getIncompleteLectures().map((video) => ({ ...video, completed: completedIds.has(video.sessionId) }));
}

export function getRevisionCount(): number {
  return getIncompleteLectures().length;
}

export function isLectureCompleted(sessionId: string): boolean {
  return isVideoCompleted(sessionId);
}

export interface StudyExport {
  exportedAt: string;
  notes: SessionNote[];
  bookmarks: SessionBookmark[];
  flashcards: Flashcard[];
  studyPlan: StudyPlan;
}

export function buildStudyExport(): StudyExport {
  return {
    exportedAt: new Date().toISOString(),
    notes: getNotes(),
    bookmarks: getBookmarks(),
    flashcards: getFlashcards(),
    studyPlan: getStudyPlan(),
  };
}

export function downloadStudyExport() {
  const data = buildStudyExport();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `tnc-study-data-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
