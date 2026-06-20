"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";

export default function SignupPage() {
  const router = useRouter();
  const { signup, user, loading } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && user) router.replace("/");
  }, [loading, user, router]);

  if (loading || user) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError("비밀번호가 일치하지 않습니다.");
      return;
    }
    if (password.length < 6) {
      setError("비밀번호는 6자 이상이어야 합니다.");
      return;
    }

    setSubmitting(true);
    try {
      await signup(email, password, name);
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "회원가입에 실패했습니다.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="page-bg min-h-[calc(100vh-3.5rem)] flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-slate-100 mb-2">회원가입</h1>
          <p className="text-slate-400 text-sm">Conote 계정을 만들어 협업을 시작하세요</p>
        </div>

        <form onSubmit={handleSubmit} className="glass-card p-8 space-y-5">
          <div>
            <label htmlFor="name" className="block text-xs text-slate-400 mb-2 font-medium">
              이름
            </label>
            <input id="name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="input-field" placeholder="홍길동" required />
          </div>

          <div>
            <label htmlFor="email" className="block text-xs text-slate-400 mb-2 font-medium">
              이메일
            </label>
            <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input-field" placeholder="you@example.com" required />
          </div>

          <div>
            <label htmlFor="password" className="block text-xs text-slate-400 mb-2 font-medium">
              비밀번호
            </label>
            <input id="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="input-field" placeholder="6자 이상" required />
          </div>

          <div>
            <label htmlFor="confirmPassword" className="block text-xs text-slate-400 mb-2 font-medium">
              비밀번호 확인
            </label>
            <input id="confirmPassword" type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="input-field" placeholder="비밀번호 재입력" required />
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}

          <button type="submit" disabled={submitting} className="btn-primary w-full disabled:opacity-50">
            {submitting ? "가입 중..." : "회원가입"}
          </button>
        </form>

        <p className="text-center text-sm text-slate-500 mt-6">
          이미 계정이 있으신가요?{" "}
          <Link href="/login" className="text-indigo-400 hover:text-indigo-300">
            로그인
          </Link>
        </p>
      </div>
    </main>
  );
}
