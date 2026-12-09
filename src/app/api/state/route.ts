import { respond } from "../http";

export const dynamic = "force-dynamic";

export function GET() {
  return respond();
}
