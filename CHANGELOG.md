# Changelog

## 1.7.0

反馈提示音改为完全自带音频资源，不再依赖 `dsh-whale-widget`。

- 复制 `dsh-whale-widget` 0.5.0 的同名 `assets/cost-default.wav` 到本插件 `assets/cost-default.wav`（248,876 字节，SHA-256 `6A012BAA5A035A07DE4CBB67C5C41AA34FDD8086BD15543610643680282E5EBB`，与源文件逐字节一致）。
- `index.js` 改为根据模块自身位置解析 `assets/cost-default.wav`，移除对 `.dshw-usage.json` 的读取和 `dsh-whale-widget/assets` 的路径查找；不再依赖 `DSH_HOME` / `DSH_PROFILE` 中安装的其它插件。
- `package.json` 的 `files` 加入 `assets/*.wav`，`.gitattributes` 将 `*.wav` 标记为二进制，确保发布包与 Git 检出保留完整音频。
- 新增内置 WAV 解析、格式与运行时解耦测试；如果同时启用鲸鱼挂件的任务结束音仍可能重复播放，需要在其设置中关闭。

## 1.6.1

放宽旧版 DSH 的兼容声明，运行逻辑不变。

- `engines.dsh` 从 `>=0.3.0-rc.4 <0.5.0-0` 放宽为 `>=0.2.1-rc.2 <0.5.0-0`。本插件是纯 Host 插件、没有需要准入保护的 Web 路由，1.2.0 之前已经在 DSH 0.2.x 的权限/提问事件上使用。
- DSH 校验启用 `includePrerelease`，范围覆盖 `0.2.1-rc.2` 之后的 0.2.x、全部 0.3.x、0.4.0 预发布/正式版及当前 npm `alpha` 标签上的 `0.4.1-alpha.2`；仍排除未经验证的 `0.5.0-0` 及以后版本。
- 保留 DSH 0.4 Agent 会话头判断、0.3 waterfall 的 `prepend` 适配与旧版 `agent.ctx` / `agent.session.header` 回退；实际可听声验证仍以 0.3.0-rc.4 为准，0.4.0-rc.2 已实机加载为 active。

## 1.6.0

适配 DSH 0.4.0-rc.2，同时继续支持原来的 0.3 版本。

- `engines.dsh` 从 `^0.3.0-rc.4` 扩宽为 `>=0.3.0-rc.4 <0.5.0-0`，覆盖 0.3.0 预发布版/正式版、0.4.0 预发布版与 0.4.x，排除 0.5.0 及之后的版本。
- DSH 0.4 的 `Agent` 公开契约只保证 `{ id }`，不再保证有 `agent.session` / `agent.ctx`。任务结束判断改为通过 `ctx.get('sessions').get(agent.id).header` 获取会话头，继续过滤 `origin === 'subagent'` 与 `delegationDepth > 0` 的子智能体；保留 0.3 的 `agent.session.header` 回退。
- 如果运行时仍暴露 `agent.ctx`，现有按 Agent 挂载监听路径继续工作；否则自动跳过，根作用域的 `approval/request`、`user-questions/request` 和 `agent/status` 全局监听仍生效。
- 公开 GitHub 仓库发布准备：补齐包元数据、MIT 许可证、双语说明、图标资源说明与自动化测试；运行逻辑未改动。

## 1.5.0

- 按用户要求恢复 `agent/status` 任务结束监听，作为任务结束音的唯一来源。
- 已在鲸鱼挂件「提示与音效设置 → 每轮消耗提示 → 任务结束音」取消勾选并保存；其 `.dshw-usage.json` 中 `settings.taskEnd.on=false`。
- 鲸鱼挂件继续负责气泡提示；`dsh-permission-sound` 负责授权、提问和任务结束音。

## 1.4.0

- 移除 `agent/status` 任务结束监听。启用 `dsh-whale-widget` 后，鲸鱼挂件已经会播放任务结束音；两个插件同时播放导致每轮结束响两次。
- 现在本插件只负责授权与提问提示音，任务结束音统一由 `dsh-whale-widget` 提供。

## 1.3.0

- 新增 **任务结束提示音**：监听 DSH `agent/status` 的 `running → idle` 转换，在面向用户的会话完成本轮任务时播放同一个 whale-widget 任务结束 WAV。
- 只对根会话播放；`session.header.origin === 'subagent'` 或 `delegationDepth > 0` 的子智能体结束时不会响铃，避免后台子任务反复提示。
- 根作用域使用 `{ global: true }` 接收 scoped 的 `agent/status` 事件。
- 实测子智能体事件可被监听并正确过滤（`sub=true` 时不播放）。
- 2026-12-20 提示音路径：`winmm.dll` 进程内播放 `cost-default.wav`。

## 1.2.0

适配 DSH `0.3.0-rc.4`。

- 添加 `engines.dsh: ^0.3.0-rc.4`。
- **修复提示音不触发**：DSH 0.3 的 Web answerer 会先占用 `user-questions/request` / `approval/request` 的 waterfall。监听器改为 `prepend: true`（根监听同时 `global: true`），先播放提示音再 `next()` 交给原 answerer。
- 保持对 `ctx.agents`、`agent/created` 的兼容；兼容 Agent 实现不暴露 `ctx` 的情况则由根全局监听兜底。
- 实测：`user-questions/request count=1` → `winmm player loaded` → `winmm play ok`，用户确认听到提示音。
