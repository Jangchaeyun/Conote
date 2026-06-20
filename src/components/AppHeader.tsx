"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";

export function AppHeader() {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();

  if (pathname.startsWith("/note/")) return null;

  return (
    <header className="sticky top-0 z-50 border-b border-white/5 bg-[#0c0f1a]/80 backdrop-blur-xl">
      <div className="max-w-5xl mx-auto px-5 h-14 flex items-center justify-between">
        <Link
          href="/"
          className="font-bold text-lg tracking-tight bg-gradient-to-r from-indigo-300 to-violet-300 bg-clip-text text-transparent"
        >
          Conote
        </Link>

        <nav className="flex items-center gap-2 text-sm">
          {loading ? (
            <span className="text-slate-500 text-xs">...</span>
          ) : user ? (
            <>
              <span className="text-slate-400 hidden sm:inline text-xs">
                <span className="text-slate-500">{user.name}</span>
              </span>
              <button onClick={logout} className="btn-secondary text-xs py-1.5 px-3">
                로그아웃
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className="btn-secondary text-xs py-1.5 px-3">
                로그인
              </Link>
              <Link href="/signup" className="btn-primary text-xs py-1.5 px-4">
                회원가입
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
