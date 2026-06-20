import * as Y from "yjs";
import * as syncProtocol from "y-protocols/sync";
import * as awarenessProtocol from "y-protocols/awareness";
import * as encoding from "lib0/encoding";
import * as decoding from "lib0/decoding";
import type { WebSocket } from "ws";
import {
  loadDocumentState,
  saveDocumentState,
  createVersionSnapshot,
  upsertNoteMeta,
} from "./redis";

const messageSync = 0;
const messageAwareness = 1;

interface WSSharedDoc {
  name: string;
  doc: Y.Doc;
  awareness: awarenessProtocol.Awareness;
  conns: Map<WebSocket, Set<number>>;
  ready: Promise<void>;
  loaded: boolean;
  dirty: boolean;
}

const docs = new Map<string, WSSharedDoc>();
const pendingUpdates = new Map<string, Uint8Array[]>();
const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();
const periodicSaveTimers = new Map<string, ReturnType<typeof setInterval>>();

function extractPreview(doc: Y.Doc): string {
  try {
    const xml = doc.getXmlFragment("default").toString();
    const text = xml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    return text.slice(0, 80) || "제목 없음";
  } catch {
    return "제목 없음";
  }
}

function isEmptyState(state: Uint8Array): boolean {
  return state.length <= 2;
}

function sendSyncStep1(ws: WebSocket, doc: Y.Doc): void {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, messageSync);
  syncProtocol.writeSyncStep1(encoder, doc);
  if (ws.readyState === ws.OPEN) {
    ws.send(encoding.toUint8Array(encoder));
  }
}

function sendSyncStep2(ws: WebSocket, doc: Y.Doc, stateVector?: Uint8Array): void {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, messageSync);
  syncProtocol.writeSyncStep2(encoder, doc, stateVector);
  if (ws.readyState === ws.OPEN) {
    ws.send(encoding.toUint8Array(encoder));
  }
}

/** 클라이언트-서버 모델: Step2(전체 문서) + Step1 전송 */
function sendInitialSync(ws: WebSocket, doc: Y.Doc): void {
  sendSyncStep2(ws, doc);
  sendSyncStep1(ws, doc);
}

function broadcastInitialSync(docName: string, exclude: WebSocket | null = null): void {
  const shared = docs.get(docName);
  if (!shared) return;

  shared.conns.forEach((_, ws) => {
    if (ws !== exclude && ws.readyState === ws.OPEN) {
      sendInitialSync(ws, shared.doc);
    }
  });
}

async function persistDocument(docName: string, force = false): Promise<void> {
  const shared = docs.get(docName);
  if (!shared) return;

  const state = Y.encodeStateAsUpdate(shared.doc);

  if (isEmptyState(state)) {
    if (!force) return;
    const existing = await loadDocumentState(docName);
    if (existing && !isEmptyState(existing)) return;
  }

  try {
    await saveDocumentState(docName, state);
    await upsertNoteMeta(docName, extractPreview(shared.doc));
    shared.dirty = false;
  } catch (err) {
    console.error(`[Conote] Failed to persist document ${docName}:`, err);
  }
}

function schedulePersist(docName: string): void {
  const shared = docs.get(docName);
  if (shared) shared.dirty = true;

  if (saveTimers.has(docName)) return;

  saveTimers.set(
    docName,
    setTimeout(() => {
      saveTimers.delete(docName);
      void persistDocument(docName);
    }, 500)
  );
}

function startPeriodicSave(docName: string): void {
  if (periodicSaveTimers.has(docName)) return;

  periodicSaveTimers.set(
    docName,
    setInterval(() => {
      const shared = docs.get(docName);
      if (shared?.dirty) {
        void persistDocument(docName);
      }
    }, 10000)
  );
}

function stopPeriodicSave(docName: string): void {
  const timer = periodicSaveTimers.get(docName);
  if (timer) {
    clearInterval(timer);
    periodicSaveTimers.delete(docName);
  }
}

function getYDoc(docName: string): WSSharedDoc {
  let shared = docs.get(docName);
  if (shared) return shared;

  const doc = new Y.Doc();
  const awareness = new awarenessProtocol.Awareness(doc);

  const ready = (async () => {
    const state = await loadDocumentState(docName);
    if (state && !isEmptyState(state)) {
      Y.applyUpdate(doc, state, "redis");
    }
  })();

  shared = {
    name: docName,
    doc,
    awareness,
    conns: new Map(),
    ready,
    loaded: false,
    dirty: false,
  };

  docs.set(docName, shared);

  void ready.then(() => {
    shared!.loaded = true;
    broadcastInitialSync(docName);
  });

  doc.on("update", (update: Uint8Array, origin: unknown) => {
    if (origin === "redis" || origin === "restore") return;

    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, messageSync);
    syncProtocol.writeUpdate(encoder, update);
    const message = encoding.toUint8Array(encoder);

    broadcastLocal(docName, message, null);
    schedulePersist(docName);

    const pending = pendingUpdates.get(docName) ?? [];
    pending.push(update);
    pendingUpdates.set(docName, pending);

    if (pending.length >= 10) {
      void flushVersionSnapshot(docName);
    }
  });

  return shared;
}

function broadcastLocal(docName: string, message: Uint8Array, exclude: WebSocket | null): void {
  const shared = docs.get(docName);
  if (!shared) return;

  shared.conns.forEach((_, ws) => {
    if (ws !== exclude && ws.readyState === ws.OPEN) {
      ws.send(message);
    }
  });
}

async function flushVersionSnapshot(docName: string): Promise<void> {
  const shared = docs.get(docName);
  if (!shared) return;

  pendingUpdates.set(docName, []);
  const state = Y.encodeStateAsUpdate(shared.doc);
  if (isEmptyState(state)) return;

  try {
    await createVersionSnapshot(
      docName,
      state,
      `자동 저장 (${new Date().toLocaleString("ko-KR")})`,
      "system"
    );
  } catch (err) {
    console.error(`[Conote] Failed to create version snapshot for ${docName}:`, err);
  }
}

function getClientIdsFromAwarenessUpdate(update: Uint8Array): number[] {
  const decoder = decoding.createDecoder(update);
  const len = decoding.readVarUint(decoder);
  const ids: number[] = [];
  for (let i = 0; i < len; i++) {
    ids.push(decoding.readVarUint(decoder));
    decoding.readVarUint(decoder);
    decoding.readVarString(decoder);
  }
  return ids;
}

export function setupWSConnection(ws: WebSocket, docName: string): void {
  const shared = getYDoc(docName);
  const controlledIds = new Set<number>();
  shared.conns.set(ws, controlledIds);

  if (shared.conns.size === 1) {
    startPeriodicSave(docName);
  }

  void shared.ready.then(() => {
    sendInitialSync(ws, shared.doc);

    const awarenessStates = shared.awareness.getStates();
    if (awarenessStates.size > 0) {
      const aEncoder = encoding.createEncoder();
      encoding.writeVarUint(aEncoder, messageAwareness);
      encoding.writeVarUint8Array(
        aEncoder,
        awarenessProtocol.encodeAwarenessUpdate(shared.awareness, Array.from(awarenessStates.keys()))
      );
      ws.send(encoding.toUint8Array(aEncoder));
    }
  });

  ws.on("message", (data: Buffer) => {
    void shared.ready.then(() => {
      if (ws.readyState !== ws.OPEN) return;

      try {
        const decoder = decoding.createDecoder(new Uint8Array(data));
        const messageType = decoding.readVarUint(decoder);

        switch (messageType) {
          case messageSync: {
            const encoder = encoding.createEncoder();
            encoding.writeVarUint(encoder, messageSync);
            const syncMessageType = syncProtocol.readSyncMessage(decoder, encoder, shared.doc, ws);
            const reply = encoding.toUint8Array(encoder);
            if (reply.length > 1) ws.send(reply);
            if (syncMessageType === syncProtocol.messageYjsSyncStep1) {
              sendSyncStep2(ws, shared.doc);
              sendSyncStep1(ws, shared.doc);
            }
            break;
          }
          case messageAwareness: {
            const update = decoding.readVarUint8Array(decoder);
            getClientIdsFromAwarenessUpdate(update).forEach((clientId) => controlledIds.add(clientId));
            awarenessProtocol.applyAwarenessUpdate(shared.awareness, update, ws);

            const relay = encoding.createEncoder();
            encoding.writeVarUint(relay, messageAwareness);
            encoding.writeVarUint8Array(relay, update);
            broadcastLocal(docName, encoding.toUint8Array(relay), ws);
            break;
          }
        }
      } catch (err) {
        console.error("WebSocket message error:", err);
      }
    });
  });

  ws.on("close", () => {
    shared.conns.delete(ws);

    if (controlledIds.size > 0) {
      const ids = Array.from(controlledIds);
      awarenessProtocol.removeAwarenessStates(shared.awareness, ids, ws);

      const update = awarenessProtocol.encodeAwarenessUpdate(shared.awareness, ids);
      const relay = encoding.createEncoder();
      encoding.writeVarUint(relay, messageAwareness);
      encoding.writeVarUint8Array(relay, update);
      broadcastLocal(docName, encoding.toUint8Array(relay), null);
    }

    if (shared.conns.size === 0) {
      const timer = saveTimers.get(docName);
      if (timer) clearTimeout(timer);
      saveTimers.delete(docName);
      stopPeriodicSave(docName);
      void persistDocument(docName, true);
      void flushVersionSnapshot(docName);
    }
  });
}

export function getDocForApi(docName: string): Y.Doc {
  return getYDoc(docName).doc;
}

export async function restoreVersion(docName: string, versionId: string): Promise<boolean> {
  const { getVersion } = await import("./redis");
  const version = await getVersion(docName, versionId);
  if (!version) return false;

  const shared = getYDoc(docName);
  await shared.ready;
  const state = Buffer.from(version.state, "base64");

  Y.applyUpdate(shared.doc, state, "restore");
  await persistDocument(docName, true);
  broadcastInitialSync(docName);

  return true;
}
