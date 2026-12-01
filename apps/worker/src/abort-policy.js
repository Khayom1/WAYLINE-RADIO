export function combineAbortSignals(signals) {
  const controller = new AbortController();
  const listeners = [];
  for (const signal of (signals || []).filter(Boolean)) {
    const abort = () => {
      if (!controller.signal.aborted) controller.abort(signal.reason || new Error('Operation aborted.'));
    };
    if (signal.aborted) {
      abort();
      break;
    }
    signal.addEventListener('abort', abort, { once: true });
    listeners.push([signal, abort]);
  }
  return {
    signal: controller.signal,
    dispose() {
      for (const [signal, abort] of listeners) signal.removeEventListener('abort', abort);
      listeners.length = 0;
    }
  };
}
