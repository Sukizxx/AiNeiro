"use client";

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { MoreVertical, Plus, MessageSquare, Users, Sparkles } from "lucide-react";
import { useNeiroStore } from "@/lib/store";
import { AppMode } from "@/types";

const EASE = [0.16, 1, 0.3, 1] as const;

interface HeaderMenuProps {
  onNewChat: () => void;
}

export function HeaderMenu({ onNewChat }: HeaderMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const mode = useNeiroStore((s) => s.mode);
  const setMode = useNeiroStore((s) => s.setMode);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  function switchMode(next: AppMode) {
    setMode(next);
    setOpen(false);
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Menu"
        className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-white/5 hover:text-text"
      >
        <MoreVertical size={17} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.18, ease: EASE }}
            role="menu"
            className="absolute right-0 top-full z-30 mt-2 w-56 overflow-hidden rounded-xl border border-border bg-surface-raised shadow-2xl shadow-black/50"
          >
            <MenuItem
              icon={<Plus size={15} />}
              label="New chat"
              onClick={() => {
                onNewChat();
                setOpen(false);
              }}
            />
            <div className="my-1 border-t border-border-soft" />
            <MenuItem
              icon={<MessageSquare size={15} />}
              label="Chat"
              active={mode === "chat"}
              onClick={() => switchMode("chat")}
            />
            <MenuItem
              icon={<Sparkles size={15} />}
              label="NeiroPlus"
              active={mode === "neiroplus"}
              onClick={() => switchMode("neiroplus")}
            />
            <MenuItem
              icon={<Users size={15} />}
              label="Diskusi AI"
              active={mode === "discuss"}
              onClick={() => switchMode("discuss")}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function MenuItem({
  icon,
  label,
  onClick,
  active,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      role="menuitem"
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-white/[0.04] ${
        active ? "text-text-bright" : "text-text"
      }`}
    >
      <span className={active ? "text-text-bright" : "text-muted"}>{icon}</span>
      {label}
    </button>
  );
}
