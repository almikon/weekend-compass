import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProviderError } from "./errors";
import { createHttpClient } from "./http";
import { getProviderCalls, withRequestContext } from "./request-context";

describe("HTTP client", () => {
  beforeEach(() => {
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => vi.restoreAllMocks());

  function client(fetchImplementation: ReturnType<typeof vi.fn>) {
    return createHttpClient({
      fetchImplementation: fetchImplementation as unknown as typeof fetch,
      delay: async () => undefined,
    });
  }

  it("parses a successful JSON response", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true }));

    await expect(client(fetchMock).requestJson({ url: "https://example.test", provider: "test" })).resolves.toEqual({
      ok: true,
    });
  });

  it("retries a retryable GET status and then succeeds", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("busy", { status: 503 }))
      .mockResolvedValueOnce(Response.json({ ok: true }));

    await expect(client(fetchMock).requestJson({ url: "https://example.test", provider: "test" })).resolves.toEqual({
      ok: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("counts every external attempt for the current request", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("busy", { status: 503 }))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    await withRequestContext("request", async () => {
      await client(fetchMock).requestJson({ url: "https://example.test", provider: "priced-api" });
      expect(getProviderCalls()).toEqual({ "priced-api": 2 });
    });
  });

  it.each([
    ["non-retryable status", "GET", 400],
    ["authorization error", "GET", 401],
    ["POST by default", "POST", 503],
  ])("does not retry %s", async (_case, method, status) => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("error", { status }));

    await expect(
      client(fetchMock).requestJson({ url: "https://example.test", provider: "test", method }),
    ).rejects.toBeInstanceOf(ProviderError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("maps timeout to a typed error", async () => {
    const fetchMock = vi.fn((_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true });
      }),
    );

    await expect(
      client(fetchMock).requestJson({
        url: "https://example.test",
        provider: "test",
        timeoutMs: 5,
        retry: false,
      }),
    ).rejects.toMatchObject({ code: "PROVIDER_TIMEOUT" });
  });

  it("supports cancellation from the caller", async () => {
    const fetchMock = vi.fn((_url: string, init: RequestInit) => {
      if (init.signal?.aborted) return Promise.reject(init.signal.reason);
      return Promise.resolve(Response.json({ ok: true }));
    });
    const controller = new AbortController();
    controller.abort(new Error("caller cancelled"));

    await expect(
      client(fetchMock).requestJson({
        url: "https://example.test",
        provider: "test",
        signal: controller.signal,
        retry: false,
      }),
    ).rejects.toMatchObject({ code: "REQUEST_CANCELLED" });
  });

  it("rejects invalid JSON and oversized responses", async () => {
    const invalidJson = vi.fn().mockResolvedValue(new Response("not json"));
    await expect(
      client(invalidJson).requestJson({ url: "https://example.test", provider: "test", retry: false }),
    ).rejects.toMatchObject({ code: "INVALID_PROVIDER_RESPONSE" });

    const oversized = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: "too large" }), { headers: { "content-length": "1000" } }),
    );
    await expect(
      client(oversized).requestJson({
        url: "https://example.test",
        provider: "test",
        maxResponseBytes: 10,
        retry: false,
      }),
    ).rejects.toMatchObject({ code: "INVALID_PROVIDER_RESPONSE" });
  });
});
