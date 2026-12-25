// FORK(tts): page-wide read-aloud over the browser's speechSynthesis.
// One voice at a time: speaking a new message retires the in-flight one,
// and every button on the page sees it. Long text goes out as several
// utterances in order — a single one cuts off after ~15 s on Chrome
// on Android — and each step checks the session's number first, so an
// utterance cancelled by a stop or a newer speak cannot continue.

type Listener = () => void;

/** A chunk stays under this: the Android cut-off sits at ~15 s of speech. */
const CHUNK_CHARS = 400;

let session = 0;
let speaking = false;
const listeners = new Set<Listener>();

function emit() {
  // Copy: a listener may unsubscribe inside the call.
  for (const listener of [...listeners]) listener();
}

export function isSpeechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function isSpeaking(): boolean {
  return speaking;
}

/** Follows the page-wide state; returns the unsubscribe. */
export function onSpeechChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Split at the last sentence end inside the limit; fall back to a space, then a hard cut. */
function chunkText(text: string): string[] {
  const pieces: string[] = [];
  let rest = text.trim();
  while (rest.length > CHUNK_CHARS) {
    const head = rest.slice(0, CHUNK_CHARS);
    let cut = -1;
    for (const end of [".", "!", "?", "。", "！", "？", "\n", " "]) {
      const at = head.lastIndexOf(end);
      if (at > cut) cut = at;
    }
    if (cut <= 0) cut = CHUNK_CHARS;
    pieces.push(head.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) pieces.push(rest);
  return pieces;
}

/** Read `text` aloud, retiring any speech in flight. False where unsupported or nothing is left to say. */
export function speak(text: string): boolean {
  if (!isSpeechSupported()) return false;
  const chunks = chunkText(text);
  if (chunks.length === 0) return false;
  const current = ++session;
  speaking = true;
  const synth = window.speechSynthesis;
  // Retire the previous session's utterances; their handlers see the old number.
  synth.cancel();
  let index = 0;
  const next = () => {
    if (session !== current) return;
    if (index >= chunks.length) {
      speaking = false;
      emit();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(chunks[index++]);
    // An error (a cancelled chunk) just ends it: on, if nobody stopped us.
    const done = () => {
      if (session === current) next();
    };
    utterance.onend = done;
    utterance.onerror = done;
    synth.speak(utterance);
  };
  next();
  emit();
  return true;
}

/** Stop everything in flight. Safe when nothing is speaking. */
export function stopSpeech(): void {
  if (!isSpeechSupported()) return;
  ++session;
  if (speaking) {
    speaking = false;
    emit();
  }
  window.speechSynthesis.cancel();
}
