"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { v4 as uuidv4 } from "uuid";
import { API_URL, extractNoteId, getRecentNotes, type RecentNote, type SavedNoteMeta } from "@/lib/config";
import { useAuth } from "@/components/AuthProvider";
import { fetchUserNotes } from "@/lib/auth";

interface UnifiedNote {
  id: string;
  preview: string;
  sortAt: string;
}

function cleanPreview(preview: string): string {
  return preview.replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim() || "제목 없음";
}

function mergeNotes(
  recent: RecentNote[],
  saved: SavedNoteMeta[],
  mine: SavedNoteMeta[]
): UnifiedNote[] {
  const map = new Map<string, UnifiedNote>();

  const upsert = (id: string, preview: string, date: string) => {
    const existing = map.get(id);
    const cleaned = cleanPreview(preview);
    const time = new Date(date).getTime();

    if (!existing) {
      map.set(id, { id, preview: cleaned, sortAt: date });
      return;
    }

    const existingTime = new Date(existing.sortAt).getTime();
    map.set(id, {
      id,
      preview: cleaned !== "제목 없음" ? cleaned : existing.preview,
      sortAt: time > existingTime ? date : existing.sortAt,
    });
  };

  for (const n of recent) upsert(n.id, n.preview, n.visitedAt);
  for (const n of saved) upsert(n.id, n.preview, n.updatedAt);
  for (const n of mine) upsert(n.id, n.preview, n.updatedAt);

  return Array.from(map.values()).sort(
    (a, b) => new Date(b.sortAt).getTime() - new Date(a.sortAt).getTime()
  );
}

function NoteList({
  title,
  notes,
  onOpen,
}: {
  title: string;
  notes: UnifiedNote[];
  onOpen: (id: string) => void;
}) {
  if (notes.length === 0) return null;
  return (
    <div className="glass-card p-5">
      <h3 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
        <span className="w-1 h-4 rounded-full bg-indigo-400" />
        {title}
      </h3>
      <div className="space-y-2">
        {notes.map((note) => (
          <button key={note.id} onClick={() => onOpen(note.id)} className="note-card group">
            <p className="text-sm text-slate-200 truncate group-hover:text-white transition-colors">
              {note.preview}
            </p>
            <p className="text-[11px] text-slate-500 mt-1.5">
              {new Date(note.sortAt).toLocaleString("ko-KR", {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          </button>
        ))}
      </div>
    </div>
  );
}

export default function HomePage() {
  const router = useRouter();
  const { user } = useAuth();
  const [noteId, setNoteId] = useState("");
  const [joinError, setJoinError] = useState("");
  const [recentNotes, setRecentNotes] = useState<RecentNote[]>([]);
  const [serverNotes, setServerNotes] = useState<SavedNoteMeta[]>([]);
  const [myNotes, setMyNotes] = useState<SavedNoteMeta[]>([]);

  const allNotes = useMemo(
    () => mergeNotes(recentNotes, serverNotes, myNotes),
    [recentNotes, serverNotes, myNotes]
  );

  useEffect(() => {
    setRecentNotes(getRecentNotes());
    void fetch(`${API_URL}/api/notes`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data: SavedNoteMeta[]) => setServerNotes(data))
      .catch(() => setServerNotes([]));
  }, []);

  useEffect(() => {
    if (!user) {
      setMyNotes([]);
      return;
    }
    void fetchUserNotes()
      .then(setMyNotes)
      .catch(() => setMyNotes([]));
  }, [user]);

  const createNote = () => router.push(`/note/${uuidv4()}`);

  const joinNote = () => {
    const id = extractNoteId(noteId);
    if (!id) {
      setJoinError("올바른 노트 ID를 입력해 주세요.");
      return;
    }
    setJoinError("");
    router.push(`/note/${id}`);
  };

  return (
    <main className="page-bg min-h-[calc(100vh-3.5rem)]">
      <div className="max-w-xl mx-auto px-5 py-12 sm:py-16">
        <div className="text-center mb-10">
          <h1 className="text-5xl sm:text-6xl font-bold tracking-tight mb-4">
            <span className="bg-gradient-to-br from-indigo-300 via-violet-300 to-purple-400 bg-clip-text text-transparent">
              Conote
            </span>
          </h1>
          <p className="text-slate-400 text-base sm:text-lg leading-relaxed">
            {user ? (
              <>
                <span className="text-slate-300">{user.name}</span>님, 오늘도 함께 써요 ✍️
              </>
            ) : (
              "실시간으로 함께 쓰는 협업 노트"
            )}
          </p>
        </div>

        <div className="glass-card p-6 sm:p-8 space-y-5">
          <button onClick={createNote} className="btn-primary w-full text-base">
            ✨ 새 노트 만들기
          </button>

          <div className="flex items-center gap-3 text-slate-500 text-xs">
            <div className="flex-1 h-px bg-white/5" />
            노트 참여하기
            <div className="flex-1 h-px bg-white/5" />
          </div>

          <div className="flex gap-2">
            <input
              value={noteId}
              onChange={(e) => {
                setNoteId(e.target.value);
                setJoinError("");
              }}
              onKeyDown={(e) => e.key === "Enter" && joinNote()}
              placeholder="노트 ID 붙여넣기"
              className="input-field flex-1"
            />
            <button onClick={joinNote} className="btn-secondary shrink-0">
              참여
            </button>
          </div>
          {joinError && <p className="text-xs text-amber-400">{joinError}</p>}
        </div>

        <div className="mt-8">
          <NoteList title="노트" notes={allNotes} onOpen={(id) => router.push(`/note/${id}`)} />
        </div>

        <div className="mt-12 grid grid-cols-2 gap-3">
          {[
            { icon: "👥", title: "동시 편집", desc: "충돌 없이 함께 작성" },
            { icon: "🖱️", title: "커서 공유", desc: "누가 어디에 있는지" },
            { icon: "📋", title: "버전 저장", desc: "언제든 되돌리기" },
            { icon: "💬", title: "댓글", desc: "바로 피드백" },
          ].map((f) => (
            <div key={f.title} className="glass-card glass-card-hover p-4">
              <span className="text-xl mb-2 block">{f.icon}</span>
              <h3 className="text-sm font-medium text-slate-200 mb-0.5">{f.title}</h3>
              <p className="text-xs text-slate-500">{f.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
