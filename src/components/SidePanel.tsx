"use client";

import { useEffect, useState } from "react";
import { API_URL, type Comment, type VersionMeta } from "@/lib/config";
import { v4 as uuidv4 } from "uuid";

interface CommentPanelProps {
  docId: string;
  userName: string;
  userColor: string;
}

export default function CommentPanel({ docId, userName, userColor }: CommentPanelProps) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchComments = async () => {
    try {
      const res = await fetch(`${API_URL}/api/${docId}/comments`);
      if (res.ok) {
        setComments(await res.json());
        setError(null);
      }
    } catch {
      setError("API 서버에 연결할 수 없습니다.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchComments();
    const interval = setInterval(() => void fetchComments(), 3000);
    return () => clearInterval(interval);
  }, [docId]);

  const addComment = async () => {
    if (!text.trim()) return;
    const comment: Comment = {
      id: uuidv4(),
      author: userName,
      authorColor: userColor,
      text: text.trim(),
      createdAt: new Date().toISOString(),
      resolved: false,
    };
    const res = await fetch(`${API_URL}/api/${docId}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(comment),
    });
    if (res.ok) {
      setComments((prev) => [...prev, comment]);
      setText("");
    }
  };

  const toggleResolve = async (comment: Comment) => {
    const res = await fetch(`${API_URL}/api/${docId}/comments/${comment.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resolved: !comment.resolved }),
    });
    if (res.ok) {
      const updated = await res.json();
      setComments((prev) => prev.map((c) => (c.id === comment.id ? updated : c)));
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto space-y-2.5 mb-4 pr-1">
        {error && <p className="text-xs text-amber-400 px-1">{error}</p>}
        {loading && <p className="text-xs text-slate-500 px-1">불러오는 중...</p>}
        {!loading && comments.length === 0 && (
          <p className="text-xs text-slate-500 px-1 py-8 text-center">첫 댓글을 남겨보세요</p>
        )}
        {comments.map((c) => (
          <div
            key={c.id}
            className={`rounded-xl p-3.5 text-sm transition-opacity ${
              c.resolved ? "opacity-50 bg-slate-800/30" : "bg-slate-800/60 border border-white/5"
            }`}
          >
            <div className="flex items-center gap-2 mb-2">
              <span
                className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                style={{ backgroundColor: c.authorColor }}
              >
                {c.author.charAt(0)}
              </span>
              <span className="font-medium text-slate-200 text-xs">{c.author}</span>
              <span className="text-[10px] text-slate-500 ml-auto">
                {new Date(c.createdAt).toLocaleString("ko-KR", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
              </span>
            </div>
            <p className={`text-slate-300 text-sm leading-relaxed ${c.resolved ? "line-through" : ""}`}>{c.text}</p>
            <button
              onClick={() => void toggleResolve(c)}
              className="text-[11px] text-indigo-400 mt-2 hover:text-indigo-300 transition-colors"
            >
              {c.resolved ? "다시 열기" : "해결됨으로 표시"}
            </button>
          </div>
        ))}
      </div>

      <div className="flex gap-2 pt-2 border-t border-white/5">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && void addComment()}
          placeholder="댓글을 입력하세요..."
          className="input-field flex-1 py-2.5 text-sm"
        />
        <button onClick={() => void addComment()} className="btn-primary px-4 py-2.5 text-sm shrink-0">
          등록
        </button>
      </div>
    </div>
  );
}

interface VersionHistoryPanelProps {
  docId: string;
  userName: string;
}

export function VersionHistoryPanel({ docId, userName }: VersionHistoryPanelProps) {
  const [versions, setVersions] = useState<VersionMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [restoring, setRestoring] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchVersions = async () => {
    try {
      const res = await fetch(`${API_URL}/api/${docId}/versions`);
      if (res.ok) {
        setVersions(await res.json());
        setError(null);
      }
    } catch {
      setError("API 서버에 연결할 수 없습니다.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchVersions();
    const interval = setInterval(() => void fetchVersions(), 5000);
    return () => clearInterval(interval);
  }, [docId]);

  const saveVersion = async () => {
    const label = prompt("버전 이름을 입력하세요", `저장 ${new Date().toLocaleString("ko-KR")}`);
    if (!label) return;
    await fetch(`${API_URL}/api/${docId}/versions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label, createdBy: userName }),
    });
    void fetchVersions();
  };

  const restoreVersion = async (versionId: string) => {
    if (!confirm("이 버전으로 복원하시겠습니까? 현재 내용이 덮어씌워집니다.")) return;
    setRestoring(versionId);
    const res = await fetch(`${API_URL}/api/${docId}/versions/${versionId}/restore`, {
      method: "POST",
    });
    setRestoring(null);
    if (res.ok) {
      alert("복원되었습니다. 페이지를 새로고침합니다.");
      window.location.reload();
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-4">
        <button onClick={() => void saveVersion()} className="btn-secondary text-xs py-1.5 px-3 w-full">
          📌 지금 버전 저장
        </button>
      </div>

      <div className="flex-1 overflow-y-auto space-y-2 pr-1">
        {error && <p className="text-xs text-amber-400">{error}</p>}
        {loading && <p className="text-xs text-slate-500">불러오는 중...</p>}
        {!loading && versions.length === 0 && (
          <p className="text-xs text-slate-500 py-8 text-center">저장된 버전이 없습니다</p>
        )}
        {versions.map((v) => (
          <div key={v.id} className="note-card">
            <p className="font-medium text-slate-200 text-sm">{v.label}</p>
            <p className="text-[11px] text-slate-500 mt-1">
              {v.createdBy} ·{" "}
              {new Date(v.createdAt).toLocaleString("ko-KR", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
            </p>
            <button
              onClick={() => void restoreVersion(v.id)}
              disabled={restoring === v.id}
              className="text-xs text-indigo-400 mt-2.5 hover:text-indigo-300 disabled:opacity-50 transition-colors"
            >
              {restoring === v.id ? "복원 중..." : "이 버전으로 복원"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
