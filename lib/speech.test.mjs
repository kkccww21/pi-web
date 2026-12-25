// FORK(tts): the page-wide read-aloud controller, outside a browser.
import assert from "node:assert/strict";
import test from "node:test";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { isSpeaking, isSpeechSupported, onSpeechChange, speak, stopSpeech } = await jiti.import("./speech.ts");

test("is unsupported outside a browser", () => {
  assert.equal(isSpeechSupported(), false);
  assert.equal(isSpeaking(), false);
});

test("speak and stop are safe no-ops where unsupported", () => {
  assert.equal(speak("nothing to hear"), false);
  stopSpeech();
  assert.equal(isSpeaking(), false);
});

test("onSpeechChange hands back an unsubscribe", () => {
  const off = onSpeechChange(() => {});
  assert.equal(typeof off, "function");
  off();
  off(); // idempotent
});
