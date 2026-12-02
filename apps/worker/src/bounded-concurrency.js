export async function mapWithConcurrency(items, concurrency, mapper) {
  if (!Array.isArray(items)) throw new TypeError('A task array is required.');
  if (!Number.isSafeInteger(concurrency) || concurrency < 1 || concurrency > 8) {
    throw new RangeError('Concurrency must be an integer between 1 and 8.');
  }
  if (typeof mapper !== 'function') throw new TypeError('A task mapper is required.');
  if (!items.length) return [];

  const results = new Array(items.length);
  let nextIndex = 0;
  let failure = null;

  async function runWorker() {
    while (!failure) {
      const index = nextIndex++;
      if (index >= items.length) return;
      try {
        results[index] = await mapper(items[index], index);
      } catch (error) {
        failure = error;
        return;
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => runWorker()));
  if (failure) throw failure;
  return results;
}
