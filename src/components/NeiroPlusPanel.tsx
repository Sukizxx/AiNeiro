"use client";

import { useRef, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Clock, Sparkles } from "lucide-react";
import { useNeiroStore, createMessageId } from "@/lib/store";
import { ChatMessage, Attachment } from "@/types";
import { MessageBubble } from "./MessageBubble";
import { Composer } from "./Composer";
import { BreathingCore } from "./BreathingCore";
import { runPipeline } from "@/lib/usePipeline";
import { getJudgeModel } from "@/lib/models";
import { nanoid } from "nanoid";
import { HeaderMenu } from "./HeaderMenu";

const EASE = [0.16, 1, 0.3, 1] as const;

export function NeiroPlusPanel() {
  const messages = useNeiroStore((s) => s.neiroPlusMessages);
  const addMessage = useNeiroStore((s) => s.addNeiroPlusMessage);
  const updateMessage = useNeiroStore((s) => s.updateNeiroPlusMessage);
  const activePipeline = useNeiroStore((s) => s.neiroPlusActivePipeline);
  const setActivePipeline = useNeiroStore((s) => s.setNeiroPlusActivePipeline);
  const pendingAttachments = useNeiroStore((s) => s.pendingAttachments);
  const clearPendingAttachments = useNeiroStore((s) => s.clearPendingAttachments);
  const isGenerating = useNeiroStore((s) => s.isGenerating);
  const setIsGenerating = useNeiroStore((s) => s.setIsGenerating);
  const clearNeiroPlus = useNeiroStore((s) => s.clearNeiroPlus);

  const scrollRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [streamError, setStreamError] = useState<string | null>(null);
  const judgeModel = getJudgeModel();

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, activePipeline?.stage]);

  async function handleSend(text: string) {
    setStreamError(null);
    const attachments: Attachment[] = [...pendingAttachments];
    const userMsg: ChatMessage = {
      id: createMessageId(),
      role: "user",
      content: text,
      attachments,
      createdAt: Date.now(),
    };
    addMessage(userMsg);
    clearPendingAttachments();

    const assistantId = createMessageId();
    addMessage({
      id: assistantId,
      role: "assistant",
      content: "",
      modelId: judgeModel.id,
      isThinking: true,
      createdAt: Date.now(),
    });
    setIsGenerating(true);

    const controller = new AbortController();
    abortRef.current = controller;

    const attachmentContext =
      attachments.length > 0
        ? `[User attached ${attachments.length} file(s): ${attachments.map((a) => a.name).join(", ")}]`
        : "";

    try {
      const final = await runPipeline(nanoid(8), {
        prompt: text,
        attachmentContext,
        visible: false,
        onUpdate: (session) => setActivePipeline(session),
        signal: controller.signal,
      });

      if (final.stage === "done") {
        updateMessage(assistantId, {
          content: final.finalAnswer,
          isThinking: false,
        });
      } else if (final.stage === "error") {
        updateMessage(assistantId, {
          isThinking: false,
          error: final.error || "NeiroPlus pipeline failed.",
        });
        setStreamError(final.error || "NeiroPlus pipeline failed.");
      } else {
        updateMessage(assistantId, { isThinking: false });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong.";
      setStreamError(message);
      updateMessage(assistantId, { isThinking: false, error: message });
    } finally {
      setIsGenerating(false);
      setActivePipeline(null);
      abortRef.current = null;
    }
  }

  function handleStop() {
    abortRef.current?.abort();
    setIsGenerating(false);
    setActivePipeline(null);
  }

  return (
    <div className="flex h-full flex-1 flex-col">
      <header className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2">
          <Sparkles size={15} className="text-text-bright" />
          <div>
            <p className="text-sm font-medium text-text-bright">NeiroPlus</p>
            <p className="flex items-center gap-1 text-[11px] text-muted">
              <Clock size={10} /> Estimasi 5–30 detik
            </p>
          </div>
        </div>
        <HeaderMenu onNewChat={clearNeiroPlus} />
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-6 sm:px-6">
        {messages.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-5">
            {messages.map((m) => (
              <MessageBubble key={m.id} message={m} />
            ))}
            {isGenerating && activePipeline && (
              <PipelineWorkingIndicator stage={activePipeline.stage} />
            )}
          </div>
        )}
      </div>

      {streamError && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="mx-3 mb-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs text-muted sm:mx-6"
        >
          {streamError}
        </motion.div>
      )}

      <div className="mx-auto w-full max-w-3xl">
        <Composer onSend={handleSend} onStop={handleStop} />
      </div>
    </div>
  );
}

function PipelineWorkingIndicator({ stage }: { stage: string }) {
  const labels: Record<string, string> = {
    draft: "Beberapa AI sedang menulis draft jawaban…",
    critique: "AI saling mengevaluasi & merevisi…",
    synthesis: "Nemotron menyaring jawaban terbaik…",
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: EASE }}
      className="flex items-center gap-2.5 rounded-xl border border-border-soft bg-surface/60 px-3.5 py-2.5"
    >
      <BreathingCore size={28} active fragmented nodeCount={3} />
      <span className="text-xs text-muted">{labels[stage] ?? "Memproses…"}</span>
    </motion.div>
  );
}

function EmptyState() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.6, ease: EASE }}
      className="flex h-full flex-col items-center justify-center gap-6 text-center"
    >
      <BreathingCore size={110} introAnimation />
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-text-bright">
          NeiroPlus
        </h1>
        <p className="mt-1.5 max-w-xs text-sm text-muted">
          Beberapa AI menulis, saling mengkritik, lalu Nemotron merangkum jawaban terbaik — otomatis di balik layar.
        </p>
      </div>
    </motion.div>
  );
}
