"use client";

import type { ConoteProvider } from "@/lib/ws-provider";
import { useEffect, useState } from "react";

interface PresenceUser {
  clientId: number;
  name: string;
  color: string;
  isMe: boolean;
}

interface PresenceBarProps {
  provider: ConoteProvider | null;
  connected: boolean;
  synced?: boolean;
}

export default function PresenceBar({ provider, connected, synced }: PresenceBarProps) {
  const [users, setUsers] = useState<PresenceUser[]>([]);

  useEffect(() => {
    if (!provider) return;

    const updateUsers = () => {
      const myId = provider.awareness.clientID;
      const online: PresenceUser[] = [];

      provider.awareness.getStates().forEach((state, clientId) => {
        if (!state?.user) return;
        const user = state.user as { name: string; color: string };
        online.push({
          clientId,
          name: user.name,
          color: user.color,
          isMe: clientId === myId,
        });
      });

      online.sort((a, b) => Number(b.isMe) - Number(a.isMe));
      setUsers(online);
    };

    provider.awareness.on("change", updateUsers);
    provider.awareness.on("update", updateUsers);
    updateUsers();

    return () => {
      provider.awareness.off("change", updateUsers);
      provider.awareness.off("update", updateUsers);
    };
  }, [provider]);

  return (
    <div className="flex items-center gap-2 sm:gap-3 min-w-0">
      <span
        className={`hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-1 rounded-full ${
          connected && synced
            ? "text-emerald-300 bg-emerald-500/10"
            : connected
              ? "text-amber-300 bg-amber-500/10"
              : "text-slate-400 bg-slate-500/10"
        }`}
      >
        <span
          className={`w-1.5 h-1.5 rounded-full ${
            connected && synced ? "bg-emerald-400" : connected ? "bg-amber-400 animate-pulse" : "bg-slate-500"
          }`}
        />
        {connected && synced ? "동기화됨" : connected ? "동기화 중" : "연결 중"}
      </span>

      <div className="flex -space-x-1.5">
        {users.map((user) => (
          <div
            key={user.clientId}
            className={`w-7 h-7 rounded-full border-2 flex items-center justify-center text-[10px] font-bold text-white shadow-sm ${
              user.isMe ? "border-indigo-400 ring-1 ring-indigo-400/50" : "border-[#0a0d14]"
            }`}
            style={{ backgroundColor: user.color }}
            title={user.isMe ? `${user.name} (나)` : user.name}
          >
            {user.name.charAt(0)}
          </div>
        ))}
      </div>
      <span className="text-[11px] text-slate-500 hidden md:inline">{users.length}명</span>
    </div>
  );
}
