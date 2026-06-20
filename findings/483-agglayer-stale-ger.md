# Finding #483 — Unclaimed L1 Exits Remain Claimable After L2 Emergency Rollback

**Program:** Agglayer by Polygon · **Cantina:** #483 · **Status:** Disputed (in re-review)  
**Severity filed:** High (L: Medium, I: High) · **Target:** `AgglayerGER` + `AgglayerBridge`

---

## TL;DR

`backwardLET()` rolls back L2 bridge-out leaves. L1 `globalExitRootMap` is append-only and never deletes old GERs. `AgglayerBridge._verifyLeaf()` accepts any historical GER. Unclaimed exits from rolled-back state remain L1-settleable forever.

---

## Root Cause

### L1: append-only GER registry

```solidity
// AgglayerGER.sol — once written, never deleted
if (globalExitRootMap[newGlobalExitRoot] == 0) {
    globalExitRootMap[newGlobalExitRoot] = lastBlockHash;
}
```

### L1 bridge: existence check only

```solidity
// AgglayerBridge._verifyLeaf()
uint256 blockHashGlobalExitRoot = globalExitRootManager.globalExitRootMap(
    GlobalExitRootLib.calculateGlobalExitRoot(mainnetExitRoot, rollupExitRoot)
);
if (blockHashGlobalExitRoot == 0) revert GlobalExitRootInvalid();
// Does NOT require rollupExitRoot == current lastRollupExitRoot
```

### L2: rollback updates L2 only

`backwardLET()` sets `depositCount` lower and calls `globalExitRootManager.updateExitRoot(newLER)` on L2. L1 learns about rollback only when the next pessimistic proof adds `GER_new`. `GER_old` stays in `globalExitRootMap` permanently.

### Asymmetry: L2 can remove, L1 cannot

`AgglayerGERL2.removeGlobalExitRoots()` deletes L2 map entries. **No equivalent exists on L1 `AgglayerGER`.**

---

## Attack / Failure Sequence

1. L2 `bridgeMessage()` / `bridgeAsset()` → leaf in LET, `depositCount = N`
2. Pessimistic proof verified → `GER_old` recorded on L1
3. Beneficiary has **not** claimed on L1 (normal: waits for finality, batches claims)
4. Emergency: `backwardLET()` on L2 → `depositCount` reduced, leaf removed from L2 LET
5. Next proof → `GER_new` on L1; `GER_old` **still valid**
6. `claimMessage(…, rollupExitRootOld)` on L1 → **succeeds**, pays destination
7. `claimMessage(…, rollupExitRootNew)` → `InvalidSmtProof` (leaf not in new tree)

**Not double-claim:** nullifier unset if never claimed before rollback. This is a delayed first claim against stale state.

---

## PoC (verified locally)

```bash
npx hardhat test test/StaleGERDrainE2E.test.ts
# 1 passing (12s)
```

| Step | Assertion |
|------|-----------|
| [1] | L2 bridge-out → GER on L1 |
| [2] | Real `backwardLET()` → L2 `depositCount = 0` |
| [3] | `globalExitRootMap(GER_old) != 0` after rollback |
| [4] | Claim with stale root succeeds, 10 ETH paid |
| [5] | Claim with new root reverts `InvalidSmtProof` |

File: `pocs/agglayer/StaleGERDrainE2E.test.ts`

---

## Why Polygon's Rejection Fails

| Their claim | Counter-evidence |
|-------------|------------------|
| "By design / informational" | L2 has removal machinery; L1 doesn't — incomplete design, not documented intent |
| "L2 `removeGlobalExitRoots` handles rollback" | L2-only; L1 `globalExitRootMap` unaffected |
| "Stop sequencer before `backwardLET`" | Undocumented; aggkit runbook never mentions `backwardLET` or stopping sequencer |
| "L1 pause is deliberate" | Nuclear — halts **all** chains; temporary; doesn't delete stale GERs |
| "Unprivileged attacker can't trigger" | True for rollback; **anyone** can claim on L1 once rollback happens |

---

## Industry Comparison

| System | Stale-root claims after rollback? |
|--------|-----------------------------------|
| **Agglayer** | Yes — append-only `globalExitRootMap` |
| **Arbitrum** | No — prove message in finalized assertion |
| **Optimism** | No — prove against valid output root |

**Precedent:** Polygon zkEVM [March 2024 outage](https://forum.polygon.technology/t/polygon-zkevm-recent-network-outage-report/13702) halted L1 withdrawals during Emergency State — treated GER integrity as L1 safety issue.

---

## Prior Audit Acknowledgment

**Spearbit v0.3.0 §5.3.4** (Low, Acknowledged, fix deferred to v0.4.0):

> `BridgeWitness.removed_gers` is hardcoded to `vec![]`. However, `removeGlobalExitRoots()` can still be used on L2. All subsequent proof generation will fail because removed GERs on L2 don't match the witness.

Related: §5.3.1 (AggKit strips removed GERs incorrectly), §5.3.5 (`global_indices_unset` hardcoded), §5.3.6 (`unsetMultipleClaims` incompatible with pessimistic proof).

---

## Test Coverage Gap

Official `BridgeL2SovereignChain.test.ts`: 38 `backwardLET` references — **L2 only**.  
**Zero** official tests: `backwardLET()` → L1 `claimAsset` with stale `rollupExitRoot`.

---

## Impact

- Per exit: full bridge-out amount (ETH / wrapped tokens)
- Mass rollback: every unclaimed exit in stale GERs → L1 liabilities
- L2 no longer acknowledges exit; L1 still pays
- Only mitigation: L1 `activateEmergencyState()` (all chains, temporary)

---

## Recommendations

1. Add `removeGlobalExitRoots()` to L1 `AgglayerGER` (mirror L2)
2. Coordinate L2 `backwardLET` with L1 GER invalidation in same runbook
3. Optionally require `rollupExitRoot` match current verified root in `_verifyLeaf()`
4. Document + automate L1 pause as part of `backwardLET` flow