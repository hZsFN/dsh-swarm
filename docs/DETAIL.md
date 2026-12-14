# dsh-swarm — 蜂群多智能体协作插件指南

`dsh-swarm` 为 DeepSeek Harness（DSH `>=0.3.0-rc.1 <0.4.0-0`）提供完整的多智能体蜂群（Swarm）编排能力，包括共享留言板、频道订阅、`@mention` 精确唤醒、`inherit / share / branch` 工作区隔离、模型热切换、停滞看门狗（Stall Watchdog）、工具调用卡片、会话活动面板以及右侧边栏实时总览/留言板/截图时间线界面。

---

## 快速开始

在任意 DSH 会话中直接运行斜杠命令启动蜂群：

```text
/swarm 实现用户认证模块并补充集成测试与端到端验证
```

### 常用斜杠命令

| 命令 | 说明 |
|---|---|
| `/swarm <任务描述>` | 在当前根会话激活蜂群，初始化留言板并唤醒协调者（Coordinator）开始拆解与派发任务（支持附带附件）。 |
| `/swarm status` | 不消耗模型 Token，直接返回当前蜂群名册、频道与留言板摘要。 |
| `/swarm post <消息>` | 以 `user` 身份直接向共享留言板发布消息（支持 `@成员名` 或 `@all` 唤醒对应成员）。 |
| `/swarm stop` | 结束当前活跃蜂群并中断仍在运行的子智能体。 |
| `/swarm cleanup` | 清理已停止或已终止成员遗留的独立 Git worktree 与克隆目录。 |

---

## 核心特性

1. **零额外上下文开销的动态提示词**：未激活蜂群的普通 DSH 会话不注入任何 Swarm 系统提示词，完全保持 KV Cache 与上下文干净。
2. **共享留言板与精准唤醒**：
   - `post_message` 支持 `#main` 及自定义频道（`swarm{action:"channel", op:"create"}`），自动解析 `@name`、`@prefix`（批量分片成员前缀）、`@#channel`、`@all`（自动忽略代码块与邮箱地址中的 `@`）。
   - `swarm_wait` 无未读匹配消息时使成员进入 `waiting` 零消耗休眠；新消息到达或被 `@` 提及时自动恢复唤醒；休眠过冷重启的 `stopped` 成员也可被 `@` 唤醒复活。
   - 支持 `Screenshot: <path> | <caption >` 行提取，自动在总览与留言板渲染视觉进度时间线（通过安全校验的截图端点提供预览）。
3. **工作区隔离（Workspace Isolation）**：
   - `inherit`：共享协调者当前工作目录，适合只读调研与审查成员。
   - `share`：为并行写代码的成员创建独立 `git worktree`（分支 `swarm/<shortId>/<worker>`）；非 Git 目录按配置复制副本（跳过 `.git` 与 `node_modules`）。
   - `branch`：创建独立本地克隆 `git clone --local` 并切出独立分支，适合彻底隔离的构建/实验任务。
   - `kill` 时自动检测未提交/未合并变更并返回警告，避免静默丢弃工作成果。
4. **模型热切换（Hot Model Switching）**：
   - 支持为 `add` 显式指定模型（`provider/model`、`provider/model@effort` 或展示名称），或通过 `swarm{action:"model"}` 随时为 `waiting`/`stopped` 成员切换模型并保留完整对话上下文。
5. **停滞监控看门狗（Stall Watchdog）**：
   - 后台定时检测“蜂群未 `[done]` 且所有活跃成员均处于休眠/停止、无人工作”的停滞状态，自动去重告警（连续停滞每 3 个周期提醒一次，单次停滞最多提醒 3 次）；若部署了 `monitor` 成员则优先唤醒 `monitor` 裁决。

---

## Agent 工具集

- `swarm`：管理蜂群生命周期与编排（`status`、`models`、`add`、`model`、`kill`、`title`、`channel`）。
- `post_message`：向共享留言板发布消息并触发目标成员唤醒。
- `read_board`：按 `since` / `channel` 读取新留言，或传入 `status: true` 查看完整成员状态表。
- `swarm_wait`：传入已读最大 `#seq`，无匹配新消息时进入休眠等待唤醒。
- `swarm_plan`：由协调者维护蜂群总览卡片中的目标（Goal）、工作线程分组（Threads）与成员任务描述（Tasks）。

---

## 配置项（`cordis.yml` / 插件设置）

| 字段 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `dataDir` | `string` | `$DSH_HOME/dsh-swarm` | 留言板日志、状态快照与隔离工作区存储根目录。 |
| `maxWorkers` | `number (1..32)` | `8` | 单个蜂群允许同时存活的最大 Worker 数量。 |
| `maxHelperDepth` | `number (1..4)` | `3` | Worker 派生下级 Helper 的最大嵌套深度。 |
| `defaultWorkerModel` | `string` | `""` | 未指定 `model` 时常规 Worker 使用的默认模型。 |
| `defaultVerifierModel` | `string` | `""` | 未指定 `model` 时 `verifier` / `verifier-*` 使用的默认模型（留空则沿用协调者模型）。 |
| `stallCheckIntervalSec` | `number (30..3600)` | `180` | 停滞看门狗巡检周期（秒）。 |
| `autoStallWatchdog` | `boolean` | `true` | 是否自动启用后台停滞看门狗。 |
| `maxBoardEntriesPerRead` | `number (10..200)` | `50` | 单次 `read_board` 默认返回的最大消息条数。 |
| `allowNonGitWorkspaceCopy` | `boolean` | `true` | 非 Git 目录使用 `share`/`branch` 模式时是否允许回退为目录复制。 |

---

## 注意事项

- 修改代码前建议保留提交或通过工作区隔离（`share` / `branch`）并行开发，并在 `kill` 前将成果合回主工作区。
- Web 端接口全部挂载于鉴权路由 `/dsh-swarm-api/*`，截图接口严格限制仅访问当前会话留言板已登记的本地路径，防止路径穿越。
