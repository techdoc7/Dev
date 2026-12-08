/* Same-origin transport for immutable, data-only Godot packs. */
(() => {
  'use strict';
  let manifest;
  let cache;
  let active;
  const scope = new URL('.', location.href);

  function inspect(entry) {
    if (!/^[a-z][a-z0-9_-]*$/.test(entry.id) || typeof entry.name !== 'string' || entry.format !== 'pck'
        || !/^[a-f0-9]{64}$/.test(entry.sha256) || entry.version !== entry.sha256.slice(0, 16)
        || entry.url !== `packs/${entry.id}-${entry.version}.pck`
        || !Number.isSafeInteger(entry.size) || entry.size <= 0 || entry.size > 64 * 1024 * 1024) {
      throw new Error('The asset manifest contains an invalid pack.');
    }
    return entry;
  }

  async function catalog(signal) {
    if (manifest) return manifest;
    const answer = await fetch(new URL('assets_manifest.json', scope), { cache: 'no-store', redirect: 'error', signal });
    if (!answer.ok) throw new Error(`Asset catalog returned HTTP ${answer.status}.`);
    const content = await answer.json();
    if (content.schema !== 1 || !Array.isArray(content.assets)) throw new Error('Unsupported asset catalog version.');
    const entries = content.assets.map(inspect);
    const byId = new Map(entries.map(entry => [entry.id, entry]));
    if (byId.size !== entries.length) throw new Error('Asset catalog contains duplicate pack IDs.');
    if ('caches' in window) {
      try {
        cache = await caches.open(`turbo-ball-packs-v1:${scope.href}`);
        const urls = new Set(entries.map(entry => new URL(entry.url, scope).href));
        await Promise.all((await cache.keys()).filter(key => !urls.has(key.url)).map(key => cache.delete(key)));
      } catch {
        cache = null;
      }
    }
    signal.throwIfAborted();
    manifest = byId;
    return manifest;
  }

  async function readPack(response, entry, notify, signal) {
    const bytes = new Uint8Array(entry.size);
    const reader = response.body.getReader();
    let received = 0;
    try {
      for (;;) {
        signal.throwIfAborted();
        const { done, value } = await reader.read();
        if (done) break;
        if (received + value.length > bytes.length) throw new Error(`${entry.name}: download exceeded its expected size.`);
        bytes.set(value, received);
        received += value.length;
        notify(received, entry.size);
      }
    } finally {
      reader.releaseLock();
    }
    if (received !== bytes.length) throw new Error(`${entry.name}: incomplete download.`);
    if (!window.crypto?.subtle) throw new Error('Asset verification requires HTTPS or localhost.');
    const hash = await crypto.subtle.digest('SHA-256', bytes);
    const digest = Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, '0')).join('');
    if (digest !== entry.sha256) throw new Error(`${entry.name}: checksum did not match.`);
    signal.throwIfAborted();
    return bytes;
  }

  async function run(result, task) {
    const controller = new AbortController();
    active = controller;
    let outcome;
    try {
      outcome = [true, await task(controller.signal)];
    } catch (error) {
      outcome = [false, controller.signal.aborted ? 'Cancelled' : error.message];
    }
    if (active === controller) active = null;
    result(...outcome);
  }

  async function cachedPack(url, entry, notify, signal) {
    if (!cache) return null;
    try {
      const response = await cache.match(url);
      if (response) return await readPack(response, entry, (bytes, total) => notify(bytes, total, 'cache'), signal);
    } catch {
      // A damaged local entry must never reach Godot. A blocked cache is also safe to bypass.
      await cache.delete(url).catch(() => {});
    }
    return null;
  }

  window.TBAAssets = {
    plan(ids, result) {
      return run(result, async signal => {
        const known = await catalog(signal);
        const selected = JSON.parse(ids).map(id => {
          if (!known.has(id)) throw new Error(`The asset catalog does not contain ${id}.`);
          return known.get(id);
        });
        return JSON.stringify(selected);
      });
    },

    download(id, notify, result) {
      return run(result, async signal => {
        const entry = (await catalog(signal)).get(id);
        if (!entry) throw new Error(`Unknown pack ${id}.`);
        const url = new URL(entry.url, scope);
        let bytes = await cachedPack(url, entry, notify, signal);
        if (!bytes) {
          const response = await fetch(url, { cache: 'no-store', redirect: 'error', signal });
          if (!response.ok) throw new Error(`${entry.name}: HTTP ${response.status}.`);
          bytes = await readPack(response, entry, (received, total) => notify(received, total, 'network'), signal);
          if (cache) await cache.put(url, new Response(bytes)).catch(() => {});
        }
        signal.throwIfAborted();
        const path = `/tba-packs/${entry.id}-${entry.version}.pck`;
        window.TBAWeb.engine.copyToFS(path, bytes);
        return path;
      });
    },

    cancel() { active?.abort(); },
  };
})();
