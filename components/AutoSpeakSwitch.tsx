"use client";

// FORK(tts): the session's auto-speak switch, inline in the assistant rows'
// action area (lib/auto-speak.ts): when on, each finished reply of this
// session is read by the page-wide voice. Hover-gated like its sibling
// buttons; every row of the session shows the same shared state.

import { memo, useEffect, useState, type CSSProperties } from "react";
import { useI18n } from "@/hooks/useI18n";
import { isAutoSpeakOn, onAutoSpeakChange, setAutoSpeakOn } from "@/lib/auto-speak";
import { isSpeechSupported } from "@/lib/speech";
import { ReadAloudIcon } from "./ReadAloudIcon"; // FORK(tts): the read-aloud glyph, apart from the chime's plain speaker

const PILL: CSSProperties = {
  width: 26, height: 14, borderRadius: 7,
  position: "relative",
  background: "var(--text-dim)",
  transition: "background 0.12s",
  flexShrink: 0,
};

export const AutoSpeakSwitch = memo(function AutoSpeakSwitch({ sessionId, visible = true }: { sessionId: string; visible?: boolean }) {
  const { t } = useI18n();
  const [on, setOn] = useState(() => isAutoSpeakOn(sessionId));

  useEffect(() => {
    setOn(isAutoSpeakOn(sessionId));
    // Keep this switch in step with the session's other rows.
    return onAutoSpeakChange(sessionId, () => setOn(isAutoSpeakOn(sessionId)));
  }, [sessionId]);

  // No voice in this browser: the switch would be a liar, so it hides.
  if (!isSpeechSupported()) return null;

  const label = t("i18n.readAloud");
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      title={label}
      onClick={() => setAutoSpeakOn(sessionId, !on)}
      style={{
        display: "flex", alignItems: "center", gap: 4,
        padding: "0 6px", height: 22,
        background: "none", border: "none",
        borderRadius: 5,
        color: on ? "var(--accent)" : "var(--text-dim)",
        cursor: "pointer",
        opacity: visible ? 1 : 0,
        pointerEvents: visible ? "auto" : "none",
        transition: "opacity 0.12s",
      }}
      onMouseEnter={(e) => { if (!on) e.currentTarget.style.color = "var(--accent)"; }}
      onMouseLeave={(e) => { e.currentTarget.style.color = on ? "var(--accent)" : "var(--text-dim)"; }}
    >
      <ReadAloudIcon />
      <span style={{ ...PILL, background: on ? "var(--accent)" : "var(--text-dim)" }}>
        <span style={{
          position: "absolute", top: 2, left: on ? 14 : 2,
          width: 10, height: 10, borderRadius: "50%",
          background: "var(--text)",
          transition: "left 0.12s",
        }} />
      </span>
    </button>
  );
});
