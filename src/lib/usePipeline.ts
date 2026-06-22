import { PipelineSession, PipelineDraft, PipelineCritique, AIModel } from "@/types";
import { getWriterModels, getJudgeModel } from "@/lib/models";

interface RunPipelineOptions {
  prompt: string;
  attachmentContext?: string;
  visible: boolean;
  participantModelIds?: string[];
  judgeModelId?: string;
  onUpdate: (session: PipelineSession) => void;
  signal?: AbortSignal;
}

function isAborted(signal?: AbortSignal) {
  return !!signal?.aborted;
}

/**
 * Runs the full 3-stage pipeline (Draft -> Critique -> Synthesis),
 * calling onUpdate after each meaningful state change so the UI can
 * render live progress (Diskusi AI) or just wait for the final result
 * (NeiroPlus, whose UI ignores intermediate onUpdate calls).
 */
export async function runPipeline(
  sessionId: string,
  options: RunPipelineOptions
): Promise<PipelineSession> {
  const allWriters = getWriterModels();
  const participantModels: AIModel[] = options.participantModelIds?.length
    ? (options.participantModelIds
        .map((id) => allWriters.find((m) => m.id === id))
        .filter(Boolean) as AIModel[])
    : allWriters;
  const judgeModel: AIModel = options.judgeModelId
    ? allWriters.find((m) => m.id === options.judgeModelId) ?? getJudgeModel()
    : getJudgeModel();

  const participantIds = participantModels.map((m) => m.id);

  let session: PipelineSession = {
    id: sessionId,
    prompt: options.prompt,
    participantModelIds: participantIds,
    judgeModelId: judgeModel.id,
    stage: "draft",
    drafts: [],
    critiques: [],
    finalAnswer: "",
    isJudgeThinking: false,
    startedAt: Date.now(),
    visible: options.visible,
  };
  options.onUpdate(session);

  if (isAborted(options.signal)) {
    return { ...session, stage: "idle" };
  }

  // ---- Stage 1: Draft ----
  let draftJson: { drafts: PipelineDraft[] };
  try {
    const draftRes = await fetch("/api/pipeline", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stage: "draft",
        prompt: options.prompt,
        attachmentContext: options.attachmentContext ?? "",
        participantModelIds: participantIds,
      }),
      signal: options.signal,
    });
    if (!draftRes.ok) {
      const err = await draftRes.json().catch(() => ({ error: "Draft stage failed." }));
      session = { ...session, stage: "error", error: err.error };
      options.onUpdate(session);
      return session;
    }
    draftJson = await draftRes.json();
  } catch (err) {
    if ((err as Error).name === "AbortError") return { ...session, stage: "idle" };
    session = { ...session, stage: "error", error: (err as Error).message };
    options.onUpdate(session);
    return session;
  }

  session = {
    ...session,
    drafts: draftJson.drafts.map((d) => ({ ...d, isThinking: false })),
    stage: "critique",
  };
  options.onUpdate(session);

  if (isAborted(options.signal)) return { ...session, stage: "idle" };

  // ---- Stage 2: Critique & Revise ----
  let critiqueJson: { critiques: PipelineCritique[] };
  try {
    const critiqueRes = await fetch("/api/pipeline", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stage: "critique",
        prompt: options.prompt,
        drafts: draftJson.drafts,
        participantModelIds: participantIds,
      }),
      signal: options.signal,
    });
    if (!critiqueRes.ok) {
      const err = await critiqueRes.json().catch(() => ({ error: "Critique stage failed." }));
      session = { ...session, stage: "error", error: err.error };
      options.onUpdate(session);
      return session;
    }
    critiqueJson = await critiqueRes.json();
  } catch (err) {
    if ((err as Error).name === "AbortError") return { ...session, stage: "idle" };
    session = { ...session, stage: "error", error: (err as Error).message };
    options.onUpdate(session);
    return session;
  }

  session = {
    ...session,
    critiques: critiqueJson.critiques.map((c) => ({ ...c, isThinking: false })),
    stage: "synthesis",
    isJudgeThinking: true,
  };
  options.onUpdate(session);

  if (isAborted(options.signal)) return { ...session, stage: "idle" };

  // ---- Stage 3: Synthesis (Judge) ----
  try {
    const synthRes = await fetch("/api/pipeline", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stage: "synthesis",
        prompt: options.prompt,
        critiques: critiqueJson.critiques,
        judgeModelId: judgeModel.id,
      }),
      signal: options.signal,
    });
    if (!synthRes.ok) {
      const err = await synthRes.json().catch(() => ({ error: "Synthesis stage failed." }));
      session = { ...session, stage: "error", error: err.error, isJudgeThinking: false };
      options.onUpdate(session);
      return session;
    }
    const synthJson = await synthRes.json();
    session = {
      ...session,
      finalAnswer: synthJson.content || "",
      stage: synthJson.error ? "error" : "done",
      error: synthJson.error,
      isJudgeThinking: false,
      finishedAt: Date.now(),
    };
    options.onUpdate(session);
    return session;
  } catch (err) {
    if ((err as Error).name === "AbortError") return { ...session, stage: "idle" };
    session = { ...session, stage: "error", error: (err as Error).message, isJudgeThinking: false };
    options.onUpdate(session);
    return session;
  }
}
