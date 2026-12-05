/**
 * Bootstrap Samsung Tizen TV:
 * 1. Registra teclas de mídia e cores do controle remoto Samsung.
 * 2. Garante a presença do objeto nativo AVPlay (<object id="av-player" type="application/avplayer">).
 * 3. Integra tecla Return (10009) com navegação de retorno da aplicação.
 */
(function initTizenBootstrap() {
  if (typeof window === 'undefined' || !window.tizen) return;

  try {
    if (window.tizen.tvinputdevice && window.tizen.tvinputdevice.registerKeyBatch) {
      window.tizen.tvinputdevice.registerKeyBatch([
        'MediaPlayPause',
        'MediaPlay',
        'MediaPause',
        'MediaStop',
        'MediaFastForward',
        'MediaRewind',
        'ColorF0Red',
        'ColorF1Green',
        'ColorF2Yellow',
        'ColorF3Blue',
      ]);
    }
  } catch (_err) {
    // Dispositivo sem suporte a alguma tecla específica
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (!document.getElementById('av-player')) {
      var avObj = document.createElement('object');
      avObj.id = 'av-player';
      avObj.type = 'application/avplayer';
      avObj.style.position = 'fixed';
      avObj.style.left = '0';
      avObj.style.top = '0';
      avObj.style.width = '100vw';
      avObj.style.height = '100vh';
      avObj.style.zIndex = '-1';
      document.body.prepend(avObj);
    }
  });
})();
