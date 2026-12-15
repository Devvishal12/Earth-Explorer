// The atlas modules run before the deferred Leaflet script on some browsers.
// Wait for window.L so the maps can start after the library is ready.
export function leafletReady(timeout = 5000) {
  if (window.L) return Promise.resolve(window.L);
  return new Promise(resolve => {
    const started = Date.now();
    const timer = setInterval(() => {
      if (window.L || Date.now() - started >= timeout) {
        clearInterval(timer);
        resolve(window.L);
      }
    }, 20);
  });
}
