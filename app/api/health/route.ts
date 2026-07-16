import { NextResponse } from "next/server";
import { getProviderConfigurationHealth } from "@/lib/config";
import { getOrCreateRequestId, withRequestContext } from "@/lib/request-context";

export async function GET(request: Request) {
  const requestId = getOrCreateRequestId(request);
  return withRequestContext(requestId, () => {
    const response = NextResponse.json({
      service: "weekend-compass",
      requestId,
      ...getProviderConfigurationHealth(),
    });
    response.headers.set("x-request-id", requestId);
    response.headers.set("cache-control", "no-store");
    return response;
  });
}
