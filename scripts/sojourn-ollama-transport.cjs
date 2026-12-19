'use strict';

const MAX_QUOTA_WAIT_SECONDS = 3600;
const MAX_QUOTA_RETRIES = 3;
const GROQ_URL = 'https://api.groq.com/openai/v1';
const GROQ_MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'];

function privateHost(host) {
  if (host === 'localhost' || host === '[::1]') return true;
  const octets = host.split('.').map(Number);
  if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255))
    return false;
  const [a, b] = octets;
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

function localUrl(raw, bridge = false) {
  const url = new URL(raw);
  if (url.protocol !== 'http:' || url.username || url.password || url.search || url.hash)
    throw new Error('Use a plain HTTP local address without credentials or URL parameters');
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (bridge ? !loopback : !privateHost(url.hostname))
    throw new Error('Only local addresses are allowed');
  const expected = bridge ? '/__sojourn/ai' : '';
  if (url.pathname.replace(/\/$/, '') !== expected) throw new Error('Unexpected server URL path');
  return url.origin + expected;
}

async function requestJson(fetchImpl, url, init, signal, timeoutMs) {
  const result = await fetchImpl(url, {
    ...init,
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
  });
  if (!result.ok) {
    const error = new Error(new URL(url).pathname + ': HTTP ' + result.status);
    error.status = result.status;
    if (result.status === 422) {
      const data = await result.json().catch(() => null);
      if (typeof data?.error === 'string') error.message += ': ' + data.error.slice(0, 250);
    }
    throw error;
  }
  return result.json();
}

async function listLocalModels(ollama, signal, fetchImpl = fetch) {
  const tags = await requestJson(fetchImpl, localUrl(ollama) + '/api/tags', {}, signal, 10000);
  if (!Array.isArray(tags.models)) throw new Error('Invalid Ollama model list');
  return tags.models
    .filter((entry) => !entry.remote_host && ['qwen3:4b', 'qwen3:8b'].includes(entry.name))
    .map((entry) => entry.name);
}

function validateGroqKey(key) {
  if (typeof key !== 'string' || !/^gsk_[A-Za-z0-9_-]{10,250}$/.test(key))
    throw new Error('Bitte einen gültigen Groq API-Key hinterlegen.');
  return key;
}

function groqLimits(headers) {
  return {
    requestsRemaining: headers.get('x-ratelimit-remaining-requests'),
    requestsLimit: headers.get('x-ratelimit-limit-requests'),
    tokensRemaining: headers.get('x-ratelimit-remaining-tokens'),
    tokensLimit: headers.get('x-ratelimit-limit-tokens'),
    tokensReset: headers.get('x-ratelimit-reset-tokens'),
  };
}

function resetSeconds(raw) {
  const value = raw?.trim() ?? '';
  const parts = [...value.matchAll(/(\d+(?:\.\d+)?)(ms|s|m|h)/g)];
  if (!parts.length || parts.map((part) => part[0]).join('') !== value) return 60;
  const units = { ms: 0.001, s: 1, m: 60, h: 3600 };
  const seconds = parts.reduce((sum, part) => sum + Number(part[1]) * units[part[2]], 0);
  return Number.isFinite(seconds) ? seconds : 60;
}

function quotaError(message) {
  return Object.assign(new Error(message), { code: 'GROQ_QUOTA' });
}

async function waitForQuota(seconds, signal) {
  signal.throwIfAborted();
  if (seconds <= 0) return;
  console.warn('Groq-Tokenkontingent: Warte ' + Math.ceil(seconds) + ' Sekunden.');
  // A native dynamic import works in both CommonJS and Vite's bundled ESM config.
  const { setTimeout: delay } = await import('node:timers/promises');
  await delay(seconds * 1000, undefined, { signal });
}

async function groqError(response, key) {
  const data = await response.json().catch(() => null);
  const code = data?.error?.code;
  const message = String(data?.error?.message ?? 'Keine Fehlerdetails vom Anbieter')
    .split(key)
    .join('[redacted]')
    .replace(/gsk_[A-Za-z0-9_-]+/g, '[redacted]')
    .replace(/\s+/g, ' ')
    .slice(0, 500);
  const error = new Error('Groq HTTP ' + response.status + ' – ' + message);
  if (response.status === 400 && code === 'json_validate_failed') {
    error.code = 'GROQ_MODEL_OUTPUT';
  }
  return error;
}

async function groqRequest(path, key, signal, fetchImpl, timeoutMs, body) {
  const request = () =>
    fetchImpl(GROQ_URL + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: 'Bearer ' + validateGroqKey(key),
        'Content-Type': 'application/json',
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
    });
  let response = await request();
  for (let retry = 0; response.status === 429; retry++) {
    if (response.headers.get('x-ratelimit-remaining-requests') === '0')
      throw quotaError('Groq-Tageskontingent verbraucht.');
    const raw = response.headers.get('retry-after');
    const seconds =
      raw === null ? resetSeconds(response.headers.get('x-ratelimit-reset-tokens')) : Number(raw);
    if (!Number.isFinite(seconds) || seconds < 0 || seconds > MAX_QUOTA_WAIT_SECONDS)
      throw quotaError(
        'Groq-Kontingent erreicht. Retry-After: ' +
          (Number.isFinite(seconds) ? seconds + ' s' : 'unbekannt') +
          '. Planung beendet.'
      );
    if (!body || retry >= MAX_QUOTA_RETRIES)
      throw quotaError('Groq-Kontingent erreicht. Planung nach begrenzten Wiederholungen beendet.');
    await waitForQuota(seconds + 1, signal);
    response = await request();
  }
  if (!response.ok) throw await groqError(response, key);
  return { data: await response.json(), limits: groqLimits(response.headers) };
}

async function listGroqModels(key, signal, fetchImpl = fetch) {
  const { data, limits } = await groqRequest('/models', key, signal, fetchImpl, 10000);
  if (!Array.isArray(data.data)) throw new Error('Ungültige Groq-Modellliste.');
  return {
    models: data.data.map((entry) => entry.id).filter((id) => GROQ_MODELS.includes(id)),
    limits,
  };
}

async function askGroq({ key, model, messages, format, options, signal, fetchImpl, timeoutMs }) {
  // Groq strict schemas support enum; enforce text-length locally rather than sending maxLength.
  const schema = structuredClone(format);
  if (schema.properties?.rationale) delete schema.properties.rationale.maxLength;
  const started = Date.now();
  const { data, limits } = await groqRequest(
    '/chat/completions',
    key,
    signal,
    fetchImpl,
    timeoutMs,
    {
      model,
      messages,
      temperature: options.temperature,
      reasoning_effort: 'medium',
      max_completion_tokens: 2048,
      stream: false,
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'fleet_choice', strict: true, schema },
      },
    }
  );
  const result = data.choices?.[0];
  if (result?.finish_reason !== 'stop' || typeof result.message?.content !== 'string')
    throw Object.assign(new Error('Unvollständige Groq-Modellantwort.'), {
      code: 'GROQ_MODEL_OUTPUT',
    });
  return {
    content: result.message.content,
    seconds: (Date.now() - started) / 1000,
    usage: data.usage,
    limits,
  };
}

function createGroqAsk({ groqKey, model, fetchImpl, timeoutMs }) {
  let lastGroq;
  return async function askWithQuota(messages, format, options, signal) {
    const chars = JSON.stringify([messages, format]).length;
    const available = Number(lastGroq?.limits.tokensRemaining);
    const limit = Number(lastGroq?.limits.tokensLimit ?? Infinity);
    const ratio = lastGroq?.usage?.prompt_tokens
      ? lastGroq.usage.prompt_tokens / lastGroq.chars
      : 0.3;
    const estimated = Math.ceil(chars * ratio) + 2048;
    if (lastGroq?.limits.requestsRemaining === '0')
      throw quotaError('Groq-Tageskontingent verbraucht.');
    if (lastGroq?.limits.tokensRemaining != null && estimated > available && estimated <= limit) {
      const seconds = Math.max(0, (lastGroq.resetAt - Date.now()) / 1000);
      if (seconds > MAX_QUOTA_WAIT_SECONDS)
        throw quotaError('Groq-Tokenkontingent: Wartezeit zu lang. Planung beendet.');
      await waitForQuota(seconds, signal);
    }
    const answer = await askGroq({
      key: groqKey,
      model,
      messages,
      format,
      options,
      signal,
      fetchImpl,
      timeoutMs,
    });
    lastGroq = {
      ...answer,
      chars,
      resetAt: Date.now() + resetSeconds(answer.limits.tokensReset) * 1000,
    };
    return answer;
  };
}

function createAgentTransport({
  ollama,
  provider = 'ollama',
  groqKey = process.env.GROQ_API_KEY,
  bridge,
  token,
  model,
  fetchImpl = fetch,
  timeoutMs = 45000,
}) {
  if (provider !== 'ollama' && provider !== 'groq') throw new Error('Unknown AI provider');
  if (provider === 'ollama') ollama = localUrl(ollama);
  else validateGroqKey(groqKey);
  bridge = localUrl(bridge, true);
  if (!token || typeof token !== 'string') throw new Error('Bridge token required');
  if (!(provider === 'groq' ? GROQ_MODELS : ['qwen3:4b', 'qwen3:8b']).includes(model))
    throw new Error('Choose a supported AI model');
  const headers = { Authorization: 'Bearer ' + token };
  const read = (path, signal) =>
    requestJson(fetchImpl, bridge + '/' + path, { headers }, signal, 10000);

  async function connect(signal) {
    const health = await requestJson(fetchImpl, bridge + '/health', {}, signal, 10000);
    if (!health.connected || health.protocol !== 1)
      throw new Error('Activate the Sojourn AI Bridge first');
    const models =
      provider === 'groq'
        ? (await listGroqModels(groqKey, signal, fetchImpl)).models
        : await listLocalModels(ollama, signal, fetchImpl);
    if (!models.includes(model)) throw new Error('Selected AI model is unavailable');
  }

  async function post(path, payload, signal) {
    return requestJson(
      fetchImpl,
      bridge + '/' + path,
      {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      signal,
      10000
    );
  }

  const groqAsk = createGroqAsk({ groqKey, model, fetchImpl, timeoutMs });
  async function ask(messages, format, options, signal) {
    if (provider === 'groq') return groqAsk(messages, format, options, signal);
    const result = await requestJson(
      fetchImpl,
      ollama + '/api/chat',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, messages, stream: false, think: false, format, options }),
      },
      signal,
      timeoutMs
    );
    if (result.done_reason !== 'stop') throw new Error('Incomplete model response');
    return { content: result.message?.content, seconds: result.total_duration / 1e9 };
  }
  async function watchSession(planId, controller) {
    const { setTimeout: delay } = await import('node:timers/promises');
    while (!controller.signal.aborted) {
      try {
        await delay(2000, undefined, { signal: controller.signal });
        const status = await post(
          'planning',
          { action: 'session-status', planId },
          controller.signal
        );
        if (!status.open) controller.abort();
      } catch {
        controller.abort();
      }
    }
  }
  return { connect, read, post, ask, watchSession };
}

module.exports = {
  createAgentTransport,
  localUrl,
  listLocalModels,
  listGroqModels,
  validateGroqKey,
};
