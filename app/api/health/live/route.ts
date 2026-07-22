import { NextResponse } from "next/server";

export function GET() {
  return NextResponse.json({ service: "weekend-compass", status: "alive" }, { headers: { "cache-control": "no-store" } });
}
