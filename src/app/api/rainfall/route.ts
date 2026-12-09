import { NextResponse } from "next/server";
import { rainfall } from "@/server/rainfall";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await rainfall());
}
