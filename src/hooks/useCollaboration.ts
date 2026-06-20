"use client";

import { useEffect, useState } from "react";
import * as Y from "yjs";
import { ConoteProvider } from "@/lib/ws-provider";
import { WS_URL, USER_COLORS } from "@/lib/config";
import { getCollaborationUser } from "@/lib/auth";

export function useCollaboration(docId: string) {
  const [ydoc] = useState(() => new Y.Doc());
  const [provider, setProvider] = useState<ConoteProvider | null>(null);
  const [connected, setConnected] = useState(false);
  const [synced, setSynced] = useState(false);
  const [userName, setUserName] = useState("익명");
  const [userColor, setUserColor] = useState(USER_COLORS[0]);

  useEffect(() => {
    const { name, color } = getCollaborationUser();
    setUserName(name);
    setUserColor(color);

    const wsProvider = new ConoteProvider(WS_URL, docId, ydoc, { connect: true });
    wsProvider.setUser({ name, color });

    const onStatus = ({ status }: { status: string }) => {
      setConnected(status === "connected");
    };
    const onSynced = () => setSynced(true);

    wsProvider.on("status", onStatus);
    wsProvider.on("synced", onSynced);
    setProvider(wsProvider);

    return () => {
      wsProvider.off("status", onStatus);
      wsProvider.off("synced", onSynced);
      wsProvider.destroy();
    };
  }, [docId, ydoc]);

  return { ydoc, provider, connected, synced, userName, userColor };
}
