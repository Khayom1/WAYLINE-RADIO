import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir, rm, stat } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export const MAX_AUDIO_BYTES = 30 * 1024 * 1024;
export const MAX_NORMALIZED_AUDIO_BYTES = 64 * 1024 * 1024;
export const MAX_AUDIO_DURATION_SECONDS = 3600;

export function normalizationArgs(input, output) {
  return ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y', '-protocol_whitelist', 'file,crypto,data', '-i', input,
    '-map', '0:a:0', '-vn', '-map_metadata', '-1', '-t', String(MAX_AUDIO_DURATION_SECONDS),
    '-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '44100', '-ac', '2', '-f', 'mp3', output];
}

export function probeAudioDuration(input, command = 'ffprobe') {
  return new Promise((resolve, reject) => {
    const child = spawn(command, ['-v', 'error', '-protocol_whitelist', 'file,crypto,data',
      '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', input],
    { stdio: ['ignore', 'pipe', 'ignore'] });
    let stdout = '';
    let settled = false;
    const finish = (error, duration) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(duration);
    };
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      finish(Object.assign(new Error('Audio metadata probe timed out.'), { status: 503 }));
    }, 15_000);
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => { stdout = (stdout + chunk).slice(-128); });
    child.once('error', error => finish(error));
    child.once('close', code => {
      if (code !== 0) return finish(new Error('Audio metadata could not be read.'));
      const duration = Number(stdout.trim());
      if (!Number.isFinite(duration) || duration <= 0) return finish(new Error('Audio duration could not be determined.'));
      finish(null, duration);
    });
  });
}

function normalizeAudio(input, output, command = 'ffmpeg') {
  return new Promise((resolve, reject) => {
    const child = spawn(command, normalizationArgs(input, output), { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGKILL');
      reject(Object.assign(new Error('Audio processing timed out.'), { status: 503 }));
    }, 180_000);
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-2000); });
    child.once('error', error => {
      if (settled) return;
      settled = true; clearTimeout(timer); reject(error);
    });
    child.once('close', code => {
      if (settled) return;
      settled = true; clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error('Audio decoding failed or exceeded the processing limit: ' + stderr.trim().slice(-500)));
    });
  });
}

const AUDIO_TYPES = {
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.mp4': 'audio/mp4',
  '.aac': 'audio/aac', '.wav': 'audio/wav', '.flac': 'audio/flac',
  '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.webm': 'audio/webm'
};
const MIME_EXT = new Map(Object.entries(AUDIO_TYPES).map(([ext, mime]) => [mime, ext]));
MIME_EXT.set('audio/x-wav', '.wav');
MIME_EXT.set('audio/wave', '.wav');
MIME_EXT.set('audio/x-flac', '.flac');
MIME_EXT.set('audio/mp3', '.mp3');
MIME_EXT.set('audio/x-m4a', '.m4a');

export function audioExtension(contentType, filename = '') {
  const mime = String(contentType || '').split(';')[0].trim().toLowerCase();
  return MIME_EXT.get(mime) || (mime === 'application/octet-stream' && AUDIO_TYPES[extname(String(filename)).toLowerCase()]
    ? extname(String(filename)).toLowerCase() : null);
}

export function hasAudioSignature(header, ext) {
  if (!Buffer.isBuffer(header) || header.length < 4) return false;
  if (ext === '.mp3') return header.subarray(0, 3).toString() === 'ID3' || (header[0] === 0xff && (header[1] & 0xe0) === 0xe0);
  if (ext === '.wav') return header.subarray(0, 4).toString() === 'RIFF' && header.subarray(8, 12).toString() === 'WAVE';
  if (ext === '.flac') return header.subarray(0, 4).toString() === 'fLaC';
  if (ext === '.ogg' || ext === '.opus') return header.subarray(0, 4).toString() === 'OggS';
  if (ext === '.m4a' || ext === '.mp4') return header.subarray(4, 8).toString() === 'ftyp';
  if (ext === '.aac') return header[0] === 0xff && (header[1] & 0xf6) === 0xf0;
  if (ext === '.webm') return header.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  return false;
}

export const MAX_CONCURRENT_AUDIO_UPLOADS = 2;
let activeUploads = 0;

export async function storeAudio(request, mediaDirectory, options = {}) {
  const ext = audioExtension(request.headers['content-type'], request.headers['x-audio-filename']);
  if (!ext) throw Object.assign(new Error('Unsupported audio format. Use MP3, M4A, AAC, WAV, FLAC, OGG or WebM.'), { status: 415 });
  const declaredSize = Number(request.headers['content-length'] || 0);
  if (declaredSize > MAX_AUDIO_BYTES) throw Object.assign(new Error('Audio file exceeds the 30 MB limit.'), { status: 413 });
  if (activeUploads >= MAX_CONCURRENT_AUDIO_UPLOADS) {
    // Consume the rejected request body so the HTTP connection is not left
    // with unread upload bytes after the API returns its 429 response.
    request.resume?.();
    throw Object.assign(new Error('Too many audio uploads are being processed. Try again shortly.'), { status: 429, retryAfterSeconds: 5 });
  }

  activeUploads += 1;
  let source;
  let file;
  try {
    const directory = join(resolve(mediaDirectory), 'uploads');
    await mkdir(directory, { recursive: true });
    const filename = randomUUID() + '.mp3';
    file = join(directory, filename);
    source = join(directory, randomUUID() + '.upload' + ext);
    const relativePath = 'uploads/' + filename;
    let size = 0;
    let header = Buffer.alloc(0);

    const limiter = new Transform({
      transform(chunk, encoding, callback) {
        size += chunk.length;
        if (size > MAX_AUDIO_BYTES) return callback(Object.assign(new Error('Audio file exceeds the 30 MB limit.'), { status: 413 }));
        if (header.length < 16) header = Buffer.concat([header, chunk.subarray(0, 16 - header.length)]);
        callback(null, chunk);
      },
      flush(callback) {
        if (size < 1024 || !hasAudioSignature(header, ext)) {
          return callback(Object.assign(new Error('The uploaded file does not match its audio format or is too small.'), { status: 415 }));
        }
        callback();
      }
    });

    try {
      await pipeline(request, limiter, createWriteStream(source, { flags: 'wx', mode: 0o600 }));
      const duration = await (options.probeDuration || probeAudioDuration)(source, options.ffprobeCommand || 'ffprobe');
      if (!Number.isFinite(duration) || duration <= 0) throw Object.assign(new Error('Audio duration could not be determined.'), { status: 422 });
      if (duration > MAX_AUDIO_DURATION_SECONDS) throw Object.assign(new Error('Audio file exceeds the 60-minute duration limit.'), { status: 413 });
      await (options.normalize || normalizeAudio)(source, file, options.ffmpegCommand || 'ffmpeg');
      const info = await stat(file);
      if (!info.isFile() || info.size < 1024 || info.size > MAX_NORMALIZED_AUDIO_BYTES) {
        throw Object.assign(new Error('Normalized audio is empty or exceeds the 64 MB output limit.'), { status: 413 });
      }
      return { path: relativePath, mime: 'audio/mpeg', size: info.size, file };
    } catch (error) {
      await rm(file, { force: true }).catch(() => {});
      const status = error.status || (error.code === 'ENOENT' ? 503 : 422);
      const message = error.status
        ? error.message
        : status === 503
          ? 'Audio processing service is unavailable.'
          : 'Audio file could not be processed.';
      throw Object.assign(new Error(message), { status });
    } finally {
      if (source) await rm(source, { force: true }).catch(() => {});
    }
  } finally {
    activeUploads -= 1;
  }
}
