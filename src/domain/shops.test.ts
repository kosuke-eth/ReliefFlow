import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_PAYMENT, parsePaymentAmount, parseShopQr, shopQrPayload, SHOPS } from "./shops";

test("every shop QR round-trips to the same shop", () => {
  for (const shop of SHOPS) {
    assert.equal(parseShopQr(shopQrPayload(shop.id))?.id, shop.id);
  }
});

test("foreign or unknown QR codes are not shops", () => {
  assert.equal(parseShopQr("SUZUPAY:MERCHANT:1234"), null);
  assert.equal(parseShopQr("RELIEFFLOW:SHOP:casino"), null);
  assert.equal(parseShopQr(""), null);
});

test("payment amounts must be positive, at most two decimals, and capped", () => {
  assert.equal(parsePaymentAmount("8"), 8);
  assert.equal(parsePaymentAmount("2.50"), 2.5);
  assert.equal(parsePaymentAmount(String(MAX_PAYMENT)), MAX_PAYMENT);
  for (const bad of ["0", "-3", "1.234", "abc", "", String(MAX_PAYMENT + 1), "1e3"]) {
    assert.equal(parsePaymentAmount(bad), null, bad);
  }
});
