import { type NextRequest, NextResponse } from "next/server";
import { rejectCrossOriginMutation } from "@/lib/auth-guard";
import { catalogSchema } from "@/lib/catalog/schema";
import { createOsrmRoutingProvider, weatherProvider } from "@/lib/providers";
import { createRoutingService } from "@/lib/routing-service";
import { getOrCreateRequestId, withRequestContext } from "@/lib/request-context";
import { readJsonBody, RequestBodyError } from "@/lib/security/body";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { getDatabase } from "@/lib/storage/client";
import { catalogSnapshot } from "@/lib/storage/schema";
import { inviteCookie, inviteExpiry } from "@/lib/trip/invite";
import { planTrips, tripInput } from "@/lib/trip/plan";
import { publicationDraft } from "@/lib/trip/publication";

export async function POST(request: NextRequest) {
  const denied = rejectCrossOriginMutation(request);
  if (denied) return denied;
  const invitation = request.cookies.get(inviteCookie)?.value;
  if (!invitation || !inviteExpiry(invitation)) return new NextResponse(null, { status: 403 });
  const limited = await enforceRateLimit(request, "search");
  if (limited) return limited;
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(25000)]);
  return withRequestContext(getOrCreateRequestId(request), async () => {
    try {
      const input = tripInput.safeParse(await readJsonBody(request, 2048));
      if (!input.success) return new NextResponse(null, { status: 400 });
      const [row] = await getDatabase().select({ data: catalogSnapshot.data }).from(catalogSnapshot).limit(1);
      const catalog = catalogSchema.parse(row?.data);
      if (!catalog.destinations.length) return new NextResponse(null, { status: 503 });
      // Keep a guest's starting point out of shared route caches.
      const routing = createRoutingService(createOsrmRoutingProvider(), { cacheTtlMs: 0, fallbackCacheTtlMs: 0 });
      const result = await planTrips(input.data, catalog, routing,
        (point, date) => weatherProvider.getForecast(point, [date]));
      const secret = process.env.BETTER_AUTH_SECRET;
      if (secret && process.env.REDIS_URL) {
        for (const plan of [...result.plans, ...result.unverified, ...result.alternatives]) {
          plan.draft = publicationDraft(plan, input.data.date, invitation, secret);
          if (plan.backup) plan.backup.draft = publicationDraft(plan.backup, input.data.date, invitation, secret);
        }
      }
      return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
      return new NextResponse(null, { status: error instanceof RequestBodyError ? error.status : 503 });
    }
  }, signal);
}
