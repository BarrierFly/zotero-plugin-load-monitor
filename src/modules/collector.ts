import type {
  InventoryAddon,
  InventoryFileState,
  InventorySnapshot,
} from "./types";

const ADDON_MANAGER_URI = "resource://gre/modules/AddonManager.sys.mjs";
const FILE_NOT_FOUND =
  /NS_ERROR_FILE_NOT_FOUND|Component returned failure code: 0x80520012|not found/i;

interface AddonManagerLike {
  getAddonsByTypes(types: string[]): Promise<any[]>;
}

export function getAddonManager(): AddonManagerLike {
  return ChromeUtils.importESModule(ADDON_MANAGER_URI).AddonManager;
}

export async function readInventory(): Promise<InventorySnapshot> {
  const errors: string[] = [];
  const addons: InventoryAddon[] = [];
  let excludedCount = 0;

  let rawAddons: any[];
  try {
    rawAddons = await getAddonManager().getAddonsByTypes(["extension"]);
  } catch (e) {
    errors.push(`Failed to enumerate extensions: ${errorMessage(e)}`);
    return { addons, excludedCount, errors };
  }

  for (const addon of rawAddons) {
    try {
      const item = await inspectAddon(addon);
      if (item.isZoteroPlugin) {
        addons.push(item);
      } else {
        excludedCount++;
      }
    } catch (e) {
      errors.push(
        `Failed to inspect ${addon?.id || "unknown add-on"}: ${errorMessage(e)}`,
      );
    }
  }

  addons.sort((a, b) => {
    const nameCompare = a.name.localeCompare(b.name);
    return nameCompare || a.id.localeCompare(b.id);
  });

  return { addons, excludedCount, errors };
}

async function inspectAddon(addon: any): Promise<InventoryAddon> {
  const errors: string[] = [];
  let rootURI = "";
  try {
    const uri = addon.getResourceURI?.();
    rootURI = uri?.spec || "";
  } catch (e) {
    errors.push(`getResourceURI(): ${errorMessage(e)}`);
  }

  const manifestFile = await readResourceFile(addon, rootURI, "manifest.json");
  let manifest: Record<string, any> | null = null;
  if (manifestFile.exists) {
    try {
      const manifestText = await Zotero.File.getResourceAsync(
        joinURI(rootURI, "manifest.json"),
      );
      manifest = JSON.parse(manifestText);
    } catch (e) {
      errors.push(`Invalid manifest.json: ${errorMessage(e)}`);
    }
  }

  const zoteroManifest =
    manifest?.applications?.zotero ||
    manifest?.browser_specific_settings?.zotero;

  const bootstrapFile = await readResourceFile(addon, rootURI, "bootstrap.js");
  const prefsFile = await readResourceFile(addon, rootURI, "prefs.js");

  let iconURI: string | undefined;
  try {
    iconURI = (await Zotero.Plugins.getIconURI(addon.id, 32)) || undefined;
  } catch {
    iconURI = undefined;
  }

  return {
    id: String(addon.id || ""),
    name: String(addon.name || addon.id || ""),
    version: String(addon.version || ""),
    active: !!addon.isActive,
    userDisabled: !!addon.userDisabled,
    appDisabled: !!addon.appDisabled,
    rootURI,
    iconURI,
    isZoteroPlugin: !!zoteroManifest,
    manifest,
    manifestFile,
    bootstrapFile,
    prefsFile,
    errors,
  };
}

async function readResourceFile(
  _addon: any,
  rootURI: string,
  fileName: string,
): Promise<InventoryFileState> {
  if (!rootURI) {
    return { exists: false, error: "No resource URI" };
  }
  const uri = joinURI(rootURI, fileName);
  try {
    const text = await Zotero.File.getResourceAsync(uri);
    return {
      exists: true,
      size: new TextEncoder().encode(String(text)).length,
    };
  } catch (e) {
    const message = errorMessage(e);
    return {
      exists: false,
      error: FILE_NOT_FOUND.test(message) ? undefined : message,
    };
  }
}

function joinURI(rootURI: string, fileName: string): string {
  return `${rootURI.replace(/\/?$/, "/")}${fileName}`;
}

export async function getDebugText(): Promise<string> {
  try {
    const count =
      typeof Zotero.Debug.count === "function" ? Zotero.Debug.count() : 0;
    if (!Zotero.Debug.storing && count === 0) {
      return "";
    }
    return await Zotero.Debug.get();
  } catch (e) {
    Zotero.logError(e as Error);
    return "";
  }
}

export function getDebugStoring(): boolean {
  return !!Zotero.Debug.storing;
}

export function getDebugLevel(): number {
  try {
    const value = Number(Zotero.Prefs.get("debug.level"));
    return Number.isFinite(value) && value > 0 ? value : 5;
  } catch {
    return 5;
  }
}

export function getEnvironment(): {
  zoteroVersion: string;
  platform: string;
  locale: string;
} {
  return {
    zoteroVersion: String(Zotero.version || ""),
    platform: String(Services.appinfo.OS || ""),
    locale: String(Zotero.locale || ""),
  };
}

export function getReportsDir(): string {
  return PathUtils.join(Zotero.DataDirectory.dir, "plugin-load-monitor");
}

export async function ensureReportsDir(): Promise<string> {
  const dir = getReportsDir();
  await Zotero.File.createDirectoryIfMissingAsync(dir);
  return dir;
}

export async function writeReportFile(
  fileName: string,
  report: unknown,
): Promise<string> {
  const dir = await ensureReportsDir();
  const path = PathUtils.join(dir, fileName);
  await Zotero.File.putContentsAsync(path, JSON.stringify(report, null, 2));
  return path;
}

export async function readReportFile(path: string): Promise<any> {
  const text = await Zotero.File.getContentsAsync(path);
  return JSON.parse(String(text));
}

export async function latestReportFile(): Promise<string> {
  return PathUtils.join(getReportsDir(), "latest.json");
}

export async function rotateReports(keep: number): Promise<void> {
  try {
    const dir = getReportsDir();
    const io = (globalThis as any).IOUtils;
    if (!io) {
      return;
    }
    const children: string[] = await io.getChildren(dir);
    const reportFiles = children
      .filter((child) => /[\\/]startup-\d{8}-\d{6}\.json$/.test(child))
      .sort()
      .reverse();
    for (const file of reportFiles.slice(Math.max(0, keep))) {
      try {
        await io.remove(file, { ignoreAbsent: true });
      } catch (e) {
        Zotero.logError(e as Error);
      }
    }
  } catch (e) {
    Zotero.logError(e as Error);
  }
}

export async function revealReportsDir(): Promise<void> {
  const dir = await ensureReportsDir();
  await Zotero.File.reveal(dir);
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}
