import { AIModel } from "@/types";
import { callModelForText } from "@/lib/providers";

export interface DraftResult {
  modelId: string;
  content: string;
  error?: string;
}

export interface CritiqueResult {
  modelId: string; // author of the original draft being revised
  critiquedBy: string; // model that wrote the critique
  critique: string;
  revisedContent: string;
  error?: string;
}

export interface SynthesisResult {
  content: string;
  error?: string;
}

const DRAFT_SYSTEM_PROMPT = `You are one of several independent AI assistants asked to answer the same user request. Write your own complete, high-quality answer. Do not mention other AIs or hedge about being "one of several" — just answer directly and thoroughly, as if you were the only assistant responding. If the request calls for code, write complete runnable code with no placeholders.`;

const CRITIQUE_SYSTEM_PROMPT = `You are reviewing another AI's draft answer to a user's request. Be specific and substantive:
1. Identify concrete weaknesses, errors, missing edge cases, or unclear parts.
2. If the draft has code, check correctness and completeness.
3. Keep the critique focused — a few sharp points, not a generic review.
Respond with ONLY the critique (3-6 sentences or bullet points). Do not rewrite the answer here.`;

const REVISE_SYSTEM_PROMPT = `You wrote a draft answer to a user's request, and received a critique of it from another reviewer. Produce an improved, complete final version of your answer that addresses the valid points in the critique. If the critique is wrong about something, you may keep your original approach — use your judgment. Output ONLY the revised answer, not a description of what changed.`;

const JUDGE_SYSTEM_PROMPT = `You are the Moderator/Judge in a multi-AI roundtable. Several AI assistants each produced a revised answer to the same user request, after receiving peer critique. Your job:
1. Compare the revised answers for correctness, completeness, and quality.
2. Keep what is valid and useful; discard anything incorrect, redundant, or weaker.
3. Synthesize ONE final, polished answer that represents the best combined output.
4. If the request involves code, the final answer must contain complete, runnable code with no placeholders — merge the best parts of each revision, don't just pick one verbatim.
Output ONLY the final answer for the user. Do not describe your judging process, do not mention "Model A/B/C" or which AI said what — write as if you are answering the user's original request directly.`;

/**
 * Stage 1: every writer model produces an independent draft, in parallel,
 * with no visibility into each other's output.
 */
export async function runDraftStage(
  models: AIModel[],
  userPrompt: string,
  attachmentContext: string
): Promise<DraftResult[]> {
  const results = await Promise.all(
    models.map(async (model) => {
      const content = attachmentContext
        ? `${userPrompt}\n\n${attachmentContext}`
        : userPrompt;

      const { content: text, error } = await callModelForText({
        model,
        messages: [
          { role: "system", content: DRAFT_SYSTEM_PROMPT },
          { role: "user", content },
        ],
        temperature: 0.7,
        maxTokens: 2048,
        timeBudgetMs: 18_000,
      });

      return { modelId: model.id, content: text, error };
    })
  );

  return results;
}

/**
 * Stage 2: cross-evaluation. Each draft is critiqued by a different
 * model (round-robin pairing among the writers), then the original
 * author revises based on that critique.
 */
export async function runCritiqueStage(
  models: AIModel[],
  drafts: DraftResult[],
  userPrompt: string
): Promise<CritiqueResult[]> {
  const validDrafts = drafts.filter((d) => !d.error && d.content.trim().length > 0);
  if (validDrafts.length < 2) {
    // Not enough material to cross-critique; skip straight to "revision = draft".
    return validDrafts.map((d) => ({
      modelId: d.modelId,
      critiquedBy: d.modelId,
      critique: "(skipped — insufficient drafts to cross-evaluate)",
      revisedContent: d.content,
    }));
  }

  const modelById = new Map(models.map((m) => [m.id, m]));

  const results = await Promise.all(
    validDrafts.map(async (draft, index) => {
      // Pair with the next draft in the list (wrap around) as the critic.
      const critic = validDrafts[(index + 1) % validDrafts.length];
      const criticModel = modelById.get(critic.modelId);
      const authorModel = modelById.get(draft.modelId);

      if (!criticModel || !authorModel) {
        return {
          modelId: draft.modelId,
          critiquedBy: critic.modelId,
          critique: "",
          revisedContent: draft.content,
          error: "Model not found for critique pairing.",
        };
      }

      const critiqueResp = await callModelForText({
        model: criticModel,
        messages: [
          { role: "system", content: CRITIQUE_SYSTEM_PROMPT },
          {
            role: "user",
            content: `Original user request: ${userPrompt}\n\nDraft answer to critique:\n${draft.content}`,
          },
        ],
        temperature: 0.6,
        maxTokens: 600,
        timeBudgetMs: 15_000,
      });

      if (critiqueResp.error || !critiqueResp.content.trim()) {
        return {
          modelId: draft.modelId,
          critiquedBy: critic.modelId,
          critique: critiqueResp.content || "(critique unavailable)",
          revisedContent: draft.content,
          error: critiqueResp.error,
        };
      }

      const revisionResp = await callModelForText({
        model: authorModel,
        messages: [
          { role: "system", content: REVISE_SYSTEM_PROMPT },
          {
            role: "user",
            content: `Original user request: ${userPrompt}\n\nYour original draft:\n${draft.content}\n\nCritique received:\n${critiqueResp.content}`,
          },
        ],
        temperature: 0.6,
        maxTokens: 2048,
        timeBudgetMs: 18_000,
      });

      return {
        modelId: draft.modelId,
        critiquedBy: critic.modelId,
        critique: critiqueResp.content,
        revisedContent: revisionResp.content || draft.content,
        error: revisionResp.error,
      };
    })
  );

  return results;
}

/**
 * Stage 3: synthesis. The judge model reads all revised answers and
 * produces one final answer.
 */
export async function runSynthesisStage(
  judgeModel: AIModel,
  critiques: CritiqueResult[],
  userPrompt: string
): Promise<SynthesisResult> {
  const validRevisions = critiques.filter((c) => c.revisedContent.trim().length > 0);

  if (validRevisions.length === 0) {
    return { content: "", error: "No valid revisions to synthesize." };
  }

  if (validRevisions.length === 1) {
    // Nothing to compare against; the judge still polishes the single answer.
    const { content, error } = await callModelForText({
      model: judgeModel,
      messages: [
        { role: "system", content: JUDGE_SYSTEM_PROMPT },
        {
          role: "user",
          content: `User request: ${userPrompt}\n\nOnly one revised answer was available:\n${validRevisions[0].revisedContent}\n\nPolish and finalize this answer for the user.`,
        },
      ],
      temperature: 0.5,
      maxTokens: 4096,
      timeBudgetMs: 20_000,
    });
    return { content: content || validRevisions[0].revisedContent, error };
  }

  const combined = validRevisions
    .map((c, i) => `--- Revised Answer ${i + 1} ---\n${c.revisedContent}`)
    .join("\n\n");

  const { content, error } = await callModelForText({
    model: judgeModel,
    messages: [
      { role: "system", content: JUDGE_SYSTEM_PROMPT },
      { role: "user", content: `User request: ${userPrompt}\n\n${combined}` },
    ],
    temperature: 0.5,
    maxTokens: 4096,
    timeBudgetMs: 25_000,
  });

  return { content, error };
}
