let deferredInstallPrompt = null;
const installButton = document.getElementById('installAppButton');

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  if (installButton) installButton.textContent = 'Instaliraj aplikaciju';
});

if (installButton) {
  installButton.addEventListener('click', async () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      if (choice?.outcome === 'accepted') installButton.textContent = 'Aplikacija instalirana';
      deferredInstallPrompt = null;
      return;
    }

    const ua = navigator.userAgent || '';
    const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isLocal = location.protocol === 'file:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';

    if (isLocal) {
      alert('Za instalaciju prvo objavi aplikaciju na HTTPS adresi. ZIP datoteka otvorena s računala ne može se izravno instalirati kao PWA.');
    } else if (isIOS) {
      alert('Na iPhoneu/iPadu otvori ovu stranicu u Safariju, dodirni Dijeli (kvadrat sa strelicom prema gore), zatim „Dodaj na početni zaslon”.');
    } else {
      alert('Ako se instalacija ne ponudi automatski, otvori izbornik preglednika (⋮ ili …) i odaberi „Instaliraj aplikaciju” ili „Dodaj na početni zaslon”. Aplikacija mora biti otvorena preko HTTPS adrese.');
    }
  });
}

window.addEventListener('appinstalled', () => {
  if (installButton) installButton.textContent = 'Aplikacija instalirana';
});
