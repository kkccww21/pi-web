"use client";

// FORK(tts): the read-aloud glyph. A voice bubble carrying a wave:
// speech being spoken out. The composer's chime toggle keeps its plain
// speaker, so the two read as different actions at a glance.
export function ReadAloudIcon({ size = 11 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      <line x1="8.5" y1="8.5" x2="8.5" y2="12.5" />
      <line x1="12.5" y1="7" x2="12.5" y2="14" />
      <line x1="16.5" y1="9.5" x2="16.5" y2="11.5" />
    </svg>
  );
}
