import { useEffect } from 'react';
import {
  DpadDirection,
  findNextSpatialElement,
  getVisibleFocusableElements,
  mapKeyboardEventToRemoteAction,
  TvRemoteAction,
} from './dpadEngine';

export interface UseDpadNavigationOptions {
  enabled?: boolean;
  onBack?: () => void;
  onMediaAction?: (action: TvRemoteAction) => void;
  containerRef?: React.RefObject<HTMLElement | null>;
}

function isEditableInput(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select';
}

export function useDpadNavigation({
  enabled = true,
  onBack,
  onMediaAction,
  containerRef,
}: UseDpadNavigationOptions = {}): void {
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const action = mapKeyboardEventToRemoteAction(event);
      if (!action) return;

      const activeEl = document.activeElement as HTMLElement | null;
      const inInput = isEditableInput(activeEl);

      // Em campos de texto, permite Backspace/Left/Right para edição normal
      if (inInput && (action === 'left' || action === 'right' || (action === 'back' && event.key === 'Backspace'))) {
        return;
      }

      // Em campos de texto, Escape primeiro remove o foco (fecha teclado virtual no celular)
      if (inInput && action === 'back' && activeEl) {
        event.preventDefault();
        activeEl.blur();
        return;
      }

      if (
        action === 'play_pause' ||
        action === 'play' ||
        action === 'pause' ||
        action === 'stop' ||
        action === 'rewind' ||
        action === 'fast_forward' ||
        action === 'red' ||
        action === 'green' ||
        action === 'yellow' ||
        action === 'blue'
      ) {
        if (onMediaAction) {
          event.preventDefault();
          onMediaAction(action);
        }
        return;
      }

      if (action === 'back') {
        if (onBack) {
          event.preventDefault();
          onBack();
        }
        return;
      }

      if (action === 'ok') {
        if (activeEl && activeEl.classList.contains('tv-focusable') && !inInput) {
          event.preventDefault();
          activeEl.click();
        }
        return;
      }

      // Navegação direcional (up, down, left, right)
      const root: ParentNode = containerRef?.current ?? document;
      const candidates = getVisibleFocusableElements(root);
      if (candidates.length === 0) return;

      if (!activeEl || !candidates.includes(activeEl)) {
        event.preventDefault();
        candidates[0].focus({ preventScroll: false });
        candidates[0].scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
        return;
      }

      const next = findNextSpatialElement(activeEl, action as DpadDirection, candidates);
      if (next) {
        event.preventDefault();
        next.focus({ preventScroll: false });
        next.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, onBack, onMediaAction, containerRef]);
}
