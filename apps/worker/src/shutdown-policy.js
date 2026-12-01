export async function waitForIdle(isBusy, sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))) {
  while (isBusy()) await sleep(20);
}
