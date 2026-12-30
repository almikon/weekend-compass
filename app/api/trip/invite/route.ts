import { NextResponse } from "next/server";
import { z } from "zod";
import { rejectCrossOriginMutation } from "@/lib/auth-guard";
import { readJsonBody, RequestBodyError } from "@/lib/security/body";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { inviteCookie, inviteExpiry } from "@/lib/trip/invite";

export async function POST(request: Request) {
  const denied = rejectCrossOriginMutation(request) || await enforceRateLimit(request, "auth");
  if (denied) return denied;
  try {
    const code = z.string().safeParse(await readJsonBody(request, 512)).data;
    const expires = inviteExpiry(code);
    if (!code || !expires) return new NextResponse(null, { status: 403 });
    const response = new NextResponse(null, { status: 204 });
    response.cookies.set(inviteCookie, code, {
      httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/", expires,
    });
    return response;
  } catch (error) {
    return new NextResponse(null, { status: error instanceof RequestBodyError ? error.status : 500 });
  }
}
