export function closeHttpServer(server, { graceMs = 5000 } = {}) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      try { server.closeAllConnections?.(); }
      catch (error) { reject(error); }
    }, Math.max(0, graceMs));

    try {
      server.close(() => {
        clearTimeout(timer);
        resolve();
      });
    } catch (error) {
      clearTimeout(timer);
      reject(error);
    }
  });
}
