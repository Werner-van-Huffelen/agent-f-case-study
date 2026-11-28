# The migration experience

A customer-facing front end for a company moving its accounting history into Agent F: the customer watches their books arrive, understands what happened, decides what only they can decide, and can show anyone where a number came from.

Built for Agent F's case study, on the migration engine's output for one customer.

> **Licence:** © 2026 Werner van Huffelen. Shared solely to evaluate my application to Agent F. Not licensed for any other use: no copying, modifying or reusing the code, design or documents without written permission.

## Run it

You need Node 20 or later.

1. **Add the engine output.** The engine output is customer data and is deliberately not in this repository. Copy the `engine-output/` folder from the case materials into the repository root, so that `engine-output/summary.json` exists.
2. Install and start:

```bash
npm install
```

```bash
npm run demo
```

| Command | What it does |
|---|---|
| `npm run demo` | Runs the app against `engine-output/` |
| `npm test` | Unit and reconciliation tests (they read `engine-output/`) |
| `npm run check` | Types, then the project's rule checks |
| `npm run new-customer <id>` | Creates a starting profile in `customers/<id>/` |

## How it's organised

```
engine-output/    the engine's output (not in git; see above)
customers/<id>/   one settings file per customer: name, colours, words, roles, priorities
src/data/         a typed API over the engine output, money in integer cents
src/domain/       grouping, priority, findings, lineage
src/profile/      loads a customer profile, t() for all text
src/components/   the design system and the product's components
docs/             PRD, customer document, decision log, agent framework and log
```

A new customer gets their own version from a settings file in `customers/`, not from changes to the code.

## Documents

- [Customer document (press release and FAQ)](docs/customer-document.md)
- [Design rationale](docs/design-rationale.md): the journey, the key screens, what was rejected, and how a new customer gets their own version
- [Product requirements](docs/prd.md)
- [Decision log](docs/decision-log.md)
- [How AI agents built it](docs/agents/framework.md) and the [agent log](docs/agent-log.md)
