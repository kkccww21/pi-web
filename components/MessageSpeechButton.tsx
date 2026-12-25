"use client";

// FORK(tts): a finished assistant message's read-aloud action, beside its
// Copy. The voice skips the code and markup (speakableText in
// lib/tts-text.ts) and reads the rest through the browser's
// speechSynthesis; one voice at a time page-wide (lib/speech.ts).
import { memo, useEffect, useMemo, useState, type CSSProperties } from "react";
import { useI18n } from "@/hooks/useI18n";
import { isSpeaking, isSpeechSupported, onSpeechChange, speak, stopSpeech } from "@/lib/speech";
import { speakableText } from "@/lib/tts-text";

const SPEECH_ACTION_STYLE: CSSProperties = {
  display: "flex", alignItems: "center", gap: 4,
  padding: "3px 8px", height: 22,
  background: "none", border: "none",
  borderRadius: 5,
  color: "var(--text-dim)",
  cursor: "pointer",
};

export const MessageSpeechButton = memo(function MessageSpeechButton({ text, visible = true }: { text: string; visible?: boolean }) {
  const { t } = useI18n();
  const supported = useMemo(() => isSpeechSupported(), []);
  const speechText = useMemo(() => (supported ? speakableText(text) : ""), [supported, text]);
  const [speaking, setSpeaking] = useState(false);

  // The state is page-wide: any button's stop or a natural end syncs them all.
  useEffect(() => {
    if (!supported) return;
    return onSpeechChange(() => setSpeaking(isSpeaking()));
  }, [supported]);

  // No voice, or nothing left to say (a code-only message): no button.
  if (!supported || !speechText) return null;

  const toggle = () => {
    if (speaking) stopSpeech();
    else speak(speechText);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      title={t("i18n.readAloud")}
      aria-label={t("i18n.readAloud")}
      style={{
        ...SPEECH_ACTION_STYLE,
        color: speaking ? "var(--accent)" : "var(--text-dim)",
        opacity: visible ? 1 : 0,
        pointerEvents: visible ? "auto" : "none",
        transition: "opacity 0.12s",
      }}
      onMouseEnter={(e) => { if (!speaking) e.currentTarget.style.color = "var(--accent)"; }}
      onMouseLeave={(e) => { e.currentTarget.style.color = speaking ? "var(--accent)" : "var(--text-dim)"; }}
    >
      {speaking ? (
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="6" y="6" width="12" height="12" rx="2" />
        </svg>
      ) : (
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
          <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
        </svg>
      )}
    </button>
  );
});
