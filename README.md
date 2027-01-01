# dsh-permission-sound · 反馈提示音

![dsh-permission-sound icon](https://raw.githubusercontent.com/codelearnerlu/dsh-permission-sound/main/assets/market-icon.png)

DeepSeek Harness 的 Host 提示音插件：当 Harness 需要你确认权限、回答问题、做选择或审阅计划时播放提示音；面向用户的一轮任务完成时播放任务结束音。

一个纯 Host 插件，不带设置页或浏览器脚本。当前公开版本 **1.7.0**，支持 DSH `>=0.2.1-rc.2 <0.5.0-0`；本机已在 DSH `0.4.0-rc.2` 中加载为 `active`。**尚未提交到 dsh 市场，也未发布到 npm。**

## 监听的事件

| 事件 | 行为 |
|---|---|
| `approval/request` | 请求权限批准时播放反馈音，随后 `next()` 交给原处理者 |
| `user-questions/request` | 结构化提问（含选择、计划确认）时播放，随后 `next()` |
| `agent/status` → `idle` | 面向用户的 Agent 完成任务时播放一次任务结束音；子智能体结束后不响 |

- **从不占用请求**：每个 `approval/request` / `user-questions/request` 监听器都只播放声音并调用 `next()`，不会替你批准、回答或改变请求内容。
- **避免重复声**：`dsh-permission-sound` 自带任务结束音，不依赖 `dsh-whale-widget`。如果同时启用鲸鱼挂件，请保持其「提示与音效设置 → 每轮消耗提示 → 任务结束音」关闭，否则一轮结束可能响两次。
- **子智能体过滤**：DSH 0.4 的公开 Agent 只有 `{ id }`，插件通过 `ctx.get('sessions').get(agent.id).header` 判断 `origin === 'subagent'` 或 `delegationDepth > 0`；旧版 `agent.session.header` 继续作为回退。读不到会话头时按面向用户的 Agent 处理。
- **节流**：两次提示音间隔小于 600 ms 时只播放一次，避免多个同时到达的事件叠音。

## 声音来自哪里

本插件自带音频资源 `assets/cost-default.wav`（复制自 `dsh-whale-widget` 0.5.0 的同名音频，MIT 许可）。运行时只从本插件自己的目录解析这个 WAV，不读取 `dsh-whale-widget` 的音频或 `.dshw-usage.json` 设置，因此不需要安装、启用或保留 `dsh-whale-widget`，也不受 `DSH_HOME` / `DSH_PROFILE` 影响。

文件缺失时只写一条 `sound path missing` 日志；任何播放失败都不影响 DSH 继续询问或处理。

播放方式：

- **Windows**：优先从 profile 加载可选依赖 `koffi`，调用进程内 `winmm.dll!PlaySoundW` 异步播放；`koffi` 不可用或加载失败时，回退到隐藏窗口的 PowerShell `System.Media.SoundPlayer`。
- **macOS**：尝试 `afplay`。
- **Linux**：尝试 `paplay`，失败后尝试 `aplay`。
- 当前公开版本的实际听感验收是在 Windows 上完成的；其它平台是尽力而为的播放路径。

## 安装

要求 DSH `>=0.2.1-rc.2 <0.5.0-0`，无需额外安装 `dsh-whale-widget`。

```sh
dsh plugin --profile desktop add github:codelearnerlu/dsh-permission-sound
```

也可在 [Releases](https://github.com/codelearnerlu/dsh-permission-sound/releases) 下载预构建的 `dsh-permission-sound.tgz`。安装/启用后重启 DSH 或由宿主重新加载插件；不需要重启即可由 DSH 热配置其它插件，但首次加载本 Host 插件仍以正常插件安装流程为准。

## 验证

当前仓库的自动化测试可在 Node.js 24+ 直接运行（无 npm 运行时依赖）：

```sh
npm test
```

覆盖 DSH 0.4 仅 `{ id }` 的 Agent → 会话头判断、旧版 `agent.session.header` 回退、缺失会话头时安全按用户任务处理、插件自有 WAV 的解析与格式校验，以及公开包清单、bundle 名称与本地化元数据。

2026-12-20 在 DSH `0.3.0-rc.4` 的 `ask_user_question` 实测记录：`user-questions/request count=1` → `winmm player loaded` → `winmm play ok`，用户确认可听到。该记录发生在改为自带音频之前，当时播放的是 `dsh-whale-widget` 的 `cost-default.wav`；1.7.0 起播放的是插件内逐字节相同的 WAV 副本。DSH `0.4.0-rc.2` 上已核对插件加载与事件接口适配；改用自带资源后本次通过自动化测试验证了路径与格式，没有再次对扬声器试听。

## 隐私与权限

- **不联网**：没有 `fetch`、XHR、遥测或第三方网络服务；不收集或上传任何内容。
- **读取范围**：只读取本插件自带的 `assets/cost-default.wav`、DSH 提供的 live Session 头字段、以及当前 profile 中的可选 `koffi` 模块。
- **本地日志**：写入 `~/.dsh/permission-sound.log`，记录加载、事件类型、Agent id、所用声音文件与播放错误，便于排查漏响。日志仅在本机，不包含对话正文或你的回答。
- **子进程**：只有 Windows 原生播放不可用时才启动隐藏的 `powershell.exe` 播放本地音频文件；macOS/Linux 仅调用系统音频播放器。插件不写入 DSH 安装目录，无安装脚本。
- **事件副作用**：监听器只读请求并调用 `next()`；不修改请求负载，也不调用批准/回答 API。

## 文件

| 文件 | 作用 |
|---|---|
| `index.js` | 唯一运行时代码：监听事件、解析内置音频、节流、播放与本地日志 |
| `assets/cost-default.wav` | 内置提示音资源，复制自 `dsh-whale-widget` 0.5.0（MIT） |
| `cordis.patch.yml` | 挂载 `id: permission-sound` 的 DSH bundle |
| `icon.svg` | 矢量图标（铃声 + 提示标记） |
| `locale/en.json`、`locale/zh.json` | 插件管理器显示标题与说明 |
| `test/agent-origin.test.mjs`、`test/sound-asset.test.mjs`、`test/package.test.mjs` | DSH 0.3/0.4 agent 头判断、内置音频解析与发布元数据测试 |
| `CHANGELOG.md` | 版本记录 |
| `LICENSE` | MIT 许可证 |

## 许可证

[MIT](LICENSE) © 2027 codelearnerlu
