import { SwarmError, SWARM_ERROR_CODES } from '../shared/errors.js';

function extractReasoningEfforts(info) {
  if (!info || typeof info !== 'object') return { efforts: [], defaultEffort: null };
  if (Array.isArray(info.reasoningEfforts)) {
    return {
      efforts: info.reasoningEfforts.map((e) => (typeof e === 'string' ? e : e?.id)).filter(Boolean),
      defaultEffort: info.defaultReasoningEffort ?? null,
    };
  }
  const efforts = Array.isArray(info.reasoning?.efforts)
    ? info.reasoning.efforts.map((e) => (typeof e === 'string' ? e : e?.id)).filter(Boolean)
    : [];
  return {
    efforts,
    defaultEffort: info.reasoning?.defaultEffort ?? null,
  };
}

/**
 * Discovers configured DSH LLM providers/models and resolves `provider/model`,
 * `provider/model@effort`, bare model IDs, or display names.
 */
export function ModelResolver(llm) {
  if (!new.target) return new ModelResolver(llm);
  this.llm = llm || null;
}

ModelResolver.prototype.listModels = async function listModels({
  all = false,
  currentProvider = null,
  currentModel = null,
} = {}) {
  if (!this.llm || typeof this.llm.listProviders !== 'function') {
    return [];
  }

  let providers = [];
  try {
    const rawProviders = await this.llm.listProviders();
    if (Array.isArray(rawProviders)) providers = rawProviders;
  } catch {
    return [];
  }

  const out = [];
  const seen = new Set();

  for (const p of providers) {
    const providerId = typeof p === 'string' ? p.trim() : String(p?.id || '').trim();
    if (!providerId) continue;
    const providerName = typeof p === 'object' && p?.name ? String(p.name) : providerId;

    let rawModels = [];
    if (typeof this.llm.listModels === 'function') {
      try {
        const res = await this.llm.listModels(providerId);
        if (Array.isArray(res)) rawModels = res;
      } catch {
        // One failing provider adapter must not hide models from other providers.
      }
    }

    for (const m of rawModels) {
      const modelId = typeof m === 'string' ? m.trim() : String(m?.id || m?.model || '').trim();
      if (!modelId) continue;
      if (!all && m && typeof m === 'object' && (m.hidden === true || m.deprecated === true)) {
        continue;
      }
      const key = `${providerId}\0${modelId}`;
      if (seen.has(key)) continue;
      seen.add(key);

      let reasoningInfo = extractReasoningEfforts(m);
      if (reasoningInfo.efforts.length === 0 && typeof this.llm.resolveModelInfo === 'function') {
        try {
          const resolved = await this.llm.resolveModelInfo(providerId, modelId);
          reasoningInfo = extractReasoningEfforts(resolved);
        } catch {
          // Optional capability lookup; ignore failures cleanly.
        }
      }

      const displayName = typeof m === 'object' && (m?.name || m?.displayName)
        ? String(m.name || m.displayName)
        : modelId;

      const isCurrent = Boolean(
        currentModel
        && modelId === currentModel
        && (!currentProvider || providerId === currentProvider),
      );

      out.push({
        provider: providerId,
        providerName,
        model: modelId,
        id: `${providerId}/${modelId}`,
        displayName,
        description: typeof m === 'object' && typeof m?.description === 'string' ? m.description : '',
        reasoningEfforts: reasoningInfo.efforts,
        defaultReasoningEffort: reasoningInfo.defaultEffort,
        current: isCurrent,
      });
    }
  }

  return out;
};

ModelResolver.prototype._findEntry = function _findEntry(models, rawQuery, fallbackProvider) {
  const q = rawQuery.trim();
  const preferCurrentProvider = (matches) => {
    if (matches.length === 0) return null;
    if (fallbackProvider) {
      const sameProvider = matches.find((m) => m.provider === fallbackProvider);
      if (sameProvider) return sameProvider;
    }
    return matches[0];
  };

  const slashIdx = q.indexOf('/');
  if (slashIdx > 0) {
    const qProvider = q.slice(0, slashIdx).trim();
    const qModel = q.slice(slashIdx + 1).trim();
    const qProviderLower = qProvider.toLowerCase();
    const qModelLower = qModel.toLowerCase();

    return (
      models.find((m) => m.provider === qProvider && m.model === qModel)
      || models.find((m) => m.provider.toLowerCase() === qProviderLower && m.model.toLowerCase() === qModelLower)
      || models.find((m) => m.provider.toLowerCase() === qProviderLower && m.displayName.toLowerCase() === qModelLower)
      || null
    );
  }

  const qLower = q.toLowerCase();
  return (
    preferCurrentProvider(models.filter((m) => m.model === q))
    || preferCurrentProvider(models.filter((m) => m.model.toLowerCase() === qLower))
    || preferCurrentProvider(models.filter((m) => m.displayName === q))
    || preferCurrentProvider(models.filter((m) => m.displayName.toLowerCase() === qLower))
    || null
  );
};

ModelResolver.prototype.resolveModel = async function resolveModel(
  query,
  { fallbackProvider = null, fallbackModel = null } = {},
) {
  const trimmed = typeof query === 'string' ? query.trim() : '';
  if (!trimmed) {
    if (fallbackProvider && fallbackModel) {
      return {
        provider: fallbackProvider,
        model: fallbackModel,
        id: `${fallbackProvider}/${fallbackModel}`,
        displayName: fallbackModel,
        reasoningEffort: null,
      };
    }
    if (fallbackModel) {
      return this.resolveModel(fallbackModel, { fallbackProvider });
    }
    throw new SwarmError(
      'Cannot resolve empty model query without a fallback model.',
      SWARM_ERROR_CODES.SWARM_MODEL_NOT_FOUND,
    );
  }

  const models = await this.listModels({ all: true });

  // First try exact literal match in case a model id naturally contains `@`.
  let matched = this._findEntry(models, trimmed, fallbackProvider);
  let requestedEffort = null;

  if (!matched) {
    const atMatch = trimmed.match(/^(.+)@([A-Za-z0-9_-]+)$/);
    if (atMatch) {
      const baseQuery = atMatch[1].trim();
      requestedEffort = atMatch[2].trim();
      matched = this._findEntry(models, baseQuery, fallbackProvider);
      if (!matched && baseQuery.includes('/') && typeof this.llm?.resolveModelInfo === 'function') {
        const slashIdx = baseQuery.indexOf('/');
        const qProvider = baseQuery.slice(0, slashIdx).trim();
        const qModel = baseQuery.slice(slashIdx + 1).trim();
        try {
          const info = await this.llm.resolveModelInfo(qProvider, qModel);
          if (info && info.id) {
            const reasoning = extractReasoningEfforts(info);
            matched = {
              provider: info.provider || qProvider,
              model: info.id,
              id: `${info.provider || qProvider}/${info.id}`,
              displayName: info.name || info.id,
              reasoningEfforts: reasoning.efforts,
            };
          }
        } catch {
          // Fall through to SWARM_MODEL_NOT_FOUND
        }
      }
    } else if (trimmed.includes('/') && typeof this.llm?.resolveModelInfo === 'function') {
      const slashIdx = trimmed.indexOf('/');
      const qProvider = trimmed.slice(0, slashIdx).trim();
      const qModel = trimmed.slice(slashIdx + 1).trim();
      try {
        const info = await this.llm.resolveModelInfo(qProvider, qModel);
        if (info && info.id) {
          const reasoning = extractReasoningEfforts(info);
          matched = {
            provider: info.provider || qProvider,
            model: info.id,
            id: `${info.provider || qProvider}/${info.id}`,
            displayName: info.name || info.id,
            reasoningEfforts: reasoning.efforts,
          };
        }
      } catch {
        // Fall through to SWARM_MODEL_NOT_FOUND
      }
    }
  }

  if (!matched) {
    throw new SwarmError(
      `Model not found: "${query}".`,
      SWARM_ERROR_CODES.SWARM_MODEL_NOT_FOUND,
    );
  }

  let finalEffort = requestedEffort;
  if (requestedEffort && Array.isArray(matched.reasoningEfforts) && matched.reasoningEfforts.length > 0) {
    const exactEffort = matched.reasoningEfforts.find(
      (e) => e.toLowerCase() === requestedEffort.toLowerCase(),
    );
    if (!exactEffort) {
      throw new SwarmError(
        `Reasoning effort "${requestedEffort}" is not supported by ${matched.id} (supported: ${matched.reasoningEfforts.join(', ')}).`,
        SWARM_ERROR_CODES.SWARM_MODEL_NOT_FOUND,
      );
    }
    finalEffort = exactEffort;
  }

  return {
    provider: matched.provider,
    model: matched.model,
    id: matched.id,
    displayName: matched.displayName,
    reasoningEffort: finalEffort,
  };
};
