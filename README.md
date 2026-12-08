# Zotero Plugin Load Monitor

在 Zotero 启动后显示**每个插件、每个步骤**的加载情况。支持 **Zotero 7 / 8 / 9 / 10**。

插件会在下一次启动时读取 Zotero 内存中的启动调试日志，重建完整的插件加载时间线，并在启动后弹出一个摘要窗口；通过 **工具 → 插件加载监控** 可以打开可筛选、可展开、可导出的详细报告。

> 当前版本：0.1.0（开发版）。仓库中的 GitHub owner/repo 为占位地址，发布前请替换为真实仓库。

## 功能

- **启动时摘要窗口**：显示本次启动的插件数、已捕获数、错误/警告数，以及耗时最长的插件。
- **逐插件报告**：每个插件显示：
  - 启动顺序；
  - `startup` 开始时间、结束时间、耗时；
  - 插件自己输出的 `Zotero.debug` 步骤；
  - 警告与错误；
  - `manifest.json`、`bootstrap.js`、`prefs.js` 是否存在及大小；
  - 未加载原因（用户停用、Zotero 停用、被跳过等）。
- **完整步骤视图**：步骤默认只保留与插件本身相关的日志行，以及警告/错误；可在设置中开启“显示全部上下文日志行”，查看该插件启动窗口内的所有 Zotero 日志。
- **筛选与搜索**：全部 / 慢插件 / 错误，按名称、ID、版本或步骤文本搜索。
- **导出与本地留档**：报告自动保存在 Zotero 数据目录，最多保留最近 N 份；可导出 JSON。
- **按需采集**：设置页提供“记录下一次启动”与“取消记录”，不依赖自动采集。
- **菜单入口**：工具 → 插件加载监控 → 打开启动加载报告 / 打开报告文件夹。

## 工作原理（重要）

Zotero 在加载插件时按顺序调用每个插件的 `bootstrap.js` 中的 `startup()`。每一步都会写入 `Zotero.debug`，例如：

```
Calling bootstrap method 'startup' for plugin better-bibtex@iris-advies.com version 9.0.0 with reason APP_STARTUP
```

但 Zotero **不会记录方法结束**，且插件加载发生在任何插件获得控制权之前。为了看到“从第一个插件开始”的完整数据，本插件采用一个轻量的“黑匣子”方案：

1. 每次采集结束后，通过 `extensions.zotero.debug.store` 打开 Zotero 的内存调试日志；
2. 下一次启动时，Zotero 在 `Zotero.Debug.init()` 中从应用启动开始记录所有调试行；
3. 本插件在自己的 `startup()` 中读取日志、解析、生成报告，然后立即清空并关闭内存日志；
4. 再次为下一次启动打开它。

因此：

- **安装后的第一次启动**只能看到已安装插件清单（inventory），因为此前没有开启记录；设置页和摘要窗口都会提示重启。
- **从第二次启动开始**可以看到完整的逐插件、逐步骤数据。
- 内存日志只保留启动阶段，读取后即清空；不会长期占用内存，也不会把日志写到外部服务器。
- 如果用户本来就在使用 Zotero 的“调试输出日志”功能，本插件不会清空用户的日志，只读取并生成报告。

### “步骤”的精确边界

| 数据         | 来源                                                    | 精度                                                                            |
| ------------ | ------------------------------------------------------- | ------------------------------------------------------------------------------- |
| 插件开始时间 | Zotero 的 `Calling bootstrap method 'startup' ...` 日志 | 精确                                                                            |
| 插件步骤     | 该插件启动窗口内、与插件相关的 `Zotero.debug` 行        | 精确（按日志时间戳）                                                            |
| 插件结束时间 | **下一个插件的开始时间**推断                            | 近似，包含下一个插件的 `bootstrap.js` / 默认首选项 / 本地化预加载（通常几毫秒） |
| 主窗口加载   | Zotero `onMainWindowLoad` 日志                          | 视版本与窗口打开时机而定                                                        |

报告会明确标注 “End inferred from the next plugin's start”。这是 Zotero 没有结束日志时的最佳可用边界，不伪装成精确值。

## 安装

### 从构建产物安装

```powershell
cd zotero-plugin-load-monitor
npm run build
```

产物：`.scaffold\build\plugin-load-monitor.xpi`

在 Zotero 中：**工具 → 插件 → 齿轮 → Install Plugin From File…**，选择该 xpi。安装后重启一次，第二次启动即可看到完整报告。

### 开发模式

```powershell
npm start
```

scaffold 会启动 Zotero 并热重载插件。默认读取 `.env` 中的 Zotero 路径；本工作区指向 `tools\zotero\10`。

## 使用

### 启动摘要

启动完成后（默认约 0.6–1.5 秒，取决于插件数量）会弹出摘要窗口：

- 标题：`插件加载监控：N 个插件 · X ms`
- 按耗时列出最慢的插件；
- 底部显示已捕获数、错误数、警告数与打开报告的入口。

摘要窗口可在设置中关闭。

### 详细报告

**工具 → 插件加载监控 → 打开启动加载报告…**

- 顶部是采集信息、统计卡片和筛选工具栏；
- 每个插件是一张可展开的卡片：
  - 绿色/橙色/红色状态条；
  - 开始、结束、耗时；
  - 步骤列表：相对启动时间、距上一步的间隔、Zotero 日志级别、来源（插件/上下文）、原始文本；
  - `manifest` / `bootstrap` / `prefs` 文件检查结果。
- **Export JSON** 导出当前报告；
- **工具 → 插件加载监控 → 打开报告文件夹** 打开本地报告目录。

### 设置

**编辑 → 设置 → 插件加载监控**：

| 设置                   | 默认   | 说明                                                                  |
| ---------------------- | ------ | --------------------------------------------------------------------- |
| 启用监控               | 开     | 总开关；关闭后取消下一次采集                                          |
| 自动采集下一次启动     | 开     | 是否在每次采集结束后自动为下一次启动开启记录                          |
| 启动时显示摘要窗口     | 开     | 关闭后仍可从工具菜单打开报告                                          |
| 统计中包含本监控插件   | 开     | 监控插件自身的启动窗口通常不完整，可按需排除                          |
| 显示全部上下文日志行   | 关     | 默认只显示插件相关步骤和警告/错误，避免被 Zotero 核心 SQL/UI 日志淹没 |
| 慢插件阈值             | 500 ms | 超过该值的插件标记为慢                                                |
| 保留最近报告数         | 5      | 自动轮换                                                              |
| 每个插件最多显示步骤数 | 200    | 防止超大报告                                                          |

“记录下一次启动”可用于临时开启一次采集；“取消记录”会关闭下一次记录。

## 数据与隐私

- 报告保存在 `<Zotero 数据目录>\plugin-load-monitor\`，例如：
  - `latest.json`
  - `startup-YYYYMMDD-HHMMSS.json`
- 报告只在本机生成，不上传。
- 内存调试日志在读取后立即清空；`extensions.zotero.debug.store` 只是 Zotero 自带的“调试输出日志”开关，本插件在采集完成后会立即关闭它。
- 卸载或停用插件时会取消尚未执行的采集；正常退出 Zotero 时会保留为下一次启动准备的开关。

## 兼容性

已在真实客户端上完成启动采集与测试：

| 版本      | 采用小版本      | 结果                 |
| --------- | --------------- | -------------------- |
| Zotero 7  | 7.0.32          | ✅ 完整采集 4/4 插件 |
| Zotero 8  | 8.0.4           | ✅ 完整采集 4/4 插件 |
| Zotero 9  | 9.0.6           | ✅ 完整采集 4/4 插件 |
| Zotero 10 | 10.0.10（本机） | ✅ 完整采集 4/4 插件 |

`manifest.json` 当前为 `strict_min_version: 6.999`、`strict_max_version: 10.*`。

## 开发与测试

```powershell
npm run build        # 构建 + tsc 类型检查
npm run test:unit    # 纯 Node 单元测试（解析器、报告构建、HTML 转义）
npm test             # scaffold 真机测试（当前 .env 指向 Zotero 10）
npm run lint:check   # Prettier + ESLint
```

多版本真机测试（需先把对应版本放到 `tools\zotero\<版本>`）：

```powershell
$env:ZOTERO_PLUGIN_ZOTERO_BIN_PATH = "D:\workspaces\zotero plugin\tools\zotero\8\zotero.exe"
$env:ZOTERO_PLUGIN_PROFILE_PATH = "D:\workspaces\zotero plugin\tools\profiles\plm-v8"
$env:ZOTERO_PLUGIN_DATA_DIR = "D:\workspaces\zotero plugin\tools\data\plm-v8"
npx zotero-plugin test --no-watch --exit-on-finish
```

工作区里还提供了 `scripts\Invoke-SmokeTest.ps1` 作为多版本测试的参考（它默认指向模板工程）；本仓库按上面的环境变量方式运行。本仓库的测试文件：

- `test/startup.test.ts`：插件注册、API、解析/构建/渲染（Zotero 内运行）
- `test-node/parser.test.ts`：纯 Node 单元测试，由 `scripts/run-unit.mjs` 用 esbuild 打包后运行

## 已知限制

- **第一次启动无时间数据**：Zotero 的插件加载早于任何插件代码，只能通过上一次会话预先开启内存日志来观测。第一次启动显示清单，第二次启动显示完整报告。
- **结束时间为推断值**：Zotero 不记录 `startup()` 完成。报告将“下一个插件的开始”作为上一个插件的结束，因此会包含下一个插件极短的预加载时间。
- **没有内部日志的插件只能看到窗口**：如果插件不输出 `Zotero.debug`，只能看到开始/结束/耗时，无法拆出更细步骤。
- **上下文日志默认隐藏**：步骤区只显示与插件相关或警告/错误；可在设置中打开全部上下文日志，但可能包含大量 Zotero 核心 SQL/UI 日志。
- **插件加载顺序由 Zotero/Firefox 的 add-on 数据库决定**，本插件不修改排序。
- **`debug.level` 低于 3** 时，普通步骤日志可能缺失；报告会给出提示。
- 监控器自身如果排在最后，其自身启动窗口会被截断；报告会标记 “partial” 并可选择不计入统计。

## 目录结构

```
zotero-plugin-load-monitor/
├── addon/                     manifest / bootstrap / prefs / 本地化 / 图标
├── src/
│   ├── hooks.ts               生命周期
│   ├── index.ts               入口与公开 API
│   └── modules/
│       ├── types.ts           报告数据模型
│       ├── parser.ts          调试日志解析（纯函数）
│       ├── report.ts          报告构建（纯函数）
│       ├── render.ts          HTML 报告渲染（纯函数）
│       ├── format.ts          时间/转义工具
│       ├── collector.ts       AddonManager / 文件 / 报告存储
│       ├── capture.ts         采集与 debug.store 生命周期
│       ├── store.ts           读取最近报告
│       ├── ui.ts              摘要窗口、报告对话框、菜单
│       └── preferenceScript.ts 设置页交互
├── test/                      scaffold 真机测试
├── test-node/                 Node 单元测试
├── scripts/run-unit.mjs       单元测试打包运行器
└── zotero-plugin.config.ts    scaffold 构建/测试配置
```

## 许可证

AGPL-3.0-or-later。工程基于 [windingwind/zotero-plugin-template](https://github.com/windingwind/zotero-plugin-template) 起手，使用 [zotero-plugin-scaffold](https://zotero-plugin.dev/zotero-plugin-scaffold/)、[zotero-plugin-toolkit](https://github.com/windingwind/zotero-plugin-toolkit) 与 Zotero 官方文档/源码。
