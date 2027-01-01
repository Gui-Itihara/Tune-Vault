'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/** Cache em memória + disco. Se o provedor falhar, devolve a cópia vencida. */
function createCache({ dir = null, maxEntries = 500, now = Date.now } = {}) {
  const memory = new Map();
  const inflight = new Map();
  if (dir) fs.mkdirSync(dir, { recursive: true });
  const file = (key) => path.join(dir, crypto.createHash('sha1').update(key).digest('hex') + '.json');

  function read(key) {
    if (memory.has(key)) return memory.get(key);
    if (!dir) return null;
    try { return JSON.parse(fs.readFileSync(file(key), 'utf8')); } catch { return null; }
  }

  function write(key, entry) {
    memory.delete(key);
    memory.set(key, entry);
    if (memory.size > maxEntries) memory.delete(memory.keys().next().value);
    if (dir) fs.promises.writeFile(file(key), JSON.stringify(entry)).catch((e) => console.warn('cache:', e.message));
  }

  return {
    async wrap(key, ttlMs, loader) {
      const hit = read(key);
      if (hit && hit.expires > now()) return hit.value;
      if (inflight.has(key)) return inflight.get(key);
      const job = (async () => {
        try {
          const value = await loader();
          write(key, { value, expires: now() + ttlMs });
          return value;
        } catch (err) {
          if (hit && err.status !== 404) return hit.value;
          throw err;
        } finally {
          inflight.delete(key);
        }
      })();
      inflight.set(key, job);
      return job;
    },
  };
}

module.exports = { createCache };
