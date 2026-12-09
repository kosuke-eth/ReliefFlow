import { claim } from "@/server/relief";
import { body, respond } from "../http";

export async function POST(request: Request) {
  const input = await body<{ escrowId?: number }>(request);
  return respond(() => claim(Number(input.escrowId)));
}
