"use client";

import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, Gavel, Sparkles } from "lucide-react";
import { PipelineSession } from "@/types";
import { getModelById } from "@/lib/models";
import { MarkdownRenderer } from "./MarkdownRenderer";

const EASE = [0.16, 1, 0.3, 1] as const;

interface PipelineStageViewProps {
  session: PipelineSession;
}

export function PipelineStageView({ session }: PipelineStageViewProps) {
  return (
    <div className="flex flex-col gap-6">
      <StageHeader
        index={1}
        title="Draft Mandiri"
        subtitle="Tiap AI menjawab sendiri-sendiri, tanpa lihat jawaban lain"
        active={session.stage === "draft"}
        done={["critique", "synthesis", "done"].includes(session.stage)}
      />
      {session.drafts.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {session.participantModelIds.map((modelId) => {
            const draft = session.drafts.find((d) => d.modelId === modelId);
            return <DraftCard key={modelId} modelId={modelId} draft={draft} />;
          })}
        </div>
      )}

      <StageHeader
        index={2}
        title="Kritik & Revisi"
        subtitle="Saling mengkritik kelemahan, lalu memperbaiki jawaban"
        active={session.stage === "critique"}
        done={["synthesis", "done"].includes(session.stage)}
      />
      {session.critiques.length > 0 && (
        <div className="flex flex-col gap-3">
          {session.critiques.map((c) => (
            <CritiqueCard key={`${c.modelId}-${c.critiquedBy}`} critique={c} />
          ))}
        </div>
      )}

      <StageHeader
        index={3}
        title="Konsensus & Sintesis"
        subtitle={`${getModelById(session.judgeModelId).shortLabel} menyaring & merangkum jawaban final`}
        active={session.stage === "synthesis"}
        done={session.stage === "done"}
        icon={<Gavel size={14} />}
      />
      {(session.isJudgeThinking || session.finalAnswer) && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: EASE }}
          className="rounded-2xl border border-text-bright/20 bg-surface px-4 py-4"
        >
          <div className="mb-2 flex items-center gap-2">
            <Sparkles size={14} className="text-text-bright" />
            <span className="text-xs font-semibold text-text-bright">
              Jawaban Final — {getModelById(session.judgeModelId).shortLabel}
            </span>
          </div>
          {session.isJudgeThinking && !session.finalAnswer ? (
            <JudgeThinkingDots />
          ) : (
            <MarkdownRenderer content={session.finalAnswer} />
          )}
        </motion.div>
      )}

      {session.error && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="rounded-lg border border-border bg-surface px-3 py-2 text-xs text-muted"
        >
          {session.error}
        </motion.p>
      )}
    </div>
  );
}

function StageHeader({
  index,
  title,
  subtitle,
  active,
  done,
  icon,
}: {
  index: number;
  title: string;
  subtitle: string;
  active: boolean;
  done: boolean;
  icon?: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: active || done ? 1 : 0.35, x: 0 }}
      transition={{ duration: 0.3, ease: EASE }}
      className="flex items-center gap-3"
    >
      <motion.div
        animate={active ? { scale: [1, 1.1, 1] } : {}}
        transition={{ duration: 1.4, repeat: active ? Infinity : 0, ease: "easeInOut" }}
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${
          done
            ? "border-text-bright bg-text-bright text-void"
            : active
              ? "border-text-bright text-text-bright"
              : "border-border text-muted"
        }`}
      >
        {icon ?? index}
      </motion.div>
      <div className="min-w-0">
        <p className={`text-sm font-medium ${active || done ? "text-text-bright" : "text-muted"}`}>
          {title}
        </p>
        <p className="text-xs text-muted-dim">{subtitle}</p>
      </div>
    </motion.div>
  );
}

function DraftCard({
  modelId,
  draft,
}: {
  modelId: string;
  draft?: { content: string; error?: string };
}) {
  const model = getModelById(modelId);
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: EASE }}
      className="rounded-xl border border-border bg-surface px-3.5 py-3"
    >
      <div className="mb-1.5 flex items-center gap-2">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-surface-raised text-[10px] font-semibold text-text-bright">
          {model.shortLabel.charAt(0)}
        </span>
        <span className="text-xs font-medium text-muted">{model.shortLabel}</span>
      </div>
      {!draft ? (
        <ThinkingDots />
      ) : draft.error ? (
        <p className="text-xs text-muted-dim">[gagal: {draft.error}]</p>
      ) : (
        <div className="max-h-40 overflow-y-auto text-xs leading-relaxed text-text">
          <MarkdownRenderer content={draft.content} />
        </div>
      )}
    </motion.div>
  );
}

function CritiqueCard({
  critique,
}: {
  critique: { modelId: string; critiquedBy: string; critique: string; revisedContent: string };
}) {
  const author = getModelById(critique.modelId);
  const critic = getModelById(critique.critiquedBy);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: EASE }}
      className="rounded-xl border border-border bg-surface px-3.5 py-3"
    >
      <div className="mb-2 flex items-center gap-1.5 text-xs text-muted">
        <span className="font-medium text-text-bright">{critic.shortLabel}</span>
        <span>mengkritik</span>
        <span className="font-medium text-text-bright">{author.shortLabel}</span>
        <ArrowRight size={11} className="mx-0.5 text-muted-dim" />
        <span>{author.shortLabel} merevisi</span>
      </div>
      <details className="group">
        <summary className="cursor-pointer text-xs text-muted-dim transition-colors hover:text-muted">
          Lihat kritik
        </summary>
        <p className="mt-1.5 border-l-2 border-border-soft pl-2.5 text-xs leading-relaxed text-muted-dim">
          {critique.critique}
        </p>
      </details>
      <div className="mt-2 max-h-32 overflow-y-auto text-xs leading-relaxed text-text">
        <MarkdownRenderer content={critique.revisedContent} />
      </div>
    </motion.div>
  );
}

function ThinkingDots() {
  return (
    <div className="flex items-center gap-1 py-1">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="h-1.5 w-1.5 rounded-full bg-muted"
          animate={{ opacity: [0.25, 1, 0.25] }}
          transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }}
        />
      ))}
    </div>
  );
}

function JudgeThinkingDots() {
  return (
    <div className="flex items-center gap-2 py-1">
      <AnimatePresence>
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="h-2 w-2 rounded-full bg-text-bright"
            animate={{ opacity: [0.2, 1, 0.2], scale: [0.85, 1, 0.85] }}
            transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.18 }}
          />
        ))}
      </AnimatePresence>
      <span className="text-xs text-muted">Menyaring jawaban terbaik…</span>
    </div>
  );
}
