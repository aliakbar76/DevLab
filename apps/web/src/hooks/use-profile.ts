'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CurrentProfileResponse, ProfileAvailabilityField } from '@devlab/contracts';
import { LONG_API_TIMEOUT_MS } from '@devlab/auth';
import { apiRequest, useAuthStore } from '@devlab/auth';
import { queryKeys } from '@/lib/query-keys';

function useAuthReady() {
  const status = useAuthStore((state) => state.status);
  const userId = useAuthStore((state) => state.user?.id);
  return { ready: status === 'authenticated' && Boolean(userId), userId: userId ?? '' };
}

export function useCurrentProfile() {
  const { ready, userId } = useAuthReady();
  return useQuery({
    queryKey: queryKeys.profile.current(userId),
    enabled: ready,
    queryFn: ({ signal }) => apiRequest<CurrentProfileResponse>('/profile', { signal }),
    meta: { errorOwner: 'page' },
  });
}

export function useSaveProfile() {
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.user?.id ?? '');

  return useMutation({
    mutationFn: ({ body, exists }: { body: FormData; exists: boolean }) =>
      apiRequest<CurrentProfileResponse>('/profile', {
        method: exists ? 'PATCH' : 'POST',
        body,
        timeoutMs: LONG_API_TIMEOUT_MS,
      }),
    meta: { errorOwner: 'modal' },
    onSuccess: async (data) => {
      queryClient.setQueryData(queryKeys.profile.current(userId), data);
    },
  });
}

export async function checkProfileAvailability(
  field: ProfileAvailabilityField,
  value: string,
  signal?: AbortSignal,
) {
  const params = new URLSearchParams({ field, value });
  return apiRequest<{ field: ProfileAvailabilityField; available: boolean }>(
    `/profile/availability?${params.toString()}`,
    { handlesRateLimit: true, signal },
  );
}

export function fetchProfileFile(kind: 'image' | 'resume') {
  return apiRequest<Blob>(`/profile/files/${kind}`, {
    parseAs: 'blob',
    timeoutMs: LONG_API_TIMEOUT_MS,
  });
}
