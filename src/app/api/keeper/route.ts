import { sendBackExpired } from "@/server/relief";
import { respond } from "../http";

export function POST() {
  return respond(() => sendBackExpired());
}
