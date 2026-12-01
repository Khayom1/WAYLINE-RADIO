export function streamStatus(streamUrl, managedLive) {
  const external = typeof streamUrl === 'string' && streamUrl.length > 0;
  const live = Boolean(managedLive);
  return {
    stream_type: external ? 'external' : 'managed',
    stream_status: external ? 'configured' : live ? 'live' : 'offline',
    // An external URL is configured but cannot be probed safely by the API.
    is_live: external ? null : live
  };
}

export async function cancelStreamResponseBody(response) {
  try { await response?.body?.cancel(); }
  catch { /* Preserve the original upstream status or stream error. */ }
}

export function abortOnClientDisconnect(request, response, controller) {
  const cleanup = () => {
    request.off?.('aborted', abort);
    response.off?.('close', abort);
  };
  const abort = () => {
    cleanup();
    if (!response.writableEnded && !controller.signal.aborted) {
      controller.abort(new Error('Client disconnected.'));
    }
  };
  request.once('aborted', abort);
  response.once('close', abort);
  return cleanup;
}
