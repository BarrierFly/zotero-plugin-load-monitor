import { getAppStartupMarkers } from "./parser";
import type {
  InventoryAddon,
  InventorySnapshot,
  LifecycleMarker,
  LoaderMarker,
  ParsedDebugLog,
  PluginReport,
  PluginStep,
  ReportBuilderOptions,
  StartupReport,
  StepKind,
} from "./types";

/**
 * Build the user-facing startup report from the parsed debug log and the
 * current add-on inventory.
 *
 * Zotero logs the start of every bootstrap method ("Calling bootstrap method
 * 'startup' for plugin …") but never logs its completion. Because the loader
 * awaits each plugin in turn, the next plugin's start marker is also the most
 * accurate available end marker for the previous plugin. The report marks
 * those end times as inferred; the start times themselves are exact.
 */
export function buildStartupReport(
  parsed: ParsedDebugLog,
  inventory: InventorySnapshot,
  options: ReportBuilderOptions,
): StartupReport {
  const inventoryByID = new Map(
    inventory.addons
      .filter((addon) => addon.isZoteroPlugin)
      .map((addon) => [addon.id, addon]),
  );
  const startupMarkers = getAppStartupMarkers(parsed);
  const firstMarker = startupMarkers[0];
  const lastMarker = startupMarkers[startupMarkers.length - 1];

  const plugins: PluginReport[] = [];
  const capturedIDs = new Set<string>();

  startupMarkers.forEach((marker, order) => {
    const addon = inventoryByID.get(marker.pluginID);
    const next = startupMarkers[order + 1];
    const startMs = marker.atMs;
    const endMs = next ? next.atMs : parsed.lastAtMs;
    const durationMs = Math.max(0, endMs - startMs);
    const isMonitor = marker.pluginID === options.monitorID;

    const windowEntries = parsed.entries.filter(
      (entry) =>
        entry.atMs >= startMs &&
        (next ? entry.atMs < endMs : entry.atMs <= endMs) &&
        entry.index > marker.entryIndex &&
        !isIgnoredNoise(entry.level, entry.message),
    );
    const allSteps = windowEntries
      .map((entry) => toStep(entry, marker, addon, options.monitorID))
      .filter(
        (step) =>
          options.includeContextSteps ||
          step.source === "plugin" ||
          step.level <= 2,
      );
    const steps = allSteps.slice(0, options.maxStepsPerPlugin);
    // Only warnings/errors that appear to come from the plugin itself decide
    // its status. Zotero core warnings happen to be logged inside a plugin's
    // startup window all the time and must not make an innocent plugin red.
    const errorCount = allSteps.filter(
      (step) =>
        step.source === "plugin" && (step.kind === "error" || step.level === 1),
    ).length;
    const warnCount = allSteps.filter(
      (step) =>
        step.source === "plugin" && (step.kind === "warn" || step.level === 2),
    ).length;
    const hiddenContextCount = windowEntries.length - allSteps.length;
    const slow =
      (options.includeMonitorInTotals || !isMonitor) &&
      durationMs >= options.slowThresholdMs;
    const status =
      errorCount > 0 || marker.kind === "error"
        ? "error"
        : warnCount > 0
          ? "warn"
          : "ok";
    const partial = marker === lastMarker && isMonitor;

    plugins.push({
      id: marker.pluginID,
      name: addon?.name || marker.pluginID,
      version: addon?.version || marker.version || "",
      rootURI: addon?.rootURI || "",
      active: addon?.active ?? true,
      isMonitor,
      isZoteroPlugin: addon?.isZoteroPlugin ?? true,
      order,
      status,
      reason: partial ? "capture-ended" : undefined,
      startMs,
      endMs,
      durationMs,
      endInferred: true,
      partial,
      slow,
      errorCount,
      warnCount,
      stepCount: allSteps.length,
      omittedStepCount:
        Math.max(0, allSteps.length - steps.length) + hiddenContextCount,
      steps,
      inventory: addon ? toInventoryReport(addon) : undefined,
    });
    capturedIDs.add(marker.pluginID);
  });

  // Add Zotero plugins that exist on disk but produced no startup marker.
  const skipped = new Map(
    parsed.loaderMarkers
      .filter((marker) => marker.kind === "skip")
      .map((marker) => [marker.pluginID, marker]),
  );
  for (const addon of inventory.addons) {
    if (!addon.isZoteroPlugin || capturedIDs.has(addon.id)) {
      continue;
    }
    const skipMarker = skipped.get(addon.id);
    const active = addon.active;
    let reason: string | undefined;
    if (skipMarker) {
      reason = "skipped-disabled";
    } else if (!active) {
      reason = addon.userDisabled ? "user-disabled" : "app-disabled";
    } else {
      reason = "no-startup-marker";
    }
    plugins.push({
      id: addon.id,
      name: addon.name,
      version: addon.version,
      rootURI: addon.rootURI,
      active,
      isMonitor: addon.id === options.monitorID,
      isZoteroPlugin: true,
      order: -1,
      status: active ? "unknown" : "not-loaded",
      reason,
      endInferred: false,
      partial: false,
      slow: false,
      errorCount: 0,
      warnCount: 0,
      stepCount: 0,
      omittedStepCount: 0,
      steps: [],
      inventory: toInventoryReport(addon),
    });
  }

  const counted = plugins.filter(
    (plugin) =>
      plugin.order >= 0 &&
      (options.includeMonitorInTotals || !plugin.isMonitor),
  );
  const pluginLoopMs =
    firstMarker && lastMarker
      ? Math.max(0, lastMarker.atMs - firstMarker.atMs)
      : 0;
  const captureSpanMs = Math.max(0, parsed.lastAtMs - parsed.firstAtMs);
  const slowest = counted
    .slice()
    .sort((a, b) => (b.durationMs || 0) - (a.durationMs || 0))[0];
  const events: LifecycleMarker[] = parsed.lifecycleMarkers;

  const notes = [...(options.captureNotes || []), ...parsed.warnings];

  return {
    schemaVersion: 1,
    generatedAt: new Date(options.nowEpochMs).toISOString(),
    monitor: {
      id: options.monitorID,
      name: options.monitorName,
      version: options.monitorVersion,
    },
    environment: {
      zoteroVersion: options.zoteroVersion,
      platform: options.platform,
      locale: options.locale,
    },
    capture: {
      mode: options.captureMode,
      armedByMonitor: options.armedByMonitor,
      storing: options.storing,
      debugLevel: options.debugLevel,
      entryCount: parsed.entries.length,
      firstAtMs: parsed.firstAtMs,
      lastAtMs: parsed.lastAtMs,
      originEpochMs: options.nowEpochMs - parsed.lastAtMs,
      notes,
    },
    summary: {
      pluginCount: plugins.length,
      capturedCount: startupMarkers.length,
      errorCount: counted.reduce((sum, plugin) => sum + plugin.errorCount, 0),
      warnCount: counted.reduce((sum, plugin) => sum + plugin.warnCount, 0),
      slowCount: counted.filter((plugin) => plugin.slow).length,
      capturedDurationMs: counted.reduce(
        (sum, plugin) => sum + (plugin.durationMs || 0),
        0,
      ),
      pluginLoopMs,
      captureSpanMs,
      slowestPluginID: slowest?.id,
      firstPluginID: firstMarker?.pluginID,
    },
    plugins,
    events,
  };
}

function toStep(
  entry: ParsedDebugLog["entries"][number],
  marker: LoaderMarker,
  addon: InventoryAddon | undefined,
  monitorID: string,
): PluginStep {
  const kind =
    entry.level === 1
      ? "error"
      : entry.level === 2
        ? "warn"
        : /^(Calling|Skipping) bootstrap method|^(Installing|Installed|Enabling|Disabling|Uninstalling|Uninstalled) plugin/.test(
              entry.message,
            )
          ? "loader"
          : "log";
  const text = truncateStepText(entry.message, kind);
  return {
    atMs: entry.atMs,
    deltaMs: entry.deltaMs,
    level: entry.level,
    kind,
    source: detectSource(entry.message, marker.pluginID, addon, monitorID),
    text,
    truncated: text.length < entry.message.length || entry.truncated,
  };
}

const IGNORED_WARNING_PATTERNS = [
  /^ChromeUtils\.import\(\) has been removed\. Use importESModule\(\):/,
];

function isIgnoredNoise(level: number, message: string): boolean {
  return (
    level === 2 &&
    IGNORED_WARNING_PATTERNS.some((pattern) => pattern.test(message))
  );
}

function truncateStepText(text: string, kind: StepKind): string {
  const limit = kind === "error" ? 1600 : kind === "warn" ? 600 : 1200;
  if (text.length <= limit) {
    return text;
  }
  return `${text.slice(0, limit - 1)}…`;
}

function detectSource(
  message: string,
  pluginID: string,
  addon: InventoryAddon | undefined,
  _monitorID: string,
): PluginStep["source"] {
  if (message.includes(pluginID)) {
    return "plugin";
  }
  if (addon) {
    if (addon.name && addon.name.length > 2 && message.includes(addon.name)) {
      return "plugin";
    }
    const root = addon.rootURI.replace(/\/$/, "");
    if (root && message.includes(root)) {
      return "plugin";
    }
    const leaf = root.split(/[\\/]/).pop();
    if (leaf && leaf.length > 3 && message.includes(leaf)) {
      return "plugin";
    }
  }
  return "context";
}

function toInventoryReport(addon: InventoryAddon) {
  return {
    manifest: addon.manifestFile,
    bootstrap: addon.bootstrapFile,
    prefs: addon.prefsFile,
    errors: addon.errors,
  };
}
