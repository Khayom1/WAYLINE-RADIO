import { spawn } from 'node:child_process';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { canBroadcastTrack } from '../../api/src/policy.js';
import { ffconcatFile, icecastOutputArgs, resolveManagedAudioFile, redactSecret, safeMount, stopChild } from './broadcast-policy.js';
import { playlistSignature, shuffleTracks } from './playlist-policy.js';
import { waitForIdle } from './shutdown-policy.js';
import { createWorkerHeartbeat } from './worker-heartbeat.js';
import { broadcastRestartDelayMs, nextBroadcastRestartAttempt } from './restart-policy.js';

const pool = new Pool({ connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000, statement_timeout: 30000, connectionString: process.env.DATABASE_URL, ssl: process.env.PGSSLMODE === 'require' ? { rejectUnauthorized: true } : undefined, max: 4 });
pool.on('error', error => console.error('Unexpected idle PostgreSQL client error:', error));
const heartbeat = createWorkerHeartbeat(pool, { workerName: 'broadcaster' });
const MEDIA_DIR = resolve(process.env.MEDIA_DIR || '/var/wayline-media');
const PLAYLIST_DIR = resolve(process.env.BROADCAST_PLAYLIST_DIR || '/var/wayline-broadcast');
const ICECAST_HOST = process.env.ICECAST_HOST || 'icecast';
const ICECAST_PORT_RAW = Number(process.env.ICECAST_PORT || 8000);
const ICECAST_PORT = Number.isFinite(ICECAST_PORT_RAW) ? Math.max(1, Math.min(65535, Math.floor(ICECAST_PORT_RAW))) : 8000;
const SOURCE_PASSWORD = process.env.ICECAST_SOURCE_PASSWORD || '';
const BITRATE = /^[0-9]{2,3}k$/.test(process.env.BROADCAST_BITRATE || '') ? process.env.BROADCAST_BITRATE : '128k';
const POLL_RAW = Number(process.env.BROADCAST_POLL_MS || 15000);
const POLL_MS = Number.isFinite(POLL_RAW) ? Math.max(5000, Math.min(120000, POLL_RAW)) : 15000;
const jobs = new Map();
let busy = false;
let stopping = false;
let timer;

async function stopJob(slug) {
  const job = jobs.get(slug);
  if (!job) return;
  jobs.delete(slug);
  if (job.child && job.child.exitCode === null) await stopChild(job.child);
  await rm(job.playlist, { force: true }).catch(() => {});
}

function startJob(slug, tracks, playlist, signature, restartAttempt = 0) {
  const args = [
    '-nostdin', '-hide_banner', '-loglevel', 'warning',
    '-re', '-stream_loop', '-1', '-f', 'concat', '-safe', '0', '-i', playlist,
    '-map', '0:a:0', '-vn', '-c:a', 'libmp3lame', '-b:a', BITRATE, '-ar', '44100',
    ...icecastOutputArgs({ host: ICECAST_HOST, port: ICECAST_PORT, mount: slug, password: SOURCE_PASSWORD })
  ];
  const childEnv = { ...process.env };
  delete childEnv.ICECAST_SOURCE_PASSWORD;
  const child = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'], env: childEnv });
  const job = { child, playlist, signature, restartAttempt, startedAt: Date.now(), lastExitAt: 0, nextRestartAt: 0, exitRecorded: false };
  jobs.set(slug, job);
  let errorText = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', chunk => { errorText = (errorText + chunk).slice(-1500); });
  const recordExit = () => {
    if (jobs.get(slug) !== job || job.exitRecorded) return;
    job.exitRecorded = true;
    const exitedAt = Date.now();
    job.restartAttempt = nextBroadcastRestartAttempt(job.restartAttempt, exitedAt - job.startedAt);
    job.lastExitAt = exitedAt;
    job.nextRestartAt = exitedAt + broadcastRestartDelayMs(job.restartAttempt);
    job.child = null;
  };
  child.once('error', error => {
    console.error('Broadcaster process error for', slug, error.message);
    recordExit();
  });
  child.once('exit', (code, signal) => {
    recordExit();
    console.warn('Broadcast process stopped for', slug, {
      code,
      signal,
      restart_attempt: job.restartAttempt,
      restart_in_ms: Math.max(0, job.nextRestartAt - Date.now()),
      detail: redactSecret(errorText.trim().slice(-600), SOURCE_PASSWORD)
    });
  });
  console.log('Starting live mount', '/' + slug, 'with', tracks.length, 'rights-cleared tracks');
}

async function tick() {
  if (busy || stopping) return;
  busy = true;
  try {
    await mkdir(PLAYLIST_DIR, { recursive: true });
    const result = await pool.query(
      'SELECT s.slug AS station_slug, t.* FROM stations s JOIN companies c ON c.id=s.company_id JOIN tracks t ON t.company_id=s.company_id WHERE s.is_active=true AND c.is_active=true AND t.is_active=true AND t.audio_file_path IS NOT NULL ORDER BY s.slug, t.created_at, t.id'
    );
    const grouped = new Map();
    for (const track of result.rows) {
      const slug = String(track.station_slug || '');
      if (!safeMount(slug) || !canBroadcastTrack(track).allowed) continue;
      const audio = await resolveManagedAudioFile(track.audio_file_path, MEDIA_DIR);
      if (!audio) { console.error('Rejected unsafe or unavailable managed audio file for track', track.id); continue; }
      if (!grouped.has(slug)) grouped.set(slug, []);
      grouped.get(slug).push({ id: track.id, file: audio.file });
    }

    for (const [slug, tracks] of grouped) {
      const signature = playlistSignature(tracks);
      const list = shuffleTracks(tracks).map(item => item.file);
      const playlist = resolve(PLAYLIST_DIR, slug + '.ffconcat');
      const current = jobs.get(slug);
      const alive = current?.child && current.child.exitCode === null && !current.child.killed;
      if (current?.signature === signature && alive) continue;
      if (current?.signature === signature && !alive && current.nextRestartAt && Date.now() < current.nextRestartAt) continue;
      const restartAttempt = current?.signature === signature ? current.restartAttempt : 0;
      if (current) await stopJob(slug);
      const temporary = playlist + '.tmp';
      await writeFile(temporary, ffconcatFile(list), { mode: 0o640 });
      await rename(temporary, playlist);
      startJob(slug, tracks, playlist, signature, restartAttempt);
    }

    for (const slug of [...jobs.keys()]) {
      if (!grouped.has(slug)) await stopJob(slug);
    }
  } catch (error) {
    console.error('Broadcaster cycle failed:', error);
  } finally {
    busy = false;
  }
}

let shutdownPromise;
async function shutdown() {
  if (shutdownPromise) return shutdownPromise;
  stopping = true;
  clearInterval(timer);
  shutdownPromise = (async () => {
    // Let an in-progress poll finish before stopping its child processes and
    // closing the pool. Otherwise a poll can spawn a new FFmpeg process after
    // shutdown has already enumerated the active jobs.
    await waitForIdle(() => busy);
    await Promise.all([...jobs.keys()].map(stopJob));
    await heartbeat.stop();
    await pool.end();
  })();
  return shutdownPromise;
}

function handleShutdown() {
  shutdown().then(() => process.exit(0)).catch(error => {
    console.error('Broadcaster shutdown failed:', error);
    process.exit(1);
  });
}

if (!SOURCE_PASSWORD) {
  console.error('ICECAST_SOURCE_PASSWORD is required for the broadcaster.');
  process.exit(1);
}
// Register shutdown handlers before the first asynchronous poll. Docker may
// send SIGTERM while the initial database/FFmpeg reconciliation is still running.
process.on('SIGTERM', handleShutdown);
process.on('SIGINT', handleShutdown);
await heartbeat.start();
await tick();
if (!stopping) {
  timer = setInterval(tick, POLL_MS);
  console.log('WAYLINE broadcaster active; poll interval', POLL_MS, 'ms');
}
