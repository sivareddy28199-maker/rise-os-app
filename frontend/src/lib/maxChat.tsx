import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { PromptBarAttachment } from "@/components/max/PromptBar";
import { useAuth } from "@/lib/auth";

export interface UploadedTextFile extends PromptBarAttachment {
  content: string;
}

interface MaxChatContextValue {
  activeId: string | null;
  setActiveId: React.Dispatch<React.SetStateAction<string | null>>;
  attachedFiles: UploadedTextFile[];
  setAttachedFiles: React.Dispatch<React.SetStateAction<UploadedTextFile[]>>;
  chatError: string;
  setChatError: React.Dispatch<React.SetStateAction<string>>;
  abortRef: React.MutableRefObject<AbortController | null>;
  startNewChat: () => void;
}

const MaxChatContext = createContext<MaxChatContextValue | null>(null);

/**
 * Keeps the active MAX AI conversation in memory across in-app route changes.
 * Starts fresh (activeId = null) whenever the app is completely closed & reopened
 * or when the signed-in user changes / logs out.
 */
export function MaxChatProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [attachedFiles, setAttachedFiles] = useState<UploadedTextFile[]>([]);
  const [chatError, setChatError] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const prevUserIdRef = useRef<string | null>(user?.id ?? null);

  useEffect(() => {
    const nextId = user?.id ?? null;
    if (prevUserIdRef.current !== nextId) {
      prevUserIdRef.current = nextId;
      abortRef.current?.abort();
      abortRef.current = null;
      setActiveId(null);
      setAttachedFiles([]);
      setChatError("");
    }
  }, [user?.id]);

  const startNewChat = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setActiveId(null);
    setAttachedFiles([]);
    setChatError("");
  }, []);

  return (
    <MaxChatContext.Provider
      value={{
        activeId,
        setActiveId,
        attachedFiles,
        setAttachedFiles,
        chatError,
        setChatError,
        abortRef,
        startNewChat,
      }}
    >
      {children}
    </MaxChatContext.Provider>
  );
}

export function useMaxChat() {
  const ctx = useContext(MaxChatContext);
  if (!ctx) {
    throw new Error("useMaxChat must be used within MaxChatProvider");
  }
  return ctx;
}
