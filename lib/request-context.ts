import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

interface RequestContext {
  requestId: string;
  signal?: AbortSignal;
}

const requestContext = new AsyncLocalStorage<RequestContext>();

export function withRequestContext<T>(requestId: string, operation: () => T, signal?: AbortSignal): T {
  return requestContext.run({ requestId, signal }, operation);
}

export function getRequestId(): string | undefined {
  return requestContext.getStore()?.requestId;
}

export function getRequestSignal(): AbortSignal | undefined {
  return requestContext.getStore()?.signal;
}

export function getOrCreateRequestId(request: Request): string {
  const supplied = request.headers.get("x-request-id")?.trim();
  return supplied && /^[a-zA-Z0-9._-]{1,100}$/.test(supplied) ? supplied : randomUUID();
}
