import { NextResponse } from "next/server";
import { z } from "zod";
import { searchDestinations } from "@/lib/search";

const schema = z.object({
  origin: z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) }),
  originName: z.string().optional(),
  radiusKm: z.number().min(30).max(500),
  dates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).min(1).max(3),
  activity: z.enum(["nature", "city", "culture"]),
  weatherPreferences: z.object({
    minimumTemperature: z.number().min(-20).max(40),
    maximumRainProbability: z.number().min(0).max(100),
    maximumWindSpeed: z.number().min(0).max(100),
  }),
});

export async function POST(request: Request) {
  try {
    const payload = schema.parse(await request.json());
    return NextResponse.json(await searchDestinations(payload));
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Некорректные параметры поиска", details: error.issues }, { status: 400 });
    }
    console.error(error);
    return NextResponse.json({ error: "Не удалось подобрать направления" }, { status: 500 });
  }
}
