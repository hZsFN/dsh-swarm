export const name = 'dsh-swarm';

export { Config, DEFAULT_CONFIG, resolveConfig, resolveDataDir } from '../shared/config.js';
export { SwarmError, SWARM_ERROR_CODES } from '../shared/errors.js';
export { SwarmService, SwarmService as default } from './swarm-service.js';
