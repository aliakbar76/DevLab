export function createErrorDedupe(windowMs: number, maxKeys: number) {
  const recent = new Map<string, number>();

  function prune(now: number) {
    for (const [key, at] of recent) {
      if (now - at > windowMs) recent.delete(key);
    }
    while (recent.size > maxKeys) {
      const oldest = recent.keys().next().value;
      if (oldest === undefined) break;
      recent.delete(oldest);
    }
  }

  return {
    shouldSkip(key: string, now = Date.now()): boolean {
      prune(now);
      const previous = recent.get(key);
      if (previous !== undefined && now - previous < windowMs) {
        return true;
      }
      recent.set(key, now);
      prune(now);
      return false;
    },
    size(): number {
      return recent.size;
    },
    clear(): void {
      recent.clear();
    },
  };
}
