# LBT Desync — `backwardLET()` Does Not Restore Local Balance Tree Capacity

**Program:** Agglayer by Polygon · **Component:** `AgglayerBridgeL2`  
**Related Cantina:** Distinct from #483 (L1 stale GER) — same emergency rollback flow, different impact surface

---

## TL;DR

`backwardLET()` rolls back the Local Exit Tree (LET) but does **not** restore `localBalanceTree` balances debited during `bridgeMessage()` / `bridgeAsset()`. After rollback, L2 bridge-out capacity is permanently reduced — future bridge-outs revert even though the rolled-back exit no longer exists in the LET.

---

## Root Cause

Bridge-out debits LBT on send:

```solidity
// AgglayerBridgeL2 — bridge-out path debits localBalanceTree
localBalanceTree[tokenInfoHash] -= amount;
```

`backwardLET()` only updates `depositCount`, frontier, and GER — it never credits LBT back:

```solidity
// backwardLET() rolls back LET only — no localBalanceTree adjustment
depositCount = newDepositCount;
bytes32 newLER = getRoot();
globalExitRootManager.updateExitRoot(newLER);
```

---

## PoC Sequence

1. Set LBT capacity: 1000 ETH via `setLocalBalanceTree`
2. `bridgeMessage()` with 100 ETH → LBT = 900, `depositCount = 1`
3. `backwardLET()` rolls back to `depositCount = 0`
4. LBT **still 900** (should be 1000)

```bash
npx hardhat test test/LBTDesyncPoC.test.ts
# Expected: 1 passing
```

File: `pocs/agglayer/LBTDesyncPoC.test.ts`

---

## Impact

- **Permanent L2 bridge-out capacity loss** per rolled-back exit
- Mass emergency rollback → cumulative LBT drain
- Chain cannot bridge out up to original capacity without privileged `setLocalBalanceTree()` intervention
- Separate from #483: this is **L2 solvency/capacity**, not L1 stale GER settlement

---

## Relationship to #483

| Finding | Layer | Impact |
|---------|-------|--------|
| **#483 Stale GER** | L1 | Unclaimed exits settle against historical GER |
| **LBT Desync** | L2 | Bridge-out capacity burned, future exits blocked |
| **#480 Vault Bridge** | Primary chain | Withdrawals frozen on yield vault loss |

All three stem from incomplete emergency rollback / recovery design in the Agglayer stack.

---

## Recommendations

1. `backwardLET()` should restore `localBalanceTree` for each rolled-back leaf
2. Or document + require `setLocalBalanceTree()` as mandatory post-rollback step in runbook
3. Add official test: `backwardLET` → LBT restored to pre-bridge-out value