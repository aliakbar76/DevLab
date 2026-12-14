import { request, type APIRequestContext } from '@playwright/test';
import { DEMO_USER_HEADER } from '@devlab/contracts';

export async function createApiContext(options: {
  baseURL: string;
  userId?: string;
}): Promise<APIRequestContext> {
  const headers: Record<string, string> = {};
  if (options.userId) {
    headers[DEMO_USER_HEADER] = options.userId;
  }

  return request.newContext({
    baseURL: options.baseURL,
    extraHTTPHeaders: headers,
  });
}
