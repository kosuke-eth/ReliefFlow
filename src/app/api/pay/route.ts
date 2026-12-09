import { payAtShop } from "@/server/shelter";
import { body, respond } from "../http";

export async function POST(request: Request) {
  const input = await body<{ householdId?: string; shopId?: string; amount?: unknown }>(request);
  return respond(() =>
    payAtShop({
      householdId: String(input.householdId ?? ""),
      shopId: String(input.shopId ?? ""),
      amount: input.amount,
      key: request.headers.get("Idempotency-Key") ?? "",
    }),
  );
}
