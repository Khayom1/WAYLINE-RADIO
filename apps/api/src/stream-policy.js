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
