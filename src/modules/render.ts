import {
  escapeHtml,
  formatClock,
  formatDateTime,
  formatDuration,
  formatRelative,
  truncate,
} from "./format";
import type {
  PluginReport,
  PluginStatus,
  ReportStrings,
  StartupReport,
} from "./types";

export function renderReportHtml(
  report: StartupReport,
  strings: ReportStrings,
): string {
  const mode = report.capture.mode;
  const captured = mode === "debug-store" || mode === "external-debug-store";
  const captureText =
    mode === "debug-store"
      ? strings.captureDebug
      : mode === "external-debug-store"
        ? strings.captureExternal
        : mode === "inventory"
          ? strings.captureInventory
          : strings.captureNone;

  const origin = report.capture.originEpochMs;
  const cards = report.plugins
    .map((plugin) => renderPluginCard(plugin, report, strings, origin))
    .join("\n");

  const notes = report.capture.notes
    .filter(Boolean)
    .map((note) => `<li>${escapeHtml(note)}</li>`)
    .join("");

  const slowest = report.summary.slowestPluginID
    ? report.plugins.find(
        (plugin) => plugin.id === report.summary.slowestPluginID,
      )
    : undefined;

  return `<style>
${REPORT_CSS}
</style>
<div class="plm-report">
  <header class="plm-header">
    <div class="plm-title">${escapeHtml(strings.title)}</div>
    <div class="plm-subtitle">${escapeHtml(strings.subtitle)} · Zotero ${escapeHtml(
      report.environment.zoteroVersion,
    )} · ${escapeHtml(report.environment.platform)} · ${escapeHtml(
      report.environment.locale,
    )}</div>
    <div class="plm-subtitle">${escapeHtml(strings.generated)}: ${escapeHtml(
      formatDateTime(Date.parse(report.generatedAt)),
    )}</div>
    <div class="plm-capture ${captured ? "plm-capture-ok" : "plm-capture-wait"}">${escapeHtml(
      captureText,
    )}</div>
    ${notes ? `<ul class="plm-notes">${notes}</ul>` : ""}
    ${
      mode === "inventory"
        ? `<div class="plm-banner">${escapeHtml(strings.firstRun)}</div>`
        : ""
    }
    ${
      report.capture.debugLevel < 3
        ? `<div class="plm-banner plm-banner-warn">${escapeHtml(
            strings.debugLevelLow,
          )}</div>`
        : ""
    }
    ${
      report.capture.entryCount > 0 && report.summary.capturedCount === 0
        ? `<div class="plm-banner plm-banner-warn">${escapeHtml(
            strings.noMarkers,
          )}</div>`
        : ""
    }
  </header>

  <section class="plm-summary">
    ${renderStat(strings.summaryPlugins, String(report.summary.pluginCount))}
    ${renderStat(strings.summaryCaptured, String(report.summary.capturedCount))}
    ${renderStat(strings.summarySpan, formatDuration(report.summary.pluginLoopMs))}
    ${renderStat(strings.summaryCapture, formatDuration(report.summary.captureSpanMs))}
    ${renderStat(strings.summarySlow, String(report.summary.slowCount))}
    ${renderStat(
      strings.summaryErrors,
      `${report.summary.errorCount} / ${report.summary.warnCount}`,
    )}
    ${
      slowest
        ? `<div class="plm-stat plm-stat-wide"><b>${escapeHtml(
            truncate(slowest.name, 40),
          )}</b><span>${escapeHtml(strings.summarySlowest)} · ${escapeHtml(
            formatDuration(slowest.durationMs),
          )}</span></div>`
        : ""
    }
  </section>

  <div class="plm-toolbar">
    <div class="plm-filters">
      <button type="button" class="plm-btn plm-filter active" data-plm-filter="all">${escapeHtml(
        strings.filterAll,
      )}</button>
      <button type="button" class="plm-btn plm-filter" data-plm-filter="slow">${escapeHtml(
        strings.filterSlow,
      )}</button>
      <button type="button" class="plm-btn plm-filter" data-plm-filter="errors">${escapeHtml(
        strings.filterErrors,
      )}</button>
    </div>
    <input id="plm-search" class="plm-search" type="search" placeholder="${escapeHtml(
      strings.search,
    )}" />
    <button type="button" class="plm-btn" id="plm-expand">${escapeHtml(
      strings.expandAll,
    )}</button>
    <button type="button" class="plm-btn" id="plm-collapse">${escapeHtml(
      strings.collapseAll,
    )}</button>
    <button type="button" class="plm-btn plm-btn-primary" id="plm-export">${escapeHtml(
      strings.export,
    )}</button>
  </div>

  <div id="plm-list" class="plm-list">
    ${cards || `<div class="plm-empty">${escapeHtml(strings.noData)}</div>`}
  </div>

  <footer class="plm-footer">
    <div>${escapeHtml(strings.limitations)}</div>
    <div>${escapeHtml(strings.labelStart)}: ${escapeHtml(
      formatClock(origin),
    )} · ${escapeHtml(strings.entryCount)}: ${report.capture.entryCount} · ${escapeHtml(
      strings.summaryCapture,
    )}: ${escapeHtml(formatDuration(report.capture.lastAtMs))}</div>
  </footer>
</div>`;
}

function renderStat(label: string, value: string): string {
  return `<div class="plm-stat"><b>${escapeHtml(value)}</b><span>${escapeHtml(
    label,
  )}</span></div>`;
}

function renderPluginCard(
  plugin: PluginReport,
  report: StartupReport,
  strings: ReportStrings,
  origin: number,
): string {
  const status = plugin.status;
  const badges: string[] = [];
  if (plugin.isMonitor) {
    badges.push(
      `<span class="plm-badge plm-badge-monitor">${escapeHtml(strings.badgeMonitor)}</span>`,
    );
  }
  if (plugin.slow) {
    badges.push(
      `<span class="plm-badge plm-badge-slow">${escapeHtml(strings.badgeSlow)}</span>`,
    );
  }
  if (plugin.partial) {
    badges.push(
      `<span class="plm-badge plm-badge-partial">${escapeHtml(strings.badgePartial)}</span>`,
    );
  }
  if (plugin.version) {
    badges.push(`<span class="plm-badge">${escapeHtml(plugin.version)}</span>`);
  }
  if (plugin.order >= 0) {
    badges.push(
      `<span class="plm-badge">${escapeHtml(strings.labelDuration)} ${escapeHtml(
        formatDuration(plugin.durationMs),
      )}</span>`,
    );
  }
  if (plugin.status === "warn" && plugin.warnCount) {
    badges.push(
      `<span class="plm-badge plm-badge-warn">${plugin.warnCount} ${escapeHtml(strings.statusWarn)}</span>`,
    );
  }
  if (plugin.status === "error" && plugin.errorCount) {
    badges.push(
      `<span class="plm-badge plm-badge-error">${plugin.errorCount} ${escapeHtml(strings.statusError)}</span>`,
    );
  }

  const statusText = statusLabel(status, strings);
  const open = plugin.slow || status === "error" ? " open" : "";
  const searchText = [
    plugin.name,
    plugin.id,
    plugin.version,
    plugin.rootURI,
    ...plugin.steps.slice(0, 20).map((step) => step.text),
  ]
    .join(" ")
    .replace(/\s+/g, " ")
    .slice(0, 4000);

  const phases: string[] = [];
  if (plugin.order >= 0) {
    phases.push(
      `<div class="plm-phase"><span>${escapeHtml(strings.labelStart)}</span><b>${escapeHtml(
        formatRelative(plugin.startMs),
      )}</b><span>${escapeHtml(strings.labelEnd)}</span><b>${escapeHtml(
        plugin.partial ? "—" : formatRelative(plugin.endMs),
      )}</b><span>${escapeHtml(strings.labelDuration)}</span><b>${escapeHtml(
        formatDuration(plugin.durationMs),
      )}</b>${
        plugin.endInferred
          ? `<span class="plm-muted">${escapeHtml(strings.inferredEnd)}</span>`
          : ""
      }</div>`,
    );
    phases.push(
      `<div class="plm-phase plm-muted">${escapeHtml(strings.labelStart)} = ${escapeHtml(
        formatClock(origin + (plugin.startMs || 0)),
      )}</div>`,
    );
  }

  const inventory = plugin.inventory
    ? `<div class="plm-inventory">${[
        renderFileState(strings.inventoryManifest, plugin.inventory.manifest),
        renderFileState(strings.inventoryBootstrap, plugin.inventory.bootstrap),
        renderFileState(strings.inventoryPrefs, plugin.inventory.prefs),
        `<span class="plm-inv ${plugin.active ? "plm-inv-ok" : "plm-inv-off"}">${escapeHtml(
          plugin.active ? strings.inventoryActive : strings.inventoryInactive,
        )}</span>`,
      ].join("")}</div>`
    : "";

  const reason = renderReason(plugin.reason, strings);
  let steps = "";
  if (plugin.steps.length) {
    steps = `<ol class="plm-steps">${plugin.steps
      .map(
        (step) => `<li class="plm-step plm-step-${step.kind}">
  <span class="plm-time">${escapeHtml(formatRelative(step.atMs))}</span>
  <span class="plm-delta" title="${escapeHtml(strings.labelDuration)}">${escapeHtml(
    formatDuration(step.deltaMs),
  )}</span>
  <span class="plm-level plm-level-${step.level}">${step.level}</span>
  <span class="plm-src plm-src-${step.source}">${escapeHtml(
    step.source === "plugin"
      ? strings.stepSourcePlugin
      : strings.stepSourceContext,
  )}</span>
  <pre class="plm-msg">${escapeHtml(step.text)}</pre>
</li>`,
      )
      .join("")}</ol>`;
    if (plugin.omittedStepCount > 0) {
      steps += `<div class="plm-more">${escapeHtml(
        fill(strings.omittedSteps, { count: plugin.omittedStepCount }),
      )}</div>`;
    }
  } else if (plugin.order >= 0) {
    steps = `<div class="plm-empty-inline">${escapeHtml(strings.noSteps)}${
      plugin.omittedStepCount > 0
        ? ` ${escapeHtml(
            fill(strings.omittedSteps, { count: plugin.omittedStepCount }),
          )}`
        : ""
    }</div>`;
  }

  return `<details class="plm-card plm-card-${status}" data-status="${status}" data-slow="${
    plugin.slow ? "true" : "false"
  }" data-text="${escapeHtml(searchText)}"${open}>
  <summary class="plm-card-head">
    <span class="plm-dot plm-dot-${status}" title="${escapeHtml(statusText)}"></span>
    <span class="plm-card-title">${escapeHtml(plugin.name)}</span>
    <span class="plm-card-id">${escapeHtml(plugin.id)}</span>
    <span class="plm-card-status">${escapeHtml(statusText)}</span>
    <span class="plm-card-badges">${badges.join("")}</span>
  </summary>
  <div class="plm-card-body">
    ${
      plugin.rootURI
        ? `<div class="plm-root" title="${escapeHtml(
            prettyURI(plugin.rootURI),
          )}">${escapeHtml(strings.labelRoot)}: ${escapeHtml(
            prettyURI(plugin.rootURI),
          )}</div>`
        : ""
    }
    ${phases.join("")}
    ${reason ? `<div class="plm-reason">${escapeHtml(reason)}</div>` : ""}
    ${inventory}
    ${steps}
  </div>
</details>`;
}

function renderFileState(
  label: string,
  state: { exists: boolean; size?: number; error?: string },
): string {
  const text = state.exists
    ? `${label} · ${formatBytes(state.size)}`
    : `${label} · —`;
  return `<span class="plm-inv ${state.exists ? "plm-inv-ok" : "plm-inv-off"}" title="${escapeHtml(
    state.error || "",
  )}">${escapeHtml(text)}</span>`;
}

function formatBytes(bytes: number | undefined): string {
  if (!bytes) {
    return "0 B";
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function prettyURI(uri: string): string {
  try {
    return decodeURIComponent(uri);
  } catch {
    return uri;
  }
}

function statusLabel(status: PluginStatus, strings: ReportStrings): string {
  switch (status) {
    case "ok":
      return strings.statusOk;
    case "warn":
      return strings.statusWarn;
    case "error":
      return strings.statusError;
    case "not-loaded":
      return strings.statusNotLoaded;
    default:
      return strings.statusUnknown;
  }
}

function renderReason(
  reason: string | undefined,
  strings: ReportStrings,
): string {
  switch (reason) {
    case "capture-ended":
      return strings.reasonCaptureEnded;
    case "skipped-disabled":
      return strings.reasonSkippedDisabled;
    case "user-disabled":
      return strings.reasonUserDisabled;
    case "app-disabled":
      return strings.reasonAppDisabled;
    case "no-startup-marker":
      return strings.reasonNoMarker;
    default:
      return "";
  }
}

function fill(template: string, values: Record<string, unknown>): string {
  return template.replace(/\{\s*\$?(\w+)\s*\}/g, (_, key) =>
    values[key] === undefined ? `{${key}}` : String(values[key]),
  );
}

const REPORT_CSS = `
:root {
  color-scheme: light dark;
  --plm-fg: CanvasText;
  --plm-bg: Canvas;
  --plm-muted: color-mix(in srgb, CanvasText 62%, transparent);
  --plm-border: color-mix(in srgb, CanvasText 18%, transparent);
  --plm-soft: color-mix(in srgb, CanvasText 5%, Canvas);
  --plm-softer: color-mix(in srgb, CanvasText 3%, Canvas);
  --plm-blue: #0a84ff;
  --plm-green: #1e8e3e;
  --plm-orange: #c93400;
  --plm-red: #d70015;
}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { color: var(--plm-fg); background: var(--plm-bg); }
.plm-report {
  font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
  font-size: 13px;
  line-height: 1.4;
  padding: 14px 16px 24px;
  min-width: 720px;
}
.plm-header { margin-bottom: 10px; }
.plm-title { font-size: 20px; font-weight: 700; }
.plm-subtitle { color: var(--plm-muted); margin-top: 2px; }
.plm-capture {
  margin-top: 8px; padding: 6px 10px; border-radius: 6px;
  border: 1px solid var(--plm-border); background: var(--plm-softer);
}
.plm-capture-ok { border-left: 4px solid var(--plm-green); }
.plm-capture-wait { border-left: 4px solid var(--plm-orange); }
.plm-notes { margin: 8px 0 0; padding-left: 20px; color: var(--plm-muted); }
.plm-notes li { margin: 2px 0; }
.plm-banner {
  margin-top: 8px; padding: 10px 12px; border-radius: 6px;
  background: color-mix(in srgb, var(--plm-orange) 12%, Canvas);
  border: 1px solid color-mix(in srgb, var(--plm-orange) 45%, transparent);
}
.plm-banner-warn {
  background: color-mix(in srgb, var(--plm-red) 10%, Canvas);
  border-color: color-mix(in srgb, var(--plm-red) 40%, transparent);
}
.plm-summary {
  display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0;
}
.plm-stat {
  display: flex; flex-direction: column; min-width: 88px;
  padding: 8px 12px; border: 1px solid var(--plm-border);
  border-radius: 8px; background: var(--plm-soft);
}
.plm-stat b { font-size: 18px; }
.plm-stat span { color: var(--plm-muted); font-size: 11px; }
.plm-stat-wide { min-width: 180px; }
.plm-stat-wide b { font-size: 14px; }
.plm-toolbar {
  position: sticky; top: 0; z-index: 2; display: flex; flex-wrap: wrap;
  gap: 6px; align-items: center; padding: 8px 0;
  background: var(--plm-bg); border-bottom: 1px solid var(--plm-border);
}
.plm-filters { display: flex; gap: 4px; }
.plm-btn {
  font: inherit; color: var(--plm-fg); cursor: pointer;
  border: 1px solid var(--plm-border); background: var(--plm-soft);
  border-radius: 6px; padding: 4px 10px;
}
.plm-btn:hover { background: color-mix(in srgb, CanvasText 10%, Canvas); }
.plm-btn.active { border-color: var(--plm-blue); color: var(--plm-blue); }
.plm-btn-primary { border-color: var(--plm-blue); }
.plm-search {
  font: inherit; color: var(--plm-fg); background: var(--plm-bg);
  border: 1px solid var(--plm-border); border-radius: 6px;
  padding: 5px 9px; min-width: 220px; flex: 1 1 220px;
}
.plm-list { display: flex; flex-direction: column; gap: 7px; margin-top: 10px; }
.plm-card {
  border: 1px solid var(--plm-border); border-radius: 8px;
  background: var(--plm-softer); overflow: hidden;
}
.plm-card[hidden] { display: none; }
.plm-card-error { border-left: 4px solid var(--plm-red); }
.plm-card-warn { border-left: 4px solid var(--plm-orange); }
.plm-card-ok { border-left: 4px solid var(--plm-green); }
.plm-card-unknown, .plm-card-not-loaded { border-left: 4px solid var(--plm-muted); }
.plm-card-head {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  padding: 8px 12px; cursor: pointer; user-select: none;
  background: var(--plm-soft);
}
.plm-card-head::-webkit-details-marker { display: none; }
.plm-dot { width: 9px; height: 9px; border-radius: 50%; flex: 0 0 auto; }
.plm-dot-ok { background: var(--plm-green); }
.plm-dot-warn { background: var(--plm-orange); }
.plm-dot-error { background: var(--plm-red); }
.plm-dot-unknown, .plm-dot-not-loaded { background: var(--plm-muted); }
.plm-card-title { font-weight: 650; }
.plm-card-id { color: var(--plm-muted); font-family: ui-monospace, monospace; font-size: 11px; }
.plm-card-status { color: var(--plm-muted); font-size: 11px; }
.plm-card-badges { margin-left: auto; display: flex; gap: 4px; flex-wrap: wrap; }
.plm-badge {
  padding: 1px 6px; border-radius: 999px; font-size: 11px;
  border: 1px solid var(--plm-border); color: var(--plm-muted);
}
.plm-badge-monitor { color: var(--plm-blue); border-color: color-mix(in srgb, var(--plm-blue) 50%, transparent); }
.plm-badge-slow { color: var(--plm-orange); border-color: color-mix(in srgb, var(--plm-orange) 50%, transparent); }
.plm-badge-partial { color: var(--plm-muted); }
.plm-badge-warn { color: var(--plm-orange); border-color: color-mix(in srgb, var(--plm-orange) 50%, transparent); }
.plm-badge-error { color: var(--plm-red); border-color: color-mix(in srgb, var(--plm-red) 50%, transparent); }
.plm-card-body { padding: 8px 12px 10px; }
.plm-root { color: var(--plm-muted); font-family: ui-monospace, monospace; font-size: 11px; overflow-wrap: anywhere; margin-bottom: 5px; }
.plm-phase { display: flex; gap: 8px; flex-wrap: wrap; align-items: baseline; margin: 3px 0; }
.plm-phase span { color: var(--plm-muted); }
.plm-muted { color: var(--plm-muted); }
.plm-reason { margin: 5px 0; color: var(--plm-muted); }
.plm-inventory { display: flex; flex-wrap: wrap; gap: 5px; margin: 7px 0; }
.plm-inv {
  font-size: 11px; padding: 2px 7px; border-radius: 999px;
  border: 1px solid var(--plm-border); color: var(--plm-muted);
}
.plm-inv-ok { color: var(--plm-green); border-color: color-mix(in srgb, var(--plm-green) 45%, transparent); }
.plm-inv-off { color: var(--plm-muted); }
.plm-steps { list-style: none; margin: 8px 0 0; padding: 0; }
.plm-step {
  display: grid; grid-template-columns: 82px 68px 26px 64px 1fr;
  gap: 6px; align-items: start; padding: 4px 0;
  border-top: 1px solid var(--plm-border);
}
.plm-time { font-family: ui-monospace, monospace; font-size: 11px; color: var(--plm-muted); }
.plm-delta { font-family: ui-monospace, monospace; font-size: 10px; color: var(--plm-muted); text-align: right; }
.plm-level {
  font-family: ui-monospace, monospace; font-size: 10px; text-align: center;
  border-radius: 4px; border: 1px solid var(--plm-border);
}
.plm-level-1 { color: var(--plm-red); border-color: color-mix(in srgb, var(--plm-red) 45%, transparent); }
.plm-level-2 { color: var(--plm-orange); border-color: color-mix(in srgb, var(--plm-orange) 45%, transparent); }
.plm-src { font-size: 10px; color: var(--plm-muted); overflow: hidden; text-overflow: ellipsis; }
.plm-src-plugin { color: var(--plm-blue); }
.plm-msg {
  margin: 0; font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px; white-space: pre-wrap; overflow-wrap: anywhere;
  color: var(--plm-fg);
}
.plm-step-error .plm-msg { color: var(--plm-red); }
.plm-step-warn .plm-msg { color: var(--plm-orange); }
.plm-more, .plm-empty-inline { margin-top: 6px; color: var(--plm-muted); font-size: 12px; }
.plm-empty { padding: 30px; text-align: center; color: var(--plm-muted); }
.plm-footer {
  margin-top: 16px; padding-top: 10px; border-top: 1px solid var(--plm-border);
  color: var(--plm-muted); font-size: 11px; display: flex; flex-direction: column; gap: 3px;
}
`;
