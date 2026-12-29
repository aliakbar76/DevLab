import { create } from 'zustand';

type RateLimitNotice = {
  until: number;
  kind: 'limited' | 'unavailable';
};

type RateLimitState = {
  notice: RateLimitNotice | null;
  show: (seconds: number, kind?: RateLimitNotice['kind']) => void;
  clear: () => void;
};

/** Drives the app-wide notice for rate limited API calls. */
export const useRateLimitStore = create<RateLimitState>((set) => ({
  notice: null,
  show: (seconds, kind = 'limited') =>
    set((state) => {
      const until = Date.now() + seconds * 1000;
      if (state.notice && state.notice.until >= until) return state;
      return { notice: { until, kind } };
    }),
  clear: () => set({ notice: null }),
}));
