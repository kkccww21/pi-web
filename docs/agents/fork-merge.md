# Merging upstream

This fork periodically merges `upstream/main`. Upstream knows nothing about the
fork's hunks, so a merge can silently drop one. This ledger lists every
divergence and how to verify it survived. Re-run it after each merge.

## Convention

- Every fork-specific hunk in a **shared** file (one upstream also edits)
  carries a `FORK(<feature>):` comment naming the feature.
  `grep -rn "FORK(" lib bin public` lists every marker; a marker missing
  after a merge means that hunk was lost — re-apply it from the last
  pre-merge commit (`git show <last-fork-commit>:<file>`).
- Fork-only commits are tagged `(fork)` in the subject
  (`git log --grep "(fork)" main --not upstream/main`).
- `scripts/check-fork.sh` verifies the markers and runs the pinned fork
  tests; it must pass after every merge.

## Fork-only files

New files upstream has no counterpart for. A merge cannot drop them, but if
one is ever missing, restore it from git history.

| File | Purpose |
| --- | --- |
| `build.sh` | one-click stop → build → start (bun-preferred, systemd-run, self-installing service) |
| `bin/pi-web-runtime.js` | bun/node server-runner choice (`PI_WEB_RUNTIME=node` opts in to node) |
| `lib/session-sanitizer.ts` (+ `.test.mjs`) | `FORK(empty-toolcall)`: repairs empty tool-call ids/names that poison a session's history |
| `lib/tts-text.ts`, `lib/speech.ts` (+ `.test.mjs` each) | `FORK(tts)`: read-aloud — markdown-to-prose for the voice, and the page-wide `speechSynthesis` controller |
| `components/MessageSpeechButton.tsx` | `FORK(tts)`: the finished assistant message's read-aloud button, beside its Copy |
| `lib/auto-speak.ts` (+ `.test.mjs`) | `FORK(tts)`: the session's auto-speak state (per-session localStorage, page-wide mirror) and the last-answer extraction |
| `components/AutoSpeakSwitch.tsx` | `FORK(tts)`: the auto-speak switch, beside the composer's sound toggle |
| `components/AutoSpeakComplete.tsx` | `FORK(tts)`: the invisible completion watcher: finished replies read aloud while the switch is on |
| `components/ReadAloudIcon.tsx` | `FORK(tts)`: the read-aloud glyph (a voice bubble with a wave), the one apart from the chime's plain speaker |

## Fork-specific hunks in shared files

Upstream edits these too; the listed hunk is the fork's and must survive a
merge. Verify with the marker grep plus the noted test.

| File | Hunk | Verify |
| --- | --- | --- |
| `lib/rpc-manager.ts` | `FORK(empty-toolcall)`: session-file repair in `startRpcSession` | `lib/session-sanitizer.test.mjs` |
| `lib/agent-session-wrapper.ts` | `FORK(empty-toolcall)`: in-memory transcript repair before every prompt (upstream moved the wrapper class here) | `lib/session-sanitizer.test.mjs` |
| `lib/pi-types.ts` | `agent.state.messages?` read-only mirror the sanitizer heals | typecheck (`tsc --noEmit`) |
| `lib/pi-sdk-internals.ts` | `FORK(bun)`: `findPackageJson` falls back to a `node_modules` walk when Node's `findPackageJSON` is absent (bun); `FORK(llama)`: `llamaCppExtension` loads just the provider for model listing | `lib/pi-sdk-internals.test.mjs`; under bun the `builtin:llama.cpp` "findPackageJSON is not a function" popup is the regression signal |
| `components/MessageView.tsx` | `FORK(tts)`: the assistant row's read-aloud button beside Copy, its `MessageSpeechButton` import | the button shows on a finished assistant message and reads it aloud |
| `components/ChatWindow.tsx` | `FORK(tts)`: the invisible `AutoSpeakComplete` watcher, the `AutoSpeakSwitch` handed to the composer, their imports | finished replies are read aloud while the switch is on |
| `components/ChatInput.tsx` | `FORK(tts)`: the optional `autoSpeakSwitch` node, rendered beside the sound toggle | the switch shows in the composer's bottom toolbar, with the thinking-level and preset controls |
| `lib/i18n/messages/*.ts` | `FORK(tts)`: the `i18n.readAloud` key in every locale, each with a `FORK(tts)` comment | `lib/i18n/registry.test.mjs` (the complete English key set); the marker grep |
| `public/sw.js` (+ `.test.mjs`) | `FORK(pwa)`: versioned runtime cache plus shared immutable static cache | `public/sw.test.mjs` |
| `bin/pi-web.js`, `bin/pi-web-options.js` | `FORK(bun)`: bun is the default runtime, node-version gate skipped under bun, `PI_WEB_RUNTIME` documented | read |
| `package.json` | port 30111, bun build/start scripts (`build:node`/`start:node` keep the node path), `allowScripts` approvals | read; keep the `:node` script pair when upstream changes the base scripts |
| `Dockerfile` | bun base image, `bun --bun` build/run, bun healthcheck | read |
| `.gitignore` | `.pi/` local session dir, `nohup.out` | read |
| `AGENTS.md` | this fork's notes; upstream's AGENTS.md changes are reconciled, not taken verbatim | read |
| `docs/agents/chat-transcript.md` | `FORK(tts)`: the read-aloud section | read |
| `scripts/check-fork.sh` | the fork's own checks, including the `FORK(tts)` ones | read |
| `site/site.test.mjs` | `FORK(site-pages)`: the "scene bundle the workflow builds" test skips its `site-pages.yml` assertions when the fork-deleted workflow file is absent | `node --test site/site.test.mjs` (green on the fork) |

## Fork-specific deletions of shared files

Upstream has these; the fork removes them. Merging `upstream/main` re-adds
them — re-delete, then verify the file is gone again.

| File | Reason |
| --- | --- |
| `.github/workflows/site-pages.yml` | fork deployment is `pi-web.service` (bun `next start` on a VPS), not GitHub Pages. With no Pages site on the fork, the inherited `actions/configure-pages@v5` step 404s on every push that touches `package.json`/`site`/`demo`; the fork publishes no `kkccww21.github.io/pi-web` site. Re-delete on any merge that brings it back. |

## After each merge

1. Resolve conflicts with this ledger in front of you: every shared file
   above must keep its hunk.
2. `bash scripts/check-fork.sh` — markers + pinned fork tests.
3. `node_modules/.bin/tsc --noEmit` and `npm test`.
4. Build and serve under bun (`./build.sh`), open a session; a red
   `builtin:llama.cpp` notice means the `findPackageJson` fallback was lost.
5. If a hunk moved or was reworked, move its `FORK(` marker with it and
   update this table.
