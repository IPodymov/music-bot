---
name: architecture
description: Preserve the Telegram music resolver's modular-monolith boundaries. Use when adding or moving a feature, choosing a module, defining dependencies or ports, reviewing layering, or considering a new service.
---

# Architecture

## Place the change

1. Assign every feature to one primary module before writing code: `tracks`, `users`, `history`, or `analytics`; introduce another domain module only when ownership is genuinely distinct.
2. Put code in the closest layer:
   - `bot/`: Telegram transport and mapping only.
   - `app/`: composition root, configuration, and process startup.
   - `modules/<name>/domain`: entities, value objects, and domain rules.
   - `modules/<name>/application`: commands, queries, and use cases.
   - `infrastructure/`: PostgreSQL, Redis, BullMQ, Telegram, and other technical adapters.
   - `providers/`: provider-specific music metadata adapters.
   - `shared/`: small, stable cross-module primitives only.

Prefer this top-level layout:

```text
src/{app,bot,modules,providers,infrastructure,shared}
src/modules/{tracks,users,history,analytics}
```

## Enforce boundaries

- Keep business decisions out of Telegram handlers; translate updates into application commands or queries.
- Make domain code independent of grammY, Prisma/Drizzle, BullMQ, Redis, and provider payload types.
- Do not issue SQL or external API calls from handlers.
- Isolate provider-specific parsing and response types under their adapters; return neutral application types.
- Pass dependencies explicitly through constructors or factories. Use a composition root, not a heavyweight DI container.
- Introduce an interface/port only at a real external or replaceable boundary. Prefer concrete code until a second implementation or test seam justifies abstraction.
- Keep module APIs explicit; avoid cross-module imports of private implementation details.
- Keep the modular monolith deployable as one application. Do not create a microservice without measured scaling, isolation, ownership, or reliability needs.

## Review the result

Verify dependency direction points inward, the owning module contains the business rule, adapters are replaceable at the boundary, and no abstraction exists only for hypothetical future use.
