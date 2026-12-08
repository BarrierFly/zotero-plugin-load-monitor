// Public preferences (shown in the preferences pane)
pref("enabled", true);
pref("autoCapture", true);
pref("showStartupWindow", true);
pref("slowThresholdMs", 500);
pref("keepReports", 5);
pref("maxStepsPerPlugin", 200);
pref("includeMonitor", true);
pref("includeContextSteps", false);

// Internal state (not shown in the preferences pane)
pref("armed", false);
pref("capturePending", false);
pref("lastCaptureAt", "");
pref("lastReportFile", "");
