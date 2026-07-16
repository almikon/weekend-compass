import { NextRequest, NextResponse } from "next/server";
import { logServer } from "@/lib/logger";
import { geocodeLocation } from "@/lib/providers";
import { getOrCreateRequestId, withRequestContext } from "@/lib/request-context";

export async function GET(request: NextRequest) {
  const requestId = getOrCreateRequestId(request);
  return withRequestContext(
    requestId,
    async () => {
      const query = request.nextUrl.searchParams.get("q")?.trim();
      if (!query || query.length < 2) {
        const response = NextResponse.json({ results: [] });
        response.headers.set("x-request-id", requestId);
        return response;
      }
      try {
        const response = NextResponse.json({ results: await geocodeLocation(query) });
        response.headers.set("x-request-id", requestId);
        return response;
      } catch (error) {
        logServer("warn", "geocode_request_failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        const response = NextResponse.json(
          { error: "Не удалось выполнить поиск города", requestId },
          { status: 502 },
        );
        response.headers.set("x-request-id", requestId);
        return response;
      }
    },
    request.signal,
  );
}
