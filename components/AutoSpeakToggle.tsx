"use client";

// FORK(tts): the session's auto-speak switch, above its composer. On: every
// finished reply in this session is read by the page-wide voice
// (lib/speech.ts); the state is per-session in localStorage, off by
// default. Only a completion this view watched is read — a reload or
// entering an already-finished session never re-speaks old replies, and a
// run the user aborted stays silent.

import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import { useI18n } from "@/hooks/useI18n";
import { stripAnsi } from "@/lib/ansi";
import { getBrowserStorage } from "@/lib/browser-storage";
import { isSpeechSupported, speak } from "@/lib/speech";
import { speakableText } from "@/lib/tts-text";
import type { AgentMessage, TextContent } from "@/lib/types";

const STORAGE_PREFIX = "pi-web:auto-speak:";

function readEnabled(sessionId: string): boolean {
  try {
    return getBrowserStorage()?.getItem(STORAGE_PREFIX + sessionId) === "on";
  } catch {
    return false;
  }
}

function writeEnabled(sessionId: string, on: boolean): void {
  const storage = getBrowserStorage();
  if (!storage) return;
  try {
    if (on) storage.setItem(STORAGE_PREFIX + sessionId, "on");
    else storage.removeItem(STORAGE_PREFIX + sessionId);
  } catch {
    // Storage refused (private mode): the switch still works for the session's life.
  }
}

/** The last assistant answer worth reading; tool-only and error replies say nothing. */
function lastAssistantText(messages: readonly AgentMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i];
    if (message.role !== "assistant" || message.stopReason === "aborted") continue;
    const text = (message.content ?? [])
      .filter((block): block is TextContent => block.type === "text")
      .map((block) => block.text)
      .join("\n");
    if (text) return text;
  }
  return "";
}

const PILL_TRACK: CSSProperties = {
  width: 26, height: 14, borderRadius: 7,
  position: "relative",
  background: "var(--text-dim)",
  transition: "background 0.12s",
  flexShrink: 0,
};

const PILL_KNOB: CSSProperties = {
  position: "absolute", top: 2, left: 2,
  width: 10, height: 10, borderRadius: "50%",
  background: "var(--text)",
  transition: "left 0.12s",
};

export const AutoSpeakToggle = memo(function AutoSpeakToggle({ sessionId, agentRunning, messages }: {
  sessionId: string;
  agentRunning: boolean;
  messages: readonly AgentMessage[];
}) {
  const { t } = useI18n();
  const [enabled, setEnabled] = useState(() => readEnabled(sessionId));

  // The completion effect must see the newest state without re-running on
  // every streamed chunk. A session switch re-baselines the watcher: a view
  // that opens onto an already-finished session never speaks it.
  const sessionRef = useRef(sessionId);
  const runningRef = useRef(agentRunning);
  const enabledRef = useRef(enabled);
  const messagesRef = useRef(messages);
  enabledRef.current = enabled;
  messagesRef.current = messages;

  useEffect(() => {
    setEnabled(readEnabled(sessionId));
  }, [sessionId]);

  useEffect(() => {
    const switched = sessionRef.current !== sessionId;
    sessionRef.current = sessionId;
    const wasRunning = switched ? agentRunning : runningRef.current;
    runningRef.current = agentRunning;
    if (switched || !wasRunning || agentRunning) return; // not a completion this view watched
    if (!enabledRef.current || !isSpeechSupported()) return;
    const text = speakableText(stripAnsi(lastAssistantText(messagesRef.current)));
    if (text) speak(text);
  }, [agentRunning, sessionId]);

  if (!isSpeechSupported()) return null;

  const label = t("i18n.readAloud");
  return (
    <div style={{ display: "flex", alignItems: "center", padding: "2px 16px 4px" }}>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        title={label}
        onClick={() => {
          setEnabled((on) => {
            writeEnabled(sessionId, !on);
            return !on;
          });
        }}
        style={{
          display: "flex", alignItems: "center", gap: 6,
          padding: "2px 6px", height: 24,
          background: "none", border: "none", cursor: "pointer",
          borderRadius: 5,
          color: enabled ? "var(--text)" : "var(--text-dim)",
          fontSize: 11,
        }}
      >
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
          <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
        </svg>
        {label}
        <span style={{ ...PILL_TRACK, background: enabled ? "var(--accent)" : "var(--text-dim)" }}>
          <span style={{ ...PILL_KNOB, left: enabled ? 14 : 2 }} />
        </span>
      </button>
    </div>
  );
});
