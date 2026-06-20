"use client";

import dynamic from "next/dynamic";

const NotePageClient = dynamic(() => import("./NotePageClient"), {
  ssr: false,
  loading: () => (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-400">
      로딩 중...
    </div>
  ),
});

export default function NotePage({ params }: { params: Promise<{ id: string }> }) {
  return <NotePageClient params={params} />;
}
