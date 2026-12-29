import type { ApiErrorBody } from '@dock/contracts';

export class ApiClientError extends Error {
  constructor(
    message: string,
    public readonly code: string | number = 'API_ERROR',
    public readonly status = 0,
  ) {
    super(message);
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  query?: Record<string, string | number | boolean | null | undefined>;
  body?: unknown;
}

export function buildQuery(query?: RequestOptions['query']): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const mode = import.meta.env.VITE_API_MODE || (import.meta.env.PROD || import.meta.env.MODE === 'real' ? 'real' : 'mock');
  if (mode === 'mock') {
    const { mockRequest } = await import('../mocks');
    return mockRequest<T>(path, options);
  }

  const base = import.meta.env.VITE_API_BASE_URL || '/api';
  const response = await fetch(`${base}${path}${buildQuery(options.query)}`, {
    method: options.method || 'GET',
    credentials: 'include',
    headers: options.body === undefined ? undefined : {
      'Content-Type': 'application/json',
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  let payload: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const error = (payload as ApiErrorBody | null)?.error;
    throw new ApiClientError(error?.message || `请求失败（${response.status}）`, error?.code || response.status, response.status);
  }
  return (payload as { data: T }).data;
}
