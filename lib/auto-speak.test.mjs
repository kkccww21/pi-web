// FORK(tts): the session's auto-speak state and its extraction, without a browser.
import assert from "node:assert/strict";
import test from "node:test";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { isAutoSpeakOn, onAutoSpeakChange, setAutoSpeakOn, lastAssistantText } = await jiti.import("./auto-speak.ts");

test("is off by default where storage is absent", () => {
  assert.equal(isAutoSpeakOn("s1"), false);
});

test("set wakes this session's listeners and is idempotent when unchanged", () => {
  let woke = 0;
  const off = onAutoSpeakChange("s2", () => woke++);
  setAutoSpeakOn("s2", true);
  assert.equal(woke, 1);
  assert.equal(isAutoSpeakOn("s2"), true);
  setAutoSpeakOn("s2", true); // unchanged: no second wake
  assert.equal(woke, 1);
  off();
  setAutoSpeakOn("s2", false);
  assert.equal(woke, 1);
  assert.equal(isAutoSpeakOn("s2"), false);
});

test("one session's switches do not wake another session's", () => {
  let woke = 0;
  const off = onAutoSpeakChange("other", () => woke++);
  setAutoSpeakOn("s3", true);
  assert.equal(woke, 0);
  off();
});

const assistant = (content, stopReason) => ({
  role: "assistant",
  content,
  model: "m",
  provider: "p",
  stopReason,
});

test("reads the last assistant answer, prose blocks only", () => {
  const messages = [
    assistant([{ type: "text", text: "old" }, { type: "thinking", thinking: "x" }], "stop"),
    { role: "user", content: "q" },
    assistant([{ type: "text", text: "answer one" }, { type: "text", text: "answer two" }], "stop"),
  ];
  assert.equal(lastAssistantText(messages), "answer one\nanswer two");
});

test("skips a reply the user aborted", () => {
  const messages = [
    assistant([{ type: "text", text: "fine" }], "stop"),
    assistant([{ type: "text", text: "aborted half" }], "aborted"),
  ];
  assert.equal(lastAssistantText(messages), "fine");
});

test("says nothing when only tool or error replies remain", () => {
  assert.equal(lastAssistantText([assistant([], "error")]), "");
  assert.equal(lastAssistantText([]), "");
});
