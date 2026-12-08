import { assert } from "chai";
import { config } from "../package.json";

const LOG = `(3)(+0000000): Initializing Word Processor plugins
(3)(+0000001): Calling bootstrap method 'startup' for plugin alpha@example.com version 1.0.0 with reason APP_STARTUP
(2)(+0000002): alpha@example.com warning
(3)(+0000005): Calling bootstrap method 'startup' for plugin beta@example.com version 2.0.0 with reason APP_STARTUP
(1)(+0000001): beta@example.com failed`;

const INVENTORY = {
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
      manifestFile: { exists: true, size: 10 },
      bootstrapFile: { exists: true, size: 20 },
      prefsFile: { exists: false },
      errors: [],
    },
  ],
  excludedCount: 0,
  errors: [],
};

describe("plugin load monitor", function () {
  it("registers the plugin instance", function () {
    assert.isNotEmpty(Zotero[config.addonInstance]);
  });

  it("exposes capture status", function () {
    const status = Zotero[config.addonInstance].api.getCaptureStatus();
    assert.isObject(status);
    assert.isBoolean(status.enabled);
    assert.isBoolean(status.armed);
    assert.isString(status.reportsDir);
  });

  it("parses a synthetic startup log", function () {
    const api = Zotero[config.addonInstance].api;
    const parsed = api.parseDebugLog(LOG);
    assert.lengthOf(parsed.entries, 5);
    assert.lengthOf(parsed.loaderMarkers, 2);
    assert.equal(parsed.anchorMs, 0);
  });

  it("builds and renders a report", function () {
    const api = Zotero[config.addonInstance].api;
    const parsed = api.parseDebugLog(LOG);
    const report = api.buildStartupReport(parsed, INVENTORY, {
      monitorID: config.addonID,
      monitorName: config.addonName,
      monitorVersion: "0.1.0",
      zoteroVersion: Zotero.version,
      platform: Services.appinfo.OS,
      locale: Zotero.locale,
      slowThresholdMs: 1,
      maxStepsPerPlugin: 50,
      includeMonitorInTotals: true,
      includeContextSteps: false,
      nowEpochMs: Date.now(),
      armedByMonitor: true,
      storing: true,
      debugLevel: 5,
      captureMode: "debug-store",
    });
    assert.equal(report.summary.capturedCount, 2);
    assert.equal(report.summary.errorCount, 1);
    const alpha = report.plugins.find(
      (plugin: any) => plugin.id === "alpha@example.com",
    );
    assert.equal(alpha.status, "warn");
    const html = api.renderReportHtml(report, api.getReportStrings());
    assert.include(html, "Alpha");
    assert.include(html, "plm-card");
  });
});
