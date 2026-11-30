# Agent Operating Manual

How we work is global: `~/Documents/GitHub/shared-agent-config/portfolio/OPERATING_MODEL.md`.
This file holds only what is true about this repo.

## Quick Links

- [ETHOS.md](./ETHOS.md) - Engineering principles and values
- [TOPOLOGY.md](./TOPOLOGY.md) - What we're building (scope)
- [ARCHITECTURE.md](./ARCHITECTURE.md) - System layout and module boundaries
- [TRADEOFFS.md](./TRADEOFFS.md) - Decision-making guidance

---

## Hard Constraints

These are non-negotiable rules. Violating them blocks merge.

1. **Type safety** - No `any` types, no `@ts-ignore` without justification
2. **Process leagues separately** - Never combine league data before the
   presentation layer (see ETHOS.md)

---

## Common Patterns

> TODO: Expand this section when working on issue #20

### Adding a New Feature

1. Create feature directory: `apps/web/src/features/[name]/`
2. Follow structure: `components/`, `hooks/`, `utils/`, `types.ts`, `index.ts`
3. Export public API from `index.ts`

### Adding a New API Endpoint

1. Add route in `apps/server/`
2. Add types to `@gauntlet/types`
3. Add TanStack Query hook in relevant feature
