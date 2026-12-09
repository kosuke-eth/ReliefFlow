"use client";

import jsQR from "jsqr";
import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { MAX_PAYMENT, parsePaymentAmount, parseShopQr, type ShopId } from "../domain/shops";
import type { HouseholdView, ShopView } from "../domain/state";
import { amount, isoClock } from "./format";
import { AccountLink, Button, Card, PageTitle, TxLink } from "./parts";
import { useRelief } from "./store";
import { t } from "./text";

interface Receipt {
  amount: number;
  shopId: ShopId;
  balance: string;
  hash: string;
}

function newKey(): string {
  if (typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function money(value: number): string {
  return String(Math.round(value * 100) / 100);
}

function readQr(source: CanvasImageSource, width: number, height: number): string | null {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    return null;
  }
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.imageSmoothingEnabled = false;
  context.drawImage(source, 0, 0, width, height);
  const image = context.getImageData(0, 0, width, height);
  return jsQR(image.data, width, height)?.data ?? null;
}

/** Small images (an SVG QR is often 100–200 px) are scaled up so the finder patterns are easy to read. */
async function decodeImage(file: File): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const width = image.naturalWidth || 512;
    const height = image.naturalHeight || 512;
    const longest = Math.max(width, height);
    const scale = longest < 512 ? 512 / longest : Math.min(1, 1024 / longest);
    return readQr(image, Math.round(width * scale), Math.round(height * scale));
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Camera(props: { onCode: (text: string) => void; onError: () => void }) {
  const { lang } = useRelief();
  const video = useRef<HTMLVideoElement>(null);
  const handlers = useRef(props);
  handlers.current = props;

  useEffect(() => {
    let stream: MediaStream | null = null;
    let frame = 0;
    let stopped = false;
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      } catch {
        handlers.current.onError();
        return;
      }
      if (stopped || !video.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const element = video.current;
      element.srcObject = stream;
      await element.play().catch(() => undefined);
      const tick = () => {
        if (stopped) {
          return;
        }
        if (element.readyState >= 2 && element.videoWidth > 0) {
          const text = readQr(element, element.videoWidth, element.videoHeight);
          if (text) {
            handlers.current.onCode(text);
            return;
          }
        }
        frame = requestAnimationFrame(tick);
      };
      tick();
    })();
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return (
    <div className="space-y-2">
      <video ref={video} muted playsInline className="aspect-square w-full rounded-lg bg-slate-900 object-cover" />
      <p className="text-center text-xs text-slate-500">{t(lang, "scanLooking")}</p>
    </div>
  );
}

function Scanner(props: { onScan: (text: string) => void; error: string | null; setError: (error: string | null) => void }) {
  const { lang } = useRelief();
  const [camera, setCamera] = useState(false);
  const [code, setCode] = useState("");
  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }
    const text = await decodeImage(file);
    if (text) {
      props.onScan(text);
    } else {
      props.setError(t(lang, "scanNoCode"));
    }
  };
  return (
    <div className="space-y-3">
      <h3 className="font-semibold text-slate-900">{t(lang, "scanTitle")}</h3>
      {camera ? (
        <Camera
          onCode={(text) => {
            setCamera(false);
            props.onScan(text);
          }}
          onError={() => {
            setCamera(false);
            props.setError(t(lang, "scanNoCamera"));
          }}
        />
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            props.setError(null);
            setCamera((value) => !value);
          }}
          className="rounded-lg bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800"
        >
          {camera ? t(lang, "scanStop") : t(lang, "scanCamera")}
        </button>
        <label className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-2 text-center text-sm font-medium text-slate-800 hover:bg-slate-50">
          {t(lang, "scanUpload")}
          <input type="file" accept="image/*" className="sr-only" onChange={(event) => void upload(event)} />
        </label>
      </div>
      <form
        className="space-y-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          const text = code.trim();
          props.onScan(text.toUpperCase().startsWith("RELIEFFLOW:") ? text : `RELIEFFLOW:SHOP:${text}`);
        }}
      >
        <label className="text-xs text-slate-500" htmlFor="shop-code">
          {t(lang, "scanManual")}
        </label>
        <div className="flex gap-2">
          <input
            id="shop-code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="canteen"
            className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!code.trim()}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:text-slate-400"
          >
            {t(lang, "scanUse")}
          </button>
        </div>
      </form>
      {props.error ? <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{props.error}</p> : null}
      <p className="text-xs text-slate-500">{t(lang, "scanDemoHint")}</p>
    </div>
  );
}

function Checkout(props: { household: HouseholdView; shop: ShopView; onPaid: (receipt: Receipt) => void; onChangeShop: () => void }) {
  const { state, lang, act, busy } = useRelief();
  const { household, shop } = props;
  const code = state.asset.code;
  const [text, setText] = useState("");
  const pending = useRef<{ fingerprint: string; key: string } | null>(null);
  const value = parsePaymentAmount(text);
  const balance = Number(household.balance ?? 0);
  const over = value !== null && value > balance;

  const add = (price: number) => setText((current) => money((parsePaymentAmount(current) ?? 0) + price));

  const pay = async () => {
    if (value === null) {
      return;
    }
    const fingerprint = `${household.id}|${shop.id}|${value}`;
    if (pending.current?.fingerprint !== fingerprint) {
      pending.current = { fingerprint, key: newKey() };
    }
    const result = await act(
      "pay",
      "/api/pay",
      { householdId: household.id, shopId: shop.id, amount: text.trim() },
      { headers: { "Idempotency-Key": pending.current.key }, quietSuccess: true },
    );
    if (!result.unreachable) {
      pending.current = null;
    }
    const params = result.message?.params;
    if (result.ok && result.message?.code === "payment.paid" && params) {
      props.onPaid({ amount: Number(params.amount), shopId: shop.id, balance: String(params.balance), hash: String(params.hash) });
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-emerald-800">✓ {t(lang, "shopVerified")}</div>
            <div className="text-lg font-semibold text-slate-900">{shop.name[lang]}</div>
            <div className="text-xs text-slate-600">{shop.place[lang]}</div>
          </div>
          <button type="button" onClick={props.onChangeShop} className="text-xs text-slate-600 underline hover:text-slate-900">
            {t(lang, "changeShop")}
          </button>
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between text-xs text-slate-500">
          <span>{t(lang, "quickPick")}</span>
          {text ? (
            <button type="button" onClick={() => setText("")} className="underline hover:text-slate-800">
              {t(lang, "clearAmount")}
            </button>
          ) : null}
        </div>
        <div className="grid gap-1.5">
          {shop.items.map((item) => (
            <button
              key={item.name.en}
              type="button"
              onClick={() => add(item.price)}
              className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm hover:border-teal-400 hover:bg-teal-50/50"
            >
              <span>+ {item.name[lang]}</span>
              <span className="font-mono tabular-nums text-slate-700">{amount(item.price, code)}</span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <label htmlFor="pay-amount" className="text-xs text-slate-500">
          {t(lang, "amountLabel", { code })}
        </label>
        <input
          id="pay-amount"
          inputMode="decimal"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="0"
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-right font-mono text-2xl font-semibold tabular-nums focus:border-teal-600 focus:outline-none"
        />
        <div className="mt-1 min-h-5 text-xs">
          {text && value === null ? (
            <span className="text-rose-700">{t(lang, "amountInvalid", { max: MAX_PAYMENT })}</span>
          ) : over ? (
            <span className="text-rose-700">{t(lang, "amountTooHigh")}</span>
          ) : value !== null ? (
            <span className="text-slate-600">{t(lang, "balanceAfter", { amount: amount(money(balance - value), code) })}</span>
          ) : null}
        </div>
      </div>

      <button
        type="button"
        onClick={() => void pay()}
        disabled={value === null || busy !== null}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-base font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300"
      >
        {busy === "pay" ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : null}
        {busy === "pay"
          ? t(lang, "working")
          : t(lang, "payButton", { amount: amount(value ?? 0, code), shop: shop.name[lang] })}
      </button>
    </div>
  );
}

function Done(props: { receipt: Receipt; onAgain: () => void }) {
  const { state, lang } = useRelief();
  const { receipt } = props;
  const shop = state.shops.find((entry) => entry.id === receipt.shopId);
  return (
    <div className="space-y-4 text-center">
      <div className="mx-auto grid size-14 place-items-center rounded-full bg-emerald-100 text-2xl text-emerald-700">✓</div>
      <div>
        <div className="text-lg font-semibold text-emerald-800">{t(lang, "payDone")}</div>
        <div className="mt-1 font-mono text-3xl font-semibold tabular-nums text-slate-900">
          {amount(receipt.amount, state.asset.code)}
        </div>
        <div className="text-sm text-slate-600">{t(lang, "payTo", { shop: shop?.name[lang] ?? receipt.shopId })}</div>
      </div>
      <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
        {t(lang, "payRemaining", { amount: amount(receipt.balance, state.asset.code) })}
      </div>
      <TxLink hash={receipt.hash} label={`Payment ${receipt.hash.slice(0, 8)}…`} />
      <div>
        <Button id="pay-again" onClick={props.onAgain}>
          {t(lang, "payAgain")}
        </Button>
      </div>
    </div>
  );
}

function Phone(props: { householdId: string; setHouseholdId: (id: string) => void; shopId: ShopId | null; setShopId: (id: ShopId | null) => void; scanError: string | null; setScanError: (error: string | null) => void; onScan: (text: string) => void }) {
  const { state, lang } = useRelief();
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const household = state.households.find((entry) => entry.id === props.householdId);
  const shop = state.shops.find((entry) => entry.id === props.shopId) ?? null;
  const code = state.asset.code;
  if (!household) {
    return null;
  }
  return (
    <div className="mx-auto w-full max-w-sm rounded-[2rem] border-[10px] border-slate-800 bg-white shadow-xl">
      <div className="mx-auto mt-2 h-1.5 w-16 rounded-full bg-slate-300" />
      <div className="space-y-4 p-4">
        <div className="text-center text-xs font-medium uppercase tracking-wide text-slate-500">{t(lang, "phoneTitle")}</div>
        <div className="rounded-lg bg-slate-50 p-3">
          <label htmlFor="pay-as" className="text-xs text-slate-500">
            {t(lang, "payAs")}
          </label>
          <select
            id="pay-as"
            value={household.id}
            onChange={(event) => {
              setReceipt(null);
              props.setHouseholdId(event.target.value);
            }}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
          >
            {state.households.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.id} · {entry.name[lang]} {entry.credential ? "" : `(${t(lang, "credentialNone")})`}
              </option>
            ))}
          </select>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-xs text-slate-500">{t(lang, "balance")}</span>
            <span className="font-mono text-xl font-semibold tabular-nums text-slate-900">
              {household.balance !== null ? amount(household.balance, code) : "—"}
            </span>
          </div>
          {household.credential ? (
            <div className="text-xs font-medium text-emerald-700">✓ {state.credentialType}</div>
          ) : (
            <div className="mt-1 text-xs text-amber-800">
              {t(lang, "phoneNoCredential")}{" "}
              <Link href={`/households?h=${household.id}`} className="underline">
                {t(lang, "phoneVerifyLink")}
              </Link>
            </div>
          )}
        </div>
        {receipt ? (
          <Done
            receipt={receipt}
            onAgain={() => {
              setReceipt(null);
              props.setShopId(null);
            }}
          />
        ) : shop ? (
          <Checkout
            key={`${household.id}-${shop.id}`}
            household={household}
            shop={shop}
            onPaid={setReceipt}
            onChangeShop={() => props.setShopId(null)}
          />
        ) : (
          <Scanner
            onScan={(text) => {
              setReceipt(null);
              props.onScan(text);
            }}
            error={props.scanError}
            setError={props.setScanError}
          />
        )}
      </div>
    </div>
  );
}

function Terminal(props: { shop: ShopView; onTap: () => void }) {
  const { state, lang } = useRelief();
  const { shop } = props;
  const code = state.asset.code;
  const payments = state.payments.filter((payment) => payment.shopId === shop.id && payment.status === "paid");
  return (
    <Card>
      <div className="flex gap-4">
        <button
          type="button"
          onClick={props.onTap}
          title={t(lang, "terminalTap")}
          className="shrink-0 rounded-lg border border-slate-200 p-1 transition hover:border-teal-500 hover:shadow"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/shop-qr/${shop.id}`} alt={shop.qr} width={112} height={112} className="size-28" />
        </button>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-slate-900">{shop.name[lang]}</h3>
          <div className="text-xs text-slate-500">{shop.place[lang]}</div>
          <div className="mt-1 font-mono text-[11px] text-slate-400">{shop.qr}</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-xs text-slate-500">{t(lang, "terminalReceived")}</span>
            <span className="font-mono text-lg font-semibold tabular-nums text-slate-900">
              {shop.balance !== null ? amount(shop.balance, code) : "—"}
            </span>
          </div>
          <div className="text-right">
            <AccountLink address={shop.wallet} />
          </div>
        </div>
      </div>
      <ul className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-sm">
        {payments.length ? (
          payments.slice(0, 4).map((payment) => (
            <li key={payment.id} className="flex items-center justify-between gap-2">
              <span className="text-slate-700">
                <span className="font-mono text-xs text-slate-500">{isoClock(payment.createdAt, lang)}</span> {payment.householdId}
              </span>
              <span className="flex items-center gap-2">
                <span className="font-mono font-semibold tabular-nums text-emerald-700">+{amount(payment.amount, code)}</span>
                <TxLink hash={payment.hash} />
              </span>
            </li>
          ))
        ) : (
          <li className="text-xs text-slate-400">{t(lang, "terminalEmpty")}</li>
        )}
      </ul>
    </Card>
  );
}

function defaultHousehold(households: HouseholdView[], wanted?: string): string {
  return (
    households.find((household) => household.id === wanted)?.id ??
    households.find((household) => household.credential && Number(household.balance) > 0)?.id ??
    households.find((household) => household.credential)?.id ??
    households[0]?.id ??
    ""
  );
}

export function Shelter(props: { selected?: string }) {
  const { state, lang } = useRelief();
  const [householdId, setHouseholdId] = useState(() => defaultHousehold(state.households, props.selected));
  const [shopId, setShopId] = useState<ShopId | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [phoneKey, setPhoneKey] = useState(0);

  const scan = (text: string) => {
    const shop = parseShopQr(text);
    if (!shop) {
      setScanError(t(lang, "scanNotShop"));
      return;
    }
    setScanError(null);
    setShopId(shop.id);
  };

  return (
    <div>
      <PageTitle title={t(lang, "shelterTitle")} intro={t(lang, "shelterIntro")} />
      {!state.shelterReady ? (
        <div className="mb-6 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-800">{t(lang, "shelterNotReady")}</div>
      ) : null}
      <div className="grid gap-8 lg:grid-cols-[380px_1fr]">
        <Phone
          key={phoneKey}
          householdId={householdId}
          setHouseholdId={setHouseholdId}
          shopId={shopId}
          setShopId={setShopId}
          scanError={scanError}
          setScanError={setScanError}
          onScan={scan}
        />
        <div>
          <h2 className="mb-3 text-base font-semibold text-slate-900">{t(lang, "terminalsTitle")}</h2>
          <div className="grid gap-4 xl:grid-cols-2">
            {state.shops.map((shop) => (
              <Terminal
                key={shop.id}
                shop={shop}
                onTap={() => {
                  setPhoneKey((value) => value + 1);
                  scan(shop.qr);
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
