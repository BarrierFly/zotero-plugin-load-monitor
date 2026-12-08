import { config } from "../../package.json";
import { getString } from "../utils/locale";
import * as collector from "./collector";
import { formatDuration, timestampForFilename, truncate } from "./format";
import { getReportStrings } from "./messages";
import { renderReportHtml } from "./render";
import { loadLastReport } from "./store";
import type { PluginReport, StartupReport } from "./types";

const ICONS = {
  ok: `chrome://${config.addonRef}/content/icons/status-ok.png`,
  error: `chrome://${config.addonRef}/content/icons/status-error.png`,
  warn: `chrome://${config.addonRef}/content/icons/status-warn.png`,
  info: `chrome://${config.addonRef}/content/icons/status-info.png`,
};

let iconsInitialized = false;

export function initUiIcons(): void {
  if (iconsInitialized) {
    return;
  }
  iconsInitialized = true;
  for (const [name, uri] of Object.entries(ICONS)) {
    try {
      ztoolkit.ProgressWindow.setIconURI(`plm-${name}`, uri);
    } catch {
      // Older toolkit versions may not expose the static helper.
    }
  }
}

export function registerMenus(): void {
  if (addon.data.menusRegistered) {
    return;
  }
  const icon = `chrome://${config.addonRef}/content/icons/favicon@0.5x.png`;
  try {
    ztoolkit.Menu.register("menuTools", {
      tag: "menuseparator",
      id: "pluginloadmonitor-menu-separator",
    });
    ztoolkit.Menu.register("menuTools", {
      tag: "menuitem",
      id: "pluginloadmonitor-menu-report",
      label: getString("menu-open-report"),
      icon,
      commandListener: () => {
        void openReport();
      },
    });
    ztoolkit.Menu.register("menuTools", {
      tag: "menuitem",
      id: "pluginloadmonitor-menu-folder",
      label: getString("menu-open-folder"),
      icon,
      commandListener: () => {
        void openReportsFolder();
      },
    });
    addon.data.menusRegistered = true;
  } catch (e) {
    Zotero.logError(e as Error);
  }
}

export function unregisterMenus(): void {
  if (!addon.data.menusRegistered) {
    return;
  }
  try {
    ztoolkit.unregisterAll();
  } catch (e) {
    Zotero.logError(e as Error);
  }
  addon.data.menusRegistered = false;
}

export function showCollectingWindow(): void {
  try {
    initUiIcons();
    addon.data.progressWindow?.close?.();
    const popup = new ztoolkit.ProgressWindow(config.addonName, {
      closeOnClick: true,
      closeTime: -1,
    });
    popup.createLine({
      type: "plm-info",
      text: getString("startup-collecting"),
      progress: 30,
    });
    popup.show();
    popup.startCloseTimer(10000);
    addon.data.progressWindow = popup;
  } catch (e) {
    Zotero.logError(e as Error);
  }
}

export function closeProgressWindow(): void {
  try {
    addon.data.progressWindow?.close?.();
  } catch {
    // Ignore.
  }
  addon.data.progressWindow = undefined;
}

export function showStartupWindow(report: StartupReport): void {
  try {
    initUiIcons();
    addon.data.progressWindow?.close?.();
    const headline = getString("startup-headline", {
      args: {
        count: report.summary.capturedCount,
        duration: formatDuration(report.summary.pluginLoopMs),
      },
    });
    const popup = new ztoolkit.ProgressWindow(headline, {
      closeOnClick: true,
      closeTime: -1,
    });

    const captured = report.plugins
      .filter((plugin) => plugin.order >= 0)
      .sort((a, b) => (b.durationMs || 0) - (a.durationMs || 0));
    const lines = captured.slice(0, 8);

    if (!lines.length) {
      popup.createLine({
        type: "plm-info",
        text: getString("startup-no-data"),
        progress: 100,
      });
    } else {
      const max = Math.max(1, ...lines.map((plugin) => plugin.durationMs || 0));
      for (const plugin of lines) {
        popup.createLine({
          type: lineIcon(plugin),
          text: `${truncate(plugin.name, 44)} — ${formatDuration(plugin.durationMs)}`,
          progress: Math.max(
            6,
            Math.round(((plugin.durationMs || 0) / max) * 100),
          ),
        });
      }
      if (captured.length > lines.length) {
        popup.createLine({
          type: "plm-info",
          text: getString("startup-more-plugins", {
            args: { count: captured.length - lines.length },
          }),
          progress: 100,
        });
      }
    }

    popup.addDescription(
      getString("startup-summary", {
        args: {
          captured: report.summary.capturedCount,
          total: report.summary.pluginCount,
          errors: report.summary.errorCount,
          warnings: report.summary.warnCount,
        },
      }),
    );
    if (report.capture.mode === "inventory") {
      popup.addDescription(getString("startup-first-run"));
    }
    popup.addDescription(getString("startup-open-report-hint"));
    popup.show();
    popup.startCloseTimer(12000);
    addon.data.progressWindow = popup;
  } catch (e) {
    Zotero.logError(e as Error);
  }
}

function lineIcon(plugin: PluginReport): string {
  if (plugin.status === "error") {
    return "plm-error";
  }
  if (plugin.status === "warn" || plugin.slow) {
    return "plm-warn";
  }
  if (plugin.status === "ok") {
    return "plm-ok";
  }
  return "plm-info";
}

export async function openReport(report?: StartupReport): Promise<void> {
  try {
    const value = report || (await loadLastReport());
    if (!value) {
      showMessage(getString("report-no-data"), "plm-info");
      return;
    }
    const html = renderReportHtml(value, getReportStrings());
    const dialog = new ztoolkit.Dialog(1, 1);
    dialog.addCell(0, 0, {
      tag: "div",
      namespace: "html",
      id: "pluginloadmonitor-report-root",
      styles: {
        width: "900px",
        height: "680px",
        overflow: "auto",
      },
      properties: {
        innerHTML: html,
      },
    });
    const dialogData: Record<string, any> = {
      loadCallback: () => wireReportDialog(dialog, value),
      unloadCallback: () => {
        addon.data.reportWindows.delete(dialog);
      },
    };
    dialog.setDialogData(dialogData).open(getString("report-window-title"), {
      width: 940,
      height: 740,
      resizable: true,
      centerscreen: true,
      fitContent: false,
    });
    addon.data.reportWindows.add(dialog);
  } catch (e) {
    Zotero.logError(e as Error);
    showMessage(String(e), "plm-error");
  }
}

function wireReportDialog(dialog: any, report: StartupReport): void {
  const win: Window | undefined = dialog.window;
  const doc = win?.document;
  if (!doc) {
    return;
  }

  let filter: "all" | "slow" | "errors" = "all";
  let search = "";

  const cards = () =>
    Array.from(doc.querySelectorAll("details.plm-card")) as HTMLElement[];
  const applyFilter = () => {
    const needle = search.trim().toLowerCase();
    for (const card of cards()) {
      const status = card.dataset.status || "";
      const slow = card.dataset.slow === "true";
      const text = (card.dataset.text || "").toLowerCase();
      let visible = true;
      if (filter === "slow" && !slow) {
        visible = false;
      }
      if (filter === "errors" && status !== "error") {
        visible = false;
      }
      if (needle && !text.includes(needle)) {
        visible = false;
      }
      card.hidden = !visible;
    }
  };

  for (const button of Array.from(
    doc.querySelectorAll("[data-plm-filter]"),
  ) as HTMLButtonElement[]) {
    button.addEventListener("click", () => {
      filter = (button.dataset.plmFilter as typeof filter) || "all";
      for (const other of Array.from(
        doc.querySelectorAll("[data-plm-filter]"),
      ) as HTMLButtonElement[]) {
        other.classList.toggle("active", other === button);
      }
      applyFilter();
    });
  }

  const searchInput = doc.getElementById(
    "plm-search",
  ) as HTMLInputElement | null;
  searchInput?.addEventListener("input", () => {
    search = searchInput.value;
    applyFilter();
  });

  doc.getElementById("plm-expand")?.addEventListener("click", () => {
    for (const card of cards()) {
      (card as HTMLDetailsElement).open = true;
    }
  });
  doc.getElementById("plm-collapse")?.addEventListener("click", () => {
    for (const card of cards()) {
      (card as HTMLDetailsElement).open = false;
    }
  });
  doc.getElementById("plm-export")?.addEventListener("click", () => {
    void exportReport(report, win).catch((e) => {
      Zotero.logError(e as Error);
      win?.alert(getString("report-export-failed"));
    });
  });
}

export async function exportReport(
  report: StartupReport,
  win?: Window,
): Promise<void> {
  const suggestion = `plugin-load-report-${timestampForFilename(new Date())}.json`;
  const path = await new ztoolkit.FilePicker(
    getString("report-export-dialog-title"),
    "save",
    [["JSON", "*.json"]],
    suggestion,
    win,
  ).open();
  if (!path) {
    return;
  }
  const target = /\.json$/i.test(path) ? path : `${path}.json`;
  await Zotero.File.putContentsAsync(target, JSON.stringify(report, null, 2));
  showMessage(getString("report-exported"), "plm-ok");
}

export async function openReportsFolder(): Promise<void> {
  try {
    await collector.revealReportsDir();
  } catch (e) {
    Zotero.logError(e as Error);
    showMessage(getString("report-folder-failed"), "plm-error");
  }
}

export function closeUi(): void {
  try {
    addon.data.progressWindow?.close?.();
  } catch {
    // Ignore.
  }
  for (const dialog of addon.data.reportWindows) {
    try {
      dialog.window?.close();
    } catch {
      // Ignore.
    }
  }
  addon.data.reportWindows.clear();
}

function showMessage(text: string, type = "plm-info"): void {
  try {
    initUiIcons();
    new ztoolkit.ProgressWindow(config.addonName, {
      closeOnClick: true,
      closeTime: 6000,
    })
      .createLine({ type, text, progress: 100 })
      .show();
  } catch (e) {
    Zotero.logError(e as Error);
  }
}

export function getReportStringsForTest() {
  return getReportStrings();
}
