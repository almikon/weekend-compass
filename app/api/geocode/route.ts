import { NextRequest, NextResponse } from "next/server";
import { geocodeLocation } from "@/lib/providers";

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim();
  if (!query || query.length < 2) return NextResponse.json({ results: [] });
  try {
    return NextResponse.json({ results: await geocodeLocation(query) });
  } catch {
    return NextResponse.json({ error: "Не удалось выполнить поиск города" }, { status: 502 });
  }
}
