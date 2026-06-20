# Finding #480 — Permanent Liquidity Freeze on Yield Vault Loss

**Program:** Vault Bridge (Agglayer) · **Cantina:** #480 · **Status:** Duplicate of #289 (Disputed)  
**Severity filed:** High (L: Medium, I: High) → triaged **Low** likelihood

---

## TL;DR

`VaultBridgeToken` enforces a strict solvency check on yield vault withdrawals with a 1% default slippage buffer. If the yield vault suffers a >1% loss (bad debt, exploit, market event), `_withdrawFromYieldVault()` reverts with `ExcessiveYieldVaultSharesBurned`. Users cannot withdraw anything above the ~10% reserve until `DEFAULT_ADMIN_ROLE` manually raises `yieldVaultMaximumSlippagePercentage`. No loss-acknowledgment or proportional exit path exists.

---

## Root Cause

### Design assumption vs reality

Protocol NatSpec (`VaultBridgeToken.sol:40`):

> *"The price of the yield vault's shares MUST NOT decrease (e.g., there is no bad debt realization); still, this contract implements solvency checks for protection with a configurable slippage parameter."*

The slippage check protects against minor exchange-rate drift — not a mechanism for handling realized losses.

### The blocking check

```solidity
// VaultBridgeToken._withdrawFromYieldVault() — lines 1281-1288
require(
    Math.mulDiv(
        convertToAssets(originalTotalSupply + originalUncollectedYield) - originalReservedAssets,
        burnedYieldVaultShares,
        assets
    ) <= Math.mulDiv(yieldVaultSharesBalanceBefore, 1e18 + $.yieldVaultMaximumSlippagePercentage, 1e18),
    ExcessiveYieldVaultSharesBurned(burnedYieldVaultShares, assets)
);
```

When vault share price drops >1% (default `yieldVaultMaximumSlippagePercentage = 0.01e18`):

- Withdrawals pulling from vault (anything above ~10% reserve) **revert**
- Users can only access reserved assets
- ~90% of TVL frozen until privileged intervention

### Recovery requires admin

`setYieldVaultMaximumSlippagePercentage()` — `DEFAULT_ADMIN_ROLE` (multisig/timelock in production). No automatic loss socialization or proportional redemption.

---

## PoC (verified locally)

```bash
forge test --match-contract VaultLossPoC -vv
# 1 passing
```

Scenario:
1. Deposit 1000 tokens → ~100 reserved, ~900 staked
2. Simulate 2% vault loss via `MockVault.setSlippage(true, lossAmount)`
3. User withdraws 500 (400 from vault) → **reverts** `ExcessiveYieldVaultSharesBurned`
4. Funds above reserve frozen

File: `pocs/vault-bridge/VaultLossPoC.t.sol`

---

## Impact

| Dimension | Assessment |
|-----------|------------|
| **TVL affected** | ~90% (everything above reserve) |
| **Trigger** | Realistic — Morpho/Aave/Compound bad debt events, liquidations |
| **Attacker required** | No — organic vault loss |
| **Duration** | Until governance raises slippage or vault recovers |
| **Escalation** | Contained vault issue → protocol-wide withdrawal freeze |

**Illustrative:** $100M TVL, 2% vault loss → ~$90M frozen until admin acts.

---

## Why This Is Not "Expected Behavior"

1. NatSpec says shares "MUST NOT decrease" — that's an assumption, not a guarantee for external yield vaults
2. Slippage buffer (1%) is sized for rounding/fees, not bad debt
3. No documented incident runbook for "vault lost >1%, here's how users exit"
4. Certora specs prove invariants under normal conditions — don't cover loss scenario
5. Users bear full freeze risk; protocol operator must manually intervene

---

## Why Duplicate of #289 Needs Independent Review

#289 is **Disputed** (not rejected). If #289 covers the same root cause:
- Duplicate may be valid for payout attribution
- But severity should reflect **High impact** (90%+ TVL freeze), not downgraded without analysis

If #289 was a different angle (e.g., deposit-side only), #480 should be independently triaged.

**Request:** Clarify #289 scope; confirm whether freeze-on-loss is accepted design or gap.

---

## Recommendations

1. **Loss acknowledgment:** Privileged function (e.g., `REBALANCER_ROLE`) to record realized losses and adjust solvency denominator
2. **Proportional exit fallback:** When strict check fails, allow emergency redemption at current vault NAV (socialize loss)
3. **Dynamic slippage:** Loss-aware math or per-withdrawal buffer
4. **Document** expected operator response when yield vault underperforms >1%

---

## Code References

| File | Lines | Role |
|------|-------|------|
| `VaultBridgeToken.sol` | 40 | NatSpec assumption |
| `VaultBridgeToken.sol` | 1281-1288 | Blocking solvency check |
| `VaultBridgeTokenPart2.sol` | 363-364 | Admin slippage setter |
| `VaultBridgeTokenInitializer.sol` | 63 | Max slippage ≤ 100% validation |