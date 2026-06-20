# Cantina Status — Agglayer Findings

Last updated: 2026-06-19

---

## #483 — Stale L1 GER after `backwardLET()`

| Field | Value |
|-------|-------|
| Status | **Disputed** → In re-review |
| PoC | ✅ `StaleGERDrainE2E.test.ts` — 1 passing |
| Action | Wait for judge. Link this repo if they reply. |

---

## LBT Desync — `backwardLET()` burns LBT capacity

| Field | Value |
|-------|-------|
| Status | Separate from #483 (explicitly not duplicate in #483 report) |
| PoC | ✅ `LBTDesyncPoC.test.ts` — 1 passing |
| Action | Ensure submitted on Cantina if not already. Cross-link in #483 dispute. |

---

## #480 — Vault Bridge liquidity freeze

| Field | Value |
|-------|-------|
| Status | **Duplicate** of #289 (Disputed) |
| PoC | ✅ `VaultLossPoC.t.sol` — 1 passing |
| Action | Dispute duplicate — see `DISPUTE-GUIDE.md` |

---

## Priority

1. **#483** — wait (disputed, judge engaged)
2. **#480** — dispute duplicate
3. **LBT** — confirm Cantina submission status