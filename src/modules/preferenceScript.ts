import { config } from "../../package.json";
import { getString } from "../utils/locale";
import { getPref, setPref } from "../utils/prefs";
import {
  armCapture,
  disarmCapture,
  getCaptureStatus,
} from "../modules/capture";
import { formatDateTime } from "../modules/format";
import { openReport, openReportsFolder } from "../modules/ui";

export async function registerPrefsScripts(win: Window): Promise<void> {
  const doc = win.document;
  const status = getCaptureStatus();

  const statusEl = doc.getElementById(`${config.addonRef}-status`);
  if (statusEl) {
    statusEl.textContent = status.armed
      ? getString("prefs-status-armed")
      : getString("prefs-status-not-armed");
  }

  const lastEl = doc.getElementById(`${config.addonRef}-last-capture`);
  if (lastEl) {
    lastEl.textContent = status.lastCaptureAt
      ? getString("prefs-last-capture", {
          args: { time: formatDateTime(Date.parse(status.lastCaptureAt)) },
        })
      : getString("prefs-last-capture-never");
  }

  const dirEl = doc.getElementById(`${config.addonRef}-reports-dir`);
  if (dirEl) {
    dirEl.textContent = status.reportsDir;
  }

  const debugEl = doc.getElementById(`${config.addonRef}-debug-level`);
  if (debugEl) {
    debugEl.textContent = `debug.level = ${status.debugLevel}`;
  }

  wireButton(doc, `${config.addonRef}-open-report`, () => {
    void openReport();
  });
  wireButton(doc, `${config.addonRef}-open-folder`, () => {
    void openReportsFolder();
  });
  wireButton(doc, `${config.addonRef}-arm`, () => {
    const ok = armCapture(true);
    const target = doc.getElementById(`${config.addonRef}-status`);
    if (target) {
      target.textContent = ok
        ? getString("prefs-status-armed")
        : getString("prefs-status-not-armed");
    }
  });
  wireButton(doc, `${config.addonRef}-disarm`, () => {
    disarmCapture();
    const target = doc.getElementById(`${config.addonRef}-status`);
    if (target) {
      target.textContent = getString("prefs-status-not-armed");
    }
  });

  bindNumberPref(
    doc,
    `${config.addonRef}-slow-threshold`,
    "slowThresholdMs",
    500,
    0,
    60000,
  );
  bindNumberPref(
    doc,
    `${config.addonRef}-keep-reports`,
    "keepReports",
    5,
    1,
    50,
  );
  bindNumberPref(
    doc,
    `${config.addonRef}-max-steps`,
    "maxStepsPerPlugin",
    200,
    10,
    2000,
  );
}

function bindNumberPref(
  doc: Document,
  id: string,
  key: "slowThresholdMs" | "keepReports" | "maxStepsPerPlugin",
  fallback: number,
  min: number,
  max: number,
): void {
  const input = doc.getElementById(id) as HTMLInputElement | null;
  if (!input) {
    return;
  }
  const current = Number(getPref(key));
  input.value = String(
    Number.isFinite(current) && current > 0 ? current : fallback,
  );
  input.addEventListener("change", () => {
    const parsed = Number.parseInt(input.value, 10);
    const value = Math.min(
      max,
      Math.max(min, Number.isFinite(parsed) ? parsed : fallback),
    );
    input.value = String(value);
    setPref(key, value);
  });
}

function wireButton(doc: Document, id: string, callback: () => void): void {
  const button = doc.getElementById(id);
  if (!button) {
    return;
  }
  button.addEventListener("click", callback);
}
