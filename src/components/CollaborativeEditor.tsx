"use client";

import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCursor from "@tiptap/extension-collaboration-cursor";
import * as Y from "yjs";
import type { ConoteProvider } from "@/lib/ws-provider";
import { useEffect } from "react";
import EditorToolbar from "@/components/EditorToolbar";

interface CollaborativeEditorProps {
  ydoc: Y.Doc;
  provider: ConoteProvider | null;
  synced: boolean;
  userName: string;
  userColor: string;
}

function CollaborativeEditorInner({
  ydoc,
  provider,
  userName,
  userColor,
  synced,
}: Omit<CollaborativeEditorProps, "provider"> & { provider: ConoteProvider; synced: boolean }) {
  useEffect(() => {
    provider.setUser({ name: userName, color: userColor });
  }, [provider, userName, userColor]);

  const editor = useEditor(
    {
      immediatelyRender: false,
      extensions: [
        StarterKit.configure({
          history: false,
        }),
        Collaboration.configure({
          document: ydoc,
          field: "default",
        }),
        CollaborationCursor.configure({
          provider,
          user: { name: userName, color: userColor },
        }),
      ],
      editorProps: {
        attributes: {
          class: "prose-editor",
        },
      },
    },
    [provider, ydoc, userName, userColor, synced]
  );

  useEffect(() => {
    editor?.commands.focus("end");
  }, [editor]);

  return (
    <div className="editor-shell px-4 py-6">
      <div className="editor-paper">
        <EditorToolbar editor={editor} />
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}

export default function CollaborativeEditor({
  ydoc,
  provider,
  synced,
  userName,
  userColor,
}: CollaborativeEditorProps) {
  if (!provider || !synced) {
    return (
      <div className="loading-pulse min-h-[60vh]">
        <div className="flex gap-1">
          <span className="loading-dot" style={{ animationDelay: "0ms" }} />
          <span className="loading-dot" style={{ animationDelay: "150ms" }} />
          <span className="loading-dot" style={{ animationDelay: "300ms" }} />
        </div>
        <p className="text-sm">{provider ? "문서를 불러오는 중..." : "서버에 연결하는 중..."}</p>
      </div>
    );
  }

  return (
    <CollaborativeEditorInner
      ydoc={ydoc}
      provider={provider}
      synced={synced}
      userName={userName}
      userColor={userColor}
    />
  );
}
