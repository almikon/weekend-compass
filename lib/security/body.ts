export class RequestBodyError extends Error {
  constructor(
    readonly status: 400 | 413,
    message: string,
  ) {
    super(message);
    this.name = "RequestBodyError";
  }
}

export async function readJsonBody(request: Request, maxBytes: number): Promise<unknown> {
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    const declared = Number(contentLength);
    if (!Number.isSafeInteger(declared) || declared < 0) {
      throw new RequestBodyError(400, "Invalid Content-Length");
    }
    if (declared > maxBytes) throw new RequestBodyError(413, "Payload too large");
  }

  if (!request.body) throw new RequestBodyError(400, "JSON body is required");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        throw new RequestBodyError(413, "Payload too large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const buffer = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(buffer));
  } catch {
    throw new RequestBodyError(400, "Invalid JSON");
  }
}

export async function cloneRequestWithBodyLimit(request: Request, maxBytes: number): Promise<Request> {
  if (!request.body) return request;
  const rawContentLength = request.headers.get("content-length");
  const contentLength = Number(rawContentLength ?? 0);
  if (rawContentLength !== null && (!Number.isSafeInteger(contentLength) || contentLength < 0)) {
    throw new RequestBodyError(400, "Invalid Content-Length");
  }
  if (contentLength > maxBytes) throw new RequestBodyError(413, "Payload too large");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new RequestBodyError(413, "Payload too large");
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  return new Request(request.url, { method: request.method, headers: request.headers, body, signal: request.signal });
}
