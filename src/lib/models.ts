import { AIModel } from "@/types";

/**
 * Curated model registry (verified June 2026).
 *
 * Two providers:
 * - "openrouter": all OpenRouter ":free" slugs, called via /api/chat
 *   (OPENROUTER_API_KEY).
 * - "nvidia-nim": NVIDIA's own hosted endpoint at integrate.api.nvidia.com,
 *   called directly (NVIDIA_API_KEY). Falls back to the OpenRouter-hosted
 *   copy of the same model (fallbackOpenRouterId) if NIM is rate-limited.
 *
 * Free model availability shifts upstream without notice — if an id 404s,
 * swap the slug here, the rest of the app reads from this file only.
 */
export const AI_MODELS: AIModel[] = [
  {
    id: "qwen/qwen3-coder:free",
    label: "Qwen3 Coder",
    shortLabel: "Qwen3",
    description: "Strongest free coding model — 1M context, agentic tool use.",
    supportsVision: false,
    supportsReasoning: false,
    contextWindow: 1_000_000,
    provider: "openrouter",
    roles: ["writer"],
  },
  {
    id: "openai/gpt-oss-120b:free",
    label: "GPT-OSS 120B",
    shortLabel: "GPT-OSS",
    description: "OpenAI's open-weight 117B MoE model — strong general reasoning.",
    supportsVision: false,
    supportsReasoning: true,
    contextWindow: 128_000,
    provider: "openrouter",
    roles: ["writer"],
  },
  {
    id: "google/gemini-2.0-flash-exp:free",
    label: "Gemini 2.0 Flash",
    shortLabel: "Gemini",
    description: "Google's fastest free Gemini — strong general + vision capability.",
    supportsVision: true,
    supportsReasoning: false,
    contextWindow: 1_000_000,
    provider: "openrouter",
    roles: ["writer", "vision"],
  },
  {
    id: "deepseek/deepseek-r1:free",
    label: "DeepSeek R1",
    shortLabel: "DeepSeek",
    description: "Top free reasoning model with native chain-of-thought.",
    supportsVision: false,
    supportsReasoning: true,
    contextWindow: 128_000,
    provider: "openrouter",
    roles: ["writer"],
  },
  {
    id: "meta-llama/llama-3.3-70b-instruct:free",
    label: "Llama 3.3 70B",
    shortLabel: "Llama 3.3",
    description: "Balanced general-purpose model from Meta.",
    supportsVision: false,
    supportsReasoning: false,
    contextWindow: 128_000,
    provider: "openrouter",
    roles: ["writer"],
  },
  {
    id: "google/gemma-3-12b-it:free",
    label: "Gemma 3 12B",
    shortLabel: "Gemma 3",
    description: "Fast, lightweight general-purpose model from Google.",
    supportsVision: false,
    supportsReasoning: false,
    contextWindow: 128_000,
    provider: "openrouter",
    roles: ["writer"],
  },
  {
    id: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
    label: "Nemotron 3 Nano Omni",
    shortLabel: "Nemotron VL",
    description: "Vision-capable Nemotron — reads images, documents, and screenshots.",
    supportsVision: true,
    supportsReasoning: true,
    contextWindow: 128_000,
    provider: "nvidia-nim",
    fallbackOpenRouterId: "nvidia/nemotron-nano-12b-v2-vl:free",
    roles: ["writer", "vision"],
  },
  {
    id: "nvidia/nemotron-3-ultra-550b-a55b",
    label: "Nemotron 3 Ultra",
    shortLabel: "Nemotron",
    description: "NVIDIA's flagship reasoning model — acts as Judge/Moderator in NeiroPlus.",
    supportsVision: false,
    supportsReasoning: true,
    contextWindow: 1_000_000,
    provider: "nvidia-nim",
    fallbackOpenRouterId: "nvidia/nemotron-3-super:free",
    roles: ["writer", "judge"],
  },
];

export const DEFAULT_MODEL_ID = AI_MODELS[0].id;

export function getModelById(id: string): AIModel {
  const found = AI_MODELS.find((m) => m.id === id);
  if (!found) {
    throw new Error(`Unknown model id: ${id}`);
  }
  return found;
}

export function getVisionCapableModel(): AIModel {
  return AI_MODELS.find((m) => m.supportsVision) ?? AI_MODELS[0];
}

/** All models that support image input, in priority order. */
export function getVisionModels(): AIModel[] {
  return AI_MODELS.filter((m) => m.supportsVision && m.roles.includes("vision"));
}

/** All models eligible to write an initial draft in NeiroPlus / Diskusi AI. */
export function getWriterModels(): AIModel[] {
  return AI_MODELS.filter((m) => m.roles.includes("writer"));
}

/** The model used as Judge/Moderator in the synthesis stage. */
export function getJudgeModel(): AIModel {
  return (
    AI_MODELS.find((m) => m.roles.includes("judge")) ??
    AI_MODELS[AI_MODELS.length - 1]
  );
}
