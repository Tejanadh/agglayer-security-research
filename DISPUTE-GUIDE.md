# Dispute Copy-Paste — Agglayer Only

---

## #483 Agglayer (if re-rejected)

```
PoC demonstrates all five judge steps with real backwardLET() (1 passing).

L2 rollback does not invalidate L1 globalExitRootMap. L1 _verifyLeaf() accepts any historical GER.

Industry: Arbitrum/Optimism tie withdrawals to canonical state; no major bridge allows stale-root claims after rollback.

Undocumented mitigation: aggkit remove_ger_runbook covers L2 removeGlobalExitRoots only — never backwardLET or sequencer stop.

Test gap: zero official backwardLET + L1 stale-root claim tests.

Spearbit v0.3.0 §5.3.4 (Acknowledged, not fixed): L2 GER removal not wired to proof pipeline.

Related: LBT desync (backwardLET burns localBalanceTree without restore) — separate L2 impact in same rollback flow.

Repo: github.com/Tejanadh/cantina-june-2026-research
```

---

## #480 Vault Bridge (dispute duplicate)

```
I dispute Duplicate of #289 without independent review.

Yield vault loss >1% (default slippage) causes ExcessiveYieldVaultSharesBurned — ~90% TVL frozen until DEFAULT_ADMIN raises slippage. No loss-acknowledgment path. NatSpec assumes shares MUST NOT decrease.

PoC: forge test --match-contract VaultLossPoC (1 passing)

Repo: github.com/Tejanadh/cantina-june-2026-research/findings/480-vault-bridge-liquidity-freeze.md
```