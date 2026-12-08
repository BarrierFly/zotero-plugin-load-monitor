import { getPref, setPref } from "../utils/prefs";
import * as collector from "./collector";
import type { StartupReport } from "./types";

export async function loadLastReport(): Promise<StartupReport | null> {
  if (addon.data.lastReport) {
    return addon.data.lastReport;
  }

  const candidates: string[] = [];
  const lastFile = String(getPref("lastReportFile") || "");
  if (lastFile) {
    candidates.push(lastFile);
  }
  candidates.push(await collector.latestReportFile());

  for (const path of candidates) {
    try {
      const report = (await collector.readReportFile(path)) as StartupReport;
      addon.data.lastReport = report;
      if (!lastFile) {
        setPref("lastReportFile", path);
      }
      return report;
    } catch {
      // Try the next candidate.
    }
  }
  return null;
}

export function setLastReport(report: StartupReport | null): void {
  addon.data.lastReport = report || undefined;
}
