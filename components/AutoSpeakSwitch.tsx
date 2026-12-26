"use client";

// FORK(tts): the session's auto-speak switch, inline in the composer's
// bottom toolbar beside the chime's plain speaker (lib/auto-speak.ts):
// when on, each finished reply of this session is read by the page-wide
// voice. Same square footprint as its toolbar siblings; the state is the
// color — the accent when on, dimmed when off — never a wider pill.

import { memo, useEffect, useState } from "react";
import { useI18n } from "@/hooks/useI18n";
import { useIsMobile } from "@/hooks/useIsMobile";
import { isAutoSpeakOn, onAutoSpeakChange, setAutoSpeakOn } from "@/lib/auto-speak";
import { isSpeechSupported } from "@/lib/speech";
import { ReadAloudIcon } from "./ReadAloudIcon"; // FORK(tts): the read-aloud glyph, apart from the chime's plain speaker

export const AutoSpeakSwitch = memo(function AutoSpeakSwitch({ sessionId }: { sessionId: string }) {
  const { t } = useI18n();
  const isMobile = useIsMobile();
  const [on, setOn] = useState(() => isAutoSpeakOn(sessionId));

  useEffect(() => {
    setOn(isAutoSpeakOn(sessionId));
    // Keep this switch in step with the session's other views.
    return onAutoSpeakChange(sessionId, () => setOn(isAutoSpeakOn(sessionId)));
  }, [sessionId]);

  // No voice in this browser: the switch would be a liar, so it hides.
  if (!isSpeechSupported()) return null;

  const label = t("i18n.readAloud");
  const size = isMobile ? 44 : 32;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      title={label}
      aria-label={label}
      onClick={() => setAutoSpeakOn(sessionId, !on)}
      style={{
        display: "flex", alignItems: "center", justifyContent: "center",
        width: size, height: size,
        padding: 0,
        background: "none",
        border: "none",
        borderRadius: 9,
        color: on ? "var(--accent)" : "var(--text-dim)",
        cursor: "pointer",
        opacity: on ? 1 : 0.55,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = "var(--bg-hover)";
        e.currentTarget.style.color = "var(--text)";
        e.currentTarget.style.opacity = "1";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = "none";
        e.currentTarget.style.color = on ? "var(--accent)" : "var(--text-dim)";
        e.currentTarget.style.opacity = on ? "1" : "0.55";
      }}
    >
      <ReadAloudIcon size={12} />
    </button>
  );
});
