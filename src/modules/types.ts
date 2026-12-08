/**
 * Shared report model. Everything in this file is plain data so that the
 * parser and report builder can be unit-tested outside Zotero.
 */

export type CaptureMode =
  | "debug-store"
  | "external-debug-store"
  | "inventory"
  | "none";

export type PluginStatus = "ok" | "warn" | "error" | "unknown" | "not-loaded";

export interface DebugEntry {
  /** Index in the captured log. */
  index: number;
  /** Zotero debug level: 1 error, 2 warning, 3 normal, 4/5 verbose. */
  level: number;
  /** Milliseconds since the previous entry, as printed by Zotero. */
  deltaMs: number;
  /** Milliseconds since the first captured entry. */
  atMs: number;
  message: string;
  /** True when the message was shortened for the report. */
  truncated?: boolean;
}

export type LoaderMarkerKind = "call" | "skip" | "missing" | "error";

export interface LoaderMarker {
  entryIndex: number;
  atMs: number;
  kind: LoaderMarkerKind;
  method: string;
  pluginID: string;
  version?: string;
  reason?: string;
}

export type LifecycleAction =
  | "install"
  | "installed"
  | "enable"
  | "disable"
  | "uninstall"
  | "uninstalled";

export interface LifecycleMarker {
  atMs: number;
  action: LifecycleAction;
  pluginID: string;
}

export interface ParsedDebugLog {
  entries: DebugEntry[];
  loaderMarkers: LoaderMarker[];
  lifecycleMarkers: LifecycleMarker[];
  /** First relevant anchor, e.g. "Initializing Word Processor plugins". */
  anchorMs?: number;
  firstAtMs: number;
  lastAtMs: number;
  /** Text before the first debug entry (system info / errors). */
  preamble: string;
  warnings: string[];
}

export interface InventoryFileState {
  exists: boolean;
  size?: number;
  error?: string;
}

export interface InventoryAddon {
  id: string;
  name: string;
  version: string;
  active: boolean;
  userDisabled: boolean;
  appDisabled: boolean;
  rootURI: string;
  iconURI?: string;
  isZoteroPlugin: boolean;
  manifest: Record<string, any> | null;
  manifestFile: InventoryFileState;
  bootstrapFile: InventoryFileState;
  prefsFile: InventoryFileState;
  errors: string[];
}

export interface InventorySnapshot {
  addons: InventoryAddon[];
  /** Extensions that are not Zotero plugins (OpenH264, Widevine, ...). */
  excludedCount: number;
  errors: string[];
}

export type StepKind = "log" | "error" | "warn" | "loader" | "lifecycle";

export interface PluginStep {
  atMs: number;
  deltaMs: number;
  level: number;
  kind: StepKind;
  /** "plugin" when the message appears to come from the plugin itself. */
  source: "plugin" | "context";
  text: string;
  truncated?: boolean;
}

export interface PluginReport {
  id: string;
  name: string;
  version: string;
  rootURI: string;
  active: boolean;
  isMonitor: boolean;
  isZoteroPlugin: boolean;
  /** 0-based loading order, or -1 when it was not observed. */
  order: number;
  status: PluginStatus;
  reason?: string;
  startMs?: number;
  endMs?: number;
  durationMs?: number;
  /**
   * True when the end time was inferred from the next plugin's start
   * (Zotero's loader does not log a completion marker).
   */
  endInferred: boolean;
  /** True when the capture ended while the plugin was still starting. */
  partial: boolean;
  slow: boolean;
  errorCount: number;
  warnCount: number;
  stepCount: number;
  omittedStepCount: number;
  steps: PluginStep[];
  inventory?: {
    manifest: InventoryFileState;
    bootstrap: InventoryFileState;
    prefs: InventoryFileState;
    errors: string[];
  };
}

export interface StartupReport {
  schemaVersion: 1;
  generatedAt: string;
  monitor: {
    id: string;
    name: string;
    version: string;
  };
  environment: {
    zoteroVersion: string;
    platform: string;
    locale: string;
  };
  capture: {
    mode: CaptureMode;
    /** True when the monitor armed Zotero's in-memory debug store. */
    armedByMonitor: boolean;
    storing: boolean;
    debugLevel: number;
    entryCount: number;
    firstAtMs: number;
    lastAtMs: number;
    /** Approximate wall-clock time of the first captured entry. */
    originEpochMs: number;
    notes: string[];
  };
  summary: {
    pluginCount: number;
    capturedCount: number;
    errorCount: number;
    warnCount: number;
    slowCount: number;
    /** Sum of captured startup windows. */
    capturedDurationMs: number;
    /** Time from the first to the last startup marker. */
    pluginLoopMs: number;
    /** Time from the first to the last captured debug entry. */
    captureSpanMs: number;
    slowestPluginID?: string;
    firstPluginID?: string;
  };
  plugins: PluginReport[];
  /** Lifecycle events seen in the captured log (install/enable/...). */
  events: LifecycleMarker[];
}

export interface ReportBuilderOptions {
  monitorID: string;
  monitorName: string;
  monitorVersion: string;
  zoteroVersion: string;
  platform: string;
  locale: string;
  slowThresholdMs: number;
  maxStepsPerPlugin: number;
  includeMonitorInTotals: boolean;
  includeContextSteps: boolean;
  nowEpochMs: number;
  armedByMonitor: boolean;
  storing: boolean;
  debugLevel: number;
  captureMode: CaptureMode;
  captureNotes?: string[];
}

export interface ReportStrings {
  title: string;
  subtitle: string;
  generated: string;
  captureDebug: string;
  captureExternal: string;
  captureInventory: string;
  captureNone: string;
  firstRun: string;
  summaryPlugins: string;
  summaryCaptured: string;
  summarySpan: string;
  summaryCapture: string;
  summaryErrors: string;
  summaryWarnings: string;
  summarySlow: string;
  summarySlowest: string;
  filterAll: string;
  filterSlow: string;
  filterErrors: string;
  search: string;
  expandAll: string;
  collapseAll: string;
  export: string;
  statusOk: string;
  statusWarn: string;
  statusError: string;
  statusUnknown: string;
  statusNotLoaded: string;
  badgeMonitor: string;
  badgeSlow: string;
  badgePartial: string;
  labelStart: string;
  labelEnd: string;
  labelDuration: string;
  labelSteps: string;
  labelVersion: string;
  labelID: string;
  labelRoot: string;
  inferredEnd: string;
  noSteps: string;
  stepSourcePlugin: string;
  stepSourceContext: string;
  inventoryManifest: string;
  inventoryBootstrap: string;
  inventoryPrefs: string;
  inventoryActive: string;
  inventoryInactive: string;
  moreSteps: string;
  noData: string;
  limitations: string;
  debugLevelLow: string;
  noMarkers: string;
  exportFailed: string;
  exported: string;
  reasonCaptureEnded: string;
  reasonSkippedDisabled: string;
  reasonUserDisabled: string;
  reasonAppDisabled: string;
  reasonNoMarker: string;
  entryCount: string;
  omittedSteps: string;
}
