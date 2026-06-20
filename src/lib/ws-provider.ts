import * as Y from "yjs";
import * as syncProtocol from "y-protocols/sync";
import * as awarenessProtocol from "y-protocols/awareness";
import * as encoding from "lib0/encoding";
import * as decoding from "lib0/decoding";
import { Observable } from "lib0/observable";

const messageSync = 0;
const messageAwareness = 1;

export class ConoteProvider extends Observable<string> {
  ws: WebSocket | null = null;
  awareness: awarenessProtocol.Awareness;
  connected = false;
  synced = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private shouldConnect = true;

  constructor(
    private serverUrl: string,
    private roomName: string,
    public doc: Y.Doc,
    { connect = true }: { connect?: boolean } = {}
  ) {
    super();
    this.awareness = new awarenessProtocol.Awareness(doc);

    if (connect) this.connect();
  }

  setUser(user: { name: string; color: string }): void {
    this.awareness.setLocalState({ user });
    this.broadcastAwareness();
  }

  connect(): void {
    this.shouldConnect = true;
    if (this.ws?.readyState === WebSocket.OPEN) return;

    const url = `${this.serverUrl}/${this.roomName}`;
    this.ws = new WebSocket(url);
    this.ws.binaryType = "arraybuffer";

    this.ws.onopen = () => {
      this.connected = true;
      this.emit("status", [{ status: "connected" }]);

      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, messageSync);
      syncProtocol.writeSyncStep1(encoder, this.doc);
      this.ws!.send(encoding.toUint8Array(encoder));

      this.broadcastAwareness();
    };

    this.ws.onmessage = (event) => {
      const data = new Uint8Array(event.data as ArrayBuffer);
      const decoder = decoding.createDecoder(data);
      const messageType = decoding.readVarUint(decoder);

      if (messageType === messageSync) {
        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, messageSync);
        const syncMessageType = syncProtocol.readSyncMessage(decoder, encoder, this.doc, this);
        const reply = encoding.toUint8Array(encoder);
        if (reply.length > 1 && this.ws?.readyState === WebSocket.OPEN) {
          this.ws.send(reply);
        }
        if (!this.synced && syncMessageType === syncProtocol.messageYjsSyncStep2) {
          this.synced = true;
          this.emit("synced", [true]);
        }
      } else if (messageType === messageAwareness) {
        awarenessProtocol.applyAwarenessUpdate(
          this.awareness,
          decoding.readVarUint8Array(decoder),
          this
        );
      }
    };

    this.ws.onclose = () => {
      this.connected = false;
      this.synced = false;
      this.emit("status", [{ status: "disconnected" }]);
      if (this.shouldConnect) {
        this.reconnectTimer = setTimeout(() => this.connect(), 2000);
      }
    };

    this.ws.onerror = () => {
      this.ws?.close();
    };

    this.doc.on("update", this.onDocUpdate);
    this.awareness.on("update", this.onAwarenessUpdate);
  }

  private broadcastAwareness(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    if (this.awareness.getLocalState() === null) return;

    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, messageAwareness);
    encoding.writeVarUint8Array(
      encoder,
      awarenessProtocol.encodeAwarenessUpdate(this.awareness, [this.awareness.clientID])
    );
    this.ws.send(encoding.toUint8Array(encoder));
  }

  private onDocUpdate = (update: Uint8Array, origin: unknown) => {
    if (origin === this || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, messageSync);
    syncProtocol.writeUpdate(encoder, update);
    this.ws.send(encoding.toUint8Array(encoder));
  };

  private onAwarenessUpdate = (
    {
      added,
      updated,
      removed,
    }: {
      added: number[];
      updated: number[];
      removed: number[];
    },
    origin: unknown
  ) => {
    if (origin !== "local") return;
    this.broadcastAwareness();
  };

  destroy(): void {
    this.shouldConnect = false;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.doc.off("update", this.onDocUpdate);
    this.awareness.off("update", this.onAwarenessUpdate);

    if (this.ws?.readyState === WebSocket.OPEN) {
      awarenessProtocol.removeAwarenessStates(
        this.awareness,
        [this.awareness.clientID],
        "local"
      );
      this.broadcastAwareness();
      this.ws.close();
    }

    this.awareness.destroy();
    this.emit("status", [{ status: "disconnected" }]);
  }
}
