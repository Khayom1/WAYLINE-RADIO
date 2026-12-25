import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { createRightsClock, cutoffReached, earliestCutoff, normalizeRightsSnapshot, priorStillAuthorized, createDeadlineGuard } from './rights-fence.js';
import { ffconcatFile, icecastOutputArgs, resolveManagedAudioFile, safeMount, stopChild } from './broadcast-policy.js';
import { playlistSignature, shuffleTracks } from './playlist-policy.js';
import { waitForIdle } from './shutdown-policy.js';
import { createWorkerHeartbeat } from './worker-heartbeat.js';
import { createBroadcastLockManager } from './broadcast-lock.js';
import { broadcastRestartDelayMs, nextBroadcastRestartAttempt } from './restart-policy.js';
import { createFfmpegProgressMonitor, DEFAULT_FFMPEG_PROGRESS_TIMEOUT_MS } from './ffmpeg-progress.js';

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
const PROGRESS_TIMEOUT_RAW = Number(process.env.BROADCAST_PROGRESS_TIMEOUT_MS || DEFAULT_FFMPEG_PROGRESS_TIMEOUT_MS);
const PROGRESS_TIMEOUT_MS = Number.isFinite(PROGRESS_TIMEOUT_RAW)
  ? Math.max(15000, Math.min(300000, Math.floor(PROGRESS_TIMEOUT_RAW)))
  : DEFAULT_FFMPEG_PROGRESS_TIMEOUT_MS;
const PROGRESS_STATS_PERIOD_SECONDS = 5;
const jobs = new Map();
const rightsNow = createRightsClock();
let catalogEpoch=0;
const expiredAtRead=new Map();
let busy = false;
let stopping = false;
let timer;
let lockLossPromise = null;
let lockLossDraining = false;
function drainLostMounts() {
  if (lockLossPromise) return lockLossPromise;
  lockLossDraining = true;
  const task = Promise.resolve().then(async () => {
    const results = await Promise.allSettled([...jobs.keys()].map(slug => stopJob(slug, { releaseLock: false })));
    if (results.every(r => r.status === 'fulfilled' && r.value === true) && jobs.size === 0) {
      lockLossDraining = false;
    } else {
      // Loss means that the previous advisory session is already gone.
      // No new mount may start while any previous child is unconfirmed.
      console.error('Unable to confirm all mounts stopped after lock-session loss; will retry before reconciliation.');
    }
  }).finally(() => { if (lockLossPromise === task) lockLossPromise = null; });
  lockLossPromise = task;
  return task;
}
const lockManager = createBroadcastLockManager(pool, {
  onConnectionLost(error) {
    console.error('Broadcaster advisory-lock session lost; stopping owned mounts:', error.message);
    drainLostMounts();
  }
});

function requestStalledChildStop(slug, job, recordExit) {
  if (job.progressStopPromise) return job.progressStopPromise;
  const child = job.child;
  if (!child) return Promise.resolve(true);
  const stoppingPromise = terminateJobChild(job).then(stopped => {
    if (stopped) recordExit();
    else console.error('FFmpeg progress watchdog could not confirm termination for /' + slug + '; retaining broadcaster lock.');
    return stopped;
  }).catch(error => {
    console.error('FFmpeg progress watchdog failed to stop /' + slug + ':', error.message);
    return false;
  }).finally(() => {
    if (job.progressStopPromise === stoppingPromise) job.progressStopPromise = null;
  });
  job.progressStopPromise = stoppingPromise;
  return stoppingPromise;
}

async function stopJob(slug, { releaseLock = true } = {}) {
  const job = jobs.get(slug);
  if (!job) {
    if (releaseLock) await lockManager.release(slug).catch(error => console.error('Unable to release broadcaster lock for', slug, error.message));
    return true;
  }
  // Release requests are cumulative for this stopped job, but cleanup is once.
  job.releaseOnStop = Boolean(job.releaseOnStop || releaseLock);
  if (!job.stopPromise) {
    job.deliberateStop = true;
    const task = (async () => {
      const stopped = await terminateJobChild(job);
      if (!stopped) throw new Error('FFmpeg child for /' + slug + ' did not stop; retaining broadcaster lock.');
      job.progressMonitor?.stop();job.rightsGuard?.observe();job.rightsGuard?.close();
      await rm(job.playlist, { force: true }).catch(() => {});
      if (job.releaseOnStop && jobs.get(slug) === job)
        await lockManager.release(slug).catch(error => console.error('Unable to release broadcaster lock for', slug, error.message));
      if (jobs.get(slug) === job) jobs.delete(slug);
      return true;
    })();
    job.stopPromise = task;
    task.catch(() => {
      if (job.stopPromise === task) {
        job.stopPromise = null;
        job.deliberateStop = false;
        job.releaseOnStop = false;
      }
    });
  }
  return job.stopPromise;
}

// A watchdog, stdout error and deliberate stop all join the same child attempt.
// Register the shared promise before calling the potentially synchronous signal adapter.
function terminateJobChild(job) {
  if (job.terminationPromise) return job.terminationPromise;
  const child = job.child;
  if (!child || child.exitCode !== null || child.signalCode !== null) return Promise.resolve(true);
  const task = Promise.resolve().then(() => stopChild(child)).then(Boolean, () => false).finally(() => {
    if (job.terminationPromise === task) job.terminationPromise = null;
  });
  job.terminationPromise = task;
  return task;
}

function startJob(slug, tracks, playlist, signature, restartAttempt = 0) {
  const args = [
    '-nostdin', '-hide_banner', '-loglevel', 'warning',
    '-stats_period', String(PROGRESS_STATS_PERIOD_SECONDS), '-progress', 'pipe:1', '-nostats',
    '-re', '-stream_loop', '-1', '-f', 'concat', '-safe', '0', '-i', playlist,
    '-map', '0:a:0', '-vn', '-c:a', 'libmp3lame', '-b:a', BITRATE, '-ar', '44100',
    ...icecastOutputArgs({ host: ICECAST_HOST, port: ICECAST_PORT, mount: slug, password: SOURCE_PASSWORD })
  ];
  const childEnv = { ...process.env };
  delete childEnv.ICECAST_SOURCE_PASSWORD;
  const child = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'ignore'], env: childEnv });
  const job = { child, playlist, signature, restartAttempt, startedAt: Date.now(), lastExitAt: 0, nextRestartAt: 0, exitRecorded: false, progressMonitor: null, progressStopPromise: null, progressStalled: false, lastProgress: null, recordExit: null };
  jobs.set(slug, job);
  job.installedRights=tracks.map(({id,company,audio_file_path,cutoff})=>({id,company,audio_file_path,cutoff}));
  job.rightsGuard=createDeadlineGuard({
    cutoff:earliestCutoff(tracks),now:rightsNow,isCurrent:()=>jobs.get(slug)===job,
    onExpire(){
      expiredAtRead.set(slug,Math.max(expiredAtRead.get(slug)??0,catalogEpoch));
      publishReadiness('unknown');
    },
    stop:()=>stopJob(slug)
  });
  job.rightsGuard.observe();
  let spawned = false;
  let childError = false;
  const recordExit = () => {
    if (jobs.get(slug) !== job || job.exitRecorded || job.deliberateStop) return false;
    job.exitRecorded = true;
    job.progressMonitor?.stop();
    const exitedAt = Date.now();
    job.restartAttempt = nextBroadcastRestartAttempt(job.restartAttempt, exitedAt - job.startedAt);
    job.lastExitAt = exitedAt;
    job.nextRestartAt = exitedAt + broadcastRestartDelayMs(job.restartAttempt);
    job.child = null;
    return true;
  };
  job.recordExit = recordExit;
  job.progressMonitor = createFfmpegProgressMonitor({
    timeoutMs: PROGRESS_TIMEOUT_MS,
    onProgress(progress) {
      if (jobs.get(slug) === job) job.lastProgress = progress;
    },
    onStall({ elapsedMs, lastProgress }) {
      if (jobs.get(slug) !== job || job.exitRecorded) return;
      job.progressStalled = true;
      console.error('FFmpeg progress stalled for /' + slug, {
        timeout_ms: PROGRESS_TIMEOUT_MS,
        elapsed_ms: elapsedMs,
        out_time_ms: lastProgress?.out_time_ms ?? null
      });
      return requestStalledChildStop(slug, job, recordExit);
    },
    onError(error) {
      console.error('FFmpeg progress monitor failed for /' + slug + ':', error.message);
    }
  });
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', chunk => job.progressMonitor?.write(chunk));
  child.stdout.on('error', error => {
    console.error('FFmpeg progress pipe failed for /' + slug + ':', error.message);
    if (jobs.get(slug) !== job || job.exitRecorded) return;
    job.progressStalled = true;
    requestStalledChildStop(slug, job, recordExit);
  });
  job.progressMonitor.start();
  const reportExit = (code, signal) => {
    if (!recordExit()) return;
    const stage = job.progressStalled ? 'stalled' : !spawned && childError ? 'startup' : 'exited';
    console.warn('Broadcast process stopped for', slug, {
      stage,
      code: Number.isInteger(code) ? code : null,
      signaled: Boolean(signal),
      restart_attempt: job.restartAttempt,
      restart_in_ms: Math.max(0, job.nextRestartAt - Date.now())
    });
  };
  child.once('spawn', () => { spawned = true; });
  // An error by itself does not prove the child is gone; wait for exit/close.
  child.on('error', () => { childError = true; });
  child.once('exit', reportExit);
  child.once('close', reportExit);
  console.log('Starting live mount', '/' + slug, 'with', tracks.length, 'rights-cleared tracks');
}

const BROADCAST_READINESS = {
  unknown: 'poll unavailable; local stream readiness is unknown',
  noEligible: 'no tracks passed broadcaster eligibility checks',
  noMedia: 'eligible metadata found, but no managed audio could be resolved',
  waiting: 'usable audio found, but no owned broadcast child is active',
  partial: 'some stations with usable audio have no active owned broadcast child',
  localChild: 'owned broadcast children active; public mount not verified here'
};
let lastReadiness = null;

function publishReadiness(next) {
  if (lastReadiness === next) return;
  lastReadiness = next;
  console.info('Broadcaster readiness:', BROADCAST_READINESS[next]);
}

async function tick() {
  if (busy || stopping || lockLossPromise) return;
  if (lockLossDraining) {
    publishReadiness('unknown');
    await drainLostMounts();
    return; // Reconcile only on the next ordinary poll after all children stopped.
  }
  busy = true;
  try {
    // A session advisory lock is only valid while its PostgreSQL session lives.
    // Verify the session before trusting any previously started FFmpeg source.
    if (!(await lockManager.verify())) {
      publishReadiness('unknown');
      if (lockLossPromise) await lockLossPromise;
      return;
    }
    await mkdir(PLAYLIST_DIR, { recursive: true });
    // Bind the request epoch before query dispatch, so an expiry observed
    // while its response is delayed cannot admit that earlier snapshot.
    const readEpoch=++catalogEpoch;
    const result = await pool.query(
      "SELECT s.slug AS station_slug, t.id, t.company_id, t.is_active, t.license_verified, t.commercial_allowed, t.streaming_allowed, t.license_type, t.license_proof_url, t.rights_holder, t.audio_file_path, CASE WHEN t.license_expires_at IS NULL THEN NULL WHEN t.license_expires_at BETWEEN DATE '0001-01-01' AND DATE '9999-12-31' THEN to_char(t.license_expires_at,'YYYY-MM-DD') ELSE 'invalid' END AS license_expires_at FROM stations s JOIN companies c ON c.id=s.company_id JOIN tracks t ON t.company_id=s.company_id WHERE s.is_active=true AND c.is_active=true AND t.is_active=true AND t.audio_file_path IS NOT NULL ORDER BY s.slug,t.created_at,t.id"
    );
    const observed=normalizeRightsSnapshot(result.rows,rightsNow());
    for(const [slug,fence] of expiredAtRead)if(fence<readEpoch&&!jobs.has(slug))expiredAtRead.delete(slug);
    // Stop known missing/revoked/changed installed rights before any file IO.
    // Keep the same child/lock on uncertain stop, and do not extend deadlines.
    const invalidations=[];
    for(const [slug,job] of jobs){
      // Preserve a stronger expiry fence even when a same-read revocation
      // stop is about to begin or finish.
      job.rightsGuard.observe();
      const rows=observed.get(slug);
      if(!priorStillAuthorized(job.installedRights,rows)){
        job.rightsInvalid=true;
        // A confirmed adverse snapshot permanently retires this installed
        // authority, even if the old cutoff was perpetual. Retry local stop
        // independently of subsequent query success, and require another read.
        expiredAtRead.set(slug,Math.max(expiredAtRead.get(slug)??0,readEpoch));
        job.rightsGuard.invalidate();
        invalidations.push(stopJob(slug));
      }else{
        const keys=new Set(job.installedRights.map(x=>x.id));
        job.rightsGuard.tighten(earliestCutoff(rows.filter(x=>keys.has(x.id))));
      }
    }
    await Promise.allSettled(invalidations);
    const grouped = new Map();
    const hasEligibleMetadata=observed.size>0;
    for (const [slug, rows] of observed) {
      for(const track of rows){
        const audio=await resolveManagedAudioFile(track.audio_file_path, MEDIA_DIR);
        if(!audio)continue;
        if(!grouped.has(slug))grouped.set(slug,[]);
        grouped.get(slug).push({...track,file:audio.file});
      }
    }

    for (const [slug, tracks] of grouped) {
      if (lockLossDraining || lockLossPromise || stopping) {
        if (lockLossPromise) await lockLossPromise;
        return;
      }
      if((expiredAtRead.get(slug)??0)>=readEpoch||cutoffReached(earliestCutoff(tracks),rightsNow()))continue;
      const signature = playlistSignature(tracks);
      const list = shuffleTracks(tracks).map(item => item.file);
      const current = jobs.get(slug);
      const ownsLock = lockManager.has(slug);
      if (jobs.get(slug)===current && current?.progressStalled && current.child && current.child.exitCode === null && current.child.signalCode === null) {
        await requestStalledChildStop(slug, current, current.recordExit);
        if (current.child && current.child.exitCode === null && current.child.signalCode === null) continue;
      }
      if(current?.rightsInvalid||current?.rightsGuard?.expired){
        try{await stopJob(slug,{releaseLock:false});}catch{continue;}
        if((expiredAtRead.get(slug)??0)>=readEpoch)continue;
      }
      const alive = jobs.get(slug)===current&&current?.child && current.child.exitCode === null && current.child.signalCode === null;
      if (current?.signature === signature && alive && ownsLock) continue;
      if (jobs.get(slug)===current && current?.signature === signature && !alive && ownsLock && current.nextRestartAt && Date.now() < current.nextRestartAt) continue;
      const restartAttempt = current?.signature === signature ? current.restartAttempt : 0;
      // Keep ownership while replacing a playlist or restarting its FFmpeg child.
      if (jobs.get(slug)===current&&current) await stopJob(slug, { releaseLock: false });
      if (lockLossDraining || lockLossPromise || stopping) {
        if (lockLossPromise) await lockLossPromise;
        return;
      }
      if (!lockManager.has(slug)) {
        const acquired = await lockManager.acquire(slug);
        if (!acquired) {
          console.info('Another broadcaster replica owns live mount /' + slug + '; skipping');
          continue;
        }
      }
      if (lockManager.lost || !lockManager.has(slug)) continue;
      // Each launch owns its playlist path. A delayed publication from a lost
      // session must never overwrite a replacement replica's playlist.
      const playlist = resolve(PLAYLIST_DIR, slug + '.' + randomUUID() + '.ffconcat');
      const temporary = playlist + '.tmp';
      const ownsStart = () => {
        const owned = !stopping && !lockLossDraining && !lockLossPromise && !lockManager.lost && lockManager.has(slug)&&
          (expiredAtRead.get(slug)??0)<readEpoch&&!cutoffReached(earliestCutoff(tracks),rightsNow());
        if (!owned && !stopping) publishReadiness('unknown');
        return owned;
      };
      let renamed = false;
      try {
        if (!ownsStart()) return;
        await writeFile(temporary, ffconcatFile(list), { mode: 0o640 });
        if (!ownsStart()) return;
        await rename(temporary, playlist);
        renamed = true;
        if (!ownsStart()) return;
        startJob(slug, tracks, playlist, signature, restartAttempt);
        if((expiredAtRead.get(slug)??0)<readEpoch)expiredAtRead.delete(slug);
      } finally {
        // A synchronous spawn failure may leave no job; never remove a file
        // associated with a child that was actually registered.
        if (jobs.get(slug)?.playlist !== playlist) {
          await rm(renamed ? playlist : temporary, { force: true }).catch(() => {});
        }
      }
    }

    for (const slug of [...jobs.keys()]) {
      if (!grouped.has(slug)) await stopJob(slug);
    }
    for (const slug of lockManager.heldMounts) {
      if (!grouped.has(slug) && !jobs.has(slug)) {
        await lockManager.release(slug).catch(error => console.error('Unable to release inactive broadcaster lock for', slug, error.message));
      }
    }
    if (!stopping && !lockLossDraining && !lockLossPromise && !lockManager.lost) {
      let active = 0;
      for (const slug of grouped.keys()) {
        const job = jobs.get(slug);
        if (job && !job.rightsInvalid && !job.rightsGuard?.expired && !cutoffReached(job.rightsGuard.deadline,rightsNow()) && !job.progressStalled && job.child?.exitCode === null &&
            job.child.signalCode === null && lockManager.has(slug)) active++;
      }
      publishReadiness(!hasEligibleMetadata ? 'noEligible'
        : !grouped.size ? 'noMedia'
        : !active ? 'waiting'
        : active < grouped.size ? 'partial' : 'localChild');
    }
  } catch (error) {
    publishReadiness('unknown');
    console.error('Broadcaster cycle failed:', error);
  } finally {
    if (lockLossPromise) await lockLossPromise;
    busy = false;
  }
}

let shutdownPromise;
let shutdownHandling=false;
let shutdownChildrenConfirmed=false;
let shutdownRetryDelay=1000;
let shutdownHeartbeatPromise=null;
function stopShutdownHeartbeat() {
  if (!shutdownHeartbeatPromise) shutdownHeartbeatPromise=Promise.resolve().then(() => heartbeat.stop());
  return shutdownHeartbeatPromise;
}
function shutdown() {
  if (shutdownPromise) return shutdownPromise;
  stopping = true;
  clearInterval(timer);
  shutdownPromise = (async () => {
    // Let an in-progress poll finish before stopping its child processes and
    // closing the pool. Otherwise a poll can spawn a new FFmpeg process after
    // shutdown has already enumerated the active jobs.
    await waitForIdle(() => busy);
    if (lockLossPromise) await lockLossPromise;
    const stops = await Promise.allSettled([...jobs.keys()].map(slug => stopJob(slug)));
    if (stops.some(stop => stop.status !== 'fulfilled' || stop.value !== true) || jobs.size !== 0) {
      // A failure must never intentionally kill the lock-owning parent. Keep
      // shutdown mode (no polling/spawning) and remove its readiness heartbeat.
      await stopShutdownHeartbeat();
      throw new Error('One or more broadcast children could not be confirmed stopped.');
    }
    shutdownChildrenConfirmed=true;
    await lockManager.close().catch(error => console.error('Broadcaster lock shutdown failed:', error.message));
    await stopShutdownHeartbeat();
    await pool.end();
  })();
  return shutdownPromise;
}

function attemptShutdown() {
  shutdown().then(() => process.exit(0)).catch(error => {
    console.error('Broadcaster shutdown failed:', error);
    if (shutdownChildrenConfirmed) {
      // No publisher remains; it is now safe to report teardown failure.
      process.exit(1);
      return;
    }
    // Do not abandon a possibly live child or release an advisory lock by
    // exiting ourselves. Reconcile only existing children, with bounded
    // non-overlapping retries, until positive confirmation or supervisor stop.
    shutdownPromise=undefined;
    const delay=shutdownRetryDelay;
    shutdownRetryDelay=Math.min(5000,shutdownRetryDelay*2);
    setTimeout(attemptShutdown,delay);
  });
}
function handleShutdown() {
  if (shutdownHandling) return;
  shutdownHandling = true;
  attemptShutdown();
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
