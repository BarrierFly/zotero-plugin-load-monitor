import { config } from "../package.json";
import {
  armCapture,
  disarmCapture,
  handleShutdown,
  scheduleStartupCapture,
  shouldCaptureOnStartup,
} from "./modules/capture";
import { getPref } from "./utils/prefs";
import { initLocale, getString } from "./utils/locale";
import { registerPrefsScripts } from "./modules/preferenceScript";
import { createZToolkit } from "./utils/ztoolkit";
import {
  closeProgressWindow,
  closeUi,
  initUiIcons,
  registerMenus,
  showCollectingWindow,
  showStartupWindow,
} from "./modules/ui";
import { setLastReport } from "./modules/store";

let pluginObserver: any;
let prefObservers: symbol[] = [];

async function onStartup() {
  await Promise.all([
    Zotero.initializationPromise,
    Zotero.unlockPromise,
    Zotero.uiReadyPromise,
  ]);

  initLocale();
  initUiIcons();
  registerPrefObservers();

  // If the user disabled the monitor while Zotero was closed, make sure a
  // previously armed debug store does not keep collecting for the whole session.
  if (!getPref("enabled") && getPref("armed")) {
    disarmCapture();
  }

  registerPreferences();

  await Promise.all(
    Zotero.getMainWindows().map((win) => onMainWindowLoad(win)),
  );

  registerPluginObserver();

  // Mark initialized as true to confirm plugin loading status outside of the
  // plugin (e.g. scaffold testing process). The report capture runs after this
  // so a slow debug log read never blocks the host application.
  addon.data.initialized = true;

  if (
    getPref("enabled") &&
    getPref("showStartupWindow") &&
    shouldCaptureOnStartup()
  ) {
    showCollectingWindow();
  }

  void scheduleStartupCapture()
    .then((report) => {
      if (!report || !addon.data.alive) {
        closeProgressWindow();
        return;
      }
      setLastReport(report);
      if (getPref("showStartupWindow")) {
        showStartupWindow(report);
      } else {
        closeProgressWindow();
      }
    })
    .catch((e) => {
      closeProgressWindow();
      Zotero.logError(e as Error);
    });
}

async function onMainWindowLoad(win: _ZoteroTypes.MainWindow): Promise<void> {
  addon.data.mainWindows.add(win as unknown as Window);
  addon.data.ztoolkit = createZToolkit();

  win.MozXULElement.insertFTLIfNeeded(
    `${addon.data.config.addonRef}-mainWindow.ftl`,
  );

  registerMenus();
}

async function onMainWindowUnload(win: Window): Promise<void> {
  addon.data.mainWindows.delete(win);
  if (addon.data.mainWindows.size > 0) {
    return;
  }
  closeUi();
  addon.data.menusRegistered = false;
  try {
    ztoolkit.unregisterAll();
  } catch (e) {
    Zotero.logError(e as Error);
  }
}

function onShutdown(reason?: number): void {
  handleShutdown(reason);
  removePrefObservers();
  removePluginObserver();
  closeUi();
  try {
    ztoolkit.unregisterAll();
  } catch (e) {
    Zotero.logError(e as Error);
  }
  addon.data.alive = false;
  // @ts-expect-error - Plugin instance is not typed
  delete Zotero[addon.data.config.addonInstance];
}

function registerPrefObservers(): void {
  try {
    prefObservers.push(
      Zotero.Prefs.registerObserver(
        `${config.prefsPrefix}.enabled`,
        (value: boolean) => {
          if (value) {
            armCapture();
          } else {
            disarmCapture();
          }
        },
        true,
      ),
    );
    prefObservers.push(
      Zotero.Prefs.registerObserver(
        `${config.prefsPrefix}.autoCapture`,
        (value: boolean) => {
          if (value) {
            armCapture();
          }
        },
        true,
      ),
    );
  } catch (e) {
    Zotero.logError(e as Error);
  }
}

function removePrefObservers(): void {
  for (const symbol of prefObservers) {
    try {
      Zotero.Prefs.unregisterObserver(symbol);
    } catch (e) {
      Zotero.logError(e as Error);
    }
  }
  prefObservers = [];
}

function registerPreferences(): void {
  try {
    void Zotero.PreferencePanes.register({
      pluginID: config.addonID,
      id: `${config.addonRef}-pref-pane`,
      src: `${rootURI}content/preferences.xhtml`,
      label: getString("prefs-title"),
      image: `chrome://${config.addonRef}/content/icons/favicon.png`,
    }).catch((e) => {
      Zotero.logError(e as Error);
    });
  } catch (e) {
    Zotero.logError(e as Error);
  }
}

function registerPluginObserver(): void {
  if (pluginObserver) {
    return;
  }
  pluginObserver = {
    startup: (params: { id: string; version?: string }) => {
      recordLiveEvent("startup", params);
    },
    shutdown: (params: { id: string; version?: string }) => {
      recordLiveEvent("shutdown", params);
    },
    install: (params: { id: string; version?: string }) => {
      recordLiveEvent("install", params);
    },
    uninstall: (params: { id: string; version?: string }) => {
      recordLiveEvent("uninstall", params);
    },
  };
  try {
    Zotero.Plugins.addObserver(pluginObserver);
  } catch (e) {
    Zotero.logError(e as Error);
    pluginObserver = undefined;
  }
}

function removePluginObserver(): void {
  if (!pluginObserver) {
    return;
  }
  try {
    Zotero.Plugins.removeObserver(pluginObserver);
  } catch (e) {
    Zotero.logError(e as Error);
  }
  pluginObserver = undefined;
}

function recordLiveEvent(
  method: string,
  params: { id: string; version?: string },
): void {
  try {
    addon.data.liveEvents.unshift({
      at: new Date().toISOString(),
      method,
      id: params.id,
      version: params.version || "",
    });
    if (addon.data.liveEvents.length > 50) {
      addon.data.liveEvents.length = 50;
    }
  } catch (e) {
    Zotero.logError(e as Error);
  }
}

async function onPrefsEvent(type: string, data: { [key: string]: any }) {
  switch (type) {
    case "load":
      await registerPrefsScripts(data.window);
      break;
    default:
      return;
  }
}

export default {
  onStartup,
  onShutdown,
  onMainWindowLoad,
  onMainWindowUnload,
  onPrefsEvent,
};
