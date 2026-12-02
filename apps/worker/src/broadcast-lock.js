import { safeMount } from './broadcast-policy.js';

const LOCK_NAMESPACE = 'wayline-radio:broadcast:';

export function createBroadcastLockManager(pool, { onConnectionLost = () => {} } = {}) {
  if (!pool || typeof pool.connect !== 'function') {
    throw new TypeError('A PostgreSQL pool with connect() is required for broadcaster locks.');
  }
  if (typeof onConnectionLost !== 'function') {
    throw new TypeError('The broadcaster lock loss handler must be a function.');
  }

  let connection = null;
  let connecting = null;
  let closed = false;
  let lost = false;
  const held = new Set();

  function detach(record) {
    record.client.off?.('error', record.onError);
    record.client.off?.('end', record.onEnd);
  }

  function markLost(record, error) {
    if (closed || connection !== record) return false;
    lost = true;
    held.clear();
    connection = null;
    detach(record);
    const reason = error instanceof Error ? error : new Error('Broadcaster lock connection was lost.');
    try { record.client.release?.(reason); } catch {}
    try { onConnectionLost(reason); } catch {}
    return true;
  }

  async function ensureClient() {
    if (closed) throw new Error('Broadcaster lock manager is closed.');
    if (connection) return connection.client;
    if (connecting) return connecting;

    lost = false;
    connecting = (async () => {
      const client = await pool.connect();
      if (closed) {
        client.release?.();
        throw new Error('Broadcaster lock manager is closed.');
      }
      const record = { client, onError: null, onEnd: null };
      record.onError = error => markLost(record, error);
      record.onEnd = () => markLost(record, new Error('Broadcaster lock connection ended.'));
      connection = record;
      client.on?.('error', record.onError);
      client.on?.('end', record.onEnd);
      return client;
    })();

    try {
      return await connecting;
    } finally {
      connecting = null;
    }
  }

  async function acquire(stationSlug) {
    if (!safeMount(stationSlug)) throw new TypeError('A valid station mount is required for broadcaster ownership.');
    if (held.has(stationSlug)) return true;
    const active = await ensureClient();
    const record = connection;
    try {
      const result = await active.query(
        'SELECT pg_try_advisory_lock(hashtextextended($1, 0)) AS acquired',
        [LOCK_NAMESPACE + stationSlug]
      );
      if (connection !== record || lost) return false;
      const acquired = result.rows?.[0]?.acquired === true;
      if (acquired) held.add(stationSlug);
      return acquired;
    } catch (error) {
      markLost(record, error);
      throw error;
    }
  }

  async function release(stationSlug) {
    if (!held.has(stationSlug)) return false;
    const record = connection;
    if (!record || lost) {
      held.delete(stationSlug);
      return false;
    }
    try {
      const result = await record.client.query(
        'SELECT pg_advisory_unlock(hashtextextended($1, 0)) AS released',
        [LOCK_NAMESPACE + stationSlug]
      );
      if (connection !== record || lost) return false;
      held.delete(stationSlug);
      return result.rows?.[0]?.released === true;
    } catch (error) {
      markLost(record, error);
      throw error;
    }
  }

  async function verify() {
    if (held.size === 0) return true;
    const record = connection;
    if (!record || lost) return false;
    try {
      await record.client.query('SELECT 1');
      return connection === record && !lost;
    } catch (error) {
      markLost(record, error);
      return false;
    }
  }

  async function close() {
    if (closed) return false;
    closed = true;
    const record = connection;
    const mounts = [...held];
    held.clear();
    if (!record) return false;
    let failure = null;
    try {
      if (!lost) {
        for (const stationSlug of mounts) {
          await record.client.query(
            'SELECT pg_advisory_unlock(hashtextextended($1, 0)) AS released',
            [LOCK_NAMESPACE + stationSlug]
          );
        }
      }
    } catch (error) {
      failure = error;
    } finally {
      detach(record);
      connection = null;
      try { record.client.release?.(failure || undefined); } catch {}
    }
    if (failure) throw failure;
    return true;
  }

  return {
    acquire,
    release,
    verify,
    close,
    has: stationSlug => held.has(stationSlug),
    get heldMounts() { return [...held]; },
    get connected() { return Boolean(connection) && !lost; },
    get lost() { return lost; }
  };
}
