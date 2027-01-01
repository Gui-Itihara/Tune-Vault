'use strict';

class ProviderError extends Error {
  constructor(provider, status, message) {
    super(`${provider}: ${message}`);
    this.provider = provider;
    this.status = status;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Cliente JSON com fila própria: garante o intervalo mínimo entre chamadas ao provedor. */
function createClient({
  name, minIntervalMs, userAgent, fetchImpl = fetch, timeoutMs = 10000,
  retries = 2, maxQueue = 40, wait = sleep, now = Date.now,
}) {
  let tail = Promise.resolve();
  let nextAt = 0;
  let queued = 0;

  async function slot() {
    const delay = nextAt - now();
    if (delay > 0) await wait(delay);
    nextAt = now() + minIntervalMs;
  }

  async function run(url) {
    for (let attempt = 0; ; attempt++) {
      await slot();
      let res;
      try {
        res = await fetchImpl(url, {
          headers: { 'User-Agent': userAgent, Accept: 'application/json' },
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err) {
        if (attempt < retries) continue;
        throw new ProviderError(name, 0, `indisponível (${err.cause?.code || err.cause?.message || err.message})`);
      }
      if (res.ok) return res.json();
      if ((res.status === 429 || res.status >= 500) && attempt < retries) {
        const after = Number(res.headers?.get('retry-after')) || 2 ** attempt;
        await wait(Math.min(after, 10) * 1000);
        continue;
      }
      throw new ProviderError(name, res.status, `HTTP ${res.status}`);
    }
  }

  return {
    getJSON(url) {
      if (queued >= maxQueue) return Promise.reject(new ProviderError(name, 429, 'fila cheia'));
      queued++;
      const result = tail.then(() => run(url));
      tail = result.catch(() => {}).finally(() => { queued--; });
      return result;
    },
  };
}

module.exports = { createClient, ProviderError };
