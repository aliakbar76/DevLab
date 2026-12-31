export type HttpMethod = 'get' | 'post' | 'patch' | 'delete';

export type EndpointStatusContract = {
  method: HttpMethod;
  path: string;
  success: number;
  errors: number[];
};

/**
 * Documented HTTP contract for every DevLab API operation.
 * OpenAPI tests assert Swagger lists these statuses; runtime tests cover the reachable cases.
 */
export const ENDPOINT_STATUS_CATALOG: EndpointStatusContract[] = [
  { method: 'get', path: '/health', success: 200, errors: [500, 503] },
  { method: 'get', path: '/health/live', success: 200, errors: [] },
  { method: 'get', path: '/health/ready', success: 200, errors: [503] },
  { method: 'post', path: '/auth/login', success: 200, errors: [400, 401, 413, 415, 429, 500, 503] },
  { method: 'post', path: '/auth/register', success: 201, errors: [400, 401, 409, 413, 415, 429, 500, 503] },
  { method: 'post', path: '/auth/refresh', success: 200, errors: [401, 413, 415, 429, 500, 503] },
  { method: 'get', path: '/auth/csrf', success: 200, errors: [401, 429, 500, 503] },
  { method: 'post', path: '/auth/logout', success: 204, errors: [401, 429, 500, 503] },
  { method: 'get', path: '/auth/me', success: 200, errors: [401, 429, 500, 503] },
  { method: 'get', path: '/auth/sessions', success: 200, errors: [401, 429, 500, 503] },
  { method: 'delete', path: '/auth/sessions/{sessionId}', success: 204, errors: [401, 429, 500, 503] },
  { method: 'delete', path: '/auth/sessions', success: 204, errors: [401, 429, 500, 503] },
  { method: 'get', path: '/profile', success: 200, errors: [401, 429, 500, 503] },
  { method: 'get', path: '/profile/availability', success: 200, errors: [400, 401, 429, 500, 503] },
  { method: 'get', path: '/profile/files/image', success: 200, errors: [401, 404, 429, 500, 503] },
  { method: 'get', path: '/profile/files/resume', success: 200, errors: [401, 404, 429, 500, 503] },
  { method: 'post', path: '/profile', success: 201, errors: [400, 401, 409, 413, 415, 429, 500, 503] },
  { method: 'patch', path: '/profile', success: 200, errors: [400, 401, 404, 409, 413, 415, 429, 500, 503] },
  { method: 'get', path: '/projects', success: 200, errors: [401, 429, 500, 503] },
  { method: 'get', path: '/projects/{id}', success: 200, errors: [401, 404, 429, 500, 503] },
  { method: 'get', path: '/projects/{id}/members', success: 200, errors: [401, 404, 429, 500, 503] },
  { method: 'post', path: '/projects', success: 201, errors: [400, 401, 413, 415, 429, 500, 503] },
  { method: 'patch', path: '/projects/{id}', success: 200, errors: [400, 401, 404, 413, 415, 429, 500, 503] },
  { method: 'delete', path: '/projects/{id}', success: 200, errors: [401, 404, 429, 500, 503] },
  { method: 'get', path: '/projects/{projectId}/tasks', success: 200, errors: [401, 404, 429, 500, 503] },
  { method: 'post', path: '/projects/{projectId}/tasks', success: 201, errors: [400, 401, 404, 413, 415, 429, 500, 503] },
  { method: 'get', path: '/tasks/{id}', success: 200, errors: [401, 404, 429, 500, 503] },
  { method: 'patch', path: '/tasks/{id}', success: 200, errors: [400, 401, 404, 413, 415, 429, 500, 503] },
  { method: 'delete', path: '/tasks/{id}', success: 200, errors: [401, 404, 429, 500, 503] },
  { method: 'get', path: '/dashboard', success: 200, errors: [401, 429, 500, 503] },
  { method: 'get', path: '/users', success: 200, errors: [401, 403, 429, 500, 503] },
  { method: 'get', path: '/users/{id}', success: 200, errors: [401, 403, 404, 429, 500, 503] },
  { method: 'get', path: '/admin/stats', success: 200, errors: [401, 403, 429, 500, 503] },
  { method: 'get', path: '/admin/projects', success: 200, errors: [401, 403, 429, 500, 503] },
  { method: 'get', path: '/admin/tasks', success: 200, errors: [401, 403, 429, 500, 503] },
];
