import { HarnessError } from '../shared/errors.js';

let defineTool;
let ToolArgsError;
let ToolContextUnavailableError;

try {
  ({ defineTool, ToolArgsError, ToolContextUnavailableError } = await import('@deepseek-ai/dsh-tools'));
} catch {
  ToolArgsError = class ToolArgsError extends HarnessError {
    violations;
    constructor(violations) {
      super(`invalid arguments: ${violations.join('; ')}`, 'INVALID_ARGS');
      this.name = 'ToolArgsError';
      this.violations = violations;
    }
  };
  ToolContextUnavailableError = class ToolContextUnavailableError extends HarnessError {
    constructor(message) {
      super(message, 'TOOL_CONTEXT_UNAVAILABLE');
      this.name = 'ToolContextUnavailableError';
    }
  };
  defineTool = (spec) => spec;
}

function throwIfAborted(signal) {
  if (!signal?.aborted) return;
  if (signal.reason instanceof Error) throw signal.reason;
  const err = new Error('The operation was aborted.');
  err.name = 'AbortError';
  err.code = 'ABORT_ERR';
  throw err;
}

function requireAgent(exec, toolName) {
  if (!exec?.agent) {
    throw new ToolContextUnavailableError(`${toolName} requires a calling Agent`);
  }
  return exec.agent;
}

function cleanMeta(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function compactTextRender(_args, value) {
  return [{ type: 'text', text: value.text || JSON.stringify(value) }];
}

function safePresentGenericResult(title, result) {
  if (!result || typeof result !== 'object' || result.isError) return undefined;
  return {
    card: 'generic',
    title,
  };
}

/**
 * Register the 5 Swarm DSH tools (`swarm`, `post_message`, `read_board`, `swarm_wait`, `swarm_plan`).
 * All returned disposers are owned by the calling Cordis context.
 */
export function registerSwarmTools(ctx, swarmService) {
  const swarmTool = defineTool({
    name: 'swarm',
    host: 'independent',
    description: 'Manage the active Swarm: inspect status, list models, add or kill workers, hot-switch worker models, set title, or manage channels.',
    parameters: {
      action: {
        type: 'string',
        required: true,
        enum: ['status', 'models', 'add', 'model', 'kill', 'title', 'channel'],
        description: 'Swarm management action.',
      },
      name: {
        type: 'string',
        description: 'Worker roster name (or base name for n/tasks) for add/model/kill.',
      },
      brief: {
        type: 'string',
        description: 'Self-contained assignment for new worker(s) when action="add".',
      },
      model: {
        type: 'string',
        description: 'Model query (provider/model, provider/model@effort, id, or display name) for add or model.',
      },
      workspace: {
        type: 'string',
        enum: ['inherit', 'share', 'branch'],
        description: 'Workspace isolation mode for add: inherit (shared dir), share (git worktree), or branch (local clone).',
      },
      fork: {
        type: 'string',
        description: 'Optional existing member name ("coordinator" or worker) whose context to fork/seed into the new worker.',
      },
      n: {
        type: 'integer',
        description: 'Spawn N homogeneous copies (<name>-1..<name>-N) when action="add".',
      },
      tasks: {
        type: 'array',
        items: { type: 'string' },
        description: 'Spawn sharded copies (<name>-1..<name>-K) with per-worker slices when action="add".',
      },
      channels: {
        type: 'array',
        items: { type: 'string' },
        description: 'Additional board channels to subscribe new worker(s) to.',
      },
      title: {
        type: 'string',
        description: 'Concise Swarm title when action="title".',
      },
      all: {
        type: 'boolean',
        description: 'Include hidden/deprecated models when action="models".',
      },
      op: {
        type: 'string',
        enum: ['create', 'subscribe', 'unsubscribe', 'list', 'archive'],
        description: 'Channel sub-operation when action="channel".',
      },
      channel: {
        type: 'string',
        description: 'Target channel name when action="channel".',
      },
      topic: {
        type: 'string',
        description: 'Optional topic description when op="create".',
      },
      target: {
        type: 'string',
        description: 'Optional member name for channel subscribe/unsubscribe (defaults to caller).',
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        properties: {
          ok: { type: 'boolean', required: true },
          action: { type: 'string', required: true },
          text: { type: 'string', required: true },
        },
      },
      render: compactTextRender,
      presentationMeta: (args, value) => cleanMeta({
        action: value?.action ?? args?.action,
        ok: value?.ok,
        name: value?.name ?? args?.name,
        title: value?.title ?? args?.title,
        channel: value?.channel ?? args?.channel,
        op: value?.op ?? args?.op,
        model: value?.model?.id ?? value?.model ?? args?.model,
        workspace: args?.workspace,
        count: Array.isArray(value?.added) ? value.added.length : undefined,
      }),
    },
    isConcurrencySafe: (args) => args?.action === 'status' || args?.action === 'models',
    presentCall(args) {
      if (!args || typeof args !== 'object' || typeof args.action !== 'string') return undefined;
      let title = `swarm · ${args.action}`;
      if (args.action === 'add' && typeof args.name === 'string' && args.name) {
        title = `swarm · add ${args.name}`;
      } else if (args.action === 'kill' && typeof args.name === 'string' && args.name) {
        title = `swarm · kill ${args.name}`;
      } else if (args.action === 'model' && typeof args.model === 'string' && args.model) {
        title = `swarm · model ${args.name ? `${args.name} -> ` : ''}${args.model}`;
      } else if (args.action === 'title' && typeof args.title === 'string' && args.title) {
        title = `swarm · title "${args.title}"`;
      } else if (args.action === 'channel' && typeof args.op === 'string') {
        title = `swarm · channel ${args.op}${args.channel ? ` #${args.channel}` : ''}`;
      }
      const rawInput = cleanMeta({
        action: args.action,
        name: args.name,
        model: args.model,
        workspace: args.workspace,
        op: args.op,
        channel: args.channel,
        title: args.title,
      });
      return {
        card: 'generic',
        kind: 'execute',
        title,
        rawInput,
      };
    },
    presentResult(args, result) {
      if (!args || typeof args !== 'object' || typeof args.action !== 'string') return undefined;
      const label = args.name ? `${args.action} ${args.name}` : args.action;
      return safePresentGenericResult(`swarm · ${label}`, result);
    },
    async execute(args, exec) {
      throwIfAborted(exec?.signal);
      const caller = requireAgent(exec, 'swarm');
      switch (args.action) {
        case 'title':
          if (typeof args.title !== 'string' || !args.title.trim()) {
            throw new ToolArgsError(['title must be a non-empty string for action="title"']);
          }
          break;
        case 'add':
          if (typeof args.name !== 'string' || !args.name.trim()) {
            throw new ToolArgsError(['name must be a non-empty string for action="add"']);
          }
          if (typeof args.brief !== 'string' || !args.brief.trim()) {
            throw new ToolArgsError(['brief must be a non-empty string for action="add"']);
          }
          if (args.n !== undefined && args.tasks !== undefined) {
            throw new ToolArgsError(['n and tasks cannot both be supplied for action="add"']);
          }
          if (args.n !== undefined && (!Number.isSafeInteger(args.n) || args.n < 1)) {
            throw new ToolArgsError(['n must be a positive safe integer']);
          }
          if (args.tasks !== undefined && (!Array.isArray(args.tasks) || args.tasks.length === 0 || args.tasks.some((t) => typeof t !== 'string' || !t.trim()))) {
            throw new ToolArgsError(['tasks must be a non-empty array of non-empty strings']);
          }
          break;
        case 'model':
          if (typeof args.model !== 'string' || !args.model.trim()) {
            throw new ToolArgsError(['model must be a non-empty string for action="model"']);
          }
          break;
        case 'kill':
          if (typeof args.name !== 'string' || !args.name.trim()) {
            throw new ToolArgsError(['name must be a non-empty string for action="kill"']);
          }
          break;
        case 'channel':
          if (typeof args.op !== 'string') {
            throw new ToolArgsError(['op is required for action="channel"']);
          }
          if (args.op !== 'list' && (typeof args.channel !== 'string' || !args.channel.trim())) {
            throw new ToolArgsError([`channel must be a non-empty string for op="${args.op}"`]);
          }
          break;
        default:
          break;
      }
      return swarmService.executeSwarmAction(caller, args, exec.signal);
    },
  });

  const postMessageTool = defineTool({
    name: 'post_message',
    host: 'independent',
    description: 'Post a message to the Swarm shared message board, optionally targeting a channel and waking @mentioned members.',
    parameters: {
      text: {
        type: 'string',
        description: 'Message body to post. Supports @name, @prefix, @all, @#channel, and "Screenshot: <path> | <caption>" lines.',
      },
      body: {
        type: 'string',
        description: 'Alias for text.',
      },
      channel: {
        type: 'string',
        description: 'Board channel to post into (defaults to "main").',
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean', required: true },
          seq: { type: 'integer', required: true },
          channel: { type: 'string', required: true },
          author: { type: 'string', required: true },
          woken: { type: 'array', required: true, items: { type: 'string' } },
          warnings: { type: 'array', required: true, items: { type: 'string' } },
          screenshotsCount: { type: 'integer', required: true },
          text: { type: 'string', required: true },
        },
      },
      render: compactTextRender,
      presentationMeta: (_args, value) => cleanMeta({
        seq: value?.seq,
        channel: value?.channel,
        author: value?.author,
        woken: value?.woken,
        screenshotsCount: value?.screenshotsCount,
      }),
    },
    presentCall(args) {
      if (!args || typeof args !== 'object') return undefined;
      const ch = typeof args.channel === 'string' && args.channel.trim() ? `#${args.channel.trim()}` : '#main';
      return {
        card: 'generic',
        kind: 'execute',
        title: `post_message · ${ch}`,
        rawInput: { channel: args.channel?.trim() || 'main' },
      };
    },
    presentResult(args, result) {
      if (!args || typeof args !== 'object') return undefined;
      const seq = result?.meta && typeof result.meta === 'object' && Number.isInteger(result.meta.seq)
        ? ` #${result.meta.seq}`
        : '';
      return safePresentGenericResult(`post_message${seq}`, result);
    },
    async execute(args, exec) {
      throwIfAborted(exec?.signal);
      const caller = requireAgent(exec, 'post_message');
      const rawText = typeof args.text === 'string' && args.text.trim().length > 0
        ? args.text
        : (typeof args.body === 'string' ? args.body : '');
      if (!rawText.trim()) {
        throw new ToolArgsError(['text must be a non-empty string']);
      }
      if (args.channel !== undefined && (typeof args.channel !== 'string' || !args.channel.trim())) {
        throw new ToolArgsError(['channel must be a non-empty string when provided']);
      }
      return swarmService.postBoardMessage(caller, {
        body: rawText,
        channel: args.channel?.trim() || 'main',
      }, exec.signal);
    },
  });

  const readBoardTool = defineTool({
    name: 'read_board',
    host: 'independent',
    description: 'Read recent Swarm board messages after `since`, or pass `status: true` to inspect the live member roster and board head.',
    parameters: {
      since: {
        type: 'integer',
        description: 'Return messages with seq > since (defaults to 0).',
      },
      limit: {
        type: 'integer',
        description: 'Maximum number of messages to return.',
      },
      channel: {
        type: 'string',
        description: 'Channel name to read (or "*" for all visible channels).',
      },
      status: {
        type: 'boolean',
        description: 'When true, return the formatted Swarm roster & status summary instead of posts.',
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean', required: true },
          mode: { type: 'string', required: true, enum: ['messages', 'status'] },
          latestSeq: { type: 'integer', required: true },
          channel: { type: 'string' },
          posts: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: true,
              properties: {
                seq: { type: 'integer', required: true },
                ts: { type: 'string', required: true },
                author: { type: 'string', required: true },
                channel: { type: 'string', required: true },
                body: { type: 'string', required: true },
              },
            },
          },
          text: { type: 'string', required: true },
        },
      },
      render: compactTextRender,
      presentationMeta: (_args, value) => cleanMeta({
        mode: value?.mode,
        latestSeq: value?.latestSeq,
        channel: value?.channel,
        count: Array.isArray(value?.posts) ? value.posts.length : undefined,
      }),
    },
    isConcurrencySafe: (args) => args?.status === true,
    presentCall(args) {
      if (!args || typeof args !== 'object') return undefined;
      const title = args.status === true
        ? 'read_board · status'
        : `read_board · since #${Number.isInteger(args.since) ? args.since : 0}`;
      return {
        card: 'generic',
        kind: 'read',
        title,
        rawInput: cleanMeta({
          since: args.since,
          limit: args.limit,
          channel: args.channel,
          status: args.status,
        }),
      };
    },
    presentResult(args, result) {
      if (!args || typeof args !== 'object') return undefined;
      return safePresentGenericResult(args.status === true ? 'read_board · status' : 'read_board', result);
    },
    async execute(args, exec) {
      throwIfAborted(exec?.signal);
      const caller = requireAgent(exec, 'read_board');
      if (args.since !== undefined && (!Number.isSafeInteger(args.since) || args.since < 0)) {
        throw new ToolArgsError(['since must be a non-negative safe integer']);
      }
      if (args.limit !== undefined && (!Number.isSafeInteger(args.limit) || args.limit < 1)) {
        throw new ToolArgsError(['limit must be a positive safe integer']);
      }
      return swarmService.readBoard(caller, {
        since: args.since ?? 0,
        limit: args.limit,
        channel: args.channel,
        status: args.status === true,
      }, exec.signal);
    },
  });

  const swarmWaitTool = defineTool({
    name: 'swarm_wait',
    host: 'independent',
    description: 'Check for matching unread board posts after `since`; if none exist, park in `waiting` state and end the turn at zero token cost until woken by a post.',
    parameters: {
      since: {
        type: 'integer',
        required: true,
        description: 'Highest board sequence number you have seen.',
      },
      mentions_only: {
        type: 'boolean',
        description: 'Wake only on @your-name, @your-prefix, @#channel, or @all (default true). Pass false to wake on any visible post.',
      },
      channels: {
        type: 'array',
        items: { type: 'string' },
        description: 'Optional subset of subscribed channels to wait on.',
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean', required: true },
          status: { type: 'string', required: true, enum: ['unread', 'parked'] },
          latestSeq: { type: 'integer', required: true },
          parkedSince: { type: 'integer' },
          mentionsOnly: { type: 'boolean' },
          posts: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: true,
              properties: {
                seq: { type: 'integer', required: true },
                ts: { type: 'string', required: true },
                author: { type: 'string', required: true },
                channel: { type: 'string', required: true },
                body: { type: 'string', required: true },
              },
            },
          },
          text: { type: 'string', required: true },
        },
      },
      render: compactTextRender,
      presentationMeta: (_args, value) => cleanMeta({
        status: value?.status,
        latestSeq: value?.latestSeq,
        parkedSince: value?.parkedSince,
        mentionsOnly: value?.mentionsOnly,
        unreadCount: Array.isArray(value?.posts) ? value.posts.length : undefined,
      }),
    },
    presentCall(args) {
      if (!args || typeof args !== 'object') return undefined;
      const since = Number.isInteger(args.since) ? args.since : 0;
      return {
        card: 'generic',
        kind: 'other',
        title: `swarm_wait · since #${since}`,
        rawInput: cleanMeta({
          since,
          mentions_only: args.mentions_only,
        }),
      };
    },
    presentResult(_args, result) {
      const status = result?.meta && typeof result.meta === 'object' ? result.meta.status : undefined;
      return safePresentGenericResult(status ? `swarm_wait · ${status}` : 'swarm_wait', result);
    },
    async execute(args, exec) {
      throwIfAborted(exec?.signal);
      const caller = requireAgent(exec, 'swarm_wait');
      if (!Number.isSafeInteger(args.since) || args.since < 0) {
        throw new ToolArgsError(['since must be a non-negative safe integer']);
      }
      const res = await swarmService.waitOnBoard(caller, {
        since: args.since,
        mentionsOnly: args.mentions_only !== false,
        channels: args.channels,
      }, exec.signal);
      if (res.status === 'parked' && typeof exec.concludeTurn === 'function') {
        exec.concludeTurn();
      }
      return res;
    },
  });

  const swarmPlanTool = defineTool({
    name: 'swarm_plan',
    host: 'independent',
    description: 'Update the Swarm Overview plan (goal, per-member task summaries, and outcome-grouped threads). Coordinator only.',
    parameters: {
      goal: {
        type: 'object',
        required: true,
        additionalProperties: false,
        description: 'Top-level goal shown in Swarm Overview.',
        properties: {
          title: {
            type: 'string',
            required: true,
            description: 'Short goal title.',
          },
          line: {
            type: 'string',
            required: true,
            description: 'Concise one-line objective description.',
          },
        },
      },
      tasks: {
        type: 'object',
        additionalProperties: true,
        description: 'Map of member name to concise task description.',
      },
      threads: {
        type: 'array',
        description: 'Outcome-grouped work threads linking members.',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            id: { type: 'string', required: true, description: 'Unique thread identifier.' },
            title: { type: 'string', required: true, description: 'Thread title.' },
            goal: { type: 'string', required: true, description: 'Outcome goal for this thread.' },
            tasks: {
              type: 'array',
              required: true,
              items: { type: 'string' },
              description: 'Member names participating in this thread.',
            },
          },
        },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean', required: true },
          threadCount: { type: 'integer', required: true },
          taskCount: { type: 'integer', required: true },
          updatedAt: { type: 'string', required: true },
          text: { type: 'string', required: true },
        },
      },
      render: compactTextRender,
      presentationMeta: (args, value) => cleanMeta({
        title: args?.goal?.title,
        threadCount: value?.threadCount,
        taskCount: value?.taskCount,
      }),
    },
    presentCall(args) {
      if (!args || typeof args !== 'object') return undefined;
      const goalTitle = typeof args.goal?.title === 'string' && args.goal.title ? args.goal.title : 'update plan';
      return {
        card: 'generic',
        kind: 'edit',
        title: `swarm_plan · ${goalTitle}`,
        rawInput: cleanMeta({
          goal: goalTitle,
          threads: Array.isArray(args.threads) ? args.threads.length : 0,
        }),
      };
    },
    presentResult(_args, result) {
      return safePresentGenericResult('swarm_plan', result);
    },
    async execute(args, exec) {
      throwIfAborted(exec?.signal);
      const caller = requireAgent(exec, 'swarm_plan');
      if (!args.goal || typeof args.goal.title !== 'string' || !args.goal.title.trim() || typeof args.goal.line !== 'string' || !args.goal.line.trim()) {
        throw new ToolArgsError(['goal.title and goal.line must be non-empty strings']);
      }
      const cleanTasks = {};
      if (args.tasks !== undefined) {
        if (args.tasks === null || typeof args.tasks !== 'object' || Array.isArray(args.tasks)) {
          throw new ToolArgsError(['tasks must be a plain object mapping member names to strings']);
        }
        for (const [k, v] of Object.entries(args.tasks)) {
          if (typeof v !== 'string') {
            throw new ToolArgsError([`tasks["${k}"] must be a string`]);
          }
          cleanTasks[k] = v;
        }
      }
      const cleanThreads = Array.isArray(args.threads)
        ? args.threads.map((t) => ({
            id: String(t.id),
            title: String(t.title),
            goal: String(t.goal),
            tasks: Array.isArray(t.tasks) ? t.tasks.map((m) => String(m)) : [],
          }))
        : [];
      return swarmService.updatePlan(caller, {
        goal: {
          title: args.goal.title.trim(),
          line: args.goal.line.trim(),
        },
        tasks: cleanTasks,
        threads: cleanThreads,
      }, exec.signal);
    },
  });

  const disposers = [
    ctx.tools.register(swarmTool),
    ctx.tools.register(postMessageTool),
    ctx.tools.register(readBoardTool),
    ctx.tools.register(swarmWaitTool),
    ctx.tools.register(swarmPlanTool),
  ];

  return () => {
    for (const dispose of disposers) {
      try { dispose?.(); } catch {}
    }
  };
}
