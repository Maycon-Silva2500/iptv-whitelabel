export type DpadDirection = 'up' | 'down' | 'left' | 'right';

export type TvRemoteAction =
  | DpadDirection
  | 'ok'
  | 'back'
  | 'play_pause'
  | 'play'
  | 'pause'
  | 'stop'
  | 'rewind'
  | 'fast_forward'
  | 'red'
  | 'green'
  | 'yellow'
  | 'blue';

export interface RectLike {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

export function mapKeyboardEventToRemoteAction(event: {
  key?: string;
  keyCode?: number;
}): TvRemoteAction | null {
  const key = event.key ?? '';
  const code = event.keyCode ?? 0;

  if (key === 'ArrowUp' || code === 38) return 'up';
  if (key === 'ArrowDown' || code === 40) return 'down';
  if (key === 'ArrowLeft' || code === 37) return 'left';
  if (key === 'ArrowRight' || code === 39) return 'right';
  if (key === 'Enter' || key === 'NumpadEnter' || code === 13) return 'ok';

  // Back: Web (Escape/Backspace), Samsung Tizen (10009), LG webOS (461), Android TV (4)
  if (
    key === 'Escape' ||
    key === 'Backspace' ||
    key === 'GoBack' ||
    key === 'XF86Back' ||
    code === 27 ||
    code === 8 ||
    code === 10009 ||
    code === 461 ||
    code === 4
  ) {
    return 'back';
  }

  // Media keys (Tizen / webOS / Android TV / Standard)
  if (key === 'MediaPlayPause' || code === 179 || code === 10252) return 'play_pause';
  if (key === 'MediaPlay' || code === 415) return 'play';
  if (key === 'MediaPause' || code === 19) return 'pause';
  if (key === 'MediaStop' || code === 413) return 'stop';
  if (key === 'MediaRewind' || code === 412) return 'rewind';
  if (key === 'MediaFastForward' || code === 417) return 'fast_forward';

  // Color buttons (Smart TV remotes)
  if (code === 403) return 'red';
  if (code === 404) return 'green';
  if (code === 405) return 'yellow';
  if (code === 406) return 'blue';

  return null;
}

export function scoreSpatialCandidate(
  origin: RectLike,
  candidate: RectLike,
  direction: DpadDirection
): number | null {
  const ox = origin.left + origin.width / 2;
  const oy = origin.top + origin.height / 2;
  const cx = candidate.left + candidate.width / 2;
  const cy = candidate.top + candidate.height / 2;

  const dx = cx - ox;
  const dy = cy - oy;

  const threshold = 4;
  switch (direction) {
    case 'right':
      if (dx <= threshold) return null;
      return dx + Math.abs(dy) * 2.5;
    case 'left':
      if (dx >= -threshold) return null;
      return Math.abs(dx) + Math.abs(dy) * 2.5;
    case 'down':
      if (dy <= threshold) return null;
      return dy + Math.abs(dx) * 2.5;
    case 'up':
      if (dy >= -threshold) return null;
      return Math.abs(dy) + Math.abs(dx) * 2.5;
  }
}

export function findNextSpatialElement(
  current: HTMLElement,
  direction: DpadDirection,
  candidates: HTMLElement[]
): HTMLElement | null {
  const originRect = current.getBoundingClientRect();
  let bestElement: HTMLElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const el of candidates) {
    if (el === current) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;

    const score = scoreSpatialCandidate(originRect, rect, direction);
    if (score !== null && score < bestScore) {
      bestScore = score;
      bestElement = el;
    }
  }

  return bestElement;
}

export function getVisibleFocusableElements(root: ParentNode = document): HTMLElement[] {
  const nodes = Array.from(root.querySelectorAll<HTMLElement>('.tv-focusable'));
  return nodes.filter((el) => {
    if (el.hasAttribute('disabled')) return false;
    if (el.getAttribute('aria-hidden') === 'true') return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
}
