// FORK(tts): the session's auto-speak state, local only.
//
// Off by default, stored per-session in localStorage
// (pi-web:auto-speak:<sessionId>) and mirrored in a module store so every
// switch on screen agrees within one page; the mirror is lazily seeded
// from localStorage on first read. The mirror is the write path's source
// of truth within the page; localStorage is where it persists.

import { getBrowserStorage } from "./browser-storage";
import type { AgentMessage, TextContent } from "./types";

const STORAGE_PREFIX = "pi-web:auto-speak:";
const state = new Map<string, boolean>();
const listeners = new Map<string, Set<() => void>>();

function readStored(sessionId: string): boolean {
  try {
    return getBrowserStorage()?.getItem(STORAGE_PREFIX + sessionId) === "on";
  } catch {
    return false;
  }
}

function writeStored(sessionId: string, on: boolean): void {
  const storage = getBrowserStorage();
  if (!storage) return;
  try {
    if (on) storage.setItem(STORAGE_PREFIX + sessionId, "on");
    else storage.removeItem(STORAGE_PREFIX + sessionId);
  } catch {
    // Storage refused (private mode): the state still holds for the session's life.
  }
}

function ensure(sessionId: string) {
  if (!state.has(sessionId)) state.set(sessionId, readStored(sessionId));
}

export function isAutoSpeakOn(sessionId: string): boolean {
  ensure(sessionId);
  return state.get(sessionId) === true;
}

/** Set the state, persist it, and wake this session's switches. No-op if unchanged. */
export function setAutoSpeakOn(sessionId: string, on: boolean): void {
  ensure(sessionId);
  if (state.get(sessionId) === on) return;
  state.set(sessionId, on);
  writeStored(sessionId, on);
  const set = listeners.get(sessionId);
  if (set) for (const listener of [...set]) listener();
}

/** Follows this session's switches; returns the unsubscribe. */
export function onAutoSpeakChange(sessionId: string, listener: () => void): () => void {
  ensure(sessionId);
  let set = listeners.get(sessionId);
  if (!set) {
    set = new Set();
    listeners.set(sessionId, set);
  }
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}

/**
 * The last assistant answer worth reading: tool-only, error-only and
 * user-aborted replies say nothing. Pure, so the completion watcher can
 * test it without a browser.
 */
export function lastAssistantText(messages: readonly AgentMessage[]): string {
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
