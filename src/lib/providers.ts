import { AIModel } from "@/types";

const NIM_BASE_URL = "https://integrate.api.nvidia.com/v1";
const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

export interface CompletionMessage {
  role: string;
  content: string | Array<Record<string, unknown>>;
}

export interface CompletionParams {
  model: AIModel;
  messages: CompletionMessage[];
  temperature?: number;
  maxTokens?: number;
  stream?: boolean;
  plugins?: Array<Record<string, unknown>>;
  /** Caps total wall-clock time spent retrying/falling back, in ms. */
  timeBudgetMs?: number;
}

export interface CompletionResult {
  ok: boolean;
  response?: Response;
  errorText?: string;
  status?: number;
  /** Which model id actually served the request (may differ if NIM fell back to OpenRouter). */
  servedByModelId: string;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callNimOnce(
  apiKey: string,
  modelId: string,
  params: CompletionParams
): Promise<Response> {
  return fetch(`${NIM_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: modelId,
      messages: params.messages,
      temperature: params.temperature ?? 0.7,
      top_p: 0.95,
      max_tokens: params.maxTokens ?? 4096,
      stream: params.stream ?? false,
    }),
  });
}

async function callOpenRouterOnce(
  apiKey: string,
  modelId: string,
  params: CompletionParams
): Promise<Response> {
  return fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://neiroai.app",
      "X-Title": "NeiroAI",
    },
    body: JSON.stringify({
      model: modelId,
      messages: params.messages,
      temperature: params.temperature ?? 0.7,
      max_tokens: params.maxTokens ?? 4096,
      stream: params.stream ?? false,
      ...(params.plugins && params.plugins.length > 0 ? { plugins: params.plugins } : {}),
    }),
  });
}

/**
 * Calls a model through its registered provider, retrying on 429 with
 * backoff, and falling back to the OpenRouter-hosted copy of the same
 * model (if configured) when the primary provider keeps failing.
 *
 * Single entry point both the streaming /api/chat route and the
 * non-streaming pipeline orchestrator use, so retry/fallback behavior
 * stays consistent everywhere.
 */
export async function callModel(params: CompletionParams): Promise<CompletionResult> {
  const { model } = params;
  const maxRetries = 2;
  const baseDelayMs = 1000;
  const deadline = Date.now() + (params.timeBudgetMs ?? 20_000);

  async function tryProvider(
    provider: "nvidia-nim" | "openrouter",
    modelId: string
  ): Promise<{ res: Response; status: number } | { status: number; errorText: string }> {
    const apiKey =
      provider === "nvidia-nim"
        ? process.env.NVIDIA_API_KEY
        : process.env.OPENROUTER_API_KEY;

    if (!apiKey) {
      return { status: 500, errorText: `Missing API key for provider: ${provider}` };
    }

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      if (Date.now() > deadline) {
        return { status: 408, errorText: "Time budget exceeded while retrying." };
      }

      const res =
        provider === "nvidia-nim"
          ? await callNimOnce(apiKey, modelId, params)
          : await callOpenRouterOnce(apiKey, modelId, params);

      if (res.status !== 429) {
        return { res, status: res.status };
      }

      if (attempt < maxRetries) {
        const retryAfterHeader = res.headers.get("retry-after");
        const delayMs = retryAfterHeader
          ? Number(retryAfterHeader) * 1000
          : baseDelayMs * 2 ** attempt;
        await sleep(Math.min(delayMs, 6000));
      } else {
        const errorText = await res.text().catch(() => "Rate limited.");
        return { status: 429, errorText };
      }
    }

    return { status: 429, errorText: "Rate limited after retries." };
  }

  const primaryResult = await tryProvider(model.provider, model.id);

  if ("res" in primaryResult && primaryResult.res.ok) {
    return { ok: true, response: primaryResult.res, servedByModelId: model.id };
  }

  if (model.fallbackOpenRouterId) {
    const fallbackResult = await tryProvider("openrouter", model.fallbackOpenRouterId);
    if ("res" in fallbackResult && fallbackResult.res.ok) {
      return {
        ok: true,
        response: fallbackResult.res,
        servedByModelId: model.fallbackOpenRouterId,
      };
    }
    const errorText =
      "errorText" in fallbackResult
        ? fallbackResult.errorText
        : await fallbackResult.res.text().catch(() => "Unknown error.");
    return {
      ok: false,
      status: fallbackResult.status,
      errorText: `Primary (${model.id}) and fallback (${model.fallbackOpenRouterId}) both failed: ${errorText}`,
      servedByModelId: model.id,
    };
  }

  const errorText =
    "errorText" in primaryResult
      ? primaryResult.errorText
      : await primaryResult.res.text().catch(() => "Unknown error.");
  return {
    ok: false,
    status: primaryResult.status,
    errorText,
    servedByModelId: model.id,
  };
}

/** Convenience wrapper for non-streaming calls that just need the text content. */
export async function callModelForText(
  params: Omit<CompletionParams, "stream">
): Promise<{ content: string; servedByModelId: string; error?: string }> {
  const result = await callModel({ ...params, stream: false });

  if (!result.ok || !result.response) {
    return {
      content: "",
      servedByModelId: result.servedByModelId,
      error: result.errorText || `Request failed (${result.status ?? "unknown"}).`,
    };
  }

  try {
    const data = await result.response.json();
    const content: string = data?.choices?.[0]?.message?.content ?? "";
    return { content, servedByModelId: result.servedByModelId };
  } catch {
    return {
      content: "",
      servedByModelId: result.servedByModelId,
      error: "Failed to parse model response.",
    };
  }
}
