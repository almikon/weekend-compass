import { describe, expect, it } from "vitest";
import { readJsonBody, RequestBodyError } from "./body";

describe("bounded JSON reader", () => {
  it("rejects a declared oversized body before parsing", async () => {
    const request = new Request("http://localhost", { method: "POST", headers: { "content-length": "999" }, body: "{}" });
    await expect(readJsonBody(request, 10)).rejects.toMatchObject({ status: 413 });
  });

  it("rejects an oversized streamed body and malformed JSON", async () => {
    await expect(readJsonBody(new Request("http://localhost", { method: "POST", body: "123456" }), 5))
      .rejects.toBeInstanceOf(RequestBodyError);
    await expect(readJsonBody(new Request("http://localhost", { method: "POST", body: "{" }), 10))
      .rejects.toMatchObject({ status: 400 });
  });
});
