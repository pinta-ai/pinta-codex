# Changelog

All notable changes to pinta-codex are documented here.

## [1.12.5-rc.1] - 2026-12-06

### Changed

- Bundle Core `0.14.0-rc.1` (PTA-1030). A guarded span also carries the hook process's own
  cost when the guard result is attached: `pinta.hook.decision_ms` (ms since process
  start), `pinta.hook.cpu_ms` and `pinta.hook.max_rss_bytes`, so the Pinta Manager can
  report hook cost per tool call. The metadata-only retry copy keeps them. No change to
  decisions or to what is collected.

## [1.12.3] - 2026-11-27

### Changed

- Stable release of `1.12.3-pta1010.1`. Bundles Core `0.11.1`, which is the same code as
  Core `0.11.1-pta1010.2`. No behavior change from the Stage candidate.

## [1.12.3-pta1010.1] - 2026-11-26

### Fixed

- Bundle Core `0.11.1-pta1010.1` for bounded Fetch-mode and CLI-option semantics
  and OpenAI-key token boundaries, with the Acorn MIT notice.
- Keep returned credentials separate from completed inputs so tool-output
  inspection can still deny actual secrets. Unknown consumers, real passwords
  and existing output-denial behavior remain protected.
- This prerelease requires explicit compatible Stage catalog approval; stable
  selection and the existing model-attribution fallback are preserved.

## [1.12.2] - 2026-10-20

### Fixed

- Hardening of the rollout-file fallback for hosts that send no `model` on a
  tool hook. **The cause of the 0 of 107 `codex.model` on 1.10.0 tool rows
  (stage, 2026-09-28) is not confirmed.** Upstream Codex always sends `model`
  on `PreToolUse`/`PostToolUse` (`codex-rs/hooks/src/schema.rs`) and the
  adapter reads it first, so this release is not expected to change what stage
  measures for those rows. Three ways the fallback came back empty or wrong,
  each reproduced with Codex's rollout record shapes:
  - Codex writes a turn's `turn_context` once, at the start of the turn, and
    the reader only looked at the last 1 MiB / 4,096 records of the file, so a
    turn with more than that after its start (reasoning, command output) found
    nothing. It now scans backwards up to 16 MiB, parsing only `turn_context`
    lines, stepping over single records larger than a read chunk, and stops at
    the first context of an earlier turn (about 8 ms for a full scan).
  - A forked or sub-agent thread's rollout holds copies of its parent's
    `session_meta`; the reader gave up on any foreign `session_meta`. The header
    must still be this session's own and only a `turn_context` with this exact
    turn ID counts, so the copies are ignored.
  - A turn whose context was recorded twice with different models, far apart,
    returned the later model; it now returns none.
  No new `codex.model_source` value: it stays `hook.model` or
  `transcript.turn_context`.

### Compatibility

- Guard payloads, event counts, envelope fields and redaction are unchanged.

## [1.12.1] - 2026-10-19

### Changed

- `@pinta-ai/core` 0.11.0 (PTA-735). 16,384바이트 이상 긴 입력은 guard 판정을 최대 3초 기다린다(요청 쪽만, 짧은 입력은 그대로). 이전에는 긴 명령의 판정이 마감에 걸려 판정 없이 통과할 수 있었다. 서버로 보낼 사본만 새 모양까지 가리고, guard 가 판정할 사본은 그대로 둔다.

## [1.12.0] - 2026-10-11

### Changed

- A denied `PostToolUse` output now reaches the model as the policy's own
  message plus a recovery hint, and — when the Manager sent the detected
  values (`outputAction: "mask"` + `redactions`) — the original output with
  only those values replaced by `[REDACTED:<category>]`, instead of one fixed
  "withheld" sentence (PTA-695). The envelope is unchanged:
  `{"decision":"block","reason":"…"}`; `reason` carries the whole substitute.
  When the Manager says `withhold`, or says nothing about delivery, the model
  gets the message and the hint and none of the output. The evaluation id is
  named in both so a false positive can be reported by reference.
- `PreToolUse` and `PermissionRequest` denials now show the Manager's
  `userMessage` (the policy's wording) and fall back to the rule id only when
  there is none — the same preference every other adaptor already had. The
  guard binding used to drop `userMessage` on the way through; it now passes
  `@pinta-ai/core`'s `GuardResult` through whole.
- `@pinta-ai/core` `^0.9.2` → `^0.10.0`, which parses `evaluationId`,
  `outputAction` and `redactions` from the guard response and provides
  `buildOutputDenial`.

### Compatibility

- Requires Pinta Manager 0.1.16 or later for masking. An older Manager sends
  no `outputAction`, which this release treats as `withhold`: the model still
  gets the policy message and the hint, never the output. Nothing stops the
  run — `continue:false` is not emitted.
- The detected values are read only to build the substitute and are never
  written to `pinta.guard.*` span attributes or logs. Guard payloads, event
  counts, budgets, fail-open behavior and the pre-tool envelopes are unchanged.
- Codex 0.154.0 still skips `PostToolUse` for MCP `isError` results
  (PTA-596); this release does not change that host boundary.

## [1.11.1] - 2026-09-30

### Fixed

- Guard successful `PostToolUse` output before telemetry and use fixed safe
  feedback for denied model-facing content (PTA-587).
- Complete decided denials without waiting for collector network IO; retain
  the original redacted evidence in the bounded retry queue.
- Bundle `@pinta-ai/core` `^0.9.2` so ordinary `find -path` and `find -print`
  arguments are not mistaken for mysql-family password options (PTA-515).

### Compatibility

- Catalog distribution of this output-enforcing release is gated to Manager
  0.1.14 or later; older Managers keep the preceding compatible adapter.
- Output protection requires a dispatched native hook and an output-capable
  Manager/guard. Codex 0.154.0 skips `PostToolUse` for MCP `isError` results;
  this release does not fix that host boundary (PTA-596).
- REVIEW, disabled/fail-open behavior, guard budgets and guard/export ordering
  are unchanged. Output denial does not undo an executed tool.

## [1.11.0] - 2026-09-30

### Changed

- The guard gate now waits 100ms for a verdict, up from 50ms (PTA-579). At 50ms
  the prod p99 of answers that did come back (58ms) already sat past the cut,
  so slow-but-real verdicts were thrown away as `timeout` fail-opens.
- The gate declares that budget to the manager. `@pinta-ai/core` `^0.8.0` →
  `^0.9.0`, which sends the timeout as `x-pinta-guard-budget-ms`. Manager
  0.1.10+ reads it instead of the adaptor table it keeps, which still says 50
  for pinta-codex. Without the header the manager gives up on the backend
  package check at 40ms. With it the manager has 80ms.

### Compatibility

- Still requires Pinta Manager 0.1.11 or later. Guard payloads, output
  envelopes, event counts and redaction are unchanged. A manager older than
  0.1.10 ignores the header and keeps its own table.

## [1.10.0] - 2026-09-22

### Added

- Truthful scalar `codex.model` IDs from explicit hook metadata, with source
  preservation and omission of placeholders or stringified objects/arrays.
- Bounded, read-only fallback to a rollout's exact session and turn context.
  `transcript.turn_context` is explicitly requested-model evidence, not proof
  of routed response identity. Missing turn IDs, conflicting contexts and
  parent context on subagent lifecycle events remain model-less.
- Model regressions and built CJS/ESM model/SDK-version wire checks in PR CI.

### Compatibility

- Still requires Pinta Manager 0.1.11 or later. Guard payloads, output envelopes,
  event counts and redaction are unchanged; bundled `@pinta-ai/core` remains
  `^0.8.0`. No new required envelope fields.

## [1.9.0] - 2026-09-20

### Changed

- The guard is asked about the span, not about a summary of it. Until now the
  `PreToolUse` gate assembled a five-field `GuardInput` (tool name, input, working
  directory, hook, session) beside the span that carried the same facts under
  `codex.*`, and the two were free to drift — `cwd` (PTA-176) and the hook name
  (PTA-207) were on the span and missing from the summary. Now the span is built
  first, `POST /guard/evaluate` receives that OTLP payload unwrapped, the manager
  projects it through the same AgentEvent assembly the backend stores it with,
  and the verdict is attached to the same object before it is relayed — the span
  the manager judged is the span the backend stores, `spanId` included.
  Requires Pinta Manager 0.1.11 or later; an older manager answers `400` and the
  gate fails open (`pinta.guard.fail_open_reason: error`), a newer manager that
  refuses a body answers `410`, recorded as `refused`.
- `@pinta-ai/core` `^0.6.0` → `^0.8.0` (`evaluateGuard(payload)`, `attachGuard`). Both gates (`PreToolUse`, `PermissionRequest`)
  send the same span shape; `evaluateToolGate` now takes the built payload.

## [1.8.0] - 2026-09-15

### Added

- **PermissionRequest gate.** Codex fires `PermissionRequest` wherever it would
  otherwise prompt the user — including network access, which `PreToolUse` never
  sees. It was unhandled, so that whole class of approval was unguarded.
  Its output envelope is **not** `PreToolUse`'s: the decision is nested as
  `hookSpecificOutput.decision = {behavior, message}` rather than the flat
  `permissionDecision` / `permissionDecisionReason` pair. Sending the flat shape
  parses as a valid envelope carrying no decision, so a deny is dropped with no
  diagnostic. Both shapes are now typed at the point of use.
- **All 12 hook events handled**, up from 5. Codex 0.154.0 dispatches
  `PreToolUse`, `PermissionRequest`, `PostToolUse`, `PreCompact`, `PostCompact`,
  `SessionStart`, `SessionEnd`, `UserPromptSubmit`, `SubagentStart`,
  `SubagentStop`, `Stop` and `Interrupt`. The seven that were previously
  discarded are now forwarded by a single generic observe handler, and
  `hooks.json` registers all twelve — an event handled in code but absent from
  that template is never dispatched.
- `tests/core/self-version.test.ts`, which fails when the embedded version
  constants drift from `package.json` (see Fixed).

### Changed

- `PreToolUse` and `PermissionRequest` now build their guard request through one
  shared `evaluateToolGate`, so the two gates cannot drift into different
  verdicts for the same action.
- Fail-open is now stated and tested as deliberate rather than left implicit. A
  guard endpoint that is unreachable or slow allows: an outage in Pinta must not
  stop an engineer from working.

### Fixed

- **Version misattribution.** `package.json` was 1.7.0 while `GUARD_UA`,
  `PLUGIN_VERSION` and `.codex-plugin/plugin.json` were all still 1.6.0, so
  every guard call and every OTLP span was attributed to a version that never
  shipped. Confirmed live: the sidecar logged
  `adaptor=pinta-codex ver=1.6.0` from an installation in `.../pinta-codex/1.7.0/`.
  `scripts/bump.mjs` sets all four in lock-step and exists precisely to prevent
  this; it had been bypassed.
- **`doctor` failed on a healthy install.** Codex renamed the feature flag from
  `codex_hooks` to `hooks`, and the check only recognised the old spelling — so
  a machine configured with `[features] hooks = true`, with hooks firing
  normally, was told its install was broken. Both spellings are now accepted.
- **`setup` wrote the deprecated flag name.** It now writes canonical
  `hooks = true`, and leaves an existing `codex_hooks = true` alone rather than
  adding a second key for one setting.
- Measured on codex-cli 0.154.0 with an isolated `CODEX_HOME`: `hooks` is stage
  `stable` and effective `true` with no config at all. Enabling it is now a
  no-op guard for older builds, and an absent key is no longer reported as a
  fault — only an explicit `false` is, since that is a silent kill switch.
- README corrected throughout: it claimed five events, `PreToolUse`/`PostToolUse`
  were "Bash tool only" (untrue since codex 0.134.0, which extended `PreToolUse`
  to `apply_patch`, MCP calls and every local function tool), and the feature
  flag was given as `features.codex_hooks`.

## [1.5.1] - 2026-07-20

### Changed

- `@pinta-ai/core` bumped `^0.3.0` → `^0.5.0` (devDependency, bundled
  into `dist/` at build). Pulls in the oversized-flush fix (pinta-manager#180
  follow-up): the retry queue now flushes in 900 KiB chunks instead of one
  unbounded POST, spans are capped at 800 KiB at build time, and a payload
  that alone exceeds the POST budget is dropped with a diagnostic instead of
  poisoning every later flush. No adaptor source change was needed.

## [1.4.0] - 2026-07-12

### Changed

- Low-level utilities consolidated into the shared private `@pinta-ai/core`
  package (`^0.3.0`, devDependency). `src/core/*` keeps thin adaptor bindings;
  core is **bundled + minified into `dist/` by esbuild at build time**, so npmjs
  consumers never need private-registry access and `dist/` carries no runtime
  `@pinta-ai/core` dependency.

### Added

- `pinta.client.rtt_ms` / `pinta.client.op` span attributes on PreToolUse spans.
  `buildOtlpPayload` already forwards its `guard` result into core's
  `buildPayload`, and core `0.3.0` derives the client-call timing from the
  `GuardResult.clientRttMs` it now measures. The manager can only time its own
  handler, so `clientRttMs - durationMs` gives it the transport overhead.

### Fixed

- `package-lock.json` resolved `@pinta-ai/core` as a `link:` to a local
  `../pinta-core` checkout. `npm ci` created a dangling symlink in CI and the
  build failed with `TS2307: Cannot find module '@pinta-ai/core'`. It is now
  pinned to core's GitHub Packages tarball URL + integrity hash.
- `publish` workflow: npm pinned to `11.18.0` (npm@latest is 12.x and requires
  node >=22.22, but the job runs node 20).
- `publish` workflow: restored OIDC trusted publishing. The committed `.npmrc`
  pointed npmjs auth at `${NPM_TOKEN}`, but no such secret exists — it expanded
  to an empty token and would have failed `npm publish` with ENEEDAUTH.
  `NODE_AUTH_TOKEN` is now scoped to the `npm ci` step alone.

## [1.2.1] - 2026-04-30

### Changed

- npm package name: `pinta-codex` → `@pinta-ai/pinta-codex` (consistent with `@pinta-ai/types`). git clone flow is unaffected — repository URL `awarecorp/pinta-codex` is unchanged.

## [1.2.0] - 2026-04-29 (BREAKING)

### BREAKING CHANGES

- **Pinta CLI dependency removed** — `pinta identity id/email` is no longer invoked. Identity attribution moves to the relay layer (Pinta Manager attaches on forward; OSS users handle in their own pipeline).
- **`PINTA_CODEX_API_KEY` semantic changed** — was: Pinta backend API key sent as `x-api-key`. Now: optional, treated as a token wrapped into `OTEL_EXPORTER_OTLP_HEADERS=x-pinta-relay-token=<value>`. New primary key is `OTEL_EXPORTER_OTLP_HEADERS` (full headers string in `key=val,key=val` format).
- **`PINTA_CODEX_ENDPOINT` deprecated (still accepted)** — new primary is `OTEL_EXPORTER_OTLP_ENDPOINT`. `npm run setup` auto-migrates legacy keys to OTel-spec naming (writes `~/.codex/pinta-codex.env.bak` first).
- **PreToolUse fail-close removed** — without identity to check, the deny path no longer fires. All hooks exit 0 on success.
- **`member.identity.*` resource attributes removed** — relay attaches identity if present.
- **`codex.client = "codex"` vestigial resource attribute removed.**
- **`src/enterprise/` directory removed** — `PintaIdentityResolver` deleted.
- **`src/handlers/auth-message.ts` removed** — no auth message to print.
- **`src/core/identity.ts` reduced to empty stub.**
- **`tools/setup.ts` no longer prompts for or checks Pinta identity** (step 5 dropped).
- **`tools/doctor.ts` no longer checks pinta CLI presence or identity authentication.**

### Added

- vitest test suite (`tests/core/otlp.test.ts`) — 5 tests covering OTLP builder + identity absence regression guards.
- `tools/_lib.ts`: `migrateLegacyEnvKeys(p)` — auto-rename legacy `PINTA_CODEX_*` keys to OTel-spec on next setup run, with `.bak` backup.
- `src/core/config.ts`: `hasOtlpEndpoint(config)` helper (currently unused — reserved for future signaling).
- `src/core/config.ts`: silent disable when no endpoint configured (was: `loadConfig()` threw).

### Changed

- `buildOtlpPayload` signature: `{event, traceId, identity, now?}` → `{event, traceId, now?}`.
- `Transport`: takes `PintaCodexConfig` (renamed from `PintaConfig`); reads `config.endpoint`/`config.headers` set by config resolution; silent-disable when endpoint missing.
- `package.json` description updated.
- `.codex-plugin/plugin.json` description + interface.shortDescription/longDescription updated for OTel collector framing.
- `tools/mock-server.ts` reduced to a generic OTLP collector + viewer (removed Pinta-backend-specific endpoints, auth gate, identity extraction).
- Hint messages in transport now reference `OTEL_EXPORTER_OTLP_*` env names.

### Migration

**Existing users with `~/.codex/pinta-codex.env`:** Just run `npm run setup` again. The migration helper detects legacy keys, writes a `.bak`, and renames in place. Then re-run `codex` — same plugin behavior, just with new env names.

**Manual config users:** Update `~/.codex/pinta-codex.env`:

```env
OTEL_EXPORTER_OTLP_ENDPOINT=https://your-collector.example.com
OTEL_EXPORTER_OTLP_HEADERS=x-pinta-relay-token=YOUR-TOKEN
```

(Or for non-Pinta collectors: `OTEL_EXPORTER_OTLP_HEADERS=Authorization=Bearer YOUR-TOKEN`.)

**Identity attribution:** v1.0/1.1's `member.identity.*` resource attrs are gone. If you depended on them in your pipeline, attach them at your collector / forwarder layer. Pinta Manager users (M9d+): manager handles this automatically.
