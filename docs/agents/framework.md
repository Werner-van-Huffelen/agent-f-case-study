# Agent framework: how the product gets built

How I use AI agents to build the migration experience: who does what, what context each agent gets, how their work is checked, and how every run is recorded. The brief asks for "how you split the work, what context you gave them, what they got wrong and how you caught it". This framework is set up so the answer is a record of what happened, not something reconstructed at the end.

Related: [CLAUDE.md](../../CLAUDE.md) (shared context for every agent) · [PRD](../prd.md) · [Decision log](../decision-log.md) · [Agent log](../agent-log.md)

---

## 1. Principles

1. **I decide what to build and the rules; agents do the building.** Anything that needs judgement about the customer, the money or the product stays with me.
2. **Every agent gets the same shared context and its own narrow brief.** Shared context is `CLAUDE.md`. The brief names the PRD features the agent owns, the files it may touch, and how it will be checked.
3. **Checks are written before the code.** The figures the product must show (11 groups, VAT first, €5,216,558.36 open receivables, both sides at €24,929,183.08) are tests before any agent writes the code that produces them.
4. **No agent checks its own work.** A different agent reviews, the tests decide, and I look at every screen.
5. **Small, bounded runs.** One feature or one screen per run, with a clear "done when". A run that grows is stopped and split.
6. **Everything is logged as it happens.** Each run gets an entry in the agent log, and its transcript is kept.

## 2. Who does what

| Who | Does | Doesn't |
|---|---|---|
| **Werner** | The product: features and priorities (PRD), the grouping and priority rules, the customer profile schema, the UI and UX patterns, the trade-offs. Reviews all copy, the money logic and every screen. Approves each wave. | Write the copy or routine code, migrate CSS by hand. |
| **Lead agent** (Claude Code, main session) | Turns PRD features into briefs, starts worker agents, merges their work, runs tests and checks, keeps the agent log and decision log, reports to Werner. | Decide product questions; mark its own work as reviewed. |
| **Worker agents** | Build one bounded piece from a brief. | Touch files outside their brief, change the PRD or the data. |
| **Reviewer agent** | A fresh agent with no build history reviews each wave against `CLAUDE.md` and the PRD, looking for money, privacy and neutrality bugs. | Fix things itself; it reports. |
| **Verifier** | Runs the app in the browser: screenshots, keyboard use, reduced motion, the journey from sign-in to sign-off. | |

## 3. How the work is split

By PRD feature, in waves. Each wave starts only when the previous one has passed its gate. Within a wave, agents run in parallel because they own different folders.

| Wave | Agent | Features | Owns | Model · effort | Depends on |
|---|---|---|---|---|---|
| **1. Foundations** | A1 Data | F15 adapter, reconciliation tests | `src/data/`, `tests/reconciliation/` | Sonnet · high | |
| | A2a Rename and colour migration | F16: `ds-` prefix, hex values to CSS variables | `src/components/`, `src/styles/` | **No model**: a script, then Haiku · low for the leftovers it can't map | |
| | A2b New components | F16: Tabs, SlideoutPanel, CommandPalette and the other 9 | `src/components/` | Sonnet · medium | A2a |
| **2. Domain** | A3 Domain | F4 grouping and priority, F5 found while checking, F7 lineage maths | `src/domain/` | **Opus · high** | A1's types; my rules |
| | A4 Profile | F13 profile loader, `t()`, `new-customer` command; later the stretch profiles | `customers/`, `src/profile/`, `scripts/` | Sonnet · medium | My profile schema |
| **3. Screens** | A5 Screens (one run per screen) | F1 onboarding (one run per step 0–2), F4 UI, F6, F10, F11, F12, F14 | `src/screens/<screen>/` | Sonnet · medium | Waves 1–2 |
| | A6 Guide | F9 `nextTurn(state)` and its panel | `src/domain/guide/`, `src/screens/guide/` | Sonnet · high | A3 |
| | A7 Views | F18 the sentence parser, the view and saved views | `src/domain/views/`, `src/screens/views/` | Sonnet · high (the parser is fully covered by its phrasing tests) | A1, A3 |
| **Every wave** | Reviewer | The wave's diff | reports only | **Opus · high** | |
| | Verifier | Each screen in the browser | reports only | Haiku · low | |
| | Lookups (find a file, count in the data) | | reports only | Haiku · low | |
| **4. Finish** | e2e journey | F14 states, sign in to sign off | `tests/e2e/` | Sonnet · medium | Waves 1–3 |
| **Throughout** | Lead agent | Briefs, merges, logs | `docs/agent-log.md` | Opus · medium, a fresh session per wave | |

See section 3b for why each agent gets the model it gets.

**What I keep myself, and why**
- **The grouping and priority rules (F4).** They are the core product insight: which of the 168 questions matter. An agent would sort by `amount_affected`, which puts the riskiest question last.
- **The profile schema (F13).** It decides what can change per company (name, colours, words, roles, which questions come first) without changing the code.
- **The UI and UX patterns.** How the product is laid out and how it behaves: the three panes, the lineage panel, the command palette, how a decision shows its effect before it's confirmed, batch and undo, how the guide and the screens work together, how loading, failure and missing data look. I decide them before a screen is built and write them into its brief. Agents build to them and don't introduce new patterns; if one seems needed, they propose it in their report.
- **The look of each screen.** Agents build to the design system; I judge whether it's calm and clear.

**What agents write and I review: the copy.** Agents write every string the customer reads, into the profile's string table, in the customer document's voice: plain language for the finance lead, accounting terms for the tax advisor, no "overdue" where it means "no payment found yet", no blame and no hype. I review all of it before a wave passes its gate.

**Parallel runs** each get their own git worktree, so two agents never write the same file. The lead agent merges after the gate.

## 3b. Models and credits

The models cost very different amounts. Per million tokens on the API, relative to Opus 5.5 ($4 in, $20 out): **Fable 5.2 costs 2×, Sonnet 5.5 ½, Haiku 5.5 about 1/40.** Plan usage roughly follows the same proportions. Most tokens are input (the context an agent reads on every turn), so how much an agent reads matters as much as which model it is.

**The rule: the cheapest model whose mistakes a gate will catch.** Where a test or a check decides whether the work is right, a cheaper model is safe: a mistake costs a rerun, not a wrong number in front of a customer. Where the mistake is quiet, use the strongest model I need.

| Model | Used for | Why |
|---|---|---|
| **No model** | Renaming `galvany-` to `ds-`, mapping hex values to tokens, running tests, exporting transcripts | Deterministic work is a script. Zero credits and no mistakes to catch. |
| **Haiku 5.5** | Colour leftovers the script can't map, the browser verifier, lookups in files and data | Mechanical or checklist work, each checked by `npm run check` or a screenshot. |
| **Sonnet 5.5** | The data adapter, components, profile, screens, the guide, the e2e test | Well-specified building against tests written first and patterns I chose. The gates catch what it gets wrong. |
| **Opus 5.5** | The domain logic (A3), the reviewer, the lead agent | A3 is where the traps are (amounts that lie, silent overpayments, history that isn't time order) and the tests can't cover what nobody thought of. The reviewer's job is finding what looks right and isn't. The lead agent decides what every other agent is told. |
| **Fable 5.2** | Nothing by default | Twice the price of Opus. Only if Opus fails the same gate twice. |

**Other ways to spend less**
1. **Small context.** Agents read `CLAUDE.md`, their brief and their PRD sections, not `PLAN.md` (35 KB) or this conversation. Data is read through scripts that print counts, never whole files.
2. **A fresh lead session per wave.** The longer a session runs, the more every turn costs, because the whole history is read again. The planning session is already long, so the build starts in a new one, from the PRD and `CLAUDE.md`.
3. **Effort to match the task.** Low for lookups and checklists, medium for building to a spec, high only for A1, A3, A6 and the reviewer.
4. **Narrow briefs with a clear "done when".** An agent that knows when it's done doesn't keep going. A run that grows is stopped, not left running.
5. **Tests and checks run as commands**, not as agents reading output. An agent only reads a failure.
6. **The reviewer reads the diff,** not the whole repository.

**Where the models are set.** Each agent has a definition in `.claude/agents/<name>.md` with its model and effort in the frontmatter, so the choice is fixed in the repository rather than remembered per run. Escalating means overriding the model for that one run.

**Escalation.** If a gate fails twice on the same work, the next run goes one model up (Haiku → Sonnet → Opus → Fable), and that's recorded in the agent log. Cost is judged per piece of finished work, not per run: a cheap run that has to be done three times isn't cheap.

**What gets logged.** Each run in the agent log records its model and effort, and whether it was escalated. In the end that shows which work needed which model, which is useful for setting up the next customer too.

## 4. What context each agent gets

Three layers, from broad to narrow:

1. **`CLAUDE.md`** (every agent, loaded automatically): what we're building, the rules that are never broken (data, money, neutrality, design system), the stack, the layout, and what "done" means.
2. **The PRD sections for its features**, including "done when".
3. **Its brief**, saved in `docs/agents/briefs/` before the run starts, so the log shows exactly what each agent was told.

What agents are **not** given: the raw data pasted into the prompt (they read it with scripts), anything about other employers or private notes, and decisions that are still open.

### Brief template

```markdown
# Brief: <agent id> <name>  ·  wave <n>  ·  <date>

**Goal:** one sentence.
**Features:** F<n> (link to PRD sections). Done when: copied from the PRD.
**You own:** folders you may change. **Don't touch:** everything else, especially engine-output/, docs/.
**Inputs:** what already exists that you build on (types, components, rules).
**Decided for you:** rules and choices Werner made that you must follow (e.g. the priority order).
**UI and UX patterns:** the patterns Werner chose for this work (layout, interactions, states). Build to them; propose, don't invent.
**Copy:** the strings you need to write, and for which role. Werner reviews them.
**Known traps:** the mistakes listed in section 6 that apply to this work.
**Checks:** the tests and commands that must pass, and which ones you write first.
**Model · effort:** from section 3.
**Report back:** what you changed, what you didn't do, assumptions, surprises in the data.
```

## 5. Gates: how work is checked

Each wave passes all five before the next one starts.

| # | Check | Catches |
|---|---|---|
| 1 | **Invariant tests**, written before the code: totals match `summary.json`, debits equal credits, open items add up, 168 → 11 groups, VAT first, the open-receivables lineage sums | Wrong money maths, wrong grouping, made-up figures |
| 2 | **Automated checks** (`npm run check`): types, lint, no hex values in component CSS, no customer names in `src/`, no `parseFloat`/`Number()` on amounts | Broken rules from `CLAUDE.md` |
| 3 | **Reviewer agent** on the wave's diff, briefed to look for money, privacy and neutrality bugs | Plausible code that is quietly wrong |
| 4 | **Werner's review**: money logic line by line, all copy, whether each screen follows the agreed UI and UX patterns, and each screen in the browser | Product and judgement errors, copy that's off, patterns that drifted |
| 5 | **Verifier** in the browser: the screen works with the keyboard, under reduced motion, in each role | Things that pass tests but don't work |

A failed gate becomes an entry in the "Caught" table of the decision log: what went wrong, which gate caught it, the fix.

## 6. Known traps

Mistakes agents are likely to make on this data. Each brief lists the ones that apply, and each has a check that catches it.

| Trap | Check |
|---|---|
| Ordering questions by `amount_affected`, so the VAT-id question comes last | Test: first group is tax |
| Doing money maths with floats | Lint rule; reconciliation tests to the cent |
| Inventing a value (a country for partner K00018, a VAT id) | Test: missing fields render as "unknown" |
| Hard-coding Nordlicht, German, SKR04 or "tool" in `src/` | `npm run check` name scan; the second profile's tests |
| Calling every unpaid invoice "overdue" | Copy review; test on the label |
| Trusting the engine: missing the 4 silent overpayments or the 17 future-dated payments | Test: "found while checking" detects them from the data |
| Treating history as time order (it's row order) | Test on a corrected invoice's versions |
| Hex colours and inline styles in new components | `npm run check` |
| Printing IBANs or e-mail addresses into a report or log | Reviewer checks reports; transcript redaction (section 7) |
| Saying "done" without running the tests | Lead agent reruns every check itself |
| Parallel sessions taking the same decision number | Each session reads the log's highest number just before writing and renumbers its code comments |
| Two sessions editing the same files | One owner per set of files; asks for another session's files are relayed, not edited |
| Running e2e while another session's server holds the port | Check port 5199 is free before a run |
| Pushing customer data to GitHub | `engine-output/` is gitignored; the unpushed commits are scanned for data files before a push |

## 6b. Parallel sessions (from 28 Nov)

Once the screens were in place, the work split by kind instead of by wave: the lead session kept the product build; side sessions took UI refinement, the end-to-end tests, the customer document, the walkthrough script and the application video. Each had its own files. Werner sent each ask to the session that owned those files, and sessions relayed asks to each other. All of them write to the same decision log.

## 7. Logging and transcripts

**For every run**, the lead agent adds an entry to [`docs/agent-log.md`](../agent-log.md): the agent, the brief, what it delivered, what went wrong and how it was caught, and the transcript file.

**Transcripts.** Claude Code saves every session, subagents included, as a `.jsonl` file under `~/.claude/projects/`. After each wave they are exported to `docs/agents/transcripts/` as readable Markdown, with:
- IBANs, e-mail addresses and partner names from `engine-output/` replaced by placeholders;
- tool output that only repeats file contents shortened;
- anything not about this project (other work, private notes) removed.

I read each exported transcript before it goes into the repository. An export script (`scripts/export-transcripts`) does the first two steps; the last one is a manual read.

**Decisions and mistakes** go to the [decision log](../decision-log.md) as they happen, not at the end.
