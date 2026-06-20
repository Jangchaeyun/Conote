export const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:1234";
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

export const USER_COLORS = [
  "#f87171",
  "#fb923c",
  "#facc15",
  "#4ade80",
  "#2dd4bf",
  "#60a5fa",
  "#a78bfa",
  "#f472b6",
];

export function getUserColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return USER_COLORS[Math.abs(hash) % USER_COLORS.length];
}

export function extractNoteId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const fromUrl = trimmed.match(/\/note\/([a-f0-9-]{36})/i);
  if (fromUrl) return fromUrl[1];

  const uuid = trimmed.match(
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
  );
  if (uuid) return trimmed;

  return null;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.left = "-9999px";
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }
}

export interface SessionUser {
  name: string;
  color: string;
}

/** 탭(세션)마다 고유한 사용자 이름을 부여합니다. */
export function getOrCreateSessionUser(): SessionUser {
  if (typeof window === "undefined") {
    return { name: "익명", color: USER_COLORS[0] };
  }

  const key = "conote-session-user";
  const cached = sessionStorage.getItem(key);
  if (cached) {
    return JSON.parse(cached) as SessionUser;
  }

  const adjectives = ["빠른", "똑똑한", "창의적인", "열정적인", "친절한"];
  const nouns = ["편집자", "작가", "개발자", "디자이너", "기획자"];
  const name = `${adjectives[Math.floor(Math.random() * adjectives.length)]} ${nouns[Math.floor(Math.random() * nouns.length)]}`;
  const user: SessionUser = { name, color: getUserColor(name) };
  sessionStorage.setItem(key, JSON.stringify(user));
  return user;
}

export interface VersionMeta {
  id: string;
  label: string;
  createdAt: string;
  createdBy: string;
}

export interface SavedNoteMeta {
  id: string;
  preview: string;
  createdAt: string;
  updatedAt: string;
}

export interface RecentNote {
  id: string;
  preview: string;
  visitedAt: string;
}

const RECENT_NOTES_KEY = "conote-recent-notes";

export function getRecentNotes(): RecentNote[] {
  if (typeof window === "undefined") return [];
  const raw = localStorage.getItem(RECENT_NOTES_KEY);
  return raw ? (JSON.parse(raw) as RecentNote[]) : [];
}

export function addRecentNote(id: string, preview = "제목 없음"): void {
  if (typeof window === "undefined") return;
  const notes = getRecentNotes().filter((n) => n.id !== id);
  notes.unshift({ id, preview, visitedAt: new Date().toISOString() });
  localStorage.setItem(RECENT_NOTES_KEY, JSON.stringify(notes.slice(0, 20)));
}

export function updateRecentNotePreview(id: string, preview: string): void {
  if (typeof window === "undefined") return;
  const notes = getRecentNotes();
  const idx = notes.findIndex((n) => n.id === id);
  if (idx === -1) {
    addRecentNote(id, preview);
    return;
  }
  notes[idx] = { ...notes[idx], preview, visitedAt: new Date().toISOString() };
  localStorage.setItem(RECENT_NOTES_KEY, JSON.stringify(notes));
}

export interface Comment {
  id: string;
  author: string;
  authorColor: string;
  text: string;
  anchor?: string;
  createdAt: string;
  resolved: boolean;
}
