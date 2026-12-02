export const BROADCAST_STABLE_RUNTIME_MS = 5 * 60 * 1000;
export const BROADCAST_RESTART_MAX_MS = 5 * 60 * 1000;

export function nextBroadcastRestartAttempt(previousAttempt, runtimeMs) {
  if (!Number.isSafeInteger(previousAttempt) || previousAttempt < 0 || previousAttempt > 7) {
    throw new RangeError('Previous broadcaster restart attempt must be an integer from 0 to 7.');
  }
  if (!Number.isFinite(runtimeMs) || runtimeMs < 0) {
    throw new RangeError('Broadcaster runtime must be a non-negative finite number.');
  }
  return runtimeMs >= BROADCAST_STABLE_RUNTIME_MS ? 1 : Math.min(7, previousAttempt + 1);
}

export function broadcastRestartDelayMs(attempt) {
  if (!Number.isSafeInteger(attempt) || attempt < 1) {
    throw new RangeError('Broadcaster restart attempt must be a positive integer.');
  }
  return Math.min(BROADCAST_RESTART_MAX_MS, 5000 * (2 ** Math.min(attempt - 1, 6)));
}
