import { useCallback, useEffect, useRef, useState } from 'react';
import type { PlayerRole } from '@tworivals/shared';

export type GameFlowPhase = 'playing' | 'revealing' | 'result';

export interface WinInfo<T = unknown> {
  winner: PlayerRole | 'draw';
  reason: string;
  cells?: T;
}

function getPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Shared game-end flow state machine:
 *   playing -> revealing (win highlight animation, input locked) -> result (modal)
 *
 * - Respects prefers-reduced-motion (shortens delay to 1000ms).
 * - Supports skipping via `skip()`, or pressing Enter / Space during `revealing`.
 * - Resets to `playing` whenever `winInfo` returns to `null`.
 */
export function useRevealThenResult<T = unknown>(
  winInfo: WinInfo<T> | null,
  durationMs = 2200,
  options?: {
    onResult?: () => void;
    enableKeyboardSkip?: boolean;
  },
) {
  const [phase, setPhase] = useState<GameFlowPhase>('playing');
  const [reducedMotion, setReducedMotion] = useState<boolean>(getPrefersReducedMotion);
  const timerRef = useRef<number | null>(null);
  const onResultRef = useRef(options?.onResult);
  onResultRef.current = options?.onResult;

  const hasWin = Boolean(winInfo);
  const winKey = winInfo ? `${winInfo.winner}:${winInfo.reason}` : null;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const finishReveal = useCallback(() => {
    clearTimer();
    setPhase('result');
    onResultRef.current?.();
  }, [clearTimer]);

  const skip = useCallback(() => {
    if (phase === 'revealing') {
      finishReveal();
    }
  }, [phase, finishReveal]);

  useEffect(() => {
    clearTimer();
    if (!hasWin) {
      setPhase('playing');
      return;
    }

    setPhase('revealing');
    const delay = reducedMotion ? Math.min(1000, durationMs) : durationMs;
    timerRef.current = window.setTimeout(() => {
      finishReveal();
    }, delay);

    return clearTimer;
  }, [hasWin, winKey, durationMs, reducedMotion, clearTimer, finishReveal]);

  const enableKeyboardSkip = options?.enableKeyboardSkip ?? true;
  useEffect(() => {
    if (!enableKeyboardSkip || phase !== 'revealing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        skip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enableKeyboardSkip, phase, skip]);

  return {
    phase,
    isPlaying: phase === 'playing',
    isRevealing: phase === 'revealing',
    isResult: phase === 'result',
    reducedMotion,
    skip,
  };
}
