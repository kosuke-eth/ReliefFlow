# Assumptions, threat model, and what a real deployment needs

ReliefFlow is a hackathon drill on XRPL Testnet. It shows that the eligibility check, the money lock, the trigger, the payout, and the return can all be enforced by the ledger rather than by a database. This note says what is real, what is simulated, and what would have to change before anyone used it for a real disaster.

## What is real and what is simulated

| Part | In this demo | Real or simulated |
| --- | --- | --- |
| Ledger | XRPL Testnet (network id 1); the client refuses any other network | Real ledger, test network |
| Credentials | XLS-70 `CredentialCreate` / `CredentialAccept` / `CredentialDelete` | Real transactions |
| Escrows | Token escrows (`TokenEscrow` amendment) with `Condition`, `FinishAfter`, `CancelAfter` | Real transactions |
| Oracle publication | `AccountSet` with the score and the fulfillments in memos | Real transactions |
| Settlement asset | RFT, a self-issued token with trust-line locking enabled | Test token, labeled in the UI |
| Shelter Pay | Holder-to-holder RFT Payment after a credential check; QR like SuzuPay | Real Testnet payment; no PIN / MFA (hackathon) |
| Government and digital ID | One account and a fixed table of mock IDs | Simulated |
| Households | Six synthetic people and addresses | Simulated |
| Damage inputs | Flooded area, river gauge, and report count are fixed drill values | Simulated |
| Rainfall | Open-Meteo archive, Hitoyoshi, 3–4 July 2020 | Real external data |
| Timings | 3-minute delay and 2-minute window | Shortened so a judge can watch them |

## Assumptions

- **The government registry is trusted.** Whoever controls the government account decides who is eligible. We assume a real issuer would be a public body whose address is published.
- **One credential type stands for "lives in the affected zone".** Age and damage severity come from the synthetic household table. In a real system those would be attested too (see below).
- **The oracle is a single key holder.** It holds one secret per programme per drill and publishes it when the score meets the threshold.
- **The score formula is public and simple.** It is a weighted sum, not a model. Anyone can recompute it from the published inputs.
- **Testnet close times are coarse.** Ledger close times are rounded to about 10 seconds, so deadlines resolve within roughly that margin. The UI clock is an estimate; the ledger decides.
- **The app server holds every seed.** That is acceptable for a drill with Testnet wallets and nothing else. Seeds stay in `.env.local` (or the Docker data volume), are never printed, and never reach the browser.

## Threat model

| Threat | What stops it | What is left |
| --- | --- | --- |
| Someone claims with another household's ID | The ID check refuses an ID that belongs to a different household, and the refusal is logged. No credential is issued. | The mock ID table is only as good as the real registry behind it. |
| A household outside the zone gets money | No credential is issued, and every donor reads the credential on the ledger before creating an escrow. | A donor that skips the check could still lock money for anyone; the ledger cannot force donors to be careful. |
| The same grant is paid twice | `EscrowFinish` consumes the escrow. A second attempt finds nothing to finish (`tecNO_TARGET`); the app checks the ledger first and refuses. | None at the ledger level. |
| A grant is paid before the disaster is confirmed | Every escrow carries a crypto-condition. Without the fulfillment, which only the oracle has, `EscrowFinish` fails. | Whoever holds the oracle key can open every escrow of that programme. |
| The slow tranche is paid early | `FinishAfter` on the escrow. The ledger rejects an early finish; the app refuses before submitting. | None at the ledger level. |
| Unclaimed money is stuck or taken | `CancelAfter`: after the deadline nobody can finish the escrow, and anyone can cancel it, which returns the tokens to the donor. The keeper does this every 2 seconds. | If no one runs a keeper, the money stays locked until someone does, but it can only go back to the donor. |
| Money reaches a wallet that was never verified | Escrows are created only for credentialed households. Households also turn on Deposit Authorization and pre-authorize the government credential. | We did not test whether a household that lost its credential can still finish an escrow it signs itself; we always present the credential and rely on the oracle key and the lock-time check. |
| The released key opens other drills | Each programme gets a new key in every drill. | Within one drill, one key opens every escrow of that programme, by design. |
| The rainfall API lies or is down | The source URL is shown, the value is stored with the assessment, and a fallback is marked as "recorded value". | One provider. A real oracle would use several. |
| A seed leaks | Testnet only; the client refuses other networks; seeds live in gitignored files only. | Anyone with the file controls every demo wallet. |

## What a real deployment needs

1. **A real credential issuer.** A public body (for example a municipality using My Number Card verification) issues credentials from a published address. Separate credential types for "elderly" or "home destroyed", issued by the bodies that know those facts, instead of a synthetic table.
2. **Households hold their own keys.** Wallets on the household's phone or with a trusted custodian, recovery for people who lose phones in a disaster, and an assisted mode at evacuation centres. The server must not hold household seeds.
3. **A decentralised oracle.** Several independent data providers (river gauges, JMA rainfall, satellite flood maps, municipal damage reports) and a threshold of signers, for example an M-of-N multi-signed oracle account, so no single party can release or withhold the key. Publish every input, not just the score.
4. **A real stablecoin.** RLUSD or a yen stablecoin once its issuer enables trust-line locking, plus off-ramps households can actually use.
5. **Real timings and an always-on keeper.** Days or weeks instead of minutes, and more than one independent keeper so returns never depend on one server.
6. **Privacy.** Credentials should carry no personal data on the ledger; addresses should not be linkable to identities by outsiders. Legal review under Japan's personal information law.
7. **Governance and audit.** Who can change rules, how disputes and appeals work, and an independent review of each programme's escrow parameters before it opens.
8. **Operations.** Monitoring, alerting when escrows fail to create, rate limits, and a tested plan for ledger or network outages during the disaster itself.
