#!/usr/bin/env bash
# Verify that the fork's divergences from upstream/main survived (a merge or a
# rebase can silently drop them). Run after every merge of upstream/main;
# see docs/agents/fork-merge.md for what each check pins.
set -uo pipefail
cd "$(dirname "$0")/.."

fail=0
check() { # $1 description; $2 file; $3 fixed pattern (empty = file must exist)
  if [ -z "${3:-}" ]; then
    [ -f "$2" ] && echo "  ok   $1" || { echo "  FAIL $1 (missing $2)"; fail=1; }
    return
  fi
  if grep -qF -- "$3" "$2" 2>/dev/null; then
    echo "  ok   $1"
  else
    echo "  FAIL $1 (missing '$3' in $2)"
    fail=1
  fi
}

echo "== fork-only files"
check "build.sh"            build.sh
check "bun runner"          bin/pi-web-runtime.js
check "session sanitizer"   lib/session-sanitizer.ts
check "sanitizer tests"     lib/session-sanitizer.test.mjs
check "tts text"            lib/tts-text.ts "FORK(tts)"
check "tts text tests"      lib/tts-text.test.mjs
check "speech controller"   lib/speech.ts "FORK(tts)"
check "speech tests"        lib/speech.test.mjs
check "speech button"       components/MessageSpeechButton.tsx "FORK(tts)"
check "auto-speak state"     lib/auto-speak.ts "FORK(tts)"
check "auto-speak tests"     lib/auto-speak.test.mjs
check "auto-speak switch"    components/AutoSpeakSwitch.tsx "FORK(tts)"
check "auto-speak watcher"   components/AutoSpeakComplete.tsx "FORK(tts)"
check "read-aloud glyph"     components/ReadAloudIcon.tsx "FORK(tts)"

echo "== FORK markers in shared files"
check "rpc-manager start hook"    lib/rpc-manager.ts "sanitizeSessionFile("
check "wrapper prompt hook"       lib/agent-session-wrapper.ts "FORK(empty-toolcall)"
check "pi-types messages mirror"  lib/pi-types.ts     "FORK(empty-toolcall)"
check "sdk internals bun fallback" lib/pi-sdk-internals.ts "FORK(bun)"
check "sdk internals llama"       lib/pi-sdk-internals.ts "FORK(llama)"
check "sanitizer doc marker"      lib/session-sanitizer.ts "FORK(empty-toolcall)"
check "MessageView speech hunk"   components/MessageView.tsx "FORK(tts)"
check "ChatWindow auto-speak hunk" components/ChatWindow.tsx "FORK(tts)"
check "ChatInput auto-speak hunk"  components/ChatInput.tsx "FORK(tts)"
for locale in en zh-CN zh-TW ko ru ar; do
  check "i18n readAloud key ($locale)" "lib/i18n/messages/$locale.ts" "i18n.readAloud"
done
check "transcript read-aloud note" docs/agents/chat-transcript.md "FORK(tts)"
check "sw pwa cache split"        public/sw.js "FORK(pwa)"
check "launcher bun default"      bin/pi-web.js "FORK(bun)"
check "site test site-pages guard" site/site.test.mjs "FORK(site-pages)"

echo "== content invariants (upstream-adjacent)"
check "package.json bun build"    package.json "bun --bun"
check "package.json node scripts" package.json "build:node"
check "package.json port 30111"   package.json "30111"
check "Dockerfile bun image"      Dockerfile "oven/bun"
check "gitignore .pi/"           .gitignore ".pi/"

echo "== pinned fork tests"
if node --experimental-strip-types --test \
      lib/session-sanitizer.test.mjs \
      lib/pi-sdk-internals.test.mjs \
      public/sw.test.mjs \
      lib/tts-text.test.mjs \
      lib/speech.test.mjs \
      lib/auto-speak.test.mjs >/dev/null 2>&1; then
  echo "  ok   sanitizer + sdk-internals + sw + tts + auto-speak tests pass"
else
  echo "  FAIL pinned fork tests (rerun without >/dev/null to see which)"
  fail=1
fi

if [ "$fail" -eq 0 ]; then
  echo "check-fork: all fork markers present"
else
  echo "check-fork: divergence(s) lost — restore from the last pre-merge commit, see docs/agents/fork-merge.md"
fi
exit "$fail"
