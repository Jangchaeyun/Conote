import Redis from "ioredis";

const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";

const redisOptions = {
  maxRetriesPerRequest: null,
  enableOfflineQueue: false,
  retryStrategy: (times: number) => (times > 30 ? null : Math.min(times * 200, 3000)),
} as const;

function createClient() {
  const client = new Redis(REDIS_URL, redisOptions);
  client.on("error", () => {
    // Redis 미연결 시 서버가 종료되지 않도록 처리
  });
  return client;
}

export const redis = createClient();
export const redisSub = createClient();

export const KEYS = {
  doc: (id: string) => `conote:doc:${id}`,
  versions: (id: string) => `conote:versions:${id}`,
  version: (id: string, versionId: string) => `conote:version:${id}:${versionId}`,
  comments: (id: string) => `conote:comments:${id}`,
  channel: (id: string) => `conote:sync:${id}`,
  notesIndex: "conote:notes:index",
  noteMeta: (id: string) => `conote:note:${id}:meta`,
  user: (id: string) => `conote:user:${id}`,
  userEmail: (email: string) => `conote:user:email:${email}`,
  userNotes: (userId: string) => `conote:user:${userId}:notes`,
} as const;

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  name: string;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}

function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    createdAt: user.createdAt,
  };
}

export async function getUserByEmail(email: string): Promise<UserRecord | null> {
  const normalized = email.trim().toLowerCase();
  const userId = await redis.get(KEYS.userEmail(normalized));
  if (!userId) return null;

  const raw = await redis.get(KEYS.user(userId));
  return raw ? (JSON.parse(raw) as UserRecord) : null;
}

export async function getUserById(id: string): Promise<UserRecord | null> {
  const raw = await redis.get(KEYS.user(id));
  return raw ? (JSON.parse(raw) as UserRecord) : null;
}

export async function createUser(
  email: string,
  passwordHash: string,
  name: string
): Promise<PublicUser> {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await getUserByEmail(normalizedEmail);
  if (existing) {
    throw new Error("EMAIL_EXISTS");
  }

  const user: UserRecord = {
    id: crypto.randomUUID(),
    email: normalizedEmail,
    passwordHash,
    name: name.trim(),
    createdAt: new Date().toISOString(),
  };

  await redis.set(KEYS.user(user.id), JSON.stringify(user));
  await redis.set(KEYS.userEmail(normalizedEmail), user.id);

  return toPublicUser(user);
}

export async function getPublicUserById(id: string): Promise<PublicUser | null> {
  const user = await getUserById(id);
  return user ? toPublicUser(user) : null;
}

export interface NoteMeta {
  id: string;
  preview: string;
  createdAt: string;
  updatedAt: string;
  ownerId?: string;
}

export interface VersionSnapshot {
  id: string;
  label: string;
  createdAt: string;
  createdBy: string;
  state: string;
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

export async function loadDocumentState(docId: string): Promise<Uint8Array | null> {
  const data = await redis.getBuffer(KEYS.doc(docId));
  return data ? new Uint8Array(data) : null;
}

export async function saveDocumentState(docId: string, state: Uint8Array): Promise<void> {
  await redis.set(KEYS.doc(docId), Buffer.from(state));
}

export async function getNoteMeta(docId: string): Promise<NoteMeta | null> {
  const raw = await redis.get(KEYS.noteMeta(docId));
  return raw ? (JSON.parse(raw) as NoteMeta) : null;
}

export async function upsertNoteMeta(docId: string, preview: string): Promise<NoteMeta> {
  const now = new Date().toISOString();
  const existing = await getNoteMeta(docId);
  const meta: NoteMeta = {
    id: docId,
    preview,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    ownerId: existing?.ownerId,
  };
  await redis.set(KEYS.noteMeta(docId), JSON.stringify(meta));
  await redis.zadd(KEYS.notesIndex, Date.parse(now), docId);
  if (meta.ownerId) {
    await redis.zadd(KEYS.userNotes(meta.ownerId), Date.parse(now), docId);
  }
  return meta;
}

export async function listNotes(limit = 50): Promise<NoteMeta[]> {
  const ids = await redis.zrevrange(KEYS.notesIndex, 0, limit - 1);
  if (ids.length === 0) return [];

  const notes = await Promise.all(ids.map((id) => getNoteMeta(id)));
  return notes.filter((n): n is NoteMeta => n !== null);
}

export async function listUserNotes(userId: string, limit = 50): Promise<NoteMeta[]> {
  const ids = await redis.zrevrange(KEYS.userNotes(userId), 0, limit - 1);
  if (ids.length === 0) return [];

  const notes = await Promise.all(ids.map((id) => getNoteMeta(id)));
  return notes.filter((n): n is NoteMeta => n !== null);
}

export async function claimNoteForUser(docId: string, userId: string): Promise<NoteMeta> {
  const now = new Date().toISOString();
  const existing = await getNoteMeta(docId);
  const meta: NoteMeta = {
    id: docId,
    preview: existing?.preview ?? "제목 없음",
    createdAt: existing?.createdAt ?? now,
    updatedAt: existing?.updatedAt ?? now,
    ownerId: existing?.ownerId ?? userId,
  };
  await redis.set(KEYS.noteMeta(docId), JSON.stringify(meta));
  await redis.zadd(KEYS.userNotes(userId), Date.parse(meta.updatedAt), docId);
  if (!existing) {
    await redis.zadd(KEYS.notesIndex, Date.parse(now), docId);
  }
  return meta;
}

export async function createVersionSnapshot(
  docId: string,
  state: Uint8Array,
  label: string,
  createdBy: string
): Promise<VersionSnapshot> {
  const snapshot: VersionSnapshot = {
    id: crypto.randomUUID(),
    label,
    createdAt: new Date().toISOString(),
    createdBy,
    state: Buffer.from(state).toString("base64"),
  };

  await redis.set(KEYS.version(docId, snapshot.id), JSON.stringify(snapshot));
  await redis.lpush(KEYS.versions(docId), snapshot.id);
  await redis.ltrim(KEYS.versions(docId), 0, 49);

  return snapshot;
}

export async function listVersions(docId: string): Promise<VersionSnapshot[]> {
  const ids = await redis.lrange(KEYS.versions(docId), 0, -1);
  if (ids.length === 0) return [];

  const snapshots = await Promise.all(
    ids.map(async (id) => {
      const raw = await redis.get(KEYS.version(docId, id));
      return raw ? (JSON.parse(raw) as VersionSnapshot) : null;
    })
  );

  return snapshots.filter((s): s is VersionSnapshot => s !== null);
}

export async function getVersion(docId: string, versionId: string): Promise<VersionSnapshot | null> {
  const raw = await redis.get(KEYS.version(docId, versionId));
  return raw ? (JSON.parse(raw) as VersionSnapshot) : null;
}

export async function listComments(docId: string): Promise<Comment[]> {
  const raw = await redis.get(KEYS.comments(docId));
  return raw ? (JSON.parse(raw) as Comment[]) : [];
}

export async function saveComments(docId: string, comments: Comment[]): Promise<void> {
  await redis.set(KEYS.comments(docId), JSON.stringify(comments));
}
