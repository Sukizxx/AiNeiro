import { NextRequest } from "next/server";
import { getModelById, getWriterModels, getJudgeModel } from "@/lib/models";
import { runDraftStage, runCritiqueStage, runSynthesisStage, DraftResult, CritiqueResult } from "@/lib/pipeline";

export const runtime = "nodejs";
export const maxDuration = 60;

interface DraftStageBody {
  stage: "draft";
  prompt: string;
  attachmentContext?: string;
  participantModelIds?: string[]; // defaults to all writer models
}

interface CritiqueStageBody {
  stage: "critique";
  prompt: string;
  drafts: DraftResult[];
  participantModelIds?: string[];
}

interface SynthesisStageBody {
  stage: "synthesis";
  prompt: string;
  critiques: CritiqueResult[];
  judgeModelId?: string;
}

type PipelineRequestBody = DraftStageBody | CritiqueStageBody | SynthesisStageBody;

function jsonError(message: string, status: number) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export async function POST(req: NextRequest) {
  const hasAnyKey = process.env.OPENROUTER_API_KEY || process.env.NVIDIA_API_KEY;
  if (!hasAnyKey) {
    return jsonError(
      "No API key configured on the server. Set OPENROUTER_API_KEY and/or NVIDIA_API_KEY.",
      500
    );
  }

  let body: PipelineRequestBody;
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  if (!body.prompt || typeof body.prompt !== "string" || !body.prompt.trim()) {
    return jsonError("prompt is required.", 400);
  }
  if (body.prompt.length > 50_000) {
    return jsonError("prompt is too long.", 400);
  }

  try {
    if (body.stage === "draft") {
      const writerModels = body.participantModelIds?.length
        ? body.participantModelIds.map((id) => getModelById(id))
        : getWriterModels();

      if (writerModels.length === 0) {
        return jsonError("No writer models available.", 500);
      }

      const drafts = await runDraftStage(
        writerModels,
        body.prompt,
        body.attachmentContext ?? ""
      );
      return new Response(JSON.stringify({ drafts }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (body.stage === "critique") {
      if (!Array.isArray(body.drafts) || body.drafts.length === 0) {
        return jsonError("drafts is required and must be non-empty.", 400);
      }
      const writerModels = body.participantModelIds?.length
        ? body.participantModelIds.map((id) => getModelById(id))
        : getWriterModels();

      const critiques = await runCritiqueStage(writerModels, body.drafts, body.prompt);
      return new Response(JSON.stringify({ critiques }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (body.stage === "synthesis") {
      if (!Array.isArray(body.critiques) || body.critiques.length === 0) {
        return jsonError("critiques is required and must be non-empty.", 400);
      }
      const judgeModel = body.judgeModelId ? getModelById(body.judgeModelId) : getJudgeModel();

      const result = await runSynthesisStage(judgeModel, body.critiques, body.prompt);
      return new Response(
        JSON.stringify({ content: result.content, error: result.error, judgeModelId: judgeModel.id }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    return jsonError("Unknown stage.", 400);
  } catch (err) {
    return jsonError(`Pipeline error: ${(err as Error).message}`, 502);
  }
}
