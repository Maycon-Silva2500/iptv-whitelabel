import { WebHlsAdapter } from './WebHlsAdapter';

/**
 * Adaptador LG webOS TV: utiliza decodificação acelerada por hardware do engine webOS
 * e trata eventos de suspensão de visibilidade da TV (document.visibilityState).
 */
export class WebOsAdapter extends WebHlsAdapter {
  private readonly handleVisibilityChange: () => void;

  constructor() {
    super('webos', 'WebOsAdapter');

    this.handleVisibilityChange = () => {
      if (typeof document === 'undefined') return;
      if (document.hidden && this.snapshot.status === 'playing') {
        this.pause();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  override destroy(): void {
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    super.destroy();
  }
}
