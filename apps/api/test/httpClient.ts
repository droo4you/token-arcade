export interface JsonRequestOptions {
  method?: string;
  bearer?: string;
  demoUser?: string;
  body?: unknown;
  headers?: Record<string, string>;
}

/** Shared JSON HTTP helper for API tests; avoids copy-pasting fetch + `as any` wrappers. */
export async function jsonRequest<T = any>(
  origin: string,
  path: string,
  options: JsonRequestOptions = {},
): Promise<{ status: number; body: T }> {
  const headers: Record<string, string> = { ...options.headers };
  const token = options.bearer ?? (options.demoUser ? `local-demo:${options.demoUser}` : undefined);
  if (token) headers.authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(origin + path, {
    method: options.method ?? (options.body === undefined ? "GET" : "POST"),
    headers,
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  });
  return { status: response.status, body: (await response.json()) as T };
}
