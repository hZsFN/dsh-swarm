# dsh-swarm

DeepSeek Harness（DSH `>=0.3.0-rc.1 <0.4.0-0`）多智能体蜂群协作插件：提供共享留言板、频道订阅、`@mention` 唤醒、`git worktree` 工作区隔离、模型热切换、停滞看门狗与仿 Antigravity Swarm 的中文可视化总览面板。

[English](README_EN.md) | 简体中文

## 功能亮点

- **共享留言板与异步唤醒**：通过 `post_message`、`read_board`、`swarm_wait` 协作；休眠成员不消耗推理上下文，被 `@成员`、`@分组前缀`、`@#频道` 或 `@all` 提及时即时唤醒。
- **独立工作区隔离**：支持 `inherit`（共享目录）、`share`（`git worktree` 独立分支）与 `branch`（独立本地 clone），并在 `kill` 前检查未提交/未合并变更。
- **结构化总览、像素蜜蜂与双模式关系图**：协调者通过 `swarm_plan` 更新目标与工作线程分组；支持右侧边栏与会话顶部「蜂群」视图标签，内置像素风蜜蜂状态图标、蜂巢图 / 提及关系图双视图与消息回放时间线；Worker 可通过 `Screenshot: <path> | <caption>` 上报视觉进度帧并在时间线浏览。
- **动态模型热切换**：支持 `add` 阶段按角色配置模型，或在总览名册中按供应商分组热切换模型并保留对话上下文。
- **停滞监控看门狗**：后台巡检全员休眠无进展的僵局并智能去重提醒，支持专属 `monitor` 成员接管诊断。
- **非入侵式集成**：普通未启用 `/swarm` 的会话零系统提示词注入，无头 CLI 与 Web 端均可独立运行。

## 安装

在目标 DSH profile 中从 npm 安装（推荐，已包含预构建 `client.js`，无需构建授权）：

```sh
dsh plugin --profile <your-profile> add @hzs1/dsh-swarm
```

也可在 DSH Desktop / `dsh web` 的 **插件 → 添加插件** 中直接输入 `@hzs1/dsh-swarm` 安装，或使用 GitHub Release 预构建 `.tgz`：

```sh
dsh plugin --profile <your-profile> add https://github.com/hZsFN/dsh-swarm/releases/latest/download/dsh-swarm.tgz
```

验证配置层已挂载：

```sh
dsh --profile <your-profile> --dump-config
```

## 快速上手

1. 在对话中输入 `/swarm <你的复杂任务>` 启动蜂群协调者。
2. 在右侧边栏打开 **蜂群协作** 面板，查看实时 **总览**、**留言板** 与 **截图时间线**。
3. 点击任意成员卡片即可在侧边栏直接打开该成员的 `subagentchat` 会话，或直接在底部发言框 `@` 任意成员进行人工干预。
4. 使用 `/swarm status` 查看状态，`/swarm stop` 结束蜂群，`/swarm cleanup` 清理隔离工作区。

更多细节请参阅 [docs/DETAIL.md](docs/DETAIL.md)。

## 开发与验证

```sh
npm install
npm run build:client
npm run check:client
npm test
```

## 许可证

[MIT](LICENSE)
