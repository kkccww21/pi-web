// FORK(tts): what the voice reads of a transcript's markdown.
import assert from "node:assert/strict";
import test from "node:test";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { speakableText } = await jiti.import("./tts-text.ts");

test("passes prose through, keeping paragraph breaks", () => {
  assert.equal(speakableText("Hello world.\n\nSecond paragraph."), "Hello world.\n\nSecond paragraph.");
});

test("drops code fences and their contents", () => {
  assert.equal(speakableText("```js\nconst a = 1;\n```\nProse."), "Prose.");
});

test("a code-only message has nothing to say", () => {
  assert.equal(speakableText("```js\nconsole.log(1)\n```"), "");
});

test("an unclosed fence swallows the rest", () => {
  assert.equal(speakableText("```js\nnever closed"), "");
});

test("a shorter fence of the same character cannot close a longer one", () => {
  assert.equal(speakableText("````\n```\n~~~\n````\nAfter."), "After.");
});

test("tilde fences close their own fence", () => {
  assert.equal(speakableText("~~~\nnope\n~~~\nYes."), "Yes.");
});

test("strips headings, quotes, list and task markers", () => {
  assert.equal(
    speakableText("## Title\n- one\n- [x] two\n1. three\n> four"),
    "Title\none\ntwo\nthree\nfour",
  );
});

test("keeps link labels, drops URLs, images and autolinks", () => {
  assert.equal(speakableText("See [the docs](https://pi.dev)."), "See the docs.");
  assert.equal(speakableText("Visit <https://x.y> now."), "Visit now.");
  assert.equal(speakableText("![pic](a.png) x"), "x");
});

test("unmarks emphasis, inline code and strikes", () => {
  assert.equal(speakableText("**bold** and `code` and ~~gone~~"), "bold and code and gone");
});

test("drops table separator rows and softens the pipes", () => {
  assert.equal(speakableText("| a | b |\n| --- | --- |\nc | d"), "a b\nc d");
});

test("removes HTML tags but keeps their text", () => {
  assert.equal(speakableText("<div>kept</div>"), "kept");
});

test("collapses runs of blank lines", () => {
  assert.equal(speakableText("a\n\n\n\nb"), "a\n\nb");
});

test("leaves CJK prose alone", () => {
  assert.equal(speakableText("你好，世界。\n\n这是第二段。"), "你好，世界。\n\n这是第二段。");
});

test("an empty message has nothing to say", () => {
  assert.equal(speakableText(""), "");
});
