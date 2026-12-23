(function () {
  const native = window.EkaAndroid;
  if (!native) return;

  window.print = () => native.printPdf(document.title || "EKA_HARDI");

  const openWindow = window.open;
  window.open = function (...args) {
    const popup = openWindow.apply(window, args);
    if (!popup) return popup;

    let attempts = 0;
    const attachPrint = () => {
      try {
        if (popup.closed) return;
        if (popup.EkaAndroid && popup.document) {
          popup.print = () => popup.EkaAndroid.printPdf(popup.document.title || "EKA_HARDI");
          return;
        }
      } catch (error) {
        console.warn("Bridge cetak Android belum siap:", error);
      }
      if (++attempts < 80) setTimeout(attachPrint, 25);
    };
    setTimeout(attachPrint, 0);
    return popup;
  };

  const originalClick = HTMLAnchorElement.prototype.click;
  const originalRevoke = URL.revokeObjectURL.bind(URL);
  const protectedUrls = new Set();
  URL.revokeObjectURL = url => {
    if (!protectedUrls.has(url)) originalRevoke(url);
  };

  HTMLAnchorElement.prototype.click = function () {
    if (!this.download || !this.href.startsWith("blob:")) {
      return originalClick.call(this);
    }

    const url = this.href;
    const filename = this.download || "eka-hardi-backup.json";
    protectedUrls.add(url);
    fetch(url)
      .then(response => {
        if (!response.ok) throw new Error("Backup tidak dapat dibaca.");
        return response.blob();
      })
      .then(async blob => {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let binary = "";
        for (let offset = 0; offset < bytes.length; offset += 0x8000) {
          binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
        }
        native.saveBackup(filename, blob.type || "application/json", btoa(binary));
      })
      .catch(error => {
        console.error("Backup Android gagal disiapkan:", error);
        alert("Backup gagal disiapkan. Silakan coba kembali.");
      })
      .finally(() => {
        protectedUrls.delete(url);
        originalRevoke(url);
      });
  };
})();
