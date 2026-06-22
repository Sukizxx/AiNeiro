"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Copy, Check, RotateCcw, ThumbsUp, ThumbsDown, Share2 } from "lucide-react";

const EASE = [0.16, 1, 0.3, 1] as const;

interface MessageActionsProps {
  content: string;
  onRegenerate?: () => void;
}

export function MessageActions({ content, onRegenerate }: MessageActionsProps) {
  const [copied, setCopied] = useState(false);
  const [liked, setLiked] = useState<"up" | "down" | null>(null);
  const [shared, setShared] = useState(false);

  function handleCopy() {
    navigator.clipboard.writeText(content).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  }

  async function handleShare() {
    const text = content.slice(0, 300) + (content.length > 300 ? "…" : "");
    if (navigator.share) {
      try {
        await navigator.share({ text });
        setShared(true);
        setTimeout(() => setShared(false), 1800);
      } catch {
        // user cancelled share sheet — do nothing
      }
    } else {
      // Fallback: copy to clipboard
      navigator.clipboard.writeText(content);
      setShared(true);
      setTimeout(() => setShared(false), 1800);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: EASE }}
      className="mt-1.5 flex items-center gap-0.5"
    >
      {/* Copy */}
      <ActionButton
        onClick={handleCopy}
        label={copied ? "Tersalin" : "Salin"}
        active={copied}
      >
        <AnimatePresence mode="wait" initial={false}>
          {copied ? (
            <motion.span
              key="check"
              initial={{ scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.7, opacity: 0 }}
              transition={{ duration: 0.15 }}
            >
              <Check size={13} />
            </motion.span>
          ) : (
            <motion.span
              key="copy"
              initial={{ scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.7, opacity: 0 }}
              transition={{ duration: 0.15 }}
            >
              <Copy size={13} />
            </motion.span>
          )}
        </AnimatePresence>
      </ActionButton>

      {/* Regenerate */}
      {onRegenerate && (
        <ActionButton onClick={onRegenerate} label="Ulangi">
          <RotateCcw size={13} />
        </ActionButton>
      )}

      {/* Thumbs up */}
      <ActionButton
        onClick={() => setLiked(liked === "up" ? null : "up")}
        label="Bagus"
        active={liked === "up"}
      >
        <ThumbsUp size={13} />
      </ActionButton>

      {/* Thumbs down */}
      <ActionButton
        onClick={() => setLiked(liked === "down" ? null : "down")}
        label="Kurang"
        active={liked === "down"}
      >
        <ThumbsDown size={13} />
      </ActionButton>

      {/* Share */}
      <ActionButton
        onClick={handleShare}
        label={shared ? "Dibagikan" : "Bagikan"}
        active={shared}
      >
        <AnimatePresence mode="wait" initial={false}>
          {shared ? (
            <motion.span key="ok" initial={{ scale: 0.7 }} animate={{ scale: 1 }} exit={{ scale: 0.7 }} transition={{ duration: 0.15 }}>
              <Check size={13} />
            </motion.span>
          ) : (
            <motion.span key="share" initial={{ scale: 0.7 }} animate={{ scale: 1 }} exit={{ scale: 0.7 }} transition={{ duration: 0.15 }}>
              <Share2 size={13} />
            </motion.span>
          )}
        </AnimatePresence>
      </ActionButton>
    </motion.div>
  );
}

function ActionButton({
  onClick,
  label,
  active,
  children,
}: {
  onClick: () => void;
  label: string;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
        active
          ? "text-text-bright"
          : "text-muted-dim hover:bg-white/5 hover:text-muted"
      }`}
    >
      {children}
    </button>
  );
}
