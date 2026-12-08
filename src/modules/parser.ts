import type {
  DebugEntry,
  LifecycleAction,
  LifecycleMarker,
  LoaderMarker,
  ParsedDebugLog,
} from "./types";

const ENTRY_PREFIX = /^\((\d)\)\(\+(\d+)\): ?(.*)$/;
const ENTRY_PREFIX_SEARCH = /^\(\d\)\(\+\d+\): /m;

const CALL_MARKER =
  /^Calling bootstrap method '([A-Za-z]+)' for plugin (.+?) version (.+?) with reason ([A-Z_]+)/;
const SKIP_MARKER =
  /^Skipping bootstrap method '([A-Za-z]+)' for disabled plugin (.+)$/;
const MISSING_MARKER =
  /^Plugin (.+?) is missing bootstrap method '([A-Za-z]+)'/;
const ERROR_MARKER =
  /^Error running bootstrap method '([A-Za-z]+)' on (.+?)(?:\n|$)/;

const LIFECYCLE_PATTERNS: Array<[RegExp, LifecycleAction]> = [
  [/^Installing plugin (.+)$/, "install"],
  [/^Installed plugin (.+)$/, "installed"],
  [/^Enabling plugin (.+)$/, "enable"],
  [/^Disabling plugin (.+)$/, "disable"],
  [/^Uninstalling plugin (.+)$/, "uninstall"],
  [/^Uninstalled plugin (.+)$/, "uninstalled"],
];

const ANCHORS = [
  "Initializing Word Processor plugins",
  'Triggering "zotero-loaded" event',
  "Running initialization callbacks",
];

export interface ParseOptions {
  /** Maximum stored message length. Longer messages are truncated. */
  maxMessageLength?: number;
}

/**
 * Parse the text returned by `Zotero.Debug.get()`.
 *
 * Zotero stores each log line as `(level)(+delta): message`, with multi-line
 * messages (stack traces) following the first line. The first captured entry
 * is usually logged right after `Zotero.Debug.init()`, i.e. near app startup.
 */
export function parseDebugLog(
  raw: string,
  options: ParseOptions = {},
): ParsedDebugLog {
  const maxMessageLength = options.maxMessageLength ?? 4000;
  const warnings: string[] = [];
  const text = typeof raw === "string" ? raw : "";
  const firstMatch = text.search(ENTRY_PREFIX_SEARCH);

  if (firstMatch < 0) {
    return {
      entries: [],
      loaderMarkers: [],
      lifecycleMarkers: [],
      firstAtMs: 0,
      lastAtMs: 0,
      preamble: text,
      warnings: ["No Zotero debug entries found in the captured output."],
    };
  }

  const preamble = text.slice(0, firstMatch);
  const body = text.slice(firstMatch);
  const entries: DebugEntry[] = [];

  let current: { level: number; deltaMs: number; lines: string[] } | null =
    null;
  let atMs = 0;

  const commit = () => {
    if (!current) {
      return;
    }
    let message = current.lines.join("\n").replace(/\s+$/, "");
    let truncated = false;
    if (message.length > maxMessageLength) {
      message = `${message.slice(0, maxMessageLength)}…`;
      truncated = true;
    }
    atMs += current.deltaMs;
    entries.push({
      index: entries.length,
      level: current.level,
      deltaMs: current.deltaMs,
      atMs,
      message,
      truncated,
    });
    current = null;
  };

  for (const line of body.split("\n")) {
    const match = ENTRY_PREFIX.exec(line);
    if (match) {
      commit();
      current = {
        level: Number(match[1]),
        deltaMs: Number(match[2]),
        lines: [match[3]],
      };
    } else if (current) {
      // Continuation of a multi-line message (for example a stack trace).
      current.lines.push(line);
    }
  }
  commit();

  const loaderMarkers: LoaderMarker[] = [];
  const lifecycleMarkers: LifecycleMarker[] = [];
  let anchorMs: number | undefined;

  for (const entry of entries) {
    const message = entry.message;

    const call = CALL_MARKER.exec(message);
    if (call) {
      loaderMarkers.push({
        entryIndex: entry.index,
        atMs: entry.atMs,
        kind: "call",
        method: call[1],
        pluginID: call[2].trim(),
        version: call[3].trim(),
        reason: call[4],
      });
      continue;
    }

    const skip = SKIP_MARKER.exec(message);
    if (skip) {
      loaderMarkers.push({
        entryIndex: entry.index,
        atMs: entry.atMs,
        kind: "skip",
        method: skip[1],
        pluginID: skip[2].trim(),
      });
      continue;
    }

    const missing = MISSING_MARKER.exec(message);
    if (missing) {
      loaderMarkers.push({
        entryIndex: entry.index,
        atMs: entry.atMs,
        kind: "missing",
        method: missing[2],
        pluginID: missing[1].trim(),
      });
      continue;
    }

    const error = ERROR_MARKER.exec(message);
    if (error) {
      loaderMarkers.push({
        entryIndex: entry.index,
        atMs: entry.atMs,
        kind: "error",
        method: error[1],
        pluginID: error[2].trim(),
      });
      continue;
    }

    if (anchorMs === undefined && ANCHORS.some((a) => message.startsWith(a))) {
      anchorMs = entry.atMs;
    }

    for (const [pattern, action] of LIFECYCLE_PATTERNS) {
      const lifecycle = pattern.exec(message);
      if (lifecycle) {
        lifecycleMarkers.push({
          atMs: entry.atMs,
          action,
          pluginID: lifecycle[1].trim(),
        });
        break;
      }
    }
  }

  if (!entries.length) {
    warnings.push("The captured debug output contains no parsable entries.");
  }

  // Make all timestamps relative to the first captured entry. In practice the
  // first delta is already 0, but this keeps the model stable if a future
  // Zotero version starts the buffer with a non-zero delta.
  const base = entries.length ? entries[0].atMs : 0;
  if (base) {
    for (const entry of entries) {
      entry.atMs -= base;
    }
    for (const marker of loaderMarkers) {
      marker.atMs -= base;
    }
    for (const marker of lifecycleMarkers) {
      marker.atMs -= base;
    }
    if (anchorMs !== undefined) {
      anchorMs -= base;
    }
  }

  return {
    entries,
    loaderMarkers,
    lifecycleMarkers,
    anchorMs,
    firstAtMs: entries.length ? entries[0].atMs : 0,
    lastAtMs: entries.length ? entries[entries.length - 1].atMs : 0,
    preamble,
    warnings,
  };
}

/** Return the first startup marker for each plugin, in loading order. */
export function getAppStartupMarkers(parsed: ParsedDebugLog): LoaderMarker[] {
  return parsed.loaderMarkers.filter(
    (marker) =>
      marker.kind === "call" &&
      marker.method === "startup" &&
      (marker.reason === "APP_STARTUP" || marker.reason === undefined),
  );
}
