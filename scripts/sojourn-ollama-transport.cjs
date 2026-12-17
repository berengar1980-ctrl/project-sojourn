'use strict';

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

function createAgentTransport({
  ollama,
  bridge,
  token,
  model,
  fetchImpl = fetch,
  timeoutMs = 45000,
}) {
  ollama = localUrl(ollama);
  bridge = localUrl(bridge, true);
  if (!token || typeof token !== 'string') throw new Error('Bridge token required');
  if (!['qwen3:4b', 'qwen3:8b'].includes(model))
    throw new Error('Choose a tested local Qwen3 model');
  const headers = { Authorization: 'Bearer ' + token };
  const read = (path, signal) =>
    requestJson(fetchImpl, bridge + '/' + path, { headers }, signal, 10000);

  async function connect(signal) {
    const health = await requestJson(fetchImpl, bridge + '/health', {}, signal, 10000);
    if (!health.connected || health.protocol !== 1)
      throw new Error('Activate the Sojourn AI Bridge first');
    const models = await listLocalModels(ollama, signal, fetchImpl);
    if (!models.includes(model)) throw new Error('Selected local Ollama model is not installed');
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

  async function ask(messages, format, options, signal) {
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

module.exports = { createAgentTransport, localUrl, listLocalModels };
