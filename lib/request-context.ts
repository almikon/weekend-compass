import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

interface RequestContext {
  requestId: string;
  signal?: AbortSignal;
  providerCalls: Record<string, number>;
}

const requestContext = new AsyncLocalStorage<RequestContext>();

export function withRequestContext<T>(requestId: string, operation: () => T, signal?: AbortSignal): T {
  return requestContext.run({ requestId, signal, providerCalls: {} }, operation);
}

export function getRequestId(): string | undefined {
  return requestContext.getStore()?.requestId;
}

export function getRequestSignal(): AbortSignal | undefined {
  return requestContext.getStore()?.signal;
}

export function recordProviderCall(provider: string): void {
  const calls = requestContext.getStore()?.providerCalls;
  if (calls) calls[provider] = (calls[provider] ?? 0) + 1;
}

export function getProviderCalls(): Record<string, number> {
  return { ...(requestContext.getStore()?.providerCalls ?? {}) };
}

export function getOrCreateRequestId(request: Request): string {
  const supplied = request.headers.get("x-request-id")?.trim();
  return supplied && /^[a-zA-Z0-9._-]{1,100}$/.test(supplied) ? supplied : randomUUID();
}
