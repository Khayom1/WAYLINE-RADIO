import { relative, resolve, sep } from 'node:path';

export function managedAudioPath(value, root) {
  if (typeof value !== 'string' || !/^uploads\/[a-f0-9-]{36}\.mp3$/i.test(value)) return null;
  const base = resolve(root);
  const target = resolve(base, value);
  if (!target.startsWith(base + sep) || !relative(base, target).startsWith('uploads' + sep)) return null;
  return target;
}

export function ffconcatFile(paths) {
  return paths.map(path => "file '" + path.replace(/\\/g, '\\\\').replace(/'/g, "'\\''") + "'").join('\n') + '\n';
}

export function safeMount(value) {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/i.test(value);
}

export function stopChild(child, { graceMs = 3000, forceWaitMs = 1500 } = {}) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  return new Promise(resolve => {
    let settled = false;
    let forceTimer;
    let fallbackTimer;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(forceTimer);
      clearTimeout(fallbackTimer);
      child.off?.('exit', finish);
      child.off?.('close', finish);
      child.off?.('error', finish);
      resolve();
    };
    child.once('exit', finish);
    child.once('close', finish);
    child.once('error', finish);
    forceTimer = setTimeout(() => {
      try { child.kill('SIGKILL'); } catch {}
      fallbackTimer = setTimeout(finish, forceWaitMs);
    }, graceMs);
    try { child.kill('SIGTERM'); } catch { finish(); }
  });
}
