import { realpath, stat } from 'node:fs/promises';
import { relative, resolve, sep } from 'node:path';

export function managedAudioPath(value, root) {
  if (typeof value !== 'string' || !/^uploads\/[a-f0-9-]{36}\.mp3$/i.test(value)) return null;
  const base = resolve(root);
  const target = resolve(base, value);
  if (!target.startsWith(base + sep) || !relative(base, target).startsWith('uploads' + sep)) return null;
  return target;
}

export async function resolveManagedAudioFile(value, root) {
  const candidate = managedAudioPath(value, root);
  if (!candidate) return null;
  try {
    const [base, file] = await Promise.all([realpath(root), realpath(candidate)]);
    const prefix = base.endsWith(sep) ? base : base + sep;
    if (!file.startsWith(prefix)) return null;
    const info = await stat(file);
    if (!info.isFile() || info.size < 1024) return null;
    return { file, info };
  } catch {
    return null;
  }
}

export function ffconcatFile(paths) {
  return paths.map(path => "file '" + path.replace(/\\/g, '\\\\').replace(/'/g, "'\\''") + "'").join('\n') + '\n';
}

export function safeMount(value) {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/i.test(value);
}

export function icecastOutputTarget(host, port, mount) {
  const hostname = String(host || '').trim();
  const numericPort = Number(port);
  if (!hostname || /[\s/?#@]/.test(hostname) || !Number.isInteger(numericPort) || numericPort < 1 || numericPort > 65535 || !safeMount(mount)) {
    throw new TypeError('A valid Icecast host, port and mount are required.');
  }
  const authorityHost = hostname.includes(':') && !hostname.startsWith('[') ? '[' + hostname + ']' : hostname;
  return 'icecast://source@' + authorityHost + ':' + numericPort + '/' + encodeURIComponent(mount);
}

export function icecastOutputArgs({ host, port, mount, password }) {
  if (typeof password !== 'string' || !password) throw new TypeError('An Icecast source password is required.');
  return ['-content_type', 'audio/mpeg', '-password', password, '-f', 'mp3', icecastOutputTarget(host, port, mount)];
}

export function redactSecret(value, secret) {
  const message = String(value ?? '');
  const credential = String(secret ?? '');
  return credential ? message.split(credential).join('[redacted]') : message;
}

export function stopChild(child, { graceMs = 3000, forceWaitMs = 1500 } = {}) {
  const hasExited = () => !child || child.exitCode !== null || child.signalCode !== null;
  if (hasExited()) return Promise.resolve(true);
  return new Promise(resolve => {
    let settled = false;
    let forceTimer;
    let fallbackTimer;
    const finish = stopped => {
      if (settled) return;
      settled = true;
      clearTimeout(forceTimer);
      clearTimeout(fallbackTimer);
      child.off?.('exit', onExit);
      child.off?.('close', onClose);
      child.off?.('error', onError);
      resolve(Boolean(stopped));
    };
    const onExit = () => finish(true);
    const onClose = () => finish(true);
    const onError = () => {
      // Keep escalation timers active; an error does not prove the process exited.
    };
    child.once('exit', onExit);
    child.once('close', onClose);
    child.once('error', onError);
    if (hasExited()) {
      finish(true);
      return;
    }
    forceTimer = setTimeout(() => {
      if (hasExited()) {
        finish(true);
        return;
      }
      try { child.kill('SIGKILL'); } catch {}
      fallbackTimer = setTimeout(() => finish(hasExited()), forceWaitMs);
    }, graceMs);
    try { child.kill('SIGTERM'); } catch {}
  });
}
