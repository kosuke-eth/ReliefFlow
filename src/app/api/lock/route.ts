import { lockGrants } from "@/server/relief";
import { respond } from "../http";

export function POST() {
  return respond(() => lockGrants());
}
