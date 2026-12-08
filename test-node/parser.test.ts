import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_REPORT_STRINGS } from "../src/modules/defaultStrings";
import { formatDuration, escapeHtml } from "../src/modules/format";
import { getAppStartupMarkers, parseDebugLog } from "../src/modules/parser";
import { renderReportHtml } from "../src/modules/render";
import { buildStartupReport } from "../src/modules/report";
import type { InventorySnapshot } from "../src/modules/types";

const STRINGS = DEFAULT_REPORT_STRINGS;

const PREAMBLE = `\n\nappName => Zotero, version => 10.0.6\n\n=========================================================\n\n`;

const LOG = `${PREAMBLE}(3)(+0000000): Using data directory C:\\zotero
(3)(+0000030): Initializing Word Processor plugins
(3)(+0000001): Calling bootstrap method 'startup' for plugin alpha@example.com version 1.0.0 with reason APP_STARTUP
(3)(+0000000): alpha step one
(2)(+0000005): alpha@example.com warning
(3)(+0000001): Zotero core noise
(3)(+0000006): Calling bootstrap method 'startup' for plugin beta@example.com version 2.0.0 with reason APP_STARTUP
(3)(+0000123): beta step
(1)(+0000001): beta@example.com exploded
(3)(+0000002): Calling bootstrap method 'startup' for plugin plugin-load-monitor@opencode version 0.1.0 with reason APP_STARTUP
(3)(+0000010): monitor reading the log`;

const INVENTORY: InventorySnapshot = {
  addons: [
    {
      id: "alpha@example.com",
      name: "Alpha",
      version: "1.0.0",
      active: true,
      userDisabled: false,
      appDisabled: false,
      rootURI: "file:///alpha/",
      isZoteroPlugin: true,
      manifest: { applications: { zotero: {} } },
      manifestFile: { exists: true, size: 100 },
      bootstrapFile: { exists: true, size: 200 },
      prefsFile: { exists: false },
      errors: [],
    },
    {
      id: "beta@example.com",
      name: "Beta",
      version: "2.0.0",
      active: true,
      userDisabled: false,
      appDisabled: false,
      rootURI: "file:///beta/",
      isZoteroPlugin: true,
      manifest: { applications: { zotero: {} } },
      manifestFile: { exists: true, size: 100 },
      bootstrapFile: { exists: true, size: 200 },
      prefsFile: { exists: false },
      errors: [],
    },
    {
      id: "disabled@example.com",
      name: "Disabled",
      version: "3.0.0",
      active: false,
      userDisabled: true,
      appDisabled: false,
      rootURI: "file:///disabled/",
      isZoteroPlugin: true,
      manifest: { applications: { zotero: {} } },
      manifestFile: { exists: true, size: 100 },
      bootstrapFile: { exists: true, size: 200 },
      prefsFile: { exists: false },
      errors: [],
    },
    {
      id: "plugin-load-monitor@opencode",
      name: "Plugin Load Monitor",
      version: "0.1.0",
      active: true,
      userDisabled: false,
      appDisabled: false,
      rootURI: "file:///monitor/",
      isZoteroPlugin: true,
      manifest: { applications: { zotero: {} } },
      manifestFile: { exists: true, size: 100 },
      bootstrapFile: { exists: true, size: 200 },
      prefsFile: { exists: true, size: 50 },
      errors: [],
    },
  ],
  excludedCount: 2,
  errors: [],
};

test("parseDebugLog keeps deltas, multi-line entries and loader markers", () => {
  const parsed = parseDebugLog(LOG);
  assert.equal(parsed.preamble.includes("appName => Zotero"), true);
  assert.equal(parsed.entries.length, 11);
  assert.equal(parsed.entries[0].atMs, 0);
  assert.equal(parsed.entries[1].atMs, 30);
  assert.equal(parsed.anchorMs, 30);
  const markers = getAppStartupMarkers(parsed);
  assert.deepEqual(
    markers.map((marker) => marker.pluginID),
    ["alpha@example.com", "beta@example.com", "plugin-load-monitor@opencode"],
  );
});

test("buildStartupReport infers end times from the next plugin", () => {
  const parsed = parseDebugLog(LOG);
  const report = buildStartupReport(parsed, INVENTORY, {
    monitorID: "plugin-load-monitor@opencode",
    monitorName: "Plugin Load Monitor",
    monitorVersion: "0.1.0",
    zoteroVersion: "10.0.6",
    platform: "WINNT",
    locale: "en-US",
    slowThresholdMs: 10,
    maxStepsPerPlugin: 200,
    includeMonitorInTotals: true,
    includeContextSteps: false,
    nowEpochMs: 1_700_000_000_000,
    armedByMonitor: true,
    storing: true,
    debugLevel: 5,
    captureMode: "debug-store",
  });

  const alpha = report.plugins.find(
    (plugin) => plugin.id === "alpha@example.com",
  )!;
  const beta = report.plugins.find(
    (plugin) => plugin.id === "beta@example.com",
  )!;
  const disabled = report.plugins.find(
    (plugin) => plugin.id === "disabled@example.com",
  )!;

  assert.equal(alpha.startMs, 31);
  assert.equal(alpha.durationMs, 12);
  assert.equal(alpha.status, "warn");
  assert.equal(alpha.stepCount, 2);
  assert.equal(alpha.omittedStepCount, 1);
  assert.equal(alpha.endInferred, true);

  assert.equal(beta.durationMs, 126);
  assert.equal(beta.status, "error");
  assert.equal(beta.errorCount, 1);

  assert.equal(disabled.status, "not-loaded");
  assert.equal(disabled.reason, "user-disabled");
  assert.equal(report.summary.capturedCount, 3);
  assert.equal(report.summary.errorCount, 1);
});

test("renderReportHtml escapes plugin-controlled strings", () => {
  const parsed = parseDebugLog(LOG);
  const report = buildStartupReport(parsed, INVENTORY, {
    monitorID: "plugin-load-monitor@opencode",
    monitorName: "Plugin Load Monitor",
    monitorVersion: "0.1.0",
    zoteroVersion: "10.0.6",
    platform: "WINNT",
    locale: "en-US",
    slowThresholdMs: 10,
    maxStepsPerPlugin: 200,
    includeMonitorInTotals: true,
    includeContextSteps: false,
    nowEpochMs: 1_700_000_000_000,
    armedByMonitor: true,
    storing: true,
    debugLevel: 5,
    captureMode: "debug-store",
  });
  report.plugins[0].name = `<script>alert("x")</script>`;
  report.plugins[0].omittedStepCount = 3;
  const html = renderReportHtml(report, STRINGS);
  assert.equal(html.includes("<script>alert"), false);
  assert.equal(html.includes("&lt;script&gt;alert"), true);
  assert.equal(html.includes("$count"), false);
  assert.equal(html.includes("3 more log entries hidden"), true);
});

test("format helpers stay readable", () => {
  assert.equal(escapeHtml(`<&"'`), "&lt;&amp;&quot;&#39;");
  assert.equal(formatDuration(0), "<1 ms");
  assert.equal(formatDuration(999), "999 ms");
  assert.equal(formatDuration(1234), "1.23 s");
  assert.equal(formatDuration(61000), "1m 1.0s");
});
