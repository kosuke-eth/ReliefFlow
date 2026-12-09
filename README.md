# ReliefFlow

**Programmable, time-bound disaster relief on XRPL Testnet.**
Donors lock relief money on the ledger. Only households holding a government credential can receive it, only after a damage oracle publishes a score that meets the donor's threshold, and anything left unclaimed when the window closes goes back to the donor on its own.

XRPL Hackathon at Blockchain Kaigi 2026 · Testnet only · synthetic data · settlement in a labeled test token (RFT)

![Overview](docs/overview.png)

## Demo video

**[Watch the demo video (`demo/reliefflow-demo.mp4`, 11 min, 22 MB)](demo/reliefflow-demo.mp4)**, a full drill recorded live on XRPL Testnet: a stolen ID refused, credentials issued, grants locked, a claim refused before the oracle key, the damage score published, grants paid, a second claim refused, the slow tranche held back, and the NGO's unclaimed grants expiring and returning to the donor on screen.

## Submission checklist

| Asked for | Where |
| --- | --- |
| Eligibility on the ledger: government credential, donors lock only against it, oracle releases the key at a damage threshold | [The four layers](#the-four-layers-all-on-the-ledger), `src/server/relief.ts`, `src/ledger/` |
| 5–10 households with an out-of-zone case, elderly category, severity tiers, duplicate-claim rejection | [Rules](#rules), `src/domain/` (unit-tested with `npm test`) |
| Fast small grant, slow large tranche | Municipal grant opens at once; prefectural tranche uses `FinishAfter` |
| An external data source | Live Open-Meteo rainfall in the damage score |
| Assumptions, threat model, what a real deployment needs | [NOTE.md](NOTE.md) |
| One-command start | `docker compose up` ([Run it](#run-it)) |
| 3–5 minute demo video in the repo, with a live expiry and return | [demo/reliefflow-demo.mp4](demo/reliefflow-demo.mp4) (runs 11 minutes) |
| Expiry countdown with seconds, 2-second polling near deadlines, money-flow lanes, elapsed time since damage assessment, donor comparison table, presenter mode | Overview, Donors, `?present=1` |
| Asset switchable by environment variable | `RELIEF_ASSET=rft` or `rlusd` ([Settlement asset](#settlement-asset)) |

## The four layers, all on the ledger

1. **Eligibility.** A mock government account checks each household's mock digital ID and issues an XRPL **Credential** (`RELIEFFLOW_FLOOD_ZONE_A`). The household accepts it. One ID maps to one household; a household outside the flood zone gets no credential.
2. **Lock.** Each donor reads the credential on the ledger and only then creates a **token escrow** to that household, with a crypto-condition, a deadline (`CancelAfter`) and, for the slow tranche, an opening time (`FinishAfter`).
3. **Oracle.** The damage oracle scores the event from four inputs, one of them live rainfall from the Open-Meteo archive. It publishes the score in a memo on the ledger and, for every programme whose threshold the score meets, the **fulfillment** that opens that programme's escrows.
4. **Claim and return.** The household finishes its escrow with the fulfillment and its credential. A second claim fails because the escrow no longer exists. After the deadline, a keeper cancels what is left and the tokens return to the donor.

## Run it

**With Docker (one command):**

```bash
docker compose up
```

Open http://localhost:3000. On the first start the container creates and funds 13 Testnet wallets from the faucet (about a minute) and stores their seeds in its data volume. If a `.env.local` from `npm run setup` exists, the container uses those wallets instead.

**Without Docker** (Node 22.5 or newer):

```bash
npm install
npm run setup        # funds Testnet wallets, writes .env.local (seeds are never printed)
npm run build
npm start            # or: npm run dev
```

## Demo drill

| Step | Where | What happens on the ledger |
| --- | --- | --- |
| 1 | Households → H-003, type `JP-SYN-H001` | Refused: the ID belongs to H-001. Nothing is written. |
| 2 | Relief desk → Issue credentials | `CredentialCreate` + `CredentialAccept` for H-001…H-005. H-006 (Zone B) is refused. |
| 3 | Relief desk → Lock grants | 12 `EscrowCreate`, each after a credential read. The NGO's 2-minute window starts. |
| 4 | Households → Claim (before step 5) | Refused: the oracle has not released the key. |
| 5 | Damage oracle → Publish | Oracle `AccountSet` with the score (89) and three programme keys in memos. |
| 6 | Households → H-002 → Claim | `EscrowFinish` with fulfillment and `CredentialIDs`. "Paid 0:10 after damage assessment". |
| 7 | Same grant → Try a second claim | Refused: already paid, the escrow is gone. |
| 8 | Overview | NGO countdown reaches zero; the keeper's `EscrowCancel` returns unclaimed NGO grants within about 20 seconds. |
| 9 | Donors | Allocated, released, still locked, expired, and returned per donor, with a total row. |

`npm run demo:prepare` starts a clean drill. `npm run demo:cycle` runs every step above without a browser and prints the result. `npm run demo:topup` sends donors more RFT after many rehearsals. Add `?present=1` to any URL for presenter mode, which hides **Start over** and the early-claim button on the slow tranche (`?present=0` turns it off). Every page has English and 日本語.

## Rules

Six synthetic households: five in flooded Zone A, one on the Zone B hillside. Elderly means 65 or older.

| Donor | Opens at score | Amounts | Timing |
| --- | --- | --- | --- |
| City A Municipal Government | 40 | minor 50 · major 100 · destroyed 150, +50 elderly | claimable at once, 24 h window |
| Prefectural Disaster Authority | 70 | major 200 · destroyed 300 | opens 3 min after locking (stands in for days) |
| International Relief NGO | 80 | 100 for elderly or destroyed homes | must be claimed within 2 min |

The damage score is a published weighted formula: flooded area 40 %, river gauge 25 % (full at 8 m), two-day rainfall 20 % (full at 200 mm), damage reports 15 % (full at 20). The rainfall comes from the [Open-Meteo archive](https://archive-api.open-meteo.com/v1/archive?latitude=32.21&longitude=130.76&start_date=2020-07-03&end_date=2020-07-04&daily=precipitation_sum&timezone=Asia%2FTokyo) for Hitoyoshi during the July 2020 Kuma River flood (214.6 mm). If the API cannot be reached, the recorded value is used and the page says so.

## Settlement asset

The settlement asset is **RFT, a self-issued test token**, labeled as such everywhere in the UI. Official Testnet RLUSD cannot be put in a token escrow today because its issuer has not enabled trust-line locking (`lsfAllowTrustLineLocking`). The asset is a switch: `RELIEF_ASSET=rlusd` points the app at official RLUSD, and locking will work as soon as the issuer allows it. The app checks the issuer flag before locking and explains the refusal if it is missing.

## Layout

```
src/domain   rules, households, damage score, rainfall parsing (pure, unit-tested)
src/ledger   Testnet-only client, credentials, crypto-condition keys, asset switch
src/server   drill flow, SQLite audit store, keeper
src/app      Next.js pages and API routes
src/ui       English/Japanese UI
scripts      setup, demo:prepare, demo:cycle, demo:reset
```

`npm test` runs the rule tests. [NOTE.md](NOTE.md) covers assumptions, the threat model, and what a real deployment would need.

---

## 日本語の概要

ReliefFlow は XRPL テストネット上の、条件付き・期限付きの災害支援金の仕組みです。

1. **受給資格**: 模擬政府が模擬マイナンバーを確認し、浸水区域 (A地区) の世帯に XRPL の資格情報 (Credential) を発行します。1つのIDにつき1世帯、区域外の世帯には発行しません。
2. **ロック**: 寄付者は台帳上で資格情報を確認してから、その世帯へのトークンエスクローを作成します。
3. **オラクル**: 被害オラクルが Open-Meteo の実際の降水量を含む4つの指標からスコアを算出し、台帳に公開します。しきい値を満たしたプログラムの鍵も同時に公開されます。
4. **受け取りと返金**: 世帯は鍵と資格情報でエスクローを受け取ります。二重の受け取りはできません。期限が過ぎると、残った支援金は自動で寄付者に戻ります。

デモ動画: [demo/reliefflow-demo.mp4](demo/reliefflow-demo.mp4)。前提条件・脅威モデル・本番運用に必要なことは [NOTE.md](NOTE.md) にまとめています。

起動は `docker compose up` の1コマンドです (http://localhost:3000)。決済にはラベル付きのテスト用トークン RFT を使います。公式 RLUSD は発行者がトークンのロックを許可していないため、現時点ではエスクローできません。`RELIEF_ASSET=rlusd` で切り替えられます。
