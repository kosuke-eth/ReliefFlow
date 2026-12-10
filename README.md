# ReliefFlow

**Programmable, time-bound disaster relief on XRPL Testnet.**

Donors lock relief money on the ledger. Only households with a government credential can receive it. It opens only after a damage oracle publishes a score that meets the donor's threshold. Money left unclaimed when the window closes returns to the donor by itself. Claimed relief can then be spent at shelter shops.

XRPL Hackathon at Blockchain Kaigi 2026 · Testnet only · synthetic data · labeled test token (RFT)

[日本語は下へ](#reliefflow-日本語)

## Demo video

[![ReliefFlow demo video](https://img.youtube.com/vi/5BrOFG-lR8Y/maxresdefault.jpg)](https://youtu.be/5BrOFG-lR8Y)

**▶ [Watch on YouTube](https://youtu.be/5BrOFG-lR8Y)**

## How it works (all on the ledger)

1. **Eligibility** — A mock government checks each digital ID and issues an XRPL Credential to households in the flood zone. One ID, one household. Outside the zone: refused.
2. **Lock** — Each donor reads the credential on the ledger, then creates a conditional token escrow.
3. **Oracle** — The damage score is published on the ledger with the keys for every programme whose threshold is met. Rainfall comes from live Open-Meteo data.
4. **Claim and return** — The household claims with the key and its credential. A second claim cannot succeed. After the deadline, unclaimed money returns to the donor.
5. **Shelter Pay** — Like SuzuPay: spend claimed RFT at shelter shops with a real XRPL Payment.

![Overview](docs/app-overview.png)

## Run

```bash
docker compose up
```

Open http://localhost:3000

Without Docker:

```bash
npm install
npm run setup
npm run build
npm start
```

Use `?present=1` for presenter mode. The UI is English and Japanese.

## Rules

Six households: five in flooded Zone A, one on the Zone B hillside. Age 65+ counts as elderly.

| Donor | Score | Rule |
| --- | --- | --- |
| City A | ≥ 40 | Fast emergency grant by damage severity |
| Prefectural Authority | ≥ 70 | Rebuilding tranche; opens 3 minutes after lock (stands in for days) |
| International Relief NGO | ≥ 80 | Elderly or destroyed homes only; claim within 2 minutes |

Settlement uses **RFT**, a labeled test token. Official Testnet RLUSD cannot be escrowed yet because its issuer has not enabled trust-line locking. Switch with `RELIEF_ASSET=rlusd` when that changes.

Assumptions, threat model, and what a real deployment needs: [NOTE.md](NOTE.md)

---

## ReliefFlow (日本語)

**XRPL テストネット上で動く、条件付き・期限付きの災害支援金。**

寄付者は支援金を台帳にロックします。受け取れるのは政府の資格情報を持つ世帯だけ。被害オラクルのスコアがしきい値を超えたときだけ開き、期限までに受け取られなかったお金は自動で寄付者に戻ります。受け取った支援金は、避難所の売店でも使えます。

XRPL Hackathon at Blockchain Kaigi 2026 · テストネットのみ · 架空のデータ · ラベル付きテスト用トークン (RFT)

## デモ動画

[![ReliefFlow デモ動画](https://img.youtube.com/vi/5BrOFG-lR8Y/maxresdefault.jpg)](https://youtu.be/5BrOFG-lR8Y)

**▶ [YouTube で見る](https://youtu.be/5BrOFG-lR8Y)**

## 仕組み (すべて台帳上)

1. **受給資格** — 模擬政府がデジタルIDを確認し、浸水区域の世帯に XRPL Credential を発行します。1つのIDにつき1世帯。区域外は対象外です。
2. **ロック** — 寄付者は台帳上の資格情報を確認してから、条件付きトークンエスクローを作成します。
3. **オラクル** — 被害スコアを台帳に公開し、しきい値を満たしたプログラムの鍵も同時に公開します。降水量は Open-Meteo の実データです。
4. **受け取りと返金** — 世帯は鍵と資格情報で受け取ります。二重受け取りはできません。期限後は自動で寄付者に戻ります。
5. **避難所決済** — SuzuPay と同じ流れで、受け取った RFT を避難所の売店に支払います。実際の XRPL Payment です。

![全体画面](docs/app-overview.png)

## 起動

```bash
docker compose up
```

http://localhost:3000 を開きます。

Docker なしの場合:

```bash
npm install
npm run setup
npm run build
npm start
```

`?present=1` で発表モード。画面は日本語と英語に対応しています。

## ルール

6世帯: A地区 (浸水) 5世帯 + B地区 (高台) 1世帯。65歳以上を高齢者とします。

| 寄付者 | スコア | 内容 |
| --- | --- | --- |
| A市 | ≥ 40 | 被害に応じた緊急支援。すぐに受け取り可能 |
| 県災害対策局 | ≥ 70 | 再建支援。ロックの3分後に開く (実際は数日) |
| 国際支援NGO | ≥ 80 | 高齢者・全壊世帯向け。2分以内に受け取り |

決済トークンは **RFT** (ラベル付きテスト用) です。公式 RLUSD は発行者がトークンロックを許可していないため、今はエスクローできません。`RELIEF_ASSET=rlusd` で切り替え可能です。

前提条件・脅威モデル・本番運用に必要なことは [NOTE.md](NOTE.md) にまとめています。
