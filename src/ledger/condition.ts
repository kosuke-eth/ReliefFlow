import { createHash, randomBytes } from "node:crypto";

export interface ConditionKey {
  condition: string;
  fulfillment: string;
}

/** PREIMAGE-SHA-256 crypto-condition (RFC draft-thomas-crypto-conditions) with a 32-byte preimage. */
export function newConditionKey(): ConditionKey {
  const preimage = randomBytes(32);
  const digest = createHash("sha256").update(preimage).digest();
  const fulfillment = Buffer.concat([Buffer.from([0xa0, 0x22, 0x80, 0x20]), preimage]);
  const condition = Buffer.concat([Buffer.from([0xa0, 0x25, 0x80, 0x20]), digest, Buffer.from([0x81, 0x01, 0x20])]);
  return {
    condition: condition.toString("hex").toUpperCase(),
    fulfillment: fulfillment.toString("hex").toUpperCase(),
  };
}

export function fulfillmentMatches(condition: string, fulfillment: string): boolean {
  const bytes = Buffer.from(fulfillment, "hex");
  if (bytes.length !== 36 || bytes[0] !== 0xa0 || bytes[2] !== 0x80 || bytes[3] !== 0x20) {
    return false;
  }
  const digest = createHash("sha256").update(bytes.subarray(4)).digest("hex").toUpperCase();
  return condition.toUpperCase().slice(8, 72) === digest;
}
