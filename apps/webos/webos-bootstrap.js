/**
 * Bootstrap LG webOS TV:
 * 1. Escuta eventos webOSLaunch e webOSRelaunch.
 * 2. Integra a tecla Voltar (keyCode 461) com o D-Pad engine do app.
 */
(function initWebOsBootstrap() {
  if (typeof window === 'undefined') return;

  document.addEventListener('webOSLaunch', function () {
    document.body.dataset.platform = 'webos';
  });

  document.addEventListener('webOSRelaunch', function () {
    window.focus();
  });
})();
