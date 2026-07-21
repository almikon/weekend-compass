import { ProviderError } from "./errors";
import { logServer } from "./logger";
import { recordProviderCall } from "./request-context";

const DEFAULT_RETRYABLE_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);
const DEFAULT_RETRYABLE_METHODS = new Set(["GET", "HEAD"]);

export interface RetryPolicy {
  maxAttempts: number;
  baseDelayMs: number;
  retryableStatuses: ReadonlySet<number>;
  retryableMethods: ReadonlySet<string>;
}

export interface JsonRequestOptions extends Omit<RequestInit, "signal"> {
  url: string;
  provider: string;
  timeoutMs?: number;
  maxResponseBytes?: number;
  signal?: AbortSignal;
  retry?: false | Partial<RetryPolicy>;
  revalidateSeconds?: number;
}

export interface HttpClient {
  requestJson(options: JsonRequestOptions): Promise<unknown>;
}

interface HttpClientDependencies {
  fetchImplementation?: typeof fetch;
  delay?: (milliseconds: number, signal?: AbortSignal) => Promise<void>;
}

function defaultDelay(milliseconds: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const timeout = setTimeout(resolve, milliseconds);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timeout);
        reject(signal.reason);
      },
      { once: true },
    );
  });
}

function buildPolicy(overrides: Partial<RetryPolicy> | undefined): RetryPolicy {
  return {
    maxAttempts: Math.max(1, overrides?.maxAttempts ?? 2),
    baseDelayMs: Math.max(0, overrides?.baseDelayMs ?? 150),
    retryableStatuses: overrides?.retryableStatuses ?? DEFAULT_RETRYABLE_STATUSES,
    retryableMethods: overrides?.retryableMethods ?? DEFAULT_RETRYABLE_METHODS,
  };
}

async function readLimitedText(response: Response, maxResponseBytes: number): Promise<string> {
  const declaredSize = Number(response.headers.get("content-length") ?? 0);
  if (declaredSize > maxResponseBytes) {
    throw new Error("RESPONSE_TOO_LARGE");
  }
  if (!response.body) {
    const text = await response.text();
    if (new TextEncoder().encode(text).byteLength > maxResponseBytes) throw new Error("RESPONSE_TOO_LARGE");
    return text;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxResponseBytes) {
      await reader.cancel();
      throw new Error("RESPONSE_TOO_LARGE");
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

function statusError(provider: string, status: number): ProviderError {
  if (status === 401 || status === 403) {
    return new ProviderError("PROVIDER_AUTHORIZATION", `${provider} rejected authorization`, provider);
  }
  if (status === 429) {
    return new ProviderError("PROVIDER_RATE_LIMIT", `${provider} rate limit reached`, provider);
  }
  return new ProviderError("PROVIDER_UNAVAILABLE", `${provider} returned HTTP ${status}`, provider);
}

export function createHttpClient(dependencies: HttpClientDependencies = {}): HttpClient {
  const fetchImplementation = dependencies.fetchImplementation ?? fetch;
  const delay = dependencies.delay ?? defaultDelay;

  return {
    async requestJson(options) {
      const method = (options.method ?? "GET").toUpperCase();
      const policy = buildPolicy(options.retry === false ? { maxAttempts: 1 } : options.retry);
      const canRetryMethod = policy.retryableMethods.has(method);
      const startedAt = Date.now();

      for (let attempt = 1; attempt <= policy.maxAttempts; attempt += 1) {
        const controller = new AbortController();
        let timedOut = false;
        const timeout = setTimeout(() => {
          timedOut = true;
          controller.abort(new Error("timeout"));
        }, options.timeoutMs ?? 9000);
        const cancel = () => controller.abort(options.signal?.reason ?? new Error("cancelled"));
        options.signal?.addEventListener("abort", cancel, { once: true });
        if (options.signal?.aborted) cancel();

        try {
          recordProviderCall(options.provider);
          const response = await fetchImplementation(options.url, {
            method,
            headers: options.headers,
            body: options.body,
            cache: options.cache,
            credentials: options.credentials,
            integrity: options.integrity,
            keepalive: options.keepalive,
            mode: options.mode,
            redirect: options.redirect,
            referrer: options.referrer,
            referrerPolicy: options.referrerPolicy,
            signal: controller.signal,
            ...(options.revalidateSeconds === undefined
              ? {}
              : ({ next: { revalidate: options.revalidateSeconds } } as object)),
          });

          if (!response.ok) {
            const error = statusError(options.provider, response.status);
            if (canRetryMethod && policy.retryableStatuses.has(response.status) && attempt < policy.maxAttempts) {
              logServer("warn", "provider_request_retry", {
                provider: options.provider,
                method,
                status: response.status,
                attempt,
              });
              await delay(policy.baseDelayMs * 2 ** (attempt - 1), options.signal);
              continue;
            }
            throw error;
          }

          let text: string;
          try {
            text = await readLimitedText(response, options.maxResponseBytes ?? 1_000_000);
          } catch (error) {
            throw new ProviderError(
              "INVALID_PROVIDER_RESPONSE",
              `${options.provider} response exceeded the allowed size`,
              options.provider,
              { cause: error },
            );
          }

          try {
            const data: unknown = JSON.parse(text);
            logServer("info", "provider_request_succeeded", {
              provider: options.provider,
              method,
              attempt,
              durationMs: Date.now() - startedAt,
            });
            return data;
          } catch (error) {
            throw new ProviderError(
              "INVALID_PROVIDER_RESPONSE",
              `${options.provider} returned invalid JSON`,
              options.provider,
              { cause: error },
            );
          }
        } catch (error) {
          const originatedAsProviderError = error instanceof ProviderError;
          let providerError: ProviderError;
          if (error instanceof ProviderError) providerError = error;
          else if (timedOut) {
            providerError = new ProviderError(
              "PROVIDER_TIMEOUT",
              `${options.provider} request timed out`,
              options.provider,
              { cause: error },
            );
          } else if (options.signal?.aborted) {
            providerError = new ProviderError(
              "REQUEST_CANCELLED",
              `${options.provider} request was cancelled`,
              options.provider,
              { cause: error },
            );
          } else {
            providerError = new ProviderError(
              "PROVIDER_UNAVAILABLE",
              `${options.provider} request failed`,
              options.provider,
              { cause: error },
            );
          }

          const retryableError =
            !originatedAsProviderError &&
            (providerError.code === "PROVIDER_TIMEOUT" || providerError.code === "PROVIDER_UNAVAILABLE");
          if (canRetryMethod && retryableError && attempt < policy.maxAttempts) {
            logServer("warn", "provider_request_retry", {
              provider: options.provider,
              method,
              errorCode: providerError.code,
              attempt,
            });
            await delay(policy.baseDelayMs * 2 ** (attempt - 1), options.signal);
            continue;
          }
          logServer("error", "provider_request_failed", {
            provider: options.provider,
            method,
            errorCode: providerError.code,
            attempt,
            durationMs: Date.now() - startedAt,
          });
          throw providerError;
        } finally {
          clearTimeout(timeout);
          options.signal?.removeEventListener("abort", cancel);
        }
      }

      throw new ProviderError("PROVIDER_UNAVAILABLE", `${options.provider} request failed`, options.provider);
    },
  };
}

export const httpClient = createHttpClient();
