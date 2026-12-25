# 0001: Store money as integer cents

**Status:** accepted, December 2026

## Context

Floating-point numbers cannot represent most decimal amounts exactly (`0.1 + 0.2 !== 0.3`). In an app whose whole point is that balances add up to zero, a rounding drift of one cent is a visible bug.

## Decision

All amounts are integers in cents, in TypeScript (`Cents = number`, checked with `Number.isSafeInteger`) and in PostgreSQL (`bigint`). User input such as `12,50` is parsed straight into cents without going through a float. Amounts are only turned into euros for display, with `Intl.NumberFormat`.

When a bill cannot be divided evenly (10.00 € between three people), the leftover cents go one at a time to the members with the largest fractional share, ties broken by member id. The parts always sum to the total, and the result does not depend on the order members were listed in. Both properties are checked with property-based tests.

## Consequences

- Balances are exact and always sum to zero.
- Only one currency per WG; multi-currency would need an explicit exchange step.
