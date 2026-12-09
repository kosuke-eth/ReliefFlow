import { verifyAll, verifyHousehold } from "@/server/relief";
import { body, respond } from "../http";

export async function POST(request: Request) {
  const input = await body<{ householdId?: string; digitalId?: string; all?: boolean }>(request);
  if (input.all) {
    return respond(() => verifyAll());
  }
  return respond(() => verifyHousehold(String(input.householdId ?? ""), String(input.digitalId ?? "")));
}
