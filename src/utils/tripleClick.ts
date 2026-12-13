import { useCallback, useRef } from 'react';

export function useTripleClickTrigger(
  onTrigger: () => void,
  windowMs = 1400
): () => void {
  const stateRef = useRef<{ count: number; lastAt: number }>({ count: 0, lastAt: 0 });

  return useCallback(() => {
    const now = Date.now();
    const prev = stateRef.current;
    const nextCount = now - prev.lastAt <= windowMs ? prev.count + 1 : 1;
    if (nextCount >= 3) {
      stateRef.current = { count: 0, lastAt: 0 };
      onTrigger();
    } else {
      stateRef.current = { count: nextCount, lastAt: now };
    }
  }, [onTrigger, windowMs]);
}
