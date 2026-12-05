import { describe, expect, it } from 'vitest';
import {
  mapKeyboardEventToRemoteAction,
  scoreSpatialCandidate,
} from '@iptv/ui';

describe('D-Pad Remote Key Mapping', () => {
  it('maps directional, OK, and multi-platform Back keys', () => {
    expect(mapKeyboardEventToRemoteAction({ key: 'ArrowUp' })).toBe('up');
    expect(mapKeyboardEventToRemoteAction({ key: 'ArrowDown' })).toBe('down');
    expect(mapKeyboardEventToRemoteAction({ key: 'ArrowLeft' })).toBe('left');
    expect(mapKeyboardEventToRemoteAction({ key: 'ArrowRight' })).toBe('right');
    expect(mapKeyboardEventToRemoteAction({ key: 'Enter' })).toBe('ok');
    expect(mapKeyboardEventToRemoteAction({ key: 'Escape' })).toBe('back');
    // Samsung Tizen Return
    expect(mapKeyboardEventToRemoteAction({ keyCode: 10009 })).toBe('back');
    // LG webOS Back
    expect(mapKeyboardEventToRemoteAction({ keyCode: 461 })).toBe('back');
    // Android TV Back
    expect(mapKeyboardEventToRemoteAction({ keyCode: 4 })).toBe('back');
    // Media keys
    expect(mapKeyboardEventToRemoteAction({ keyCode: 10252 })).toBe('play_pause');
  });
});

describe('D-Pad Spatial Candidate Scoring', () => {
  const origin = { left: 100, right: 200, top: 100, bottom: 150, width: 100, height: 50 };

  it('prefers aligned neighbor to the right over diagonal candidate', () => {
    const alignedRight = { left: 240, right: 340, top: 100, bottom: 150, width: 100, height: 50 };
    const diagonalRight = { left: 240, right: 340, top: 260, bottom: 310, width: 100, height: 50 };
    const onLeft = { left: 10, right: 80, top: 100, bottom: 150, width: 70, height: 50 };

    const sAligned = scoreSpatialCandidate(origin, alignedRight, 'right');
    const sDiag = scoreSpatialCandidate(origin, diagonalRight, 'right');
    const sWrongSide = scoreSpatialCandidate(origin, onLeft, 'right');

    expect(sWrongSide).toBeNull();
    expect(sAligned).not.toBeNull();
    expect(sDiag).not.toBeNull();
    expect(sAligned!).toBeLessThan(sDiag!);
  });
});
