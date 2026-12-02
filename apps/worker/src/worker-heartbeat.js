import { randomUUID } from 'node:crypto';

const WORKERS = new Set(['collector', 'broadcaster']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function createWorkerHeartbeat(pool, {
  workerName,
  instanceId = randomUUID(),
  intervalMs = 30_000
} = {}) {
  if (!WORKERS.has(workerName)) throw new TypeError('Unsupported worker heartbeat name.');
  if (!UUID.test(String(instanceId))) throw new TypeError('Worker heartbeat instance ID must be a UUID.');
  if (!Number.isSafeInteger(intervalMs) || intervalMs < 5_000 || intervalMs > 120_000) {
    throw new RangeError('Worker heartbeat interval must be between 5 and 120 seconds.');
  }
  if (!pool || typeof pool.query !== 'function') throw new TypeError('A PostgreSQL query pool is required.');

  let timer = null;
  let stopped = false;
  let pending = null;
  let starting = null;
  let stopping = null;

  async function heartbeat() {
    if (stopped) return false;
    if (pending) return pending;
    pending = (async () => {
      try {
        await pool.query(
          'INSERT INTO worker_heartbeats(worker_name,instance_id,last_seen_at) VALUES($1,$2::uuid,clock_timestamp()) ON CONFLICT(worker_name) DO UPDATE SET instance_id=EXCLUDED.instance_id,last_seen_at=EXCLUDED.last_seen_at',
          [workerName, instanceId]
        );
        return true;
      } catch (error) {
        console.error('Unable to publish worker heartbeat:', workerName, error.message);
        return false;
      }
    })();
    try {
      return await pending;
    } finally {
      pending = null;
    }
  }

  function start() {
    if (stopped) return Promise.reject(new Error('A stopped worker heartbeat cannot be restarted.'));
    if (timer) return Promise.resolve(true);
    if (starting) return starting;
    starting = (async () => {
      const healthy = await heartbeat();
      if (!stopped && !timer) {
        timer = setInterval(() => { void heartbeat(); }, intervalMs);
        timer.unref?.();
      }
      return healthy;
    })().finally(() => {
      starting = null;
    });
    return starting;
  }

  function stop() {
    if (stopping) return stopping;
    if (stopped) return Promise.resolve(false);
    stopped = true;
    if (timer) clearInterval(timer);
    timer = null;
    stopping = (async () => {
      if (pending) await pending;
      try {
        const result = await pool.query(
          'DELETE FROM worker_heartbeats WHERE worker_name=$1 AND instance_id=$2::uuid',
          [workerName, instanceId]
        );
        return result.rowCount === 1;
      } catch (error) {
        console.error('Unable to remove worker heartbeat:', workerName, error.message);
        return false;
      }
    })();
    return stopping;
  }

  return { workerName, instanceId, heartbeat, start, stop };
}
