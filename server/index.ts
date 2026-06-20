import { createServer, type IncomingMessage, type ServerResponse } from "http";
import { WebSocketServer, type WebSocket } from "ws";
import { setupWSConnection, restoreVersion, getDocForApi } from "./yjs-server";
import { listVersions, listComments, saveComments, createVersionSnapshot, listNotes, listUserNotes, claimNoteForUser, createUser, getUserByEmail, getPublicUserById } from "./redis";
import { hashPassword, verifyPassword, signToken, verifyToken, getBearerToken, isValidEmail } from "./auth";
import * as Y from "yjs";
import type { Comment } from "./redis";

const PORT = Number(process.env.WS_PORT ?? 1234);

function isRedisConnectionError(err: unknown): boolean {
  return (
    err instanceof Error &&
    (err.message === "Connection is closed." ||
      err.message.includes("ECONNREFUSED") ||
      err.message.includes("ECONNRESET") ||
      err.message.includes("MaxRetriesPerRequest"))
  );
}

function sendServiceError(res: ServerResponse, err: unknown): void {
  if (isRedisConnectionError(err)) {
    sendJson(res, 503, {
      error: "Redis에 연결할 수 없습니다. Docker에서 Redis를 실행해 주세요. (docker compose up -d)",
    });
    return;
  }
  console.error("API error:", err);
  sendJson(res, 500, { error: "Internal server error" });
}

function parseBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

function sendJson(res: ServerResponse, status: number, data: unknown): void {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  });
  res.end(JSON.stringify(data));
}

async function handleAuth(req: IncomingMessage, res: ServerResponse, parts: string[]): Promise<boolean> {
  if (parts[0] !== "api" || parts[1] !== "auth") return false;

  try {
    if (parts[2] === "signup" && req.method === "POST") {
      const body = JSON.parse(await parseBody(req)) as {
        email?: string;
        password?: string;
        name?: string;
      };

      const email = body.email?.trim() ?? "";
      const password = body.password ?? "";
      const name = body.name?.trim() ?? "";

      if (!email || !password || !name) {
        sendJson(res, 400, { error: "이메일, 비밀번호, 이름을 모두 입력해 주세요." });
        return true;
      }
      if (!isValidEmail(email)) {
        sendJson(res, 400, { error: "올바른 이메일 형식이 아닙니다." });
        return true;
      }
      if (password.length < 6) {
        sendJson(res, 400, { error: "비밀번호는 6자 이상이어야 합니다." });
        return true;
      }

      const passwordHash = await hashPassword(password);
      const user = await createUser(email, passwordHash, name);
      const token = signToken(user);
      sendJson(res, 201, { user, token });
      return true;
    }

    if (parts[2] === "login" && req.method === "POST") {
      const body = JSON.parse(await parseBody(req)) as { email?: string; password?: string };
      const email = body.email?.trim() ?? "";
      const password = body.password ?? "";

      if (!email || !password) {
        sendJson(res, 400, { error: "이메일과 비밀번호를 입력해 주세요." });
        return true;
      }

      const user = await getUserByEmail(email);
      if (!user || !(await verifyPassword(password, user.passwordHash))) {
        sendJson(res, 401, { error: "이메일 또는 비밀번호가 올바르지 않습니다." });
        return true;
      }

      const publicUser = { id: user.id, email: user.email, name: user.name, createdAt: user.createdAt };
      sendJson(res, 200, { user: publicUser, token: signToken(publicUser) });
      return true;
    }

    if (parts[2] === "me" && req.method === "GET") {
      const token = getBearerToken(req.headers.authorization);
      if (!token) {
        sendJson(res, 401, { error: "인증이 필요합니다." });
        return true;
      }

      const payload = verifyToken(token);
      if (!payload) {
        sendJson(res, 401, { error: "유효하지 않거나 만료된 토큰입니다." });
        return true;
      }

      const user = await getPublicUserById(payload.userId);
      if (!user) {
        sendJson(res, 401, { error: "사용자를 찾을 수 없습니다." });
        return true;
      }

      sendJson(res, 200, { user });
      return true;
    }

    if (parts[2] === "me" && parts[3] === "notes" && req.method === "GET") {
      const token = getBearerToken(req.headers.authorization);
      if (!token) {
        sendJson(res, 401, { error: "인증이 필요합니다." });
        return true;
      }

      const payload = verifyToken(token);
      if (!payload) {
        sendJson(res, 401, { error: "유효하지 않거나 만료된 토큰입니다." });
        return true;
      }

      sendJson(res, 200, await listUserNotes(payload.userId));
      return true;
    }

    sendJson(res, 404, { error: "Not found" });
    return true;
  } catch (err) {
    if (err instanceof Error && err.message === "EMAIL_EXISTS") {
      sendJson(res, 409, { error: "이미 사용 중인 이메일입니다." });
      return true;
    }
    sendServiceError(res, err);
    return true;
  }
}

async function handleApi(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method === "OPTIONS") {
    sendJson(res, 204, null);
    return;
  }

  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  const parts = url.pathname.split("/").filter(Boolean);

  if (await handleAuth(req, res, parts)) return;

  try {
    if (parts[0] === "api" && parts[1] === "notes" && req.method === "GET" && !parts[2]) {
      sendJson(res, 200, await listNotes());
      return;
    }

    if (parts[0] === "api" && parts[1] === "notes" && parts[2] && parts[3] === "claim" && req.method === "POST") {
      const token = getBearerToken(req.headers.authorization);
      if (!token) {
        sendJson(res, 401, { error: "인증이 필요합니다." });
        return;
      }

      const payload = verifyToken(token);
      if (!payload) {
        sendJson(res, 401, { error: "유효하지 않거나 만료된 토큰입니다." });
        return;
      }

      const meta = await claimNoteForUser(parts[2], payload.userId);
      sendJson(res, 200, meta);
      return;
    }

    if (parts[0] !== "api" || !parts[1]) {
      sendJson(res, 404, { error: "Not found" });
      return;
    }

    const docId = parts[1];
    if (parts[2] === "versions" && req.method === "GET") {
      const versions = await listVersions(docId);
      sendJson(res, 200, versions.map(({ state: _, ...v }) => v));
      return;
    }

    if (parts[2] === "versions" && parts[3] && parts[4] === "restore" && req.method === "POST") {
      const ok = await restoreVersion(docId, parts[3]);
      sendJson(res, ok ? 200 : 404, { restored: ok });
      return;
    }

    if (parts[2] === "versions" && req.method === "POST" && !parts[3]) {
      const body = JSON.parse(await parseBody(req)) as { label?: string; createdBy?: string };
      const doc = getDocForApi(docId);
      const state = Y.encodeStateAsUpdate(doc);
      const snapshot = await createVersionSnapshot(
        docId,
        state,
        body.label ?? "수동 저장",
        body.createdBy ?? "anonymous"
      );
      sendJson(res, 201, { id: snapshot.id, label: snapshot.label, createdAt: snapshot.createdAt, createdBy: snapshot.createdBy });
      return;
    }

    if (parts[2] === "comments" && req.method === "GET") {
      sendJson(res, 200, await listComments(docId));
      return;
    }

    if (parts[2] === "comments" && req.method === "POST") {
      const body = JSON.parse(await parseBody(req)) as Comment;
      const comments = await listComments(docId);
      comments.push(body);
      await saveComments(docId, comments);
      sendJson(res, 201, body);
      return;
    }

    if (parts[2] === "comments" && parts[3] && req.method === "PATCH") {
      const body = JSON.parse(await parseBody(req)) as Partial<Comment>;
      const comments = await listComments(docId);
      const idx = comments.findIndex((c) => c.id === parts[3]);
      if (idx === -1) {
        sendJson(res, 404, { error: "Comment not found" });
        return;
      }
      comments[idx] = { ...comments[idx], ...body };
      await saveComments(docId, comments);
      sendJson(res, 200, comments[idx]);
      return;
    }

    sendJson(res, 404, { error: "Not found" });
  } catch (err) {
    sendServiceError(res, err);
  }
}

const server = createServer((req, res) => {
  void handleApi(req, res).catch((err) => {
    if (!res.headersSent) {
      sendServiceError(res, err);
    }
  });
});

const wss = new WebSocketServer({ server });

wss.on("connection", (ws: WebSocket, req: IncomingMessage) => {
  const docName = (req.url ?? "/").slice(1).split("?")[0];
  if (!docName) {
    ws.close();
    return;
  }
  setupWSConnection(ws, docName);
  console.log(`[WS] Client connected to document: ${docName}`);
});

server.listen(PORT, () => {
  console.log(`[Conote] WebSocket + API server running on port ${PORT}`);
});

server.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code === "EADDRINUSE") {
    console.warn(`[Conote] Port ${PORT} in use. Retrying in 1000ms...`);
    setTimeout(() => {
      try {
        server.listen(PORT);
      } catch (e) {
        console.error("[Conote] Failed to re-listen:", e);
      }
    }, 1000);
    return;
  }
  console.error("[Conote] Server error:", err);
});

process.on("SIGTERM", async () => {
  server.close();
  process.exit(0);
});

process.on("SIGINT", async () => {
  server.close();
  process.exit(0);
});
