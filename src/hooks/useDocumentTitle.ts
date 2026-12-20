import { useEffect, useState } from 'react';

export function useDocumentTitle(title?: string): void {
  useEffect(() => {
    document.title = title ? `${title} · Quiz Arena` : 'Quiz Arena — Live multiplayer trivia';
  }, [title]);
}

export function useDebouncedValue<T>(value: T, delayMs = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}
