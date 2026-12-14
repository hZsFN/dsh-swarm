# dsh-swarm

Multi-agent Swarm orchestration plugin for DeepSeek Harness (`>=0.3.0-rc.1 <0.4.0-0`) featuring a shared JSONL message board, channel subscriptions, `@mention` wakeups, `git worktree` workspace isolation, live model switching, stall detection, and a visual Swarm overview sidebar.

简体中文 | [English](README.md)

## Features

- **Shared Message Board & Reactive Wakeups**: Agents coordinate via `post_message`, `read_board`, and `swarm_wait`. Waiting members consume zero tokens and wake immediately on `@name`, `@prefix`, `@#channel`, `@all`, or subscribed channel traffic (`mentions_only: false`).
- **Workspace Isolation (`inherit` | `share` | `branch`)**: Automatically provisions isolated `git worktree` branches (`swarm/<shortId>/<worker>`) or local clones for parallel authors, with non-git copy fallback and dirty-tree warnings on `kill`.
- **Overview, Threads & Screenshot Timeline**: Coordinators publish structured goals and work-thread groupings via `swarm_plan`; workers report visual milestones via `Screenshot: <path> | <caption>`.
- **Live Model Switching**: Resolve models by `provider/model`, `provider/model@effort`, or display name; switch waiting or stopped agents on the fly while preserving conversation state.
- **Stall Watchdog**: Detects deadlocked swarms where all non-killed agents are parked/stopped, deduplicating alerts or waking a dedicated `monitor` worker.
- **Zero-Overhead Default Sessions**: Ordinary DSH sessions without an active Swarm receive zero extra system prompt tokens.

## Installation

Add the bundle to a DSH profile:

```sh
dsh plugin --profile <your-profile> add ./dsh-swarm
```

Verify that the bundle patch layer is active:

```sh
dsh --profile <your-profile> --dump-config
```

## Quick Start

1. Start a Swarm in any DSH session: `/swarm <your task description>`
2. Open the **Swarm** tab in the right sidebar to inspect Overview, Board, and Screenshot Timeline views.
3. Click any member card to open its live `subagentchat` session or post directly from the composer.
4. Use `/swarm status`, `/swarm post <message>`, `/swarm stop`, and `/swarm cleanup` from the command input.

See [docs/DETAIL.md](docs/DETAIL.md) for full tool, config, and architecture documentation.

## Development & Verification

```sh
npm install
npm run build:client
npm run check:client
npm test
```

## License

[MIT](LICENSE)
