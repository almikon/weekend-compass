import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth-guard";
import { getRepositories } from "@/lib/storage";

export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const data = await getRepositories().profiles.exportData(auth.session.user.id);
  if (!data) return NextResponse.json({ error: "Аккаунт не найден" }, { status: 404 });
  return NextResponse.json(data, {
    headers: {
      "Content-Disposition": `attachment; filename="weekend-compass-export-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
