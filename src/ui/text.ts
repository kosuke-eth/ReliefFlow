import { shopById } from "../domain/shops";
import type { AuditView, EscrowStatus } from "../domain/state";
import { clock, type Lang } from "./format";

type Params = Record<string, string | number | null | undefined>;
type Line = string | ((params: Params) => string);
type Pair = { en: Line; ja: Line };

const UI = {
  tagline: {
    en: "Donors lock disaster relief on XRPL. Only credentialed households can claim, only after the damage oracle releases the key, and unclaimed money returns by itself.",
    ja: "寄付者は災害支援金をXRPLにロックします。受け取れるのは資格情報を持つ世帯だけ、被害オラクルが鍵を公開した後だけ。受け取られなかったお金は自動で寄付者に戻ります。",
  },
  navOverview: { en: "Overview", ja: "全体" },
  navDamage: { en: "Damage oracle", ja: "被害オラクル" },
  navHouseholds: { en: "Households", ja: "世帯" },
  navDesk: { en: "Relief desk", ja: "支援デスク" },
  navDonors: { en: "Donors", ja: "寄付者" },
  testnet: { en: "XRPL Testnet", ja: "XRPL テストネット" },
  testToken: { en: "Labeled test token", ja: "テスト用トークン" },
  presenter: { en: "Presenter mode", ja: "発表モード" },
  ledgerTime: { en: "Ledger time (JST)", ja: "台帳時刻 (JST)" },
  notConfigured: {
    en: "Testnet wallets are not set up. Run npm run setup, then restart.",
    ja: "テストネットのウォレットが未設定です。npm run setup を実行してから再起動してください。",
  },
  chainError: { en: "Ledger connection problem", ja: "台帳との接続に問題があります" },
  working: { en: "Waiting for the ledger…", ja: "台帳の確定を待っています…" },
  openTx: { en: "Open on Testnet", ja: "テストネットで開く" },
  dismiss: { en: "Dismiss", ja: "閉じる" },

  sinceAssessment: { en: "since damage assessment", ja: "被害判定から" },
  noAssessmentYet: { en: "No damage assessment yet", ja: "まだ被害判定はありません" },
  firstPaid: {
    en: (p) => `First grant paid ${p.time} after damage assessment`,
    ja: (p) => `被害判定から ${p.time} で最初の支援金を支払い`,
  },
  layersTitle: { en: "Four layers, all on the ledger", ja: "4つの層、すべて台帳上で" },
  layerEligibility: { en: "1 · Eligibility", ja: "1 · 受給資格" },
  layerEligibilityBody: {
    en: (p) => `${p.issued} of ${p.total} households hold the government credential. ${p.refused} refused.`,
    ja: (p) => `${p.total}世帯中 ${p.issued}世帯が政府の資格情報を保有。${p.refused}世帯は対象外。`,
  },
  layerLock: { en: "2 · Lock", ja: "2 · ロック" },
  layerLockBody: {
    en: (p) => `${p.count} escrows, ${p.total} locked against the credential.`,
    ja: (p) => `${p.count}件のエスクロー、計 ${p.total} を資格情報に対してロック。`,
  },
  layerOracle: { en: "3 · Oracle", ja: "3 · オラクル" },
  layerOracleBody: {
    en: (p) => (p.score === null ? "No score published yet." : `Score ${p.score}. ${p.keys} of 3 keys released.`),
    ja: (p) => (p.score === null ? "まだスコアは公開されていません。" : `スコア ${p.score}。鍵 3つ中 ${p.keys}つを公開。`),
  },
  layerClaim: { en: "4 · Claim and return", ja: "4 · 受け取りと返金" },
  layerClaimBody: {
    en: (p) => `${p.paid} paid to households. ${p.returned} returned to donors.`,
    ja: (p) => `世帯へ ${p.paid} を支払い。寄付者へ ${p.returned} を返金。`,
  },
  flowTitle: { en: "Where every token is right now", ja: "すべてのトークンの現在地" },
  flowDonor: { en: "Donor", ja: "寄付者" },
  flowLocked: { en: "Locked on ledger", ja: "台帳にロック中" },
  flowPaid: { en: "Paid to household", ja: "世帯へ支払い済み" },
  flowReturned: { en: "Returned to donor", ja: "寄付者へ返金済み" },
  flowEmpty: { en: "Nothing locked yet", ja: "まだロックはありません" },
  countdownTitle: { en: "NGO window", ja: "NGOの受け取り期限" },
  countdownOpen: {
    en: (p) => `Closes in ${p.time}. ${p.amount} not yet claimed.`,
    ja: (p) => `残り ${p.time}。未受け取り ${p.amount}。`,
  },
  countdownExpired: {
    en: (p) => `Window closed. Returning ${p.amount} to the NGO…`,
    ja: (p) => `期限切れ。${p.amount} をNGOへ返金しています…`,
  },
  countdownDone: {
    en: (p) => `Window closed. ${p.returned} returned to the NGO, ${p.paid} paid.`,
    ja: (p) => `期限終了。NGOへ ${p.returned} を返金、${p.paid} を支払い済み。`,
  },
  countdownIdle: { en: "Opens when the NGO locks its grants.", ja: "NGOが支援金をロックすると始まります。" },
  earlierLocked: {
    en: (p) => `${p.count} escrows from earlier drills are still locked; the keeper returns them when they expire.`,
    ja: (p) => `以前の訓練のエスクロー ${p.count}件がまだロック中です。期限が来るとキーパーが返金します。`,
  },

  damageTitle: { en: "Damage oracle", ja: "被害オラクル" },
  damageIntro: {
    en: "The oracle combines four signals into one score. It publishes the score on the ledger, and with it the key for every programme whose threshold the score meets.",
    ja: "オラクルは4つの指標を1つのスコアにまとめます。スコアを台帳に公開し、しきい値を満たしたプログラムの鍵も同時に公開します。",
  },
  inputFlood: { en: "Flooded area (%)", ja: "浸水面積 (%)" },
  inputGauge: { en: "River gauge (m)", ja: "河川水位 (m)" },
  inputRain: { en: "Rainfall, 2 days (mm)", ja: "2日間の降水量 (mm)" },
  inputReports: { en: "Damage reports", ja: "被害報告数" },
  rainSource: { en: "External data", ja: "外部データ" },
  rainLive: { en: "Fetched live from Open-Meteo", ja: "Open-Meteo からリアルタイム取得" },
  rainFallback: {
    en: "Open-Meteo unreachable — using the recorded value",
    ja: "Open-Meteo に接続できません — 記録済みの値を使用",
  },
  scorePreview: { en: "Score from these inputs", ja: "この入力でのスコア" },
  publishedScore: { en: "Published score", ja: "公開済みスコア" },
  publish: { en: "Publish assessment on the ledger", ja: "被害判定を台帳に公開" },
  thresholds: { en: "Programme keys", ja: "プログラムの鍵" },
  threshold: { en: (p) => `Opens at score ${p.min}`, ja: (p) => `スコア ${p.min} 以上で公開` },
  keySealed: { en: "Key held by the oracle", ja: "鍵はオラクルが保管中" },
  keyReleased: { en: (p) => `Key released at score ${p.score}`, ja: (p) => `スコア ${p.score} で鍵を公開` },
  keyNoGrants: {
    en: "Released as soon as this programme locks grants",
    ja: "このプログラムが支援金をロックするとすぐに公開",
  },
  condition: { en: "Escrow condition", ja: "エスクローの条件" },
  weight: { en: "weight", ja: "重み" },

  householdsTitle: { en: "Households", ja: "世帯" },
  householdsIntro: {
    en: "Six synthetic households. Five live in the flood zone; one lives on the hillside and must be refused.",
    ja: "架空の6世帯。5世帯は浸水区域に住み、1世帯は高台に住むため対象外です。",
  },
  colHousehold: { en: "Household", ja: "世帯" },
  colZone: { en: "Zone", ja: "地区" },
  colDamage: { en: "Damage", ja: "被害" },
  colCredential: { en: "Credential", ja: "資格情報" },
  colGrants: { en: "Grants", ja: "支援金" },
  zoneA: { en: "Zone A (flooded)", ja: "A地区 (浸水)" },
  zoneB: { en: "Zone B (hillside)", ja: "B地区 (高台)" },
  minor: { en: "Minor", ja: "一部損壊" },
  major: { en: "Major", ja: "大規模" },
  destroyed: { en: "Destroyed", ja: "全壊" },
  elderly: { en: (p) => `Elderly · ${p.age}`, ja: (p) => `高齢者 · ${p.age}歳` },
  age: { en: (p) => `Age ${p.age}`, ja: (p) => `${p.age}歳` },
  credentialHeld: { en: "Credential held", ja: "資格情報あり" },
  credentialNone: { en: "No credential", ja: "資格情報なし" },
  identityTitle: { en: "Digital ID check", ja: "デジタルIDの確認" },
  identityHint: {
    en: (p) => `Mock national ID for this household: ${p.id}`,
    ja: (p) => `この世帯の模擬マイナンバー: ${p.id}`,
  },
  verify: { en: "Check ID and issue credential", ja: "IDを確認して資格情報を発行" },
  credentialOnLedger: { en: "Credential on the ledger", ja: "台帳上の資格情報" },
  issuedBy: { en: "Issued by the mock government", ja: "模擬政府が発行" },
  wallet: { en: "Wallet", ja: "ウォレット" },
  balance: { en: "Balance", ja: "残高" },
  grantsTitle: { en: "Grants for this household", ja: "この世帯への支援金" },
  noGrants: { en: "No grants locked for this household.", ja: "この世帯にロックされた支援金はありません。" },
  claim: { en: "Claim", ja: "受け取る" },
  claimSecond: { en: "Try a second claim", ja: "もう一度受け取りを試す" },
  claimEarly: { en: "Try to claim now", ja: "今すぐ受け取りを試す" },
  paidAfter: {
    en: (p) => `Paid ${p.time} after damage assessment`,
    ja: (p) => `被害判定から ${p.time} で支払い`,
  },
  opensIn: { en: (p) => `Opens in ${p.time}`, ja: (p) => `あと ${p.time} で受け取り可能` },
  closesIn: { en: (p) => `Closes in ${p.time}`, ja: (p) => `期限まで ${p.time}` },
  notAllocated: {
    en: (p) => `Not allocated: ${p.reason}`,
    ja: (p) => `対象外: ${p.reason}`,
  },
  "reason.not-verified": { en: "no credential yet", ja: "資格情報がまだありません" },
  "reason.out-of-zone": { en: "outside the flood zone", ja: "浸水区域外" },
  "reason.not-in-category": { en: "not in this programme's category", ja: "このプログラムの対象外" },
  "reason.eligible": { en: "eligible", ja: "対象" },

  "status.waiting-key": { en: "Waiting for oracle key", ja: "オラクルの鍵待ち" },
  "status.opens-later": { en: "Locked until later", ja: "後日受け取り" },
  "status.claimable": { en: "Ready to claim", ja: "受け取り可能" },
  "status.paid": { en: "Paid", ja: "支払い済み" },
  "status.expired": { en: "Expired, returning", ja: "期限切れ・返金中" },
  "status.returned": { en: "Returned to donor", ja: "寄付者へ返金済み" },
  "status.failed": { en: "Not created", ja: "作成失敗" },

  deskTitle: { en: "Relief desk", ja: "支援デスク" },
  deskIntro: {
    en: "Run the drill in order. Every button writes real transactions to XRPL Testnet.",
    ja: "順番に訓練を進めます。どのボタンもXRPLテストネットに実際の取引を書き込みます。",
  },
  stepCredentials: { en: "Issue credentials", ja: "資格情報を発行" },
  stepCredentialsBody: {
    en: "The mock government checks each digital ID and issues an XRPL credential to every Zone A household.",
    ja: "模擬政府が各世帯のデジタルIDを確認し、A地区の全世帯にXRPLの資格情報を発行します。",
  },
  stepLock: { en: "Lock grants", ja: "支援金をロック" },
  stepLockBody: {
    en: "Each donor reads the credential on the ledger, then locks a conditional escrow for that household.",
    ja: "各寄付者は台帳上の資格情報を確認してから、その世帯への条件付きエスクローをロックします。",
  },
  stepReturn: { en: "Send back expired", ja: "期限切れを返金" },
  stepReturnBody: {
    en: "The keeper cancels expired escrows so tokens return to the donor. It also runs by itself every 2 seconds.",
    ja: "キーパーが期限切れのエスクローを取り消し、トークンを寄付者に戻します。2秒ごとに自動でも実行されます。",
  },
  startOver: { en: "Start over", ja: "最初からやり直す" },
  startOverConfirm: {
    en: "Start a new drill? Credentials are deleted on the ledger. Open escrows stay locked until they expire.",
    ja: "新しい訓練を始めますか？資格情報は台帳から削除されます。ロック中のエスクローは期限まで残ります。",
  },
  accounts: { en: "Ledger accounts", ja: "台帳アカウント" },
  government: { en: "Mock government (credential issuer)", ja: "模擬政府 (資格情報の発行者)" },
  oracle: { en: "Damage oracle", ja: "被害オラクル" },
  keeper: { en: "Keeper (returns expired grants)", ja: "キーパー (期限切れの返金)" },
  issuer: { en: "Test token issuer", ja: "テストトークン発行者" },
  logTitle: { en: "Audit log", ja: "監査ログ" },
  logEmpty: { en: "Nothing has happened in this drill yet.", ja: "この訓練ではまだ何も起きていません。" },

  donorsTitle: { en: "Donors", ja: "寄付者" },
  donorsIntro: {
    en: "Three donors, three rules. Every number below comes from escrows on the ledger.",
    ja: "3つの寄付者、3つのルール。以下の数字はすべて台帳上のエスクローに基づきます。",
  },
  colDonor: { en: "Donor", ja: "寄付者" },
  colAllocated: { en: "Allocated", ja: "割り当て" },
  colReleased: { en: "Released", ja: "支払い済み" },
  colLocked: { en: "Still locked", ja: "ロック中" },
  colExpired: { en: "Expired", ja: "期限切れ" },
  colReturned: { en: "Returned", ja: "返金済み" },
  total: { en: "Total", ja: "合計" },
  rule: { en: "Rule", ja: "ルール" },
  ruleMunicipal: {
    en: "Score ≥ 40. 50 / 100 / 150 by damage, +50 for elderly. Claimable at once.",
    ja: "スコア40以上。被害に応じて50/100/150、高齢者は+50。すぐに受け取り可能。",
  },
  rulePrefectural: {
    en: "Score ≥ 70. 200 major, 300 destroyed. Opens 3 minutes after locking (stands in for days).",
    ja: "スコア70以上。大規模200、全壊300。ロックの3分後に受け取り可能 (実際は数日)。",
  },
  ruleNgo: {
    en: "Score ≥ 80. 100 for elderly or destroyed homes. Must be claimed within 2 minutes.",
    ja: "スコア80以上。高齢者または全壊の世帯に100。2分以内に受け取りが必要。",
  },
  history: { en: "Escrows", ja: "エスクロー" },
  balanceAfterReturn: {
    en: (p) => `Donor balance ${p.before} → ${p.after}`,
    ja: (p) => `寄付者の残高 ${p.before} → ${p.after}`,
  },

  navShelter: { en: "Shelter Pay", ja: "避難所決済" },
  layerShelter: { en: "5 · Spend at the shelter", ja: "5 · 避難所で使う" },
  layerShelterBody: {
    en: (p) => `${p.count} payments, ${p.total} spent at shelter shops.`,
    ja: (p) => `避難所の店舗で ${p.count}件、計 ${p.total} を利用。`,
  },
  shelterTitle: { en: "Shelter Pay", ja: "避難所決済" },
  shelterIntro: {
    en: "Evacuees spend the relief they claimed at stalls inside the shelter. Scan the shop's QR code, enter the amount, and pay. Each payment is a real token Payment on XRPL Testnet from the household's wallet to the shop's wallet. Only households holding the government credential can pay.",
    ja: "避難者は受け取った支援金を避難所内の店舗で使えます。店舗のQRコードを読み取り、金額を入力して支払います。支払いはすべて、世帯のウォレットから店舗のウォレットへのXRPLテストネット上の実際のトークン送金です。政府の資格情報を持つ世帯だけが支払えます。",
  },
  shelterNotReady: {
    en: "Shop wallets are not set up. Run npm run setup:shelter, then restart.",
    ja: "店舗のウォレットが未設定です。npm run setup:shelter を実行してから再起動してください。",
  },
  phoneTitle: { en: "Evacuee's phone", ja: "避難者のスマートフォン" },
  payAs: { en: "Paying as", ja: "支払う世帯" },
  phoneNoCredential: {
    en: "This household has no credential yet, so it cannot pay. Verify its ID first.",
    ja: "この世帯はまだ資格情報を持っていないため支払えません。先にIDを確認してください。",
  },
  phoneVerifyLink: { en: "Open household", ja: "世帯を開く" },
  scanTitle: { en: "Scan the shop's QR code", ja: "店舗のQRコードを読み取る" },
  scanCamera: { en: "Use camera", ja: "カメラで読み取る" },
  scanStop: { en: "Stop camera", ja: "カメラを止める" },
  scanUpload: { en: "Upload QR image", ja: "QR画像をアップロード" },
  scanManual: { en: "Or enter the shop code", ja: "または店舗コードを入力" },
  scanUse: { en: "Use code", ja: "このコードを使う" },
  scanDemoHint: {
    en: "In this demo you can also tap a QR code on a shop terminal.",
    ja: "このデモでは、店舗端末のQRコードをタップしても読み取れます。",
  },
  scanLooking: { en: "Point the camera at the shop's QR code…", ja: "店舗のQRコードにカメラを向けてください…" },
  scanNotShop: {
    en: "This QR code is not a ReliefFlow shelter shop.",
    ja: "このQRコードは ReliefFlow の避難所店舗ではありません。",
  },
  scanNoCode: { en: "No QR code found in this image.", ja: "この画像にQRコードが見つかりません。" },
  scanNoCamera: {
    en: "The camera is not available. Upload an image or enter the code instead.",
    ja: "カメラを使用できません。画像のアップロードかコードの入力を使ってください。",
  },
  shopVerified: { en: "Shop verified", ja: "店舗を確認済み" },
  changeShop: { en: "Change shop", ja: "店舗を変更" },
  quickPick: { en: "Add items", ja: "商品を追加" },
  clearAmount: { en: "Clear", ja: "クリア" },
  amountLabel: { en: (p) => `Amount (${p.code})`, ja: (p) => `金額 (${p.code})` },
  amountInvalid: {
    en: (p) => `Enter an amount between 0.01 and ${p.max}.`,
    ja: (p) => `0.01 から ${p.max} までの金額を入力してください。`,
  },
  amountTooHigh: { en: "More than this household's balance.", ja: "この世帯の残高を超えています。" },
  balanceAfter: { en: (p) => `Balance after payment: ${p.amount}`, ja: (p) => `支払い後の残高: ${p.amount}` },
  payButton: { en: (p) => `Pay ${p.amount} to ${p.shop}`, ja: (p) => `${p.shop} に ${p.amount} を支払う` },
  payDone: { en: "Payment completed", ja: "支払いが完了しました" },
  payTo: { en: (p) => `to ${p.shop}`, ja: (p) => `${p.shop} へ` },
  payRemaining: { en: (p) => `Remaining balance: ${p.amount}`, ja: (p) => `残高: ${p.amount}` },
  payAgain: { en: "Make another payment", ja: "続けて支払う" },
  terminalsTitle: { en: "Shop terminals", ja: "店舗の端末" },
  terminalReceived: { en: "Received", ja: "受け取り額" },
  terminalEmpty: { en: "No payments yet.", ja: "まだ支払いはありません。" },
  terminalTap: { en: "Tap to scan with the phone", ja: "タップしてスマホで読み取る" },
  payShelterLink: { en: "Pay at the shelter", ja: "避難所で支払う" },
} satisfies Record<string, Pair>;

export type TextKey = keyof typeof UI;

function render(line: Line, params: Params): string {
  return typeof line === "function" ? line(params) : line;
}

export function t(lang: Lang, key: TextKey, params: Params = {}): string {
  return render((UI[key] as Pair)[lang], params);
}

export function statusText(lang: Lang, status: EscrowStatus): string {
  return t(lang, `status.${status}` as TextKey);
}

const NOTICES: Record<string, Pair> = {
  "identity.verified": {
    en: (p) => `${p.household}: ID matches. Credential issued and accepted on the ledger.`,
    ja: (p) => `${p.household}: IDが一致しました。資格情報を台帳で発行・承認しました。`,
  },
  "identity.already": {
    en: (p) => `${p.household} already holds the credential.`,
    ja: (p) => `${p.household} はすでに資格情報を持っています。`,
  },
  "identity.batch": {
    en: (p) => `${p.issued} credentials issued. The Zone B household was refused.`,
    ja: (p) => `資格情報を ${p.issued}件発行しました。B地区の世帯は対象外です。`,
  },
  "identity.unknown-household": { en: "Unknown household.", ja: "不明な世帯です。" },
  "identity.id-mismatch": {
    en: (p) => `${p.household}: this ID does not match the household. No credential issued.`,
    ja: (p) => `${p.household}: このIDは世帯と一致しません。資格情報は発行されません。`,
  },
  "identity.id-belongs-to-other": {
    en: (p) => `Refused: this ID belongs to ${p.other}. One ID, one household.`,
    ja: (p) => `拒否: このIDは ${p.other} のものです。1つのIDにつき1世帯です。`,
  },
  "identity.out-of-zone": {
    en: (p) => `${p.household} lives outside the flood zone. No credential, so no donor can lock money for it.`,
    ja: (p) => `${p.household} は浸水区域外です。資格情報がないため、どの寄付者も支援金をロックできません。`,
  },
  "lock.done": {
    en: (p) => `${p.count} escrows locked. Keys stay with the oracle until it publishes a score.`,
    ja: (p) => `エスクローを ${p.count}件ロックしました。スコアが公開されるまで鍵はオラクルが保管します。`,
  },
  "lock.doneReleased": {
    en: (p) => `${p.count} escrows locked. The oracle released ${p.keys} keys from the published score.`,
    ja: (p) => `エスクローを ${p.count}件ロックしました。公開済みスコアに基づきオラクルが鍵を ${p.keys}つ公開しました。`,
  },
  "lock.nothing": { en: "Every eligible grant is already locked.", ja: "対象の支援金はすべてロック済みです。" },
  "lock.noCredentials": {
    en: "No household holds a credential yet. Issue credentials first.",
    ja: "まだ資格情報を持つ世帯がありません。先に資格情報を発行してください。",
  },
  "lock.issuerBlocked": {
    en: (p) => `${p.asset} cannot be escrowed: its issuer has not enabled token locking.`,
    ja: (p) => `${p.asset} はエスクローできません。発行者がトークンのロックを許可していません。`,
  },
  "assess.done": {
    en: (p) => `Score ${p.score} published on the ledger. No new keys released.`,
    ja: (p) => `スコア ${p.score} を台帳に公開しました。新しい鍵の公開はありません。`,
  },
  "assess.released": {
    en: (p) => `Score ${p.score} published on the ledger with ${p.keys} programme keys.`,
    ja: (p) => `スコア ${p.score} と ${p.keys}つのプログラムの鍵を台帳に公開しました。`,
  },
  "claim.paid": {
    en: (p) => `${p.household} received ${p.amount} ${p.code}. The escrow is finished on the ledger.`,
    ja: (p) => `${p.household} が ${p.amount} ${p.code} を受け取りました。エスクローは台帳上で完了しました。`,
  },
  "claim.duplicate": {
    en: "Refused: this grant was already paid. The escrow no longer exists on the ledger, so it cannot pay twice.",
    ja: "拒否: この支援金は支払い済みです。エスクローは台帳上に存在しないため、二重に支払われることはありません。",
  },
  "claim.alreadyReturned": {
    en: "Refused: this grant expired and was returned to the donor.",
    ja: "拒否: この支援金は期限切れで寄付者に返金されました。",
  },
  "claim.failed": { en: "This escrow was never created.", ja: "このエスクローは作成されていません。" },
  "claim.noKey": {
    en: "Refused: the oracle has not released this programme's key. The escrow cannot open without it.",
    ja: "拒否: オラクルがこのプログラムの鍵をまだ公開していません。鍵がなければエスクローは開きません。",
  },
  "claim.noCredential": {
    en: "Refused: this household no longer holds the credential.",
    ja: "拒否: この世帯は資格情報を持っていません。",
  },
  "claim.notYet": {
    en: (p) => `Refused: this tranche opens in ${clock(Number(p.seconds))}. The ledger enforces the date.`,
    ja: (p) => `拒否: この支援金はあと ${clock(Number(p.seconds))} で受け取れます。日時は台帳が管理しています。`,
  },
  "claim.expired": {
    en: "Refused: the claim window has closed. The money goes back to the donor.",
    ja: "拒否: 受け取り期限が過ぎました。お金は寄付者に戻ります。",
  },
  "claim.unknown": { en: "Unknown grant.", ja: "不明な支援金です。" },
  "keeper.returned": {
    en: (p) => `${p.count} expired escrows cancelled. Tokens are back with the donors.`,
    ja: (p) => `期限切れのエスクロー ${p.count}件を取り消しました。トークンは寄付者に戻りました。`,
  },
  "keeper.nothing": { en: "Nothing has expired yet.", ja: "期限切れのものはまだありません。" },
  "reset.done": {
    en: (p) => `New drill started. Credentials deleted on the ledger. ${p.stillLocked} older escrows wait for the keeper.`,
    ja: (p) => `新しい訓練を始めました。資格情報は台帳から削除しました。古いエスクロー ${p.stillLocked}件はキーパーを待っています。`,
  },
  "config.missing": {
    en: (p) => `Missing configuration: ${p.name}. Run npm run setup.`,
    ja: (p) => `設定がありません: ${p.name}。npm run setup を実行してください。`,
  },
  "config.accountGone": {
    en: "A Testnet account no longer exists (Testnet was reset). Run npm run setup -- --force.",
    ja: "テストネットのアカウントが存在しません (テストネットがリセットされました)。npm run setup -- --force を実行してください。",
  },
  "ledger.rejected": {
    en: (p) => `The ledger rejected ${p.step}: ${p.engine}`,
    ja: (p) => `台帳が ${p.step} を拒否しました: ${p.engine}`,
  },
  "ledger.notTestnet": {
    en: "Refusing to connect: this is not XRPL Testnet.",
    ja: "接続を拒否: XRPLテストネットではありません。",
  },
  "ledger.noCloseTime": { en: "The ledger did not report a close time.", ja: "台帳がクローズ時刻を返しませんでした。" },
  "payment.paid": {
    en: (p) => `${p.household} paid ${p.amount} ${p.code} at ${p.shopName}.`,
    ja: (p) => `${p.household} が ${p.shopName} で ${p.amount} ${p.code} を支払いました。`,
  },
  "payment.noCredential": {
    en: (p) => `Refused: ${p.household} does not hold the credential, so it cannot pay at the shelter.`,
    ja: (p) => `拒否: ${p.household} は資格情報を持っていないため、避難所で支払えません。`,
  },
  "payment.insufficient": {
    en: (p) => `Refused: the balance is only ${p.balance} ${p.code}.`,
    ja: (p) => `拒否: 残高は ${p.balance} ${p.code} しかありません。`,
  },
  "payment.badAmount": {
    en: "Enter an amount between 0.01 and 500.",
    ja: "0.01 から 500 までの金額を入力してください。",
  },
  "payment.unknownShop": { en: "Unknown shop.", ja: "不明な店舗です。" },
  "payment.unknownHousehold": { en: "Unknown household.", ja: "不明な世帯です。" },
  "payment.badKey": { en: "The payment request is missing its idempotency key.", ja: "支払いリクエストに冪等キーがありません。" },
  "payment.keyReused": {
    en: "This payment key was already used for a different payment.",
    ja: "この支払いキーは別の支払いですでに使われています。",
  },
  "payment.failed": {
    en: (p) => `The ledger rejected the payment: ${p.engine}`,
    ja: (p) => `台帳が支払いを拒否しました: ${p.engine}`,
  },
  raw: { en: (p) => String(p.text), ja: (p) => String(p.text) },
};

export function noticeText(lang: Lang, code: string, params: Params = {}): string {
  const pair = NOTICES[code];
  const shopName = params.shop ? shopById(String(params.shop))?.name[lang] : undefined;
  return pair ? render(pair[lang], { shopName, ...params }) : code;
}

export function auditText(lang: Lang, entry: AuditView, programmeName: (id: string) => string, code: string): string {
  const d = entry.data;
  const p = d.programme ? programmeName(String(d.programme)) : "";
  const ja = lang === "ja";
  switch (entry.kind) {
    case "credential-issued":
      return ja ? `${d.household} に資格情報を発行` : `Credential issued to ${d.household}`;
    case "credential-refused":
      return ja ? `${d.household} は浸水区域外のため資格情報なし` : `${d.household} refused: outside the flood zone`;
    case "identity-failed":
      return d.reason === "id-belongs-to-other"
        ? ja
          ? `${d.household} の確認を拒否: ID は ${d.other} のもの`
          : `${d.household} refused: the ID belongs to ${d.other}`
        : ja
          ? `${d.household} の確認を拒否: ID が一致しない`
          : `${d.household} refused: ID does not match`;
    case "assessed":
      return ja
        ? `被害スコア ${d.score} を公開 (降水量 ${d.rainfall} mm${d.live ? "、Open-Meteo" : "、記録値"})`
        : `Damage score ${d.score} published (rainfall ${d.rainfall} mm${d.live ? ", Open-Meteo" : ", recorded value"})`;
    case "locked":
      return ja ? `${p}: ${d.household} に ${d.amount} ${code} をロック` : `${p} locked ${d.amount} ${code} for ${d.household}`;
    case "lock-failed":
      return ja ? `${p}: ${d.household} へのロック失敗 (${d.reason})` : `${p} could not lock for ${d.household} (${d.reason})`;
    case "key-released":
      return ja
        ? `${p} の鍵を公開 (スコア ${d.score} ≥ ${d.threshold})`
        : `${p} key released (score ${d.score} ≥ ${d.threshold})`;
    case "claimed":
      return ja
        ? `${d.household} が ${p} から ${d.amount} ${code} を受け取り${d.elapsed !== null ? ` (被害判定から ${clock(Number(d.elapsed))})` : ""}`
        : `${d.household} claimed ${d.amount} ${code} from ${p}${d.elapsed !== null ? ` (${clock(Number(d.elapsed))} after damage assessment)` : ""}`;
    case "claim-refused":
      return `${d.household} · ${p}: ${noticeText(lang, String(d.reason), d)}`;
    case "returned":
      return ja
        ? `期限切れ: ${d.household} 分の ${d.amount} ${code} を ${p} に返金`
        : `Expired: ${d.amount} ${code} for ${d.household} returned to ${p}`;
    case "shop-paid": {
      const shop = shopById(String(d.shop))?.name[lang] ?? d.shop;
      return ja
        ? `${d.household} が ${shop} で ${d.amount} ${code} を支払い (残高 ${d.balance})`
        : `${d.household} paid ${d.amount} ${code} at ${shop} (balance ${d.balance})`;
    }
    case "shop-refused": {
      const shop = shopById(String(d.shop))?.name[lang] ?? d.shop;
      return `${d.household} · ${shop}: ${noticeText(lang, String(d.reason), { ...d, code })}`;
    }
    case "reset":
      return ja ? "新しい訓練を開始" : "New drill started";
    default:
      return entry.kind;
  }
}
