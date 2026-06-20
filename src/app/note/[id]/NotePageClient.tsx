"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useCollaboration } from "@/hooks/useCollaboration";
import CollaborativeEditor from "@/components/CollaborativeEditor";
import PresenceBar from "@/components/PresenceBar";
import CommentPanel, { VersionHistoryPanel } from "@/components/SidePanel";
import { addRecentNote, updateRecentNotePreview, copyTextToClipboard, extractNoteId } from "@/lib/config";
import { useAuth } from "@/components/AuthProvider";
import { claimNote } from "@/lib/auth";

type Tab = "comments" | "versions";

export default function NotePageClient({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { user } = useAuth();
  const { ydoc, provider, connected, synced, userName, userColor } = useCollaboration(id);
  const [tab, setTab] = useState<Tab>("comments");
  const [copied, setCopied] = useState(false);
  const [sideOpen, setSideOpen] = useState(false);

  const noteId = extractNoteId(id) ?? id;

  const copyLink = () => {
    void copyTextToClipboard(noteId).then((ok) => {
      if (ok) {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    });
  };

  useEffect(() => {
    addRecentNote(id);
  }, [id]);

  useEffect(() => {
    if (!user) return;
    void claimNote(id).catch(() => {});
  }, [id, user]);

  useEffect(() => {
    if (!synced) return;

    const fragment = ydoc.getXmlFragment("default");
    const syncPreview = () => {
      const text = fragment
        .toString()
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (text) updateRecentNotePreview(id, text.slice(0, 80));
    };

    syncPreview();
    fragment.observe(syncPreview);
    return () => fragment.unobserve(syncPreview);
  }, [id, synced, ydoc]);

  return (
    <div className="note-bg min-h-screen flex flex-col">
      <header className="sticky top-0 z-20 border-b border-white/5 bg-[#0a0d14]/90 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 h-13 flex items-center justify-between gap-3 py-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="flex items-center gap-2 text-slate-400 hover:text-slate-200 transition-colors shrink-0"
            >
              <span className="text-lg">←</span>
              <span className="font-semibold text-indigo-300 hidden sm:inline">Conote</span>
            </Link>
            <span
              className="text-xs px-2.5 py-1 rounded-full shrink-0"
              style={{
                backgroundColor: `${userColor}18`,
                color: userColor,
                border: `1px solid ${userColor}40`,
              }}
            >
              {userName}
            </span>
          </div>

          <PresenceBar provider={provider} connected={connected} synced={synced} />

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSideOpen((v) => !v)}
              className="btn-secondary text-xs py-1.5 px-3 lg:hidden"
            >
              {sideOpen ? "닫기" : "패널"}
            </button>
            <button type="button" onClick={copyLink} className="btn-secondary text-xs py-1.5 px-3">
              {copied ? "복사됨!" : "ID 복사"}
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 flex max-w-7xl mx-auto w-full relative">
        <main className="flex-1 min-w-0">
          <CollaborativeEditor
            ydoc={ydoc}
            provider={provider}
            synced={synced}
            userName={userName}
            userColor={userColor}
          />
        </main>

        <aside
          className={`${
            sideOpen ? "fixed inset-0 z-30 lg:relative lg:inset-auto" : "hidden"
          } lg:flex w-full lg:w-80 flex-col border-l border-white/5 bg-[#0c0f1a]/95 lg:bg-[#0c0f1a]/60 backdrop-blur-xl`}
        >
          {sideOpen && (
            <div
              className="absolute inset-0 bg-black/40 lg:hidden"
              onClick={() => setSideOpen(false)}
            />
          )}
          <div className="relative flex flex-col h-full lg:h-auto ml-auto w-full max-w-sm lg:max-w-none">
            <div className="flex border-b border-white/5">
              {(
                [
                  ["comments", "💬 댓글"],
                  ["versions", "🕐 버전"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setTab(key)}
                  className={`flex-1 py-3 text-sm font-medium transition-colors ${
                    tab === key
                      ? "text-indigo-300 border-b-2 border-indigo-400 bg-indigo-500/5"
                      : "text-slate-500 hover:text-slate-300"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex-1 p-4 overflow-hidden min-h-[40vh] lg:min-h-0">
              {tab === "comments" ? (
                <CommentPanel docId={id} userName={userName} userColor={userColor} />
              ) : (
                <VersionHistoryPanel docId={id} userName={userName} />
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
