"use client";

// FORK(tts): the session's auto-speak completion watcher. Invisible,
// mounted once per session view: when a run this view watched ends and
// the session's switch is on, it reads the last answer with the
// page-wide voice. A session switch re-baselines the watcher, so a view
// that opens onto an already-finished session — or a reload — never
// re-speaks old replies.

import { memo, useEffect, useRef } from "react";
import { isAutoSpeakOn, lastAssistantText } from "@/lib/auto-speak";
import { isSpeechSupported, speak } from "@/lib/speech";
import { speakableText } from "@/lib/tts-text";
import { stripAnsi } from "@/lib/ansi";
import type { AgentMessage } from "@/lib/types";

export const AutoSpeakComplete = memo(function AutoSpeakComplete({ sessionId, agentRunning, messages }: {
  sessionId: string;
  agentRunning: boolean;
  messages: readonly AgentMessage[];
}) {
  const sessionRef = useRef(sessionId);
  const runningRef = useRef(agentRunning);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  useEffect(() => {
    const switched = sessionRef.current !== sessionId;
    sessionRef.current = sessionId;
    const wasRunning = switched ? agentRunning : runningRef.current;
    runningRef.current = agentRunning;
    if (switched || !wasRunning || agentRunning) return; // not a completion this view watched
    if (!isSpeechSupported() || !isAutoSpeakOn(sessionId)) return;
    const text = speakableText(stripAnsi(lastAssistantText(messagesRef.current)));
    if (text) speak(text);
  }, [agentRunning, sessionId]);

  return null;
});
