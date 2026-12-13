import React, { useEffect, useState } from 'react';

interface AmbientGlowProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  enabled: boolean;
}

/**
 * Efeito opcional de iluminação ambiente (Ambient Glow) amostrando a cor predominante
 * do vídeo em um canvas minúsculo 16x9 a ~2 FPS (custo mínimo de CPU, desligado por padrão na TV).
 */
export const AmbientGlow: React.FC<AmbientGlowProps> = React.memo(({ videoRef, enabled }) => {
  const [rgb, setRgb] = useState<string>('229, 184, 105');

  useEffect(() => {
    if (!enabled) return;

    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 9;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const sample = () => {
      const video = videoRef.current;
      if (!video || video.readyState < 2 || video.paused || video.videoWidth === 0) return;
      try {
        ctx.drawImage(video, 0, 0, 16, 9);
        const data = ctx.getImageData(0, 0, 16, 9).data;
        let r = 0;
        let g = 0;
        let b = 0;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
          count += 1;
        }
        if (count > 0) {
          setRgb(`${Math.round(r / count)}, ${Math.round(g / count)}, ${Math.round(b / count)}`);
        }
      } catch {
        // Streams cross-origin sem CORS não permitem leitura de pixels — mantém glow sutil padrão
      }
    };

    const timer = window.setInterval(sample, 500);
    return () => window.clearInterval(timer);
  }, [enabled, videoRef]);

  if (!enabled) return null;

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 0,
        background: `radial-gradient(ellipse at center, rgba(${rgb}, 0.28) 0%, rgba(${rgb}, 0.08) 55%, rgba(0, 0, 0, 0) 80%)`,
        transition: 'opacity 400ms ease',
      }}
    />
  );
});
