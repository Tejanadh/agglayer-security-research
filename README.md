# Agglayer Security Research — Cantina June 2026

Three vulnerabilities in the Agglayer stack (Polygon): cross-layer stale GER claims, LBT capacity desync on emergency rollback, and Vault Bridge liquidity freeze on yield vault loss.

**Researcher:** [Tejanadh](https://github.com/Tejanadh) · tejanadh927@gmail.com · [@TEJANadh10](https://x.com/TEJANadh10)

---

## Findings

| # | Title | Cantina | PoC | Deep Dive |
|---|-------|---------|-----|-----------|
| **483** | Unclaimed L1 exits claimable after L2 `backwardLET()` | **Disputed** → re-review | ✅ 1/1 | [findings/483-agglayer-stale-ger.md](findings/483-agglayer-stale-ger.md) |
| **LBT** | `backwardLET()` permanently burns Local Balance Tree capacity | Submitted (L2) | ✅ 1/1 | [findings/lbt-desync-backwardlet.md](findings/lbt-desync-backwardlet.md) |
| **480** | Vault Bridge freeze on yield vault loss > slippage buffer | **Duplicate** of #289 | ✅ 1/1 | [findings/480-vault-bridge-liquidity-freeze.md](findings/480-vault-bridge-liquidity-freeze.md) |

All three share a theme: **Agglayer emergency recovery paths are incomplete** — rollback/fix on one layer leaves stale state or blocked operations elsewhere.

---

## Quick PoC Commands

### #483 — Stale GER (agglayer-contracts, Hardhat)

```bash
git clone https://github.com/agglayer/agglayer-contracts.git
cd agglayer-contracts && npm install
cp pocs/agglayer/StaleGERDrainE2E.test.ts test/
npx hardhat test test/StaleGERDrainE2E.test.ts
# Expected: 1 passing
```

### LBT Desync (agglayer-contracts, Hardhat)

```bash
cp pocs/agglayer/LBTDesyncPoC.test.ts test/
npx hardhat test test/LBTDesyncPoC.test.ts
# Expected: 1 passing
```

### #480 — Vault Bridge Freeze (vault-bridge, Foundry)

```bash
git clone https://github.com/agglayer/vault-bridge.git
cd vault-bridge
cp VaultLossPoC.t.sol test/   # from this repo's pocs/vault-bridge/
forge test --match-contract VaultLossPoC -vv
# Expected: 1 passing
```

---

## Executive Summary

### #483 — Stale L1 GER (strongest case, disputed)

`backwardLET()` removes L2 exit leaves. L1 `globalExitRootMap` is append-only. Unclaimed exits remain claimable on L1 against stale roots forever.

### LBT Desync — L2 capacity burn

Same `backwardLET()` path debits `localBalanceTree` on bridge-out but never credits it back on rollback. Future bridge-outs blocked until privileged `setLocalBalanceTree()`.

### #480 — Vault Bridge liquidity freeze

>1% yield vault loss triggers `ExcessiveYieldVaultSharesBurned`. ~90% of TVL frozen until admin raises slippage. No loss-acknowledgment path.

---

## Repo Structure

```
├── README.md
├── STATUS.md
├── DISPUTE-GUIDE.md
├── findings/
│   ├── 483-agglayer-stale-ger.md
│   ├── lbt-desync-backwardlet.md
│   └── 480-vault-bridge-liquidity-freeze.md
└── pocs/
    ├── agglayer/
    │   ├── StaleGERDrainE2E.test.ts
    │   ├── StaleGERDrainPoC.test.ts
    │   └── LBTDesyncPoC.test.ts
    └── vault-bridge/
        └── VaultLossPoC.t.sol
```

---

## Mainnet Contracts

| Contract | Address |
|----------|---------|
| AgglayerGER (L1) | `0x580bda1e7A0CFAe92Fa7F6c20A3794F169CE3CFb` |
| AgglayerBridge (L1) | `0x2a3DD3EB832aF982ec71669E178424b10Dca2EDe` |
| Agglayer Rollup Manager | `0x5132A183E9F3CB7C848b0AAC5Ae0c4f0491B7aB2` |

---

## License

MIT. Upstream protocol code under respective licenses.