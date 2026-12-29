import os from 'node:os';
import path from 'node:path';

export const DEFAULT_CONFIG = Object.freeze({
  dataDir: '',
  maxWorkers: 8,
  maxHelperDepth: 3,
  defaultWorkerModel: '',
  defaultVerifierModel: '',
  stallCheckIntervalSec: 180,
  autoStallWatchdog: true,
  maxBoardEntriesPerRead: 50,
  allowNonGitWorkspaceCopy: true,
  steerCoordinatorWhenWorking: false,
  coordinatorBatchWindowMs: 4000,
  systemNoticeCooldownSec: 120,
  notifyCoordinatorOnWorkerError: true,
});

const FIELD_SPECS = [
  {
    key: 'dataDir',
    type: 'string',
    default: DEFAULT_CONFIG.dataDir,
    description: 'Root directory for Swarm board logs, state snapshots, and isolated workspaces (defaults to $DSH_HOME/dsh-swarm).',
  },
  {
    key: 'maxWorkers',
    type: 'number',
    min: 1,
    max: 32,
    integer: true,
    default: DEFAULT_CONFIG.maxWorkers,
    description: 'Maximum number of active non-killed workers allowed in a single Swarm.',
  },
  {
    key: 'maxHelperDepth',
    type: 'number',
    min: 1,
    max: 4,
    integer: true,
    default: DEFAULT_CONFIG.maxHelperDepth,
    description: 'Maximum nested helper delegation depth below the Swarm coordinator.',
  },
  {
    key: 'defaultWorkerModel',
    type: 'string',
    default: DEFAULT_CONFIG.defaultWorkerModel,
    description: 'Optional default model query for newly added workers when model is omitted.',
  },
  {
    key: 'defaultVerifierModel',
    type: 'string',
    default: DEFAULT_CONFIG.defaultVerifierModel,
    description: 'Optional default model query for verifier workers (empty inherits coordinator model).',
  },
  {
    key: 'stallCheckIntervalSec',
    type: 'number',
    min: 30,
    max: 3600,
    integer: true,
    default: DEFAULT_CONFIG.stallCheckIntervalSec,
    description: 'Background stall watchdog check interval in seconds.',
  },
  {
    key: 'autoStallWatchdog',
    type: 'boolean',
    default: DEFAULT_CONFIG.autoStallWatchdog,
    description: 'Automatically run the background stall watchdog for active Swarms.',
  },
  {
    key: 'maxBoardEntriesPerRead',
    type: 'number',
    min: 10,
    max: 200,
    integer: true,
    default: DEFAULT_CONFIG.maxBoardEntriesPerRead,
    description: 'Default maximum number of board messages returned per read_board call.',
  },
  {
    key: 'allowNonGitWorkspaceCopy',
    type: 'boolean',
    default: DEFAULT_CONFIG.allowNonGitWorkspaceCopy,
    description: 'Allow directory copy fallback when share/branch workspace mode is used outside a git repository.',
  },
  {
    key: 'steerCoordinatorWhenWorking',
    type: 'boolean',
    default: DEFAULT_CONFIG.steerCoordinatorWhenWorking,
    description: 'Allow mid-turn steer() injections into the coordinator while it is running (false queues and flushes once idle).',
  },
  {
    key: 'coordinatorBatchWindowMs',
    type: 'number',
    min: 0,
    max: 60000,
    integer: true,
    default: DEFAULT_CONFIG.coordinatorBatchWindowMs,
    description: 'Short window in milliseconds to coalesce multiple @coordinator progress posts into one digest wakeup.',
  },
  {
    key: 'systemNoticeCooldownSec',
    type: 'number',
    min: 0,
    max: 3600,
    integer: true,
    default: DEFAULT_CONFIG.systemNoticeCooldownSec,
    description: 'Cooldown window in seconds for rate-limiting repeated @system [error] and [stall] notices (0 disables throttling).',
  },
  {
    key: 'notifyCoordinatorOnWorkerError',
    type: 'boolean',
    default: DEFAULT_CONFIG.notifyCoordinatorOnWorkerError,
    description: 'Wake the coordinator when a worker settles with error/max-tokens/refusal without posting (false logs to board silently).',
  },
];

let Schema = null;
try {
  ({ default: Schema } = await import('@deepseek-ai/schemastery'));
} catch {
  try {
    ({ default: Schema } = await import('schemastery'));
  } catch {
    Schema = null;
  }
}

function validateFallbackConfig(raw) {
  if (raw !== undefined && raw !== null && (typeof raw !== 'object' || Array.isArray(raw))) {
    throw new TypeError('Swarm config must be a plain object.');
  }
  const src = raw ?? {};
  const out = {};
  for (const spec of FIELD_SPECS) {
    const val = src[spec.key];
    if (val === undefined) {
      out[spec.key] = spec.default;
      continue;
    }
    if (spec.type === 'string') {
      if (typeof val !== 'string') {
        throw new TypeError(`Config.${spec.key} must be a string.`);
      }
      out[spec.key] = val;
    } else if (spec.type === 'boolean') {
      if (typeof val !== 'boolean') {
        throw new TypeError(`Config.${spec.key} must be a boolean.`);
      }
      out[spec.key] = val;
    } else if (spec.type === 'number') {
      if (typeof val !== 'number' || !Number.isFinite(val)) {
        throw new TypeError(`Config.${spec.key} must be a finite number.`);
      }
      if (spec.integer && !Number.isInteger(val)) {
        throw new TypeError(`Config.${spec.key} must be an integer.`);
      }
      if (val < spec.min || val > spec.max) {
        throw new RangeError(`Config.${spec.key} must be between ${spec.min} and ${spec.max}.`);
      }
      out[spec.key] = val;
    }
  }
  return out;
}

function buildConfigSchema() {
  if (Schema) {
    return Schema.object({
      dataDir: Schema.string().default(DEFAULT_CONFIG.dataDir).description(FIELD_SPECS[0].description),
      maxWorkers: Schema.number().min(1).max(32).step(1).default(DEFAULT_CONFIG.maxWorkers).description(FIELD_SPECS[1].description),
      maxHelperDepth: Schema.number().min(1).max(4).step(1).default(DEFAULT_CONFIG.maxHelperDepth).description(FIELD_SPECS[2].description),
      defaultWorkerModel: Schema.string().default(DEFAULT_CONFIG.defaultWorkerModel).description(FIELD_SPECS[3].description),
      defaultVerifierModel: Schema.string().default(DEFAULT_CONFIG.defaultVerifierModel).description(FIELD_SPECS[4].description),
      stallCheckIntervalSec: Schema.number().min(30).max(3600).step(1).default(DEFAULT_CONFIG.stallCheckIntervalSec).description(FIELD_SPECS[5].description),
      autoStallWatchdog: Schema.boolean().default(DEFAULT_CONFIG.autoStallWatchdog).description(FIELD_SPECS[6].description),
      maxBoardEntriesPerRead: Schema.number().min(10).max(200).step(1).default(DEFAULT_CONFIG.maxBoardEntriesPerRead).description(FIELD_SPECS[7].description),
      allowNonGitWorkspaceCopy: Schema.boolean().default(DEFAULT_CONFIG.allowNonGitWorkspaceCopy).description(FIELD_SPECS[8].description),
      steerCoordinatorWhenWorking: Schema.boolean().default(DEFAULT_CONFIG.steerCoordinatorWhenWorking).description(FIELD_SPECS[9].description),
      coordinatorBatchWindowMs: Schema.number().min(0).max(60000).step(1).default(DEFAULT_CONFIG.coordinatorBatchWindowMs).description(FIELD_SPECS[10].description),
      systemNoticeCooldownSec: Schema.number().min(0).max(3600).step(1).default(DEFAULT_CONFIG.systemNoticeCooldownSec).description(FIELD_SPECS[11].description),
      notifyCoordinatorOnWorkerError: Schema.boolean().default(DEFAULT_CONFIG.notifyCoordinatorOnWorkerError).description(FIELD_SPECS[12].description),
    });
  }

  const fallback = function Config(raw) {
    return validateFallbackConfig(raw);
  };
  fallback['~standard'] = {
    version: 1,
    vendor: 'dsh-swarm',
    validate(value) {
      try {
        return { value: validateFallbackConfig(value) };
      } catch (err) {
        return { issues: [{ message: err instanceof Error ? err.message : String(err) }] };
      }
    },
  };
  return fallback;
}

export const Config = buildConfigSchema();

/**
 * Normalize and validate a partial or raw configuration object against `Config`.
 */
export function resolveConfig(raw = {}) {
  if (raw !== undefined && raw !== null && (typeof raw !== 'object' || Array.isArray(raw))) {
    throw new TypeError('Swarm config must be a plain object.');
  }
  const clean = {};
  if (raw) {
    for (const [key, value] of Object.entries(raw)) {
      if (value !== undefined) clean[key] = value;
    }
  }
  const parsed = Config(clean);
  return {
    ...DEFAULT_CONFIG,
    ...parsed,
  };
}

/**
 * Resolve the persistent storage root for Swarm logs, state snapshots, and workspaces.
 */
export function resolveDataDir(config = {}) {
  const configured = typeof config?.dataDir === 'string' ? config.dataDir.trim() : '';
  if (configured) {
    return path.resolve(configured);
  }
  const dshHome = process.env.DSH_HOME && process.env.DSH_HOME.trim()
    ? process.env.DSH_HOME.trim()
    : path.join(os.homedir(), '.dsh');
  return path.join(dshHome, 'dsh-swarm');
}
