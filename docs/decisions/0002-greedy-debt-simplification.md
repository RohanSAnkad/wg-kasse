# 0002: Greedy debt simplification

**Status:** accepted, December 2026

## Context

After a few weeks of shared shopping, everyone in a WG owes small amounts to several people. "Settle up" should propose few transfers.

## Options

1. **Pairwise debts:** settle each pair separately. Simple, but up to n(n−1)/2 transfers.
2. **Exact minimum:** the fewest possible transfers. Finding it is NP-hard, because it requires splitting members into the largest number of groups whose balances sum to zero.
3. **Greedy on net balances:** repeatedly let the largest debtor pay the largest creditor.

## Decision

Option 3. It needs at most n − 1 transfers for n members with a non-zero balance, runs in O(n log n), and for a WG of 2 to 10 people it is usually optimal or one transfer away. Ties are broken by member id, so the same balances always give the same suggestion.

A property-based test generates random expense histories and checks that applying the suggested transfers brings every balance to exactly zero, with at most n − 1 transfers.

## Consequences

In rare cases a shorter plan exists. That is acceptable for a flatshare; the algorithm is isolated in `packages/core/src/balances.ts` if it ever needs replacing.
