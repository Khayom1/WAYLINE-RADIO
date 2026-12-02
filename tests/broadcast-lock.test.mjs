import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createBroadcastLockManager } from '../apps/worker/src/broadcast-lock.js';

function fakeClient({ acquired = true, unlock = true, failQuery = null } = {}) {
  const client = new EventEmitter();
  client.queries = [];
  client.releases = [];
  client.query = async (sql, parameters = []) => {
    client.queries.push({ sql, parameters });
    if (failQuery && failQuery(sql, parameters)) throw new Error('connection lost');
    if (sql.includes('pg_try_advisory_lock')) return { rows: [{ acquired }] };
    if (sql.includes('pg_advisory_unlock')) return { rows: [{ released: unlock }] };
    return { rows: [{ '?column?': 1 }] };
  };
  client.release = error => client.releases.push(error || null);
  return client;
}

function fakePool(...clients) {
  let index = 0;
  return {
    calls: 0,
    async connect() {
      this.calls += 1;
      const client = clients[index++];
      if (!client) throw new Error('no fake client available');
      return client;
    }
  };
}

test('lock manager validates station mounts before opening a database session', async () => {
  const pool = fakePool(fakeClient());
  const manager = createBroadcastLockManager(pool);
  await assert.rejects(manager.acquire('../admin'), /valid station mount/);
  assert.equal(pool.calls, 0);
  assert.throws(() => createBroadcastLockManager({}), /pool with connect/);
  await manager.close();
});

test('multiple station locks share one session and are released independently', async () => {
  const client = fakeClient();
  const pool = fakePool(client);
  const manager = createBroadcastLockManager(pool);
  assert.equal(await manager.acquire('cnu-radio'), true);
  assert.equal(await manager.acquire('etl-radio'), true);
  assert.equal(pool.calls, 1);
  assert.deepEqual(manager.heldMounts.sort(), ['cnu-radio', 'etl-radio']);
  assert.ok(client.queries[0].sql.includes('pg_try_advisory_lock(hashtextextended($1, 0))'));
  assert.deepEqual(client.queries[0].parameters, ['wayline-radio:broadcast:cnu-radio']);
  assert.equal(await manager.release('cnu-radio'), true);
  assert.equal(manager.has('cnu-radio'), false);
  assert.equal(manager.has('etl-radio'), true);
  assert.equal(await manager.close(), true);
  assert.equal(client.queries.filter(query => query.sql.includes('pg_advisory_unlock')).length, 2);
  assert.equal(client.releases.length, 1);
  assert.equal(client.releases[0], null);
});

test('a competing broadcaster skips an already-owned station without marking it held', async () => {
  const client = fakeClient({ acquired: false });
  const manager = createBroadcastLockManager(fakePool(client));
  assert.equal(await manager.acquire('cnu-radio'), false);
  assert.equal(manager.has('cnu-radio'), false);
  assert.deepEqual(manager.heldMounts, []);
  await manager.close();
  assert.equal(client.releases.length, 1);
});

test('a lock session error clears all ownership and stops the worker through its callback', async () => {
  const client = fakeClient();
  const pool = fakePool(client, fakeClient());
  const losses = [];
  const manager = createBroadcastLockManager(pool, { onConnectionLost: error => losses.push(error.message) });
  await manager.acquire('cnu-radio');
  await manager.acquire('etl-radio');
  client.emit('error', new Error('socket closed'));
  assert.equal(manager.connected, false);
  assert.equal(manager.lost, true);
  assert.deepEqual(manager.heldMounts, []);
  assert.deepEqual(losses, ['socket closed']);
  assert.equal(client.releases.length, 1);
  assert.match(client.releases[0].message, /socket closed/);
  assert.equal(await manager.acquire('cnu-radio'), true);
  assert.equal(pool.calls, 2);
  await manager.close();
});

test('periodic lock verification detects a dead session before a replacement mount starts', async () => {
  const client = fakeClient({ failQuery: sql => sql === 'SELECT 1' });
  const losses = [];
  const manager = createBroadcastLockManager(fakePool(client), { onConnectionLost: error => losses.push(error.message) });
  await manager.acquire('cnu-radio');
  assert.equal(await manager.verify(), false);
  assert.equal(manager.connected, false);
  assert.equal(manager.has('cnu-radio'), false);
  assert.deepEqual(losses, ['connection lost']);
  await manager.close();
});

test('unlock failures invalidate the whole session and notify the supervisor', async () => {
  const client = fakeClient({ failQuery: sql => sql.includes('pg_advisory_unlock') });
  const losses = [];
  const manager = createBroadcastLockManager(fakePool(client), { onConnectionLost: error => losses.push(error.message) });
  await manager.acquire('cnu-radio');
  await assert.rejects(manager.release('cnu-radio'), /connection lost/);
  assert.equal(manager.connected, false);
  assert.deepEqual(manager.heldMounts, []);
  assert.deepEqual(losses, ['connection lost']);
  await manager.close();
});

test('connection loss during acquisition is propagated and the broken client is discarded', async () => {
  const client = fakeClient({ failQuery: sql => sql.includes('pg_try_advisory_lock') });
  const losses = [];
  const manager = createBroadcastLockManager(fakePool(client), { onConnectionLost: error => losses.push(error.message) });
  await assert.rejects(manager.acquire('cnu-radio'), /connection lost/);
  assert.equal(manager.connected, false);
  assert.deepEqual(losses, ['connection lost']);
  assert.equal(client.releases.length, 1);
  await manager.close();
});

test('closing an unused manager is safe and repeated close is idempotent', async () => {
  const manager = createBroadcastLockManager(fakePool());
  assert.equal(await manager.close(), false);
  assert.equal(await manager.close(), false);
  await assert.rejects(manager.acquire('cnu-radio'), /manager is closed/);
});


test('a PostgreSQL end event clears ownership and allows a fresh session to reacquire it', async () => {
  const first = fakeClient();
  const second = fakeClient();
  const pool = fakePool(first, second);
  const losses = [];
  const manager = createBroadcastLockManager(pool, { onConnectionLost: error => losses.push(error.message) });
  assert.equal(await manager.acquire('cnu-radio'), true);
  first.emit('end');
  assert.equal(manager.has('cnu-radio'), false);
  assert.equal(manager.connected, false);
  assert.equal(losses.length, 1);
  assert.equal(await manager.acquire('cnu-radio'), true);
  assert.equal(pool.calls, 2);
  await manager.close();
});
