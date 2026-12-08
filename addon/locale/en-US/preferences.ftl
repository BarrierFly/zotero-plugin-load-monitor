prefs-heading = Plugin Load Monitor
prefs-description = Record how Zotero loads each plugin and show a per-plugin, per-step startup report. The report is stored locally in your Zotero data directory.
prefs-enabled = .label = Enable the monitor
prefs-auto-capture = .label = Capture the next startup automatically
prefs-show-window = .label = Show a summary window at startup
prefs-include-monitor = .label = Include this monitor in totals and slow-plugin counts
prefs-include-context = .label = Show all context log lines in each plugin's startup window
prefs-slow-threshold = Slow plugin threshold:
prefs-milliseconds = ms
prefs-keep-reports = Keep recent reports:
prefs-max-steps = Max steps shown per plugin:
prefs-arm = Record next startup
prefs-disarm = Cancel recording
prefs-open-report = Open last report
prefs-open-folder = Open reports folder
prefs-help = Zotero loads plugins before it can hand control to a plugin, so the monitor arms Zotero's in-memory debug log at the end of one session and reads it during the next startup. This is why the first launch after installation only shows the plugin inventory. The log is cleared as soon as it has been read, and the report never leaves your computer.