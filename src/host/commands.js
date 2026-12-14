import { SwarmError } from '../shared/errors.js';

let brandString = (value) => value;
try {
  ({ brandString } = await import('@deepseek-ai/dsh-brand'));
} catch {
  // Fallback for standalone test environments without @deepseek-ai/dsh-brand.
}

const SWARM_USAGE = [
  'Usage:',
  '  /swarm <task description>   Activate Swarm and start the coordinator (supports attachments)',
  '  /swarm status               Show live Swarm roster, channels, and board head',
  '  /swarm post <message>       Post to the board as user (supports @member or @all)',
  '  /swarm stop                 Stop the active Swarm and interrupt running workers',
  '  /swarm cleanup              Remove leftover isolated worktrees and clones',
].join('\n');

function parseSwarmCommand(rawInput) {
  const trimmed = String(rawInput ?? '').trim();
  if (!trimmed) return { kind: 'empty' };

  const lower = trimmed.toLowerCase();
  if (lower === 'status') return { kind: 'status' };
  if (lower === 'stop') return { kind: 'stop' };
  if (lower === 'cleanup') return { kind: 'cleanup' };

  const postMatch = trimmed.match(/^post(?:\s+([\s\S]*))?$/i);
  if (postMatch) {
    return {
      kind: 'post',
      body: (postMatch[1] ?? '').trim(),
    };
  }

  return {
    kind: 'start',
    task: trimmed,
  };
}

/**
 * Register the `/swarm` slash command on `ctx.commands`.
 */
export function registerSwarmCommands(ctx, swarmService) {
  return ctx.commands.register({
    definitionId: brandString('dsh-swarm:swarm'),
    name: 'swarm',
    description: 'Start, inspect, post to, stop, or clean up a multi-agent Swarm',
    input: {
      hint: '<任务描述 | status | post <消息> | stop | cleanup>',
      attachments: true,
    },
    async handler(invocation) {
      const { agent, rawInput, attachments = [], signal } = invocation;
      const parsed = parseSwarmCommand(rawInput);

      if (attachments.length > 0 && parsed.kind !== 'start') {
        return {
          kind: 'error',
          text: 'Attachments are only supported when starting or messaging a Swarm task: /swarm <task description>.',
        };
      }

      try {
        switch (parsed.kind) {
          case 'empty': {
            const existing = swarmService.resolveSessionMemberSync(agent.id);
            if (!existing) {
              return { kind: 'success', text: SWARM_USAGE };
            }
            const statusText = await swarmService.getFormattedStatus(agent);
            return {
              kind: 'success',
              text: `${statusText}\n\n${SWARM_USAGE}`,
            };
          }

          case 'status': {
            const text = await swarmService.getFormattedStatus(agent);
            return { kind: 'success', text };
          }

          case 'post': {
            if (!parsed.body) {
              return { kind: 'error', text: 'Usage: /swarm post <message>' };
            }
            const res = await swarmService.postUserMessage(agent, parsed.body, 'main', signal);
            const wokenText = res.woken.length > 0 ? ` (woken: ${res.woken.map((n) => `@${n}`).join(', ')})` : '';
            const warnText = res.warnings.length > 0 ? `\nWarnings: ${res.warnings.join('; ')}` : '';
            return {
              kind: 'success',
              text: `Posted #${res.seq} to #${res.channel}${wokenText}.${warnText}`,
            };
          }

          case 'stop': {
            const res = await swarmService.stopSwarm(agent, { reason: 'Stopped via /swarm stop' }, signal);
            const interrupted = res.interrupted.length > 0
              ? ` Interrupted: ${res.interrupted.map((n) => `@${n}`).join(', ')}.`
              : '';
            return {
              kind: 'success',
              text: `Swarm stopped at #${res.latestSeq}.${interrupted}`,
            };
          }

          case 'cleanup': {
            const res = await swarmService.cleanupSwarm(agent, signal);
            const cleanedText = res.cleaned.length > 0
              ? `Cleaned workspaces: ${res.cleaned.join(', ')}.`
              : 'No leftover isolated workspaces needed cleanup.';
            const warnText = res.warnings.length > 0 ? `\nWarnings:\n- ${res.warnings.join('\n- ')}` : '';
            return {
              kind: 'success',
              text: `${cleanedText}${warnText}`,
            };
          }

          case 'start': {
            const res = await swarmService.startSwarm(agent, {
              task: parsed.task,
              attachments,
            }, signal);
            const titleLabel = res.title ? ` "${res.title}"` : '';
            return {
              kind: 'success',
              text: `Swarm${titleLabel} activated on session ${res.rootSessionId} (post #${res.seq}). Coordinator is starting.`,
            };
          }

          default:
            return { kind: 'error', text: SWARM_USAGE };
        }
      } catch (err) {
        if (err && (err.name === 'AbortError' || err.code === 'ABORT_ERR')) {
          throw err;
        }
        if (err instanceof SwarmError) {
          return { kind: 'error', text: err.message };
        }
        return {
          kind: 'error',
          text: err instanceof Error ? err.message : String(err),
        };
      }
    },
  });
}
