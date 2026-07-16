import { NextResponse } from "next/server";
import { InputValidationError } from "@/lib/errors";
import { logServer } from "@/lib/logger";
import { getOrCreateRequestId, withRequestContext } from "@/lib/request-context";
import { parseSearchRequest } from "@/lib/search-schema";
import { searchDestinations } from "@/lib/search";

export async function POST(request: Request) {
  const requestId = getOrCreateRequestId(request);
  return withRequestContext(
    requestId,
    async () => {
      try {
        let body: unknown;
        try {
          body = await request.json();
        } catch (error) {
          throw new InputValidationError("Тело запроса должно содержать корректный JSON", [], { cause: error });
        }
        const payload = parseSearchRequest(body);
        const response = NextResponse.json(await searchDestinations(payload));
        response.headers.set("x-request-id", requestId);
        return response;
      } catch (error) {
        if (error instanceof InputValidationError) {
          const response = NextResponse.json(
            { error: error.message, details: error.details, requestId },
            { status: 400 },
          );
          response.headers.set("x-request-id", requestId);
          return response;
        }
        logServer("error", "search_request_failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        const response = NextResponse.json(
          { error: "Не удалось подобрать направления", requestId },
          { status: 500 },
        );
        response.headers.set("x-request-id", requestId);
        return response;
      }
    },
    request.signal,
  );
}
