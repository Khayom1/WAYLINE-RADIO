export function createListenerTracker() {
  const active = new Map();

  return {
    start(stationId) {
      const key = String(stationId || '');
      if (!key) return () => {};
      active.set(key, (active.get(key) || 0) + 1);
      let released = false;
      return () => {
        if (released) return;
        released = true;
        const count = active.get(key) || 0;
        if (count <= 1) active.delete(key);
        else active.set(key, count - 1);
      };
    },
    count(stationId) {
      return active.get(String(stationId || '')) || 0;
    }
  };
}
