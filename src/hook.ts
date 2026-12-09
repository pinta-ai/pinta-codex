/**
 * Shared Codex hook dispatch logic: stdin -> JSON event -> handler -> exit
 * code. Factored out of src/index.ts (dual-entry, mirrors pinta-cc's A3) so
 * both build targets share one implementation instead of drifting:
 *   - dist/index.js  (CJS, built from src/index.ts)  — always direct-exec.
 *   - dist/index.mjs (ESM, built from src/index.mts) — direct-exec guarded,
 *     plus a named `lifecycle` export for the pinta-manager sidecar.
 *
 * `runHook()` deliberately does NOT call `process.exit()` itself — each
 * entry point owns exiting the process with the returned code.
 */
import { loadConfig } from "./core/config.js";
import {
  isPreToolUseEvent,
  isPermissionRequestEvent,
  isPostToolUseEvent,
  isUserPromptSubmitEvent,
  isSessionEvent,
  isStopEvent,
  isSkippedHook,
} from "./core/types.js";
import type { BaseEvent } from "./core/types.js";
import { handlePreToolUse } from "./handlers/pre-tool-use.js";
import { handlePermissionRequest } from "./handlers/permission-request.js";
import { handlePostToolUse } from "./handlers/post-tool-use.js";
import { handleUserPrompt } from "./handlers/user-prompt.js";
import { handleSession } from "./handlers/session.js";
import { handleStop } from "./handlers/stop.js";
import { handleObserve } from "./handlers/observe.js";
import { handleDefault } from "./handlers/default.js";
import { readHookInput } from "@pinta-ai/core";

// Long string values are cut while streaming, where the span cuts them
// anyway, so a huge tool output cannot balloon this process.
async function readStdin(): Promise<string> {
  return readHookInput(process.stdin);
}

export async function runHook(): Promise<number> {
  let exitCode = 0;

  try {
    const config = loadConfig();
    const raw = await readStdin();
    const event: BaseEvent = JSON.parse(raw);

    if (isSkippedHook(event)) {
      exitCode = await handleDefault(event);
    } else if (isPreToolUseEvent(event)) {
      exitCode = await handlePreToolUse(event, config);
    } else if (isPermissionRequestEvent(event)) {
      exitCode = await handlePermissionRequest(event, config);
    } else if (isPostToolUseEvent(event)) {
      exitCode = await handlePostToolUse(event, config);
    } else if (isUserPromptSubmitEvent(event)) {
      exitCode = await handleUserPrompt(event, config);
    } else if (isSessionEvent(event)) {
      exitCode = await handleSession(event, config);
    } else if (isStopEvent(event)) {
      exitCode = await handleStop(event, config);
    } else {
      // Known, but carries no refusal: PreCompact, PostCompact, SessionEnd,
      // SubagentStart, SubagentStop, Interrupt. `isSkippedHook` already turned
      // away anything this build does not know about, so reaching here means
      // the event is in `OBSERVE_HOOKS` and only needs forwarding.
      exitCode = await handleObserve(event, config);
    }
  } catch (err) {
    process.stderr.write(`[pinta-codex] error: ${err}\n`);
    exitCode = 0; // top-level catch-all stays fail-open per spec §6
  }

  return exitCode;
}
