import { API_URL, getUserColor, getOrCreateSessionUser, type SessionUser, type SavedNoteMeta } from "./config";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}

export interface AuthResponse {
  user: AuthUser;
  token: string;
}

const AUTH_TOKEN_KEY = "conote-auth-token";
const AUTH_USER_KEY = "conote-auth-user";

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(AUTH_TOKEN_KEY);
}

export function getStoredAuthUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(AUTH_USER_KEY);
  return raw ? (JSON.parse(raw) as AuthUser) : null;
}

export function saveAuthSession({ user, token }: AuthResponse): void {
  localStorage.setItem(AUTH_TOKEN_KEY, token);
  localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
}

export function clearAuthSession(): void {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
}

export async function authFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = getAuthToken();
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  return fetch(`${API_URL}${path}`, { ...init, headers });
}

async function parseJsonResponse(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  if (!text) return {};

  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(
      res.status >= 500
        ? "API 서버에 연결할 수 없습니다. npm run dev 로 서버를 실행해 주세요."
        : "서버 응답을 처리할 수 없습니다."
    );
  }
}

export async function signup(email: string, password: string, name: string): Promise<AuthResponse> {
  const res = await authFetch("/api/auth/signup", {
    method: "POST",
    body: JSON.stringify({ email, password, name }),
  });
  const data = await parseJsonResponse(res);
  if (!res.ok) {
    throw new Error((data.error as string) ?? "회원가입에 실패했습니다.");
  }
  const session = data as unknown as AuthResponse;
  saveAuthSession(session);
  return session;
}

export async function login(email: string, password: string): Promise<AuthResponse> {
  const res = await authFetch("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  const data = await parseJsonResponse(res);
  if (!res.ok) {
    throw new Error((data.error as string) ?? "로그인에 실패했습니다.");
  }
  const session = data as unknown as AuthResponse;
  saveAuthSession(session);
  return session;
}

export async function fetchMe(): Promise<AuthUser | null> {
  const token = getAuthToken();
  if (!token) return null;

  const res = await authFetch("/api/auth/me");
  if (!res.ok) {
    clearAuthSession();
    return null;
  }

  const data = (await parseJsonResponse(res)) as { user: AuthUser };
  localStorage.setItem(AUTH_USER_KEY, JSON.stringify(data.user));
  return data.user;
}

export function logout(): void {
  clearAuthSession();
}

export async function claimNote(noteId: string): Promise<void> {
  const token = getAuthToken();
  if (!token) return;

  const res = await authFetch(`/api/notes/${noteId}/claim`, { method: "POST" });
  if (!res.ok) {
    const data = await parseJsonResponse(res);
    throw new Error((data.error as string) ?? "노트 저장에 실패했습니다.");
  }
}

export async function fetchUserNotes(): Promise<SavedNoteMeta[]> {
  const res = await authFetch("/api/auth/me/notes");
  if (!res.ok) return [];
  const text = await res.text();
  if (!text) return [];
  try {
    const data = JSON.parse(text) as unknown;
    return Array.isArray(data) ? (data as SavedNoteMeta[]) : [];
  } catch {
    return [];
  }
}

/** 로그인 사용자가 있으면 해당 이름/색상, 없으면 익명 세션 사용자 */
export function getCollaborationUser(): SessionUser {
  const authUser = getStoredAuthUser();
  if (authUser) {
    return { name: authUser.name, color: getUserColor(authUser.name) };
  }
  return getOrCreateSessionUser();
}
