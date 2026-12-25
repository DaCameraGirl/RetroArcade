// Registers the RetroArcade Grand service worker and exposes "Save for
// offline". Include with: <script src="(path to root)/pwa.js" defer></script>
(() => {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  const here = document.currentScript?.src || location.href;
  const root = new URL('./', here);
  const ready = navigator.serviceWorker.register(new URL('sw.js', root), { scope: root.pathname }).catch(() => null);
  window.RetroArcadeOffline = {
    ready,
    // onProgress({ done, total, failed }) is called as files download.
    async saveAll(onProgress = () => {}) {
      const reg = await ready; await navigator.serviceWorker.ready;
      const worker = (reg && (reg.active || reg.waiting || reg.installing)) || navigator.serviceWorker.controller;
      if (!worker) throw new Error('Offline support is not available in this browser.');
      return new Promise((resolve, reject) => {
        const ch = new MessageChannel();
        ch.port1.onmessage = ({ data }) => {
          if (data.type === 'progress') onProgress(data);
          else if (data.type === 'complete') { onProgress({ done: data.total, total: data.total, failed: data.failed }); resolve(data); }
          else if (data.type === 'error') reject(new Error(data.message));
        };
        worker.postMessage({ type: 'cache-all' }, [ch.port2]);
      });
    },
  };
})();