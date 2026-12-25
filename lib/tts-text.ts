// FORK(tts): the voice's copy of a transcript's markdown. It keeps the
// prose and drops what a voice would fumble: code fences, markup, URLs
// and table pipes. A message with nothing left to read yields "".

/** A line that opens or closes a fenced code block. */
const FENCE = /^\s*(`{3,}|~{3,})/;
/** A table's separator row: | --- | :---: | ... */
const TABLE_SEPARATOR = /^\s*\|(?:\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/;
/** A horizontal rule (or a setext heading's underline). */
const RULE = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;

function stripLinePrefixes(line: string): string {
  return line
    .replace(/^\s{0,3}#{1,6}\s+/, "") // ATX heading
    .replace(/^\s{0,3}>\s?/, "") // blockquote
    .replace(/^\s*(?:[-*+]|\d{1,9}[.)])\s+\[[ xX]\]\s+/, "") // task list item
    .replace(/^\s*(?:[-*+]|\d{1,9}[.)])\s+/, ""); // list item
}

function stripInline(text: string): string {
  return text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "") // images: no caption to say
    .replace(/\[\^[^\]]*\]/g, "") // footnote markers
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // link: the label, not the URL
    .replace(/\[([^\]]*)\]\[[^\]]*\]/g, "$1") // reference-style link
    .replace(/<https?:\/\/[^>\s]+>/g, "") // autolink: a URL is unsayable
    .replace(/<[^\s<>]+@[^\s<>]+>/g, "") // autolinked e-mail
    .replace(/~~(.+?)~~/g, "$1") // strike
    .replace(/\*\*([^*]+)\*\*/g, "$1") // bold, paired
    .replace(/__([^_]+)__/g, "$1") // bold, paired
    .replace(/`/g, "") // inline code: the content, without the backticks
    .replace(/\*/g, "") // a lone emphasis star
    .replace(/\|/g, " ") // table pipes read as "pipe" or nothing
    .replace(/<\/?[a-zA-Z][^>]*>/g, ""); // HTML: its text stays
}

/**
 * The text a voice reads of a message's markdown. Code blocks are skipped
 * entirely (their contents, not the fence), so a message of code only has
 * nothing to say. No RegExp lookbehind: the page must stay parseable on
 * Safari < 16.4.
 */
export function speakableText(markdown: string): string {
  if (!markdown) return "";
  const kept: string[] = [];
  let fence: string | null = null;
  for (const raw of markdown.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trimEnd();
    const fenceMatch = line.match(FENCE);
    if (fence !== null) {
      // A shorter fence of the same character cannot close a longer one.
      if (fenceMatch && fenceMatch[1][0] === fence[0] && fenceMatch[1].length >= fence.length && line.trim() === fenceMatch[1]) fence = null;
      continue;
    }
    if (fenceMatch) {
      fence = fenceMatch[1];
      continue;
    }
    if (TABLE_SEPARATOR.test(line) || RULE.test(line)) continue;
    kept.push(stripLinePrefixes(line));
  }
  const cleaned = stripInline(kept.join("\n"));
  // Removals can leave double spaces or blank lines; the voice wants none.
  return cleaned.replace(/\n{3,}/g, "\n\n").replace(/[ \t]{2,}/g, " ").replace(/[ \t]+\n/g, "\n").trim();
}
