/**
 * Typed domain errors for `dsh-swarm`.
 * Extends `@deepseek-ai/dsh-error`'s `HarnessError` when running inside DSH,
 * with a clean fallback base class for standalone `node --test` environments.
 */

let ResolvedHarnessError;

try {
  ({ HarnessError: ResolvedHarnessError } = await import('@deepseek-ai/dsh-error'));
} catch {
  try {
    ({ HarnessError: ResolvedHarnessError } = await import('@deepseek-ai/dsh-llm'));
  } catch {
    ResolvedHarnessError = class HarnessError extends Error {
      code;
      constructor(message, code, options) {
        super(message, options);
        this.code = code;
        this.name = new.target.name;
      }
    };
  }
}

export const HarnessError = ResolvedHarnessError;

export const SWARM_ERROR_CODES = Object.freeze({
  SWARM_NOT_ACTIVE: 'SWARM_NOT_ACTIVE',
  SWARM_INVALID_NAME: 'SWARM_INVALID_NAME',
  SWARM_DUPLICATE_MEMBER: 'SWARM_DUPLICATE_MEMBER',
  SWARM_MEMBER_NOT_FOUND: 'SWARM_MEMBER_NOT_FOUND',
  SWARM_MEMBER_KILLED: 'SWARM_MEMBER_KILLED',
  SWARM_MEMBER_BUSY: 'SWARM_MEMBER_BUSY',
  SWARM_PERMISSION_DENIED: 'SWARM_PERMISSION_DENIED',
  SWARM_MAX_WORKERS_REACHED: 'SWARM_MAX_WORKERS_REACHED',
  SWARM_WORKSPACE_ERROR: 'SWARM_WORKSPACE_ERROR',
  SWARM_MODEL_NOT_FOUND: 'SWARM_MODEL_NOT_FOUND',
  SWARM_CHANNEL_DENIED: 'SWARM_CHANNEL_DENIED',
  SWARM_CHANNEL_ARCHIVED: 'SWARM_CHANNEL_ARCHIVED',
  SWARM_FORK_UNAVAILABLE: 'SWARM_FORK_UNAVAILABLE',
});

const CODE_SET = new Set(Object.values(SWARM_ERROR_CODES));

/**
 * Domain error carrying a stable machine-routable `SwarmErrorCode`.
 * Accepts either `(message, code, options)` (standard `HarnessError` order)
 * or `(code, message?, options?)` when the first argument is a known code.
 */
export class SwarmError extends ResolvedHarnessError {
  details;

  constructor(messageOrCode, codeOrMessage, options) {
    let message;
    let code;
    let opts = options;

    if (typeof messageOrCode === 'string' && CODE_SET.has(messageOrCode) && !CODE_SET.has(codeOrMessage)) {
      code = messageOrCode;
      if (typeof codeOrMessage === 'object' && codeOrMessage !== null && options === undefined) {
        opts = codeOrMessage;
        message = code;
      } else {
        message = typeof codeOrMessage === 'string' && codeOrMessage.length > 0 ? codeOrMessage : code;
      }
    } else {
      code = typeof codeOrMessage === 'string' && codeOrMessage.length > 0 ? codeOrMessage : 'SWARM_ERROR';
      message = typeof messageOrCode === 'string' && messageOrCode.length > 0 ? messageOrCode : code;
    }

    super(message, code, opts);
    this.name = 'SwarmError';
    if (opts && typeof opts === 'object' && 'details' in opts) {
      this.details = opts.details;
    }
  }
}
