import { useEffect, useState } from "react";
import { Bookmark, BookmarkCheck, Download, Layers, Plus, StickyNote, Trash2 } from "lucide-react";
import {
  addFlashcard,
  addNote,
  deleteBookmark,
  deleteFlashcard,
  deleteNote,
  downloadStudyExport,
  getBookmarks,
  getFlashcards,
  getNotes,
  isBookmarked,
  toggleBookmark,
  updateNote,
  type Flashcard,
  type SessionBookmark,
  type SessionNote,
} from "@/lib/study-tools";

type Tab = "notes" | "bookmarks" | "flashcards";

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export default function StudyToolsPanel({
  sessionId,
  sessionTitle,
  courseId,
  getCurrentTime,
}: {
  sessionId: string;
  sessionTitle: string;
  courseId: string | null;
  getCurrentTime: () => number;
}) {
  const [tab, setTab] = useState<Tab>("notes");
  const [notes, setNotes] = useState<SessionNote[]>([]);
  const [bookmarks, setBookmarks] = useState<SessionBookmark[]>([]);
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [draft, setDraft] = useState("");
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [currentTime, setCurrentTime] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(getCurrentTime()), 1000);
    setCurrentTime(getCurrentTime());
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  const refresh = () => {
    setNotes(getNotes(sessionId));
    setBookmarks(getBookmarks(sessionId));
    setCards(getFlashcards(sessionId));
  };

  useEffect(() => {
    refresh();
    window.addEventListener("tnc-study-tools-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("tnc-study-tools-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  const bookmarked = isBookmarked(sessionId, currentTime);

  return (
    <div className="rounded-2xl border border-gray-100 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
        <div className="flex gap-1" role="tablist" aria-label="Study tools">
          {([
            ["notes", "Notes", StickyNote],
            ["bookmarks", "Bookmarks", Bookmark],
            ["flashcards", "Flashcards", Layers],
          ] as const).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => setTab(value)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                tab === value ? "bg-blue-50 text-blue-700" : "text-gray-500 hover:text-gray-800"
              }`}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={downloadStudyExport}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold text-gray-600 hover:bg-gray-50"
          title="Export all notes, bookmarks and flashcards as JSON"
        >
          <Download size={13} /> Export
        </button>
      </div>

      <div className="p-4">
        {tab === "notes" && (
          <div className="space-y-3">
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Write a note for this lecture…"
              rows={3}
              className="w-full rounded-lg border border-gray-200 p-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
            <button
              type="button"
              disabled={!draft.trim()}
              onClick={() => {
                if (!draft.trim()) return;
                addNote(sessionId, sessionTitle, courseId, draft.trim());
                setDraft("");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
            >
              <Plus size={13} /> Save note
            </button>
            <div className="divide-y divide-gray-100">
              {notes.map((note) => (
                <div key={note.id} className="py-3">
                  {editingId === note.id ? (
                    <div className="space-y-2">
                      <textarea
                        value={editingText}
                        onChange={(event) => setEditingText(event.target.value)}
                        rows={3}
                        className="w-full rounded-lg border border-gray-200 p-2 text-sm"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            updateNote(note.id, editingText.trim());
                            setEditingId(null);
                          }}
                          className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white"
                        >
                          Save
                        </button>
                        <button type="button" onClick={() => setEditingId(null)} className="text-xs text-gray-500">Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <p className="whitespace-pre-wrap text-sm text-gray-700">{note.text}</p>
                      <div className="flex shrink-0 gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(note.id);
                            setEditingText(note.text);
                          }}
                          className="text-xs font-medium text-blue-600 hover:underline"
                        >
                          Edit
                        </button>
                        <button type="button" onClick={() => deleteNote(note.id)} aria-label="Delete note" className="text-gray-400 hover:text-red-600">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
              {!notes.length && <p className="py-3 text-xs text-gray-400">No notes yet for this lecture.</p>}
            </div>
          </div>
        )}

        {tab === "bookmarks" && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => toggleBookmark(sessionId, sessionTitle, courseId, currentTime)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                bookmarked ? "bg-amber-100 text-amber-800" : "bg-blue-600 text-white"
              }`}
            >
              {bookmarked ? <BookmarkCheck size={13} /> : <Bookmark size={13} />}
              {bookmarked ? "Bookmarked here" : `Bookmark at ${formatTime(currentTime)}`}
            </button>
            <div className="divide-y divide-gray-100">
              {bookmarks.map((bookmark) => (
                <div key={`${bookmark.sessionId}@${bookmark.timestamp}`} className="flex items-center justify-between gap-2 py-2.5">
                  <span className="inline-flex items-center gap-2 text-sm text-gray-700">
                    <Bookmark size={14} className="text-amber-500" /> {formatTime(bookmark.timestamp)}
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteBookmark(`${bookmark.sessionId}@${bookmark.timestamp}`)}
                    aria-label="Delete bookmark"
                    className="text-gray-400 hover:text-red-600"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              {!bookmarks.length && <p className="py-3 text-xs text-gray-400">No bookmarks yet.</p>}
            </div>
          </div>
        )}

        {tab === "flashcards" && (
          <div className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                value={front}
                onChange={(event) => setFront(event.target.value)}
                placeholder="Front (question)"
                className="rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
              <input
                value={back}
                onChange={(event) => setBack(event.target.value)}
                placeholder="Back (answer)"
                className="rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>
            <button
              type="button"
              disabled={!front.trim() || !back.trim()}
              onClick={() => {
                if (!front.trim() || !back.trim()) return;
                addFlashcard(sessionId, front.trim(), back.trim());
                setFront("");
                setBack("");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
            >
              <Plus size={13} /> Add flashcard
            </button>
            <div className="grid gap-2 sm:grid-cols-2">
              {cards.map((card) => (
                <div key={card.id} className="rounded-xl border border-gray-100 bg-gray-50 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-gray-900">{card.front}</p>
                    <button type="button" onClick={() => deleteFlashcard(card.id)} aria-label="Delete flashcard" className="text-gray-400 hover:text-red-600">
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-gray-600">{card.back}</p>
                </div>
              ))}
              {!cards.length && <p className="py-3 text-xs text-gray-400">No flashcards yet.</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
