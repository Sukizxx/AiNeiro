import { create } from "zustand";
import { nanoid } from "nanoid";
import { ChatMessage, Attachment, AppMode, PipelineSession } from "@/types";
import { DEFAULT_MODEL_ID } from "@/lib/models";

interface NeiroState {
  mode: AppMode;
  setMode: (mode: AppMode) => void;

  messages: ChatMessage[];
  selectedModelId: string;
  thinkingMode: boolean;
  searchMode: boolean;
  pendingAttachments: Attachment[];
  isGenerating: boolean;

  setSelectedModelId: (id: string) => void;
  toggleThinkingMode: () => void;
  toggleSearchMode: () => void;
  addPendingAttachments: (a: Attachment[]) => void;
  removePendingAttachment: (id: string) => void;
  clearPendingAttachments: () => void;

  addMessage: (msg: ChatMessage) => void;
  updateMessage: (id: string, patch: Partial<ChatMessage>) => void;
  setIsGenerating: (v: boolean) => void;
  clearChat: () => void;

  // Diskusi AI: 3-stage pipeline, shown live to the user.
  discussionPipeline: PipelineSession | null;
  setDiscussionPipeline: (p: PipelineSession | null) => void;

  // NeiroPlus: 3-stage pipeline running in the background, only the
  // final synthesized answer surfaces in the chat-like message list.
  neiroPlusMessages: ChatMessage[];
  neiroPlusActivePipeline: PipelineSession | null;
  addNeiroPlusMessage: (msg: ChatMessage) => void;
  updateNeiroPlusMessage: (id: string, patch: Partial<ChatMessage>) => void;
  setNeiroPlusActivePipeline: (p: PipelineSession | null) => void;
  clearNeiroPlus: () => void;
}

export const useNeiroStore = create<NeiroState>((set) => ({
  mode: "chat",
  setMode: (mode) => set({ mode }),

  messages: [],
  selectedModelId: DEFAULT_MODEL_ID,
  thinkingMode: false,
  searchMode: false,
  pendingAttachments: [],
  isGenerating: false,

  setSelectedModelId: (id) => set({ selectedModelId: id }),
  toggleThinkingMode: () => set((s) => ({ thinkingMode: !s.thinkingMode })),
  toggleSearchMode: () => set((s) => ({ searchMode: !s.searchMode })),
  addPendingAttachments: (a) =>
    set((s) => ({ pendingAttachments: [...s.pendingAttachments, ...a] })),
  removePendingAttachment: (id) =>
    set((s) => ({
      pendingAttachments: s.pendingAttachments.filter((x) => x.id !== id),
    })),
  clearPendingAttachments: () => set({ pendingAttachments: [] }),

  addMessage: (msg) => set((s) => ({ messages: [...s.messages, msg] })),
  updateMessage: (id, patch) =>
    set((s) => ({
      messages: s.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    })),
  setIsGenerating: (v) => set({ isGenerating: v }),
  clearChat: () => set({ messages: [], pendingAttachments: [] }),

  discussionPipeline: null,
  setDiscussionPipeline: (p) => set({ discussionPipeline: p }),

  neiroPlusMessages: [],
  neiroPlusActivePipeline: null,
  addNeiroPlusMessage: (msg) =>
    set((s) => ({ neiroPlusMessages: [...s.neiroPlusMessages, msg] })),
  updateNeiroPlusMessage: (id, patch) =>
    set((s) => ({
      neiroPlusMessages: s.neiroPlusMessages.map((m) =>
        m.id === id ? { ...m, ...patch } : m
      ),
    })),
  setNeiroPlusActivePipeline: (p) => set({ neiroPlusActivePipeline: p }),
  clearNeiroPlus: () => set({ neiroPlusMessages: [], neiroPlusActivePipeline: null }),
}));

export function createMessageId(): string {
  return nanoid(10);
}
