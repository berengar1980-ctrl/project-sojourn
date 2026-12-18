'use strict';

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
  if (!raw) return 60;
  const parts = [...raw.matchAll(/(\d+(?:\.\d+)?)(ms|s|m|h)/g)];
  if (!parts.length) return 60;
  return parts.reduce((sum, [, value, unit]) => {
    return sum + Number(value) * { ms: 0.001, s: 1, m: 60, h: 3600 }[unit];
  }, 0);
}

function quotaError(message) {
  return Object.assign(new Error(message), { code: 'GROQ_QUOTA' });
}

async function waitForQuota(seconds, signal) {
  console.warn('Groq-Limit erreicht. Warte ' + Math.ceil(seconds) + ' Sekunden.');
  const { setTimeout: delay } = await import('node:timers/promises');
  await delay(seconds * 1000, undefined, { signal });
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
  while (response.status === 429 && body) {
    const raw = response.headers.get('retry-after');
    const seconds = raw === null ? 60 : Number(raw);
    if (response.headers.get('x-ratelimit-remaining-requests') === '0' || seconds > 3600)
      throw quotaError('Groq-Tageskontingent erreicht. Retry-After: ' + raw + ' s.');
    await waitForQuota(Number.isFinite(seconds) ? Math.max(1, seconds + 1) : 60, signal);
    response = await request();
  }
  if (response.status === 429) throw quotaError('Groq-Kontingent erreicht.');
  if (!response.ok)
    throw new Error('Groq HTTP ' + response.status + ' – API-Key, Modell oder Kontingent prüfen.');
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
    throw new Error('Unvollständige Groq-Modellantwort.');
  return {
    content: result.message.content,
    seconds: (Date.now() - started) / 1000,
    usage: data.usage,
    limits,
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

  let lastQuota;
  async function ask(messages, format, options, signal) {
    if (provider === 'groq') {
      const estimated = Math.ceil(JSON.stringify({ messages, format }).length / 2.5) + 2048;
      if (lastQuota?.limits.requestsRemaining === '0')
        throw quotaError('Groq-Tageskontingent erreicht.');
      if (lastQuota?.limits.tokensRemaining != null) {
        const remaining = Number(lastQuota.limits.tokensRemaining);
        const limit = Number(lastQuota.limits.tokensLimit ?? Infinity);
        const wait = lastQuota.resetAt - Date.now();
        if (remaining < Math.min(estimated, limit) && wait > 0)
          await waitForQuota(wait / 1000 + 1, signal);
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
      lastQuota = {
        limits: answer.limits,
        resetAt: Date.now() + resetSeconds(answer.limits.tokensReset) * 1000,
      };
      return answer;
    }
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
  return { connect, read, post, ask };
}

module.exports = {
  createAgentTransport,
  localUrl,
  listLocalModels,
  listGroqModels,
  validateGroqKey,
};
