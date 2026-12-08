import { config, version as addonVersion } from "../../package.json";
import { getString } from "../utils/locale";
import { getPref, setPref } from "../utils/prefs";
import * as collector from "./collector";
import { timestampForFilename } from "./format";
import { getAppStartupMarkers, parseDebugLog } from "./parser";
import { buildStartupReport } from "./report";
import type { CaptureMode, ParsedDebugLog, StartupReport } from "./types";

const APP_SHUTDOWN_REASON = 2;
const SETTLE_QUIET_MS = 250;
const SETTLE_TIMEOUT_MS = 8000;

let capturePromise: Promise<StartupReport | null> | null = null;

export interface CaptureStatus {
  enabled: boolean;
  autoCapture: boolean;
  showStartupWindow: boolean;
  armed: boolean;
  capturePending: boolean;
  storing: boolean;
  debugLevel: number;
  lastCaptureAt: string;
  lastReportFile: string;
  reportsDir: string;
}

export function getCaptureStatus(): CaptureStatus {
  return {
    enabled: !!getPref("enabled"),
    autoCapture: !!getPref("autoCapture"),
    showStartupWindow: !!getPref("showStartupWindow"),
    armed: !!getPref("armed"),
    capturePending: !!getPref("capturePending"),
    storing: collector.getDebugStoring(),
    debugLevel: collector.getDebugLevel(),
    lastCaptureAt: String(getPref("lastCaptureAt") || ""),
    lastReportFile: String(getPref("lastReportFile") || ""),
    reportsDir: collector.getReportsDir(),
  };
}

/**
 * Whether this startup should produce a capture. With automatic capture off
 * and no manual arming, avoid writing an inventory report and popping up a
 * window on every launch.
 */
export function shouldCaptureOnStartup(): boolean {
  const status = getCaptureStatus();
  return (
    status.enabled &&
    (status.armed ||
      status.storing ||
      status.capturePending ||
      status.autoCapture)
  );
}

/**
 * Arm Zotero's in-memory debug store for the *next* application start.
 *
 * Zotero only reads `extensions.zotero.debug.store` during
 * `Zotero.Debug.init()`, which runs before any plugin is loaded. A plugin can
 * therefore not see the beginning of the current startup unless the store was
 * armed during the previous session. We arm it after every capture, and the
 * capture code disarms it again as soon as the log has been read.
 */
export function armCapture(force = false): boolean {
  if (!force && (!getPref("enabled") || !getPref("autoCapture"))) {
    return false;
  }
  try {
    Zotero.Prefs.set("debug.store", true);
    setPref("armed", true);
    setPref("capturePending", true);
    return true;
  } catch (e) {
    Zotero.logError(e as Error);
    return false;
  }
}

/** Stop the current session's store and cancel the next-startup capture. */
export function disarmCapture(): void {
  try {
    if (getPref("armed") && collector.getDebugStoring()) {
      Zotero.Debug.clear();
      Zotero.Debug.setStore(false);
    }
  } catch (e) {
    Zotero.logError(e as Error);
  }
  try {
    Zotero.Prefs.set("debug.store", false);
  } catch (e) {
    Zotero.logError(e as Error);
  }
  setPref("armed", false);
  setPref("capturePending", false);
}

/** Called from the bootstrap shutdown hook. */
export function handleShutdown(reason: number | undefined): void {
  // On a normal application shutdown, leave the pref armed so that the next
  // launch is captured. For disable/uninstall/upgrade, cancel it.
  if (reason === APP_SHUTDOWN_REASON) {
    return;
  }
  if (getPref("armed")) {
    disarmCapture();
  }
}

/** Schedule a capture of the current startup, once the loader has settled. */
export function scheduleStartupCapture(): Promise<StartupReport | null> {
  if (capturePromise) {
    return capturePromise;
  }
  capturePromise = runStartupCapture().finally(() => {
    capturePromise = null;
  });
  return capturePromise;
}

async function runStartupCapture(): Promise<StartupReport | null> {
  if (!getPref("enabled")) {
    return null;
  }

  const status = getCaptureStatus();
  if (
    !status.armed &&
    !status.storing &&
    !status.autoCapture &&
    !status.capturePending
  ) {
    return null;
  }
  if (!status.armed && !status.storing) {
    return captureFromText("", 0, "startup");
  }

  const { text, waitedMs } = await waitForStartupSettled(SETTLE_TIMEOUT_MS);
  return captureFromText(text, waitedMs, "startup");
}

/**
 * Wait until the plugin loader is unlikely to start another plugin.
 *
 * The monitor is normally the last plugin, so this resolves after one quiet
 * period. If the monitor happens to be loaded earlier, the temporary
 * observer keeps the capture open until subsequent plugins finish.
 */
async function waitForStartupSettled(
  timeoutMs: number,
): Promise<{ text: string; waitedMs: number }> {
  const started = Date.now();
  const observed = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let deadline: ReturnType<typeof setTimeout> | undefined;
  let finished = false;
  let quietChecks = 0;

  return new Promise((resolve) => {
    const observer = {
      startup: ({ id }: { id: string }) => {
        observed.add(id);
        quietChecks = 0;
        schedule(400);
      },
      shutdown: ({ id }: { id: string }) => {
        observed.add(id);
        quietChecks = 0;
        schedule(400);
      },
    };

    const cleanup = () => {
      try {
        Zotero.Plugins.removeObserver(observer);
      } catch (e) {
        Zotero.logError(e as Error);
      }
      if (timer) {
        clearTimeout(timer);
      }
      if (deadline) {
        clearTimeout(deadline);
      }
    };

    const finish = (text: string) => {
      if (finished) {
        return;
      }
      finished = true;
      cleanup();
      resolve({ text, waitedMs: Date.now() - started });
    };

    const schedule = (delay: number) => {
      if (finished) {
        return;
      }
      if (timer) {
        clearTimeout(timer);
      }
      timer = setTimeout(() => void check(), delay);
    };

    const check = async () => {
      if (finished) {
        return;
      }
      if (Date.now() - started >= timeoutMs) {
        finish(await collector.getDebugText());
        return;
      }

      const text = await collector.getDebugText();
      const parsed = parseDebugLog(text);
      const last = lastStartupMarker(parsed);
      const settled =
        !last ||
        last.pluginID === config.addonID ||
        observed.has(last.pluginID);

      if (!settled) {
        // A plugin started after us and has not completed yet. Its observer
        // callback will schedule another check; keep a fallback timer in case
        // it never fires.
        timer = setTimeout(() => void check(), 750);
        return;
      }

      quietChecks++;
      if (quietChecks >= 2) {
        finish(text);
      } else {
        schedule(SETTLE_QUIET_MS);
      }
    };

    try {
      Zotero.Plugins.addObserver(observer);
    } catch (e) {
      Zotero.logError(e as Error);
      finish("");
      return;
    }

    deadline = setTimeout(
      async () => finish(await collector.getDebugText()),
      timeoutMs,
    );
    schedule(350);
  });
}

function lastStartupMarker(parsed: ParsedDebugLog) {
  const markers = getAppStartupMarkers(parsed);
  return markers[markers.length - 1];
}

export async function captureFromText(
  text: string,
  waitedMs: number,
  trigger: "startup" | "manual",
): Promise<StartupReport | null> {
  const status = getCaptureStatus();
  if (!status.enabled && trigger !== "manual") {
    return null;
  }

  const parsed = parseDebugLog(text);
  const storing = collector.getDebugStoring();
  const armedByMonitor = status.armed;

  // Stop the store as soon as the log is in memory. This bounds memory usage
  // to the startup window instead of the whole session, even if report
  // generation fails later on.
  if (armedByMonitor && storing) {
    try {
      Zotero.Debug.clear();
      Zotero.Debug.setStore(false);
    } catch (e) {
      Zotero.logError(e as Error);
    }
  }

  const inventory = await collector.readInventory();
  const mode: CaptureMode = parsed.entries.length
    ? armedByMonitor
      ? "debug-store"
      : storing
        ? "external-debug-store"
        : "inventory"
    : "inventory";

  const notes: string[] = [];
  if (!parsed.entries.length) {
    if (status.capturePending) {
      notes.push(getString("capture-note-armed-empty"));
    } else {
      notes.push(getString("capture-note-no-capture"));
    }
  }
  if (trigger === "startup" && parsed.entries.length && waitedMs > 2000) {
    notes.push(getString("capture-note-waited", { args: { ms: waitedMs } }));
  }
  if (inventory.errors.length) {
    notes.push(...inventory.errors);
  }

  const environment = collector.getEnvironment();
  const report = buildStartupReport(parsed, inventory, {
    monitorID: config.addonID,
    monitorName: config.addonName,
    monitorVersion: addonVersion,
    zoteroVersion: environment.zoteroVersion,
    platform: environment.platform,
    locale: environment.locale,
    slowThresholdMs: Number(getPref("slowThresholdMs")) || 500,
    maxStepsPerPlugin: Number(getPref("maxStepsPerPlugin")) || 200,
    includeMonitorInTotals: !!getPref("includeMonitor"),
    includeContextSteps: !!getPref("includeContextSteps"),
    nowEpochMs: Date.now(),
    armedByMonitor,
    storing,
    debugLevel: collector.getDebugLevel(),
    captureMode: mode,
    captureNotes: notes,
  });

  // Stop the store as soon as the log is in memory. This bounds memory usage
  // to the startup window instead of the whole session.
  setPref("armed", false);
  setPref("capturePending", false);
  setPref("lastCaptureAt", new Date().toISOString());

  try {
    const fileName = `startup-${timestampForFilename(new Date())}.json`;
    const path = await collector.writeReportFile(fileName, report);
    await collector.writeReportFile("latest.json", report);
    setPref("lastReportFile", path);
    await collector.rotateReports(Number(getPref("keepReports")) || 5);
  } catch (e) {
    Zotero.logError(e as Error);
    report.capture.notes.push(
      getString("capture-note-write-failed", {
        args: { error: collector.errorMessage(e) },
      }),
    );
  }

  // Arm the next startup again.
  armCapture();

  return report;
}

export function isCaptureInFlight(): boolean {
  return !!capturePromise;
}

/** Capture the current in-memory debug log on demand (used by the API/tests). */
export async function captureManual(): Promise<StartupReport | null> {
  if (capturePromise) {
    return capturePromise;
  }
  capturePromise = (async () => {
    const text = await collector.getDebugText();
    return captureFromText(text, 0, "manual");
  })().finally(() => {
    capturePromise = null;
  });
  return capturePromise;
}
