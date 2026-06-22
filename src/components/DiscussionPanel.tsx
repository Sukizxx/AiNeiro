"use client";

import { useState, useRef, useEffect } from "react";
import { motion } from "framer-motion";
import { Send, Check, Square, RotateCcw, Clock } from "lucide-react";
import { useNeiroStore } from "@/lib/store";
import { getWriterModels, getJudgeModel } from "@/lib/models";
import { runPipeline } from "@/lib/usePipeline";
import { nanoid } from "nanoid";
import { BreathingCore } from "./BreathingCore";
import { PipelineStageView } from "./PipelineStageView";

const EASE = [0.16, 1, 0.3, 1] as const;

export function DiscussionPanel() {
  const session = useNeiroStore((s) => s.discussionPipeline);
  const setSession = useNeiroStore((s) => s.setDiscussionPipeline);

  const [topic, setTopic] = useState("");
  const writerModels = getWriterModels();
  const [selectedModels, setSelectedModels] = useState<string[]>(
    writerModels.slice(0, 3).map((m) => m.id)
  );
  const judgeModel = getJudgeModel();
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [session?.drafts.length, session?.critiques.length, session?.finalAnswer]);

  function toggleModel(id: string) {
    setSelectedModels((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  }

  async function startDiscussion() {
    if (!topic.trim() || selectedModels.length < 2) return;

    const controller = new AbortController();
    abortRef.current = controller;
    const sessionId = nanoid(8);

    await runPipeline(sessionId, {
      prompt: topic.trim(),
      visible: true,
      participantModelIds: selectedModels,
      judgeModelId: judgeModel.id,
      onUpdate: (s) => setSession(s),
      signal: controller.signal,
    });
  }

  function stopDiscussion() {
    abortRef.current?.abort();
  }

  if (!session) {
    return (
      <SetupView
        topic={topic}
        setTopic={setTopic}
        selectedModels={selectedModels}
        toggleModel={toggleModel}
        onStart={startDiscussion}
      />
    );
  }

  return (
    <div className="flex h-full flex-1 flex-col">
      <header className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-text-bright">{session.prompt}</p>
          <p className="flex items-center gap-1 text-xs text-muted">
            <Clock size={11} /> Estimasi 20–60 detik
          </p>
        </div>
        {session.stage !== "done" && session.stage !== "error" && session.stage !== "idle" ? (
          <button
            onClick={stopDiscussion}
            className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs text-text transition-colors hover:border-muted-dim"
          >
            <Square size={12} fill="currentColor" /> Stop
          </button>
        ) : (
          <button
            onClick={() => setSession(null)}
            className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs text-text transition-colors hover:border-muted-dim"
          >
            <RotateCcw size={12} /> Baru
          </button>
        )}
      </header>

      <div className="flex items-center justify-center border-b border-border-soft py-4">
        <BreathingCore
          size={90}
          fragmented
          active={session.stage !== "done" && session.stage !== "error"}
          nodeCount={session.participantModelIds.length}
        />
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-5 sm:px-6">
        <div className="mx-auto max-w-2xl">
          <PipelineStageView session={session} />
        </div>
      </div>
    </div>
  );
}

function SetupView({
  topic,
  setTopic,
  selectedModels,
  toggleModel,
  onStart,
}: {
  topic: string;
  setTopic: (v: string) => void;
  selectedModels: string[];
  toggleModel: (id: string) => void;
  onStart: () => void;
}) {
  const writerModels = getWriterModels();

  return (
    <div className="flex h-full flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-8">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: EASE }}
        className="w-full max-w-md"
      >
        <div className="mb-6 flex justify-center">
          <BreathingCore size={90} fragmented nodeCount={selectedModels.length || 2} />
        </div>
        <h2 className="text-center font-display text-xl font-semibold text-text-bright">
          Diskusi AI
        </h2>
        <p className="mt-1 text-center text-sm text-muted">
          Draft mandiri → kritik & revisi → konsensus akhir oleh Nemotron sebagai hakim.
        </p>

        <textarea
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Topik diskusi, misal: Apakah AI bakal gantiin programmer?"
          rows={3}
          className="mt-5 w-full resize-none rounded-xl border border-border bg-surface px-3.5 py-3 text-sm text-text placeholder:text-muted-dim focus:outline-none"
        />

        <p className="mb-2 mt-4 text-xs font-medium text-muted">Pilih minimal 2 AI penulis</p>
        <div className="flex flex-col gap-1.5">
          {writerModels.map((m) => {
            const active = selectedModels.includes(m.id);
            return (
              <button
                key={m.id}
                onClick={() => toggleModel(m.id)}
                className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                  active
                    ? "border-text-bright/40 bg-white/[0.04] text-text-bright"
                    : "border-border text-muted hover:border-muted-dim"
                }`}
              >
                <div
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                    active ? "border-text-bright bg-text-bright" : "border-border"
                  }`}
                >
                  {active && <Check size={11} className="text-void" />}
                </div>
                {m.label}
              </button>
            );
          })}
        </div>

        <button
          onClick={onStart}
          disabled={!topic.trim() || selectedModels.length < 2}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-text-bright py-2.5 text-sm font-medium text-void transition-opacity disabled:opacity-25"
        >
          <Send size={14} /> Mulai diskusi
        </button>
        <p className="mt-2 flex items-center justify-center gap-1 text-center text-[11px] text-muted-dim">
          <Clock size={11} /> Estimasi 20–60 detik (lebih lama dengan thinking/search)
        </p>
      </motion.div>
    </div>
  );
}
