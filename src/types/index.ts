export type MessageRole = "user" | "assistant" | "system";

export interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string; // base64 data URL, kept in-memory only
  kind: "image" | "document";
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  attachments?: Attachment[];
  modelId?: string;
  thinking?: string; // extended reasoning trace, if model/provider returns one
  isThinking?: boolean; // true while a response is still streaming/generating
  createdAt: number;
  error?: string;
}

export type ModelProvider = "openrouter" | "nvidia-nim";
export type ModelRole = "writer" | "judge" | "vision";

export interface AIModel {
  id: string; // canonical model slug used internally and in NIM's case, sent as-is
  label: string; // display name
  shortLabel: string; // for compact UI (avatars, discussion panel)
  description: string;
  supportsVision: boolean;
  supportsReasoning: boolean;
  contextWindow: number;
  provider: ModelProvider;
  /** OpenRouter slug to use as a fallback when the primary provider is rate-limited/unavailable. */
  fallbackOpenRouterId?: string;
  /** Roles this model is eligible for in NeiroPlus / Diskusi AI pipelines. */
  roles: ModelRole[];
}

export type AppMode = "chat" | "discuss" | "neiroplus";

export interface DiscussionTurn {
  id: string;
  modelId: string;
  content: string;
  isThinking: boolean;
  createdAt: number;
}

export interface DiscussionSession {
  id: string;
  topic: string;
  participantModelIds: string[];
  turns: DiscussionTurn[];
  status: "idle" | "running" | "done" | "error";
  maxRounds: number;
  currentRound: number;
}

/** -------- 3-stage pipeline (shared by NeiroPlus and the new Diskusi AI) -------- */

export type PipelineStageName = "draft" | "critique" | "synthesis";

export interface PipelineDraft {
  modelId: string;
  content: string;
  isThinking: boolean;
  error?: string;
}

export interface PipelineCritique {
  modelId: string; // who is being critiqued
  critiquedBy: string; // who wrote the critique
  critique: string;
  revisedContent: string;
  isThinking: boolean;
  error?: string;
}

export interface PipelineSession {
  id: string;
  prompt: string;
  participantModelIds: string[];
  judgeModelId: string;
  stage: PipelineStageName | "done" | "idle" | "error";
  drafts: PipelineDraft[];
  critiques: PipelineCritique[];
  finalAnswer: string;
  isJudgeThinking: boolean;
  startedAt: number;
  finishedAt?: number;
  visible: boolean; // true = Diskusi AI (shown live), false = NeiroPlus (background)
  error?: string;
}

