prefs-heading = 插件加载监控
prefs-description = 记录 Zotero 加载每个插件的过程，并显示精确到插件与步骤的启动报告。报告只保存在本机 Zotero 数据目录中。
prefs-enabled = .label = 启用监控
prefs-auto-capture = .label = 自动采集下一次启动
prefs-show-window = .label = 启动时显示摘要窗口
prefs-include-monitor = .label = 在统计和慢插件排序中包含本监控插件
prefs-include-context = .label = 在每个插件的启动窗口中显示全部上下文日志行
prefs-slow-threshold = 慢插件阈值：
prefs-milliseconds = 毫秒
prefs-keep-reports = 保留最近报告数：
prefs-max-steps = 每个插件最多显示步骤数：
prefs-arm = 记录下一次启动
prefs-disarm = 取消记录
prefs-open-report = 打开最近报告
prefs-open-folder = 打开报告文件夹
prefs-help = Zotero 在把控制权交给插件之前就开始加载插件，因此监控器会在上一次会话结束时开启 Zotero 的内存调试日志，并在下一次启动时读取它。这就是安装后的第一次启动只能看到插件清单的原因。日志读取完成后会立即清空，报告不会离开本机。