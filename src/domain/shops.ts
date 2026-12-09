export type ShopId = "canteen" | "supplies" | "pharmacy";

export interface ShopItem {
  name: { en: string; ja: string };
  price: number;
}

export interface Shop {
  id: ShopId;
  name: { en: string; ja: string };
  place: { en: string; ja: string };
  seedEnv: string;
  items: ShopItem[];
}

export const QR_PREFIX = "RELIEFFLOW:SHOP:";
export const MAX_PAYMENT = 500;

/** Mock stalls at one evacuation shelter. They accept the relief token like a shop accepts SuzuPay points. */
export const SHOPS: readonly Shop[] = [
  {
    id: "canteen",
    name: { en: "Shelter Canteen", ja: "避難所食堂" },
    place: { en: "Gym, Riverside Elementary School", ja: "川岸小学校 体育館" },
    seedEnv: "XRPL_SHOP_CANTEEN_SEED",
    items: [
      { name: { en: "Hot meal set", ja: "温かい定食" }, price: 8 },
      { name: { en: "Onigiri ×2", ja: "おにぎり 2個" }, price: 3 },
      { name: { en: "Miso soup", ja: "味噌汁" }, price: 2 },
    ],
  },
  {
    id: "supplies",
    name: { en: "Daily Supplies Stall", ja: "生活用品の売店" },
    place: { en: "Entrance hall", ja: "玄関ホール" },
    seedEnv: "XRPL_SHOP_SUPPLIES_SEED",
    items: [
      { name: { en: "Blanket", ja: "毛布" }, price: 15 },
      { name: { en: "Water 2 L ×3", ja: "水 2L ×3本" }, price: 4 },
      { name: { en: "Phone charging", ja: "スマホ充電" }, price: 1 },
    ],
  },
  {
    id: "pharmacy",
    name: { en: "Pop-up Pharmacy", ja: "臨時薬局" },
    place: { en: "Room 2, ground floor", ja: "1階 2号室" },
    seedEnv: "XRPL_SHOP_PHARMACY_SEED",
    items: [
      { name: { en: "First-aid kit", ja: "救急セット" }, price: 12 },
      { name: { en: "Masks ×10", ja: "マスク 10枚" }, price: 3 },
      { name: { en: "Pain relief", ja: "鎮痛薬" }, price: 5 },
    ],
  },
];

export function shopById(id: string): Shop | undefined {
  return SHOPS.find((shop) => shop.id === id);
}

export function shopQrPayload(id: ShopId): string {
  return `${QR_PREFIX}${id}`;
}

export function parseShopQr(value: string): Shop | null {
  const text = value.trim();
  if (!text.toUpperCase().startsWith(QR_PREFIX)) {
    return null;
  }
  return shopById(text.slice(QR_PREFIX.length).toLowerCase()) ?? null;
}

/** Whole or two-decimal amounts between 0.01 and MAX_PAYMENT. */
export function parsePaymentAmount(value: unknown): number | null {
  const text = String(value ?? "").trim();
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(text)) {
    return null;
  }
  const amount = Number(text);
  return amount > 0 && amount <= MAX_PAYMENT ? amount : null;
}
