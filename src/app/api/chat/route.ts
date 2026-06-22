import { NextRequest } from "next/server";
import { BASE_SYSTEM_PROMPT, buildThinkingInstruction } from "@/lib/system-prompt";
import { callModel } from "@/lib/providers";
import { getModelById, getWriterModels, getVisionModels } from "@/lib/models";

export const runtime = "nodejs";
export const maxDuration = 60;

interface IncomingAttachment {
  mimeType: string;
  dataUrl: string;
  name: string;
  kind: "image" | "document";
}

interface IncomingMessage {
  role: "user" | "assistant" | "system";
  content: string;
  attachments?: IncomingAttachment[];
}

interface ChatRequestBody {
  modelId: string;
  messages: IncomingMessage[];
  thinkingMode: boolean;
  searchMode: boolean;
}

function isValidModelId(id: unknown): id is string {
  return typeof id === "string" && id.length > 0 && id.length < 200;
}

function hasImageAttachment(messages: IncomingMessage[]): boolean {
  return messages.some((m) =>
    (m.attachments ?? []).some((a) => a.kind === "image")
  );
}

/**
 * Build the ordered chain of model IDs to try.
 *
 * Auto-vision routing: if any message has an image attachment and the
 * requested model doesn't support vision, prepend vision-capable models
 * so they are tried first. The user's chosen model is still included as
 * a fallback (it won't be able to "see" the image but can still answer
 * based on the text context).
 *
 * Auto-skip: the entire chain is tried in order — each model skipped on
 * 429 (rate limit), 408 (timeout), 503 (unavailable), or network error.
 */
function buildModelChain(requestedId: string, hasImages: boolean): string[] {
  let requestedModel;
  try {
    requestedModel = getModelById(requestedId);
  } catch {
    requestedModel = null;
  }

  const allWriters = getWriterModels().map((m) => m.id);
  const visionIds = getVisionModels().map((m) => m.id);

  // If there are images and the requested model can't see them,
  // put vision models at the front of the chain.
  const needsVisionFirst = hasImages && requestedModel && !requestedModel.supportsVision;

  const chain: string[] = [];
  if (needsVisionFirst) {
    for (const id of visionIds) {
      if (!chain.includes(id)) chain.push(id);
    }
  }
  if (!chain.includes(requestedId)) chain.push(requestedId);
  for (const id of allWriters) {
    if (!chain.includes(id)) chain.push(id);
  }
  // Ensure vision models are also available as later fallbacks
  // even if they weren't prepended.
  if (!needsVisionFirst) {
    for (const id of visionIds) {
      if (!chain.includes(id)) chain.push(id);
    }
  }

  return chain;
}

/** Status codes we auto-skip on (rate-limited, timeout, unavailable). */
const SKIP_STATUSES = new Set([408, 429, 503, 504]);

function toApiMessages(messages: IncomingMessage[], systemPrompt: string) {
  const out: Array<{
    role: string;
    content: string | Array<Record<string, unknown>>;
  }> = [{ role: "system", content: systemPrompt }];

  for (const msg of messages) {
    const images = (msg.attachments ?? []).filter((a) => a.kind === "image");
    const docs = (msg.attachments ?? []).filter((a) => a.kind === "document");

    let textContent = msg.content;
    if (docs.length > 0) {
      textContent += docs.map((d) => `\n\n[Attached document: ${d.name}]`).join("");
    }

    if (images.length > 0 && msg.role === "user") {
      const blocks: Array<Record<string, unknown>> = [
        { type: "text", text: textContent || "Describe this image." },
      ];
      for (const img of images) {
        blocks.push({ type: "image_url", image_url: { url: img.dataUrl } });
      }
      out.push({ role: msg.role, content: blocks });
    } else {
      out.push({ role: msg.role, content: textContent });
    }
  }

  return out;
}

export async function POST(req: NextRequest) {
  const hasAnyKey = process.env.OPENROUTER_API_KEY || process.env.NVIDIA_API_KEY;
  if (!hasAnyKey) {
    return new Response(
      JSON.stringify({ error: "No API key configured. Set OPENROUTER_API_KEY and/or NVIDIA_API_KEY in .env.local." }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  let body: ChatRequestBody;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body." }), {
      status: 400, headers: { "Content-Type": "application/json" },
    });
  }

  if (!isValidModelId(body.modelId)) {
    return new Response(JSON.stringify({ error: "Invalid modelId." }), {
      status: 400, headers: { "Content-Type": "application/json" },
    });
  }
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return new Response(JSON.stringify({ error: "messages must be a non-empty array." }), {
      status: 400, headers: { "Content-Type": "application/json" },
    });
  }
  if (body.messages.length > 200) {
    return new Response(JSON.stringify({ error: "Too many messages in history." }), {
      status: 400, headers: { "Content-Type": "application/json" },
    });
  }

  let systemPrompt = BASE_SYSTEM_PROMPT;
  if (body.thinkingMode) systemPrompt += `\n\n${buildThinkingInstruction()}`;

  const imagesPresent = hasImageAttachment(body.messages);
  const chain = buildModelChain(body.modelId, imagesPresent);
  const apiMessages = toApiMessages(body.messages, systemPrompt);

  const plugins: Array<Record<string, unknown>> = [];
  if (body.searchMode) plugins.push({ id: "web" });

  let upstream: Response | null = null;
  let lastErrorText = "";
  let lastErrorStatus = 502;
  let servedByModelId = body.modelId;

  try {
    for (const modelId of chain) {
      let model;
      try { model = getModelById(modelId); } catch { continue; }

      // For non-vision models serving an image request, strip image blocks
      // so the request doesn't fail — model still gets text context.
      const messagesForModel =
        imagesPresent && !model.supportsVision
          ? apiMessages.map((m) => {
              if (Array.isArray(m.content)) {
                const textOnly = (m.content as Array<Record<string, unknown>>)
                  .filter((b) => b.type === "text")
                  .map((b) => b.text as string)
                  .join(" ");
                return { ...m, content: textOnly };
              }
              return m;
            })
          : apiMessages;

      const result = await callModel({
        model,
        messages: messagesForModel,
        stream: true,
        temperature: 0.7,
        maxTokens: 8192,
        plugins,
        timeBudgetMs: 15_000,
      });

      if (result.ok && result.response?.body) {
        upstream = result.response;
        servedByModelId = result.servedByModelId;
        break;
      }

      lastErrorStatus = result.status ?? 502;
      lastErrorText = result.errorText ?? "Unknown error";

      // Only keep trying the chain on skip-eligible errors.
      if (!SKIP_STATUSES.has(lastErrorStatus)) break;
    }
  } catch (err) {
    return new Response(
      JSON.stringify({ error: `Provider error: ${(err as Error).message}` }),
      { status: 502, headers: { "Content-Type": "application/json" } }
    );
  }

  if (!upstream || !upstream.body) {
    return new Response(
      JSON.stringify({
        error: `All models skipped or failed (${lastErrorStatus}): ${lastErrorText || "Try again in a moment."}`,
      }),
      { status: lastErrorStatus, headers: { "Content-Type": "application/json" } }
    );
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      // Tells the client which model actually answered (may differ from requested).
      "X-Neiro-Model-Served": servedByModelId,
      // Signals to the client that auto-routing kicked in.
      "X-Neiro-Vision-Routed": imagesPresent && servedByModelId !== body.modelId ? "1" : "0",
    },
  });
}
