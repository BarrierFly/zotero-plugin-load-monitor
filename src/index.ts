import { BasicTool } from "zotero-plugin-toolkit";
import Addon from "./addon";
import { config } from "../package.json";
import {
  armCapture,
  captureManual,
  disarmCapture,
  getCaptureStatus,
} from "./modules/capture";
import * as collector from "./modules/collector";
import { getReportStrings } from "./modules/messages";
import { parseDebugLog } from "./modules/parser";
import { renderReportHtml } from "./modules/render";
import { buildStartupReport } from "./modules/report";
import { loadLastReport } from "./modules/store";
import { exportReport, openReport, openReportsFolder } from "./modules/ui";

const basicTool = new BasicTool();

// @ts-expect-error - Plugin instance is not typed
if (!basicTool.getGlobal("Zotero")[config.addonInstance]) {
  _globalThis.addon = new Addon();
  defineGlobal("ztoolkit", () => {
    return _globalThis.addon.data.ztoolkit;
  });
  // @ts-expect-error - Plugin instance is not typed
  Zotero[config.addonInstance] = addon;
}

addon.api = {
  getCaptureStatus,
  getLastReport: () => addon.data.lastReport || null,
  loadLastReport,
  openReport,
  exportReport,
  openReportsFolder,
  armNextStartup: () => armCapture(true),
  disarmCapture,
  captureNow: captureManual,
  getLiveEvents: () => addon.data.liveEvents.slice(),
  getReportsDir: () => collector.getReportsDir(),
  parseDebugLog,
  buildStartupReport,
  renderReportHtml,
  getReportStrings,
};

function defineGlobal(name: Parameters<BasicTool["getGlobal"]>[0]): void;
function defineGlobal(name: string, getter: () => any): void;
function defineGlobal(name: string, getter?: () => any) {
  Object.defineProperty(_globalThis, name, {
    get() {
      return getter ? getter() : basicTool.getGlobal(name);
    },
  });
}
