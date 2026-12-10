---
name: make-fixer
description: Fetches, analyzes, edits, builds, debugs, and pushes Make.com (formerly Integromat) scenario blueprints via the make-fixer CLI. Use when the user mentions Make.com scenarios, blueprints, modules, automation workflows, routers, if-else, iterators, aggregators, webhooks, executions, failed runs, module input/output bundles, the Make MCP (`make-fixer mcp`), operations cost, subscenarios, data stores, AI agents in Make, or wants to create, debug, optimize, or improve any Make.com automation. Also use for Make.com inline functions and expressions (formatDate, parseDate, ifempty, switch, get, map) and filter operators. This skill and its topic references are the primary source of truth for all Make.com work.
user-invocable: true
---

# Make.com Scenario Editor & Builder

Fetch, edit, validate, push and debug Make.com scenarios with the `make-fixer` CLI, and design new ones with
the user.

## Topic references — load ONLY the one the task needs

This file holds the workflow and the hard rules. The details live in topic files; read a file when its
trigger applies, not up front.

| Trigger | File |
|---|---|
| Reading or editing blueprint JSON: modules, filters/operator codes, router, if-else + merge, iterator, aggregator, variables, scenario settings | [references/blueprint-format.md](references/blueprint-format.md) |
| Writing `{{…}}` mappings, `ifempty` fallbacks, or a mapped field came back empty | [references/mapping.md](references/mapping.md) |
| Any inline function, date token, or "does this function exist?" | [FUNCTIONS_REFERENCE.md](FUNCTIONS_REFERENCE.md) |
| Writing a Fireberry query (Query v3) or choosing monday.com GraphQL; proposing Code; a transform looks "impossible" | [references/native-first.md](references/native-first.md) |
| Adding/reviewing error handlers, retries, 429s, webhook error responses | [references/error-handling.md](references/error-handling.md) |
| A run failed, "what's broken?", execution history, per-module bundles, a webhook receives nothing | [references/debugging.md](references/debugging.md) |
| Subscenarios / on-demand, data stores and dedup, bulk or long runs, production settings | [references/architecture.md](references/architecture.md) |
| AI provider modules, Make AI Tools, the AI Agent module and its tools | [references/ai.md](references/ai.md) |
| Google Sheets, Gmail, Fireberry (`powerlink:*`) dropdowns and Query Objects (`powerlink:plquery`) codes vs labels, date-math configuration | [references/app-gotchas.md](references/app-gotchas.md) |
| Naming, safe testing, pre-activation cost checklist, versioning | [references/conventions.md](references/conventions.md) |
| monday.com modules or GraphQL in Make | the `monday-make-modules` skill |
| Scalla CRM business processes, HTTP actions, fields, relationships or API failures | also use `scalla:scalla-api` when installed; it supplies the account-specific API contract while this skill owns Make construction. If unavailable, identify the missing expertise and verify Scalla contracts from sources before building. |

## Installation

The `make-fixer` CLI lives in a **separate repo** ([github.com/idokraicer/optimate-make-cli](https://github.com/idokraicer/optimate-make-cli)) and must be installed manually — it is NOT bundled with this plugin.

Before first use, check if `make-fixer` is available (`Get-Command make-fixer`
on Windows PowerShell or `command -v make-fixer` on macOS/Linux). If the command
is not found, walk the user through:

1. **Install Bun and Git** using their current platform-specific official instructions, then open a fresh shell.
2. **Install the CLI globally:**
   ```bash
   bun install -g git+https://github.com/idokraicer/optimate-make-cli.git
   ```
3. **Verify the executable:** `make-fixer --help`

If the command remains unavailable, point the user to Bun's installation output
and [PATH instructions](https://bun.sh/docs/installation), then have them open a
fresh shell.

Full setup steps (including how to get a Make.com API token) are in the plugin's [README.md](../../README.md).

## Setup

Make API tokens are bound to one organization, so a user has one token per
organization they work in. `make-fixer login` stores each in the OS credential
store (index: `~/.make-fixer/api-tokens.json`) and every command picks the token
of the scenario's organization automatically, in that organization's zone (a
scoped token works only in its own org and zone). `make-fixer tokens` lists them.
Organization tokens cannot read the org-less app catalog route; `apps` falls back to
the organization's catalog automatically. A
legacy user-level token (reaches every org) is stored as `MAKE_API_TOKEN` in
`~/.make-fixer/.env` and serves any organization without its own token. All of
it works from any directory; projects do not need a local token or `.env` entry.

If a command fails with 401/403 or "not found in any known zone" for a
scenario, the user most likely has no token for that scenario's organization.
Have them create one in that organization's Make settings and run
`make-fixer login --org <organization URL>` in their own terminal.

First run the read-only `make-fixer orgs` command. If it succeeds, preserve the
working credentials. If authentication is missing, never ask the user to paste
their token into chat and never pass it through an AI-managed terminal. Direct
the user to the secure PowerShell, bash, or zsh login block in the plugin's
[README.md](../../README.md), which they must run in their own local terminal.
Afterward, verify authentication with `make-fixer orgs`.

`make-fixer --help` verifies only the executable, not authentication. Do not use
`whoami` or `--help` as an authentication check.

The default base URL is `https://eu1.make.com`. For another Make zone, have the
user add the matching `--base-url`, such as `https://us1.make.com`, to the secure
login command in their own terminal. Running login again updates the existing
token.

If a command fails with "No Make.com API token found", have the user repeat the
secure login flow in their own terminal. Diagnose network and Make zone/base URL
errors separately instead of assuming credentials are missing.

## CLI Reference

All commands accept `-s <id-or-url>` to specify a scenario. URLs auto-detect the zone.

| Command | Description | Key Flags |
|---------|-------------|-----------|
| `login` | Save an API token (one per organization, OS keychain) | `--token <token>`, `--org <id-or-url>`, `--base-url <url>` |
| `tokens` | List stored organization tokens | `remove <orgId>` |
| `fetch` | Download blueprint to `blueprints/<id>.json` | `-s <id-or-url>` |
| `analyze` | Quality report (no changes) | `--local` (use local file), `--json`, `--var <name>` (trace a variable) |
| `fix` | Auto-fix issues (uses Claude API) | `--dry-run` (preview only), `--only <types>`, `--json` |
| `validate` | Diff local vs remote blueprint | `--json` |
| `push` | Upload local blueprint to Make.com | `--yes` (skip confirmation) |
| `resume` | Generate `builtin:Resume` JSON for 429 retry pattern | `--errored <id>`, `--from <id>`, `--id <id>`, `--x`, `--y` |
| `notes` | List or add scenario notes | `--add`, `--module <ids>`, `--content <text>` |
| `apps` | Search Make.com app catalog | `[query]`, `--limit <n>` |
| `modules` | List modules for an app | `<app-name>`, `--version <n>` |
| `orgs` | List all organizations the token can access | `--search <term>`, `--base-url <url>`, `--json` |
| `teams` | List teams within an organization | `-o <orgId>` / `--from-url <url>`, `--search <term>`, `--json` |
| `scenarios` | List scenarios for a team or organization | `-t <teamId>` / `-o <orgId>` / `--from-url <any-make-url>`, `--active`, `--folder`, `--search <term>`, `--limit`, `--json` |
| `search` | Search every scenario blueprint (keys and values) in one org, or in every org the stored tokens reach | `--organization <id>` / `--from-url <url>` / `--all-orgs`, `--query` / `--regex` / `--field`+`--value`, `--human` |
| `executions` | List recent executions for a scenario (or fetch one) | `-s <id-or-url>`, `--id <rawExecutionId>`, `--bundles` (every module's real input/output via Make MCP — see the make-execution-data skill), `--module <ids>`, `--no-consent`, `--include-input` (retained webhook request when safely matched), `--failed`, `--status success\|incomplete\|error\|failed`, `--limit`, `--from <date>`, `--to <date>`, `--since 30m\|2h\|7d\|1mo`, `--json`, `--compact`, `--output <file>` |
| `failures` | Scan an entire team/org for recently failed executions | `-t <teamId>` / `-o <orgId>` / `--from-url <url>`, `--since 1h\|24h\|7d\|30d`, `--limit <n>` (per scenario), `--include-paused`, `--json` |

### Useful patterns

```bash
make-fixer fetch -s "<scenario-url>" && make-fixer analyze -s <id> --local   # start of every existing-scenario task
make-fixer analyze -s <id> --local --var myVariableName                      # trace a variable
make-fixer fix -s <url> --dry-run                                            # preview auto-fixes
make-fixer apps <query> && make-fixer modules <app-name>                     # module type strings — never guess
make-fixer resume -s <id> --errored 5 --from 20                              # Resume module for the 429 pattern
make-fixer notes -s <id> --add --module 1,2,3 --content "What these modules do"
make-fixer orgs && make-fixer teams -o <ORG_ID>                              # no URL shared yet
make-fixer scenarios --from-url "<any make.com url>" --search "webhook"
make-fixer failures --from-url "<org or team url>" --since 24h               # "what's broken?"
make-fixer executions -s <id> --id <executionId> --bundles                    # every module's real input/output
make-fixer mcp status                                                        # orgs with Make MCP consent (one per org)
```

For execution history, status codes and per-module bundles, see [references/debugging.md](references/debugging.md).

### "Use the MCP" means `--bundles`

When the user says "the MCP", "Make MCP" or "make-fixer mcp" about a Make scenario, they mean Make's official
MCP server **through this CLI**. There is no MCP tool to search for or call, so don't use ToolSearch, and don't
switch to another product's MCP (n8n, etc.). Run:

```bash
make-fixer executions -s <scenario-url> --failed --limit 5               # or --limit 30 to find the run
make-fixer executions -s <scenario-url> --id <executionId> --bundles     # what each module received/returned
```

`make-fixer mcp` only manages consent (`login`/`status`/`logout`). Neither the CLI nor Make's MCP can replay a
past webhook. To check a filter, inspect a past run that should have been stopped with `--bundles`; to send
new input, use `make-fixer run`.

### IDs from URLs — never ask the user to dig them up

| URL shape | Gives |
|---|---|
| `https://<zone>.make.com/<TEAM_ID>/scenarios/<id>/edit` | teamId + scenarioId + zone |
| `https://<zone>.make.com/organization/<ORG_ID>/dashboard` | organizationId + zone |

Pass the full URL to `-s` / `--from-url` whenever you have one. Bare IDs also work: the CLI probes
eu1/eu2/us1/us2 and caches the zone in `~/.make-fixer/.zones.json`. With no URL at all, start from
`make-fixer orgs`.

## Workflow

<HARD-GATE>
Do NOT edit the blueprint, push changes, add notes, or take any implementation action until the user has approved the plan of changes. For customer work, use the approved automation-delivery T1 plan. For standalone work, use the visual flow preview or text plan the user chose in Phase 3. When the scenario finds, updates, or links records, no data-contract row from `make-fixer:make-build-verification` may still be an open assumption.
</HARD-GATE>

**Customer task?** When building, changing or testing a scenario for a customer task, invoke `optimate-project-template:automation-delivery` first. It grounds the work in the monday task, its updates and replies, the spec and meetings, and owns design approval, independent QA, test records, activation and hand-off.

**Mode:**
- An existing scenario (ID/URL) → Phase 1.
- A new idea or a vague request → Phase 2.
- An ID plus a description → fetch first, then use the description to drive your questions.

### Phase 1 — Gather context

1. Run `make-fixer fetch -s <url> && make-fixer analyze -s <id> --local`, then read `blueprints/<id>.json`.
2. Summarize:
   - what the scenario does (1–2 sentences);
   - module count and flow shape;
   - the issues `analyze` found;
   - proactive suggestions. For customer work, bring any relevant decisions to T1. For standalone work,
     ask "I also noticed a few things — want me to address any?":
     - **Cost:** modules that could be merged; an Iterator after a search module; a Get Variable after a Set on
       the same path; a router whose routes are mutually exclusive (→ if-else).
     - **Risky failure points:** external calls where a failure is costly (payments, sync,
       customer-facing, known rate limits) and has no handler. Don't flag low-stakes steps
       (`references/error-handling.md`).
     - **Fragile mappings:** missing `ifempty` on nullable fields, hard-coded values, malformed filter
       operator codes.
     - **Naming and docs:** default module names; complex modules without notes (fix with
       `make-fixer notes`).

### Phase 2 — Brainstorm & clarify

For customer work, use the grounded task to answer these questions and gather unresolved decisions for T1.
For standalone work, ask **one question per message**, multiple-choice when possible.
- **Existing scenario:** what changes and why, which modules, constraints, and which suggestions to include.
- **New scenario:**
  - the trigger;
  - the end goal;
  - every app **by name** (ask when the user names a category like "email" or "AI");
  - the data flow;
  - how each record the scenario finds, updates, or links is identified (which field, and is it unique);
  - what happens to items that don't match;
  - failure requirements;
  - volume and frequency;
  - edge cases.
- For standalone work, keep asking until the picture is clear.

**Records involved?** If the scenario searches, updates, or links records in another system, use
`make-fixer:make-build-verification` now: build the data contract from the real structure before you propose.

### Phase 3 — Propose

- Offer 2–3 approaches when real alternatives exist, recommendation first, each with **operations per run**,
  complexity and reliability. Use a single plan when the change is straightforward.
- List the exact edits: modules added, removed or changed, and the fields touched.
- Don't over-build: no handlers, aggregators, variables or data stores unless the design needs them.
- For customer work, reuse the approved T1 for this design. If approval is pending, put the Make plan and
  lookup contracts in the same T1 message. Use the recorded format preference. If there is none, use text
  for a small change and a flow preview for a larger one. Use the preview builder and checker from
  `make-fixer:make-build-verification` for a visual plan. Include the exact push target and intended effects
  in T1. This is the plan review step when using that skill for customer work. T1 covers the format and plan
  approval without a separate prompt. Return to T1 if the design changes.
- For standalone work, ask how to show the plan (below), then show it and get explicit approval.

#### Show the plan: visual or text (standalone)

Once the approach is settled, and before you list the edits for approval, ask this for every scenario, new or
existing. Ask it on its own, in the user's language:

**"How do you want to review the plan?**

- **Visual flow** - I open a Make-style canvas in your browser: every module, filter, and route, with added,
  changed, and removed modules marked when we edit an existing scenario. Takes me a few minutes to build.
- **Text** - I list the modules and edits here in chat. Fastest; harder to follow once the flow branches.

**For this plan I recommend <one of the two>, because <one sentence about this plan: how many modules or routes
change, whether records are looked up, how many people will review it>. Which do you prefer?"**

Recommend **Visual flow** when the plan adds or removes a router, looks records up, or touches more than two
modules; recommend **Text** for a change to one or two fields. Skip the question when the user already answered it
in this conversation ("always show me the canvas", "just text"), and use that answer.

- **Visual flow chosen:** build the flow preview from `make-fixer:make-build-verification`
  (`references/flow-preview.md`; `"mode": "edit"` for an existing scenario), run its checker, open it, and print
  its plain-text summary beside it. The user approves the page.
- **Text chosen:** list every module added, removed, or changed with the fields touched (`+`, `~` before → after,
  `−`), plus the data-contract rows when records are looked up. The user approves the text.

### Phase 4 — Edit & validate

1. Look up module types (`make-fixer apps` → `make-fixer modules`). Load
   [references/blueprint-format.md](references/blueprint-format.md) before writing JSON.
2. Edit `blueprints/<id>.json`.
3. Run `make-fixer validate -s <id>` and review the diff. For standalone work, show the user the diff.
   Fix any issues and validate again.

### Phase 5 — Push & verify

For customer work, check the target's current state and compare the validated diff with T1 before pushing.
If the target is verified as new or inactive and the diff matches the approved target and effects, run
`make-fixer push -s <id> --yes` under T1. For an active target, an unverified state, or a diff that departs from T1,
show the exact target and diff and get explicit push confirmation. After pushing, record the target and revision
and show the diff in the push report. Hand the revision to automation-delivery for independent QA, using the
Make end-to-end assertions where records are involved. Follow automation-delivery for activation and release.

For standalone work:

1. Get explicit confirmation, then run `make-fixer push -s <id> --yes`.
2. Verify with a real run:
   - when the scenario finds, updates, or links records, run the required e2e test from
     `make-fixer:make-build-verification` (decoy record, bundle assertions, cleanup by ID) before activating;
   - otherwise: polling, scheduled and on-demand scenarios run with `make-fixer run`; send a webhook's test
     request yourself;
   - then check `make-fixer executions`.


## Hard rules

<HARD-RULE>
**Notes are not in the blueprint.** Sticky-note documentation is a separate API resource. Manage it ONLY with
`make-fixer notes -s <id>` (list first, to avoid duplicates) and `make-fixer notes -s <id> --add --module 1,2
--content "..."` (HTML allowed). Notes save immediately: no push, and `validate` does not diff them. Get the
same approval as any other change. Never add `notes`, `description` or `documentation` fields to modules —
they are silently dropped.
</HARD-RULE>

<HARD-RULE>
**Never guess app module type strings** (e.g. `google-sheets:filterRows`). Apps rename modules between
versions. Run `make-fixer apps <query>` then `make-fixer modules <app>`. Only the builtin/util/gateway types
in `references/blueprint-format.md` may be written from memory. HTTP modules change type by auth method.
</HARD-RULE>

<HARD-RULE>
**Never invent inline functions or filter operator codes.** Functions come from
[FUNCTIONS_REFERENCE.md](FUNCTIONS_REFERENCE.md). If a function isn't listed, it doesn't exist (no
`dateDifference`, `startOfDay`, `endOfDay`, `toBoolean`, `toNumber`, `log`, `ln`, `values`). Operator codes
come from `references/blueprint-format.md`. A wrong function or code saves fine and fails, or never matches,
at run time.
</HARD-RULE>

<HARD-RULE>
**Fireberry queries use Query v3.** Fireberry is retiring the legacy query endpoint (`POST /api/query`,
announced November 2026; it stops working around January 2027). Any Fireberry search, list or lookup by
field values in Make uses Query v3 (`POST /api/v3/query`). Never build a new legacy query. When a scenario
you touch still uses one (an HTTP call to `/api/query`, or a `powerlink:*` search whose query field uses
the legacy string syntax), flag it to the user as a migration item. Use `powerlink:*` modules for
get-by-ID, create, update and delete. Read [references/native-first.md](references/native-first.md) for
the readable Query v3 format.

**monday.com: standard connector modules first.** Use standard monday Make connector operations and
visible filters/mappings when they meet the requirements. Do not choose custom monday GraphQL (including a
connector GraphQL module) merely to save operations or combine steps. Use it only when the user explicitly
requests it, or a verified, critical requirement cannot be met with standard operations. Identify that
requirement and the verified connector limitation in the proposed plan. This rule also applies when
improving existing scenarios; propose any replacement through the normal approval gates.

**Code last.** A Code module is a last resort — read the same reference before proposing one.
</HARD-RULE>

**Blueprint essentials:**
- Never reuse module IDs; take the next free one. Error handlers need their own IDs.
- Preserve `idSequence`.
- Validate before every push and follow the approval rules in Phase 5.
- Position new modules with `metadata.designer.x`/`y`, about 300 apart.
- When you remove or move a module, fix every reference to it in the same edit.

**Expression essentials** (details in `references/mapping.md`):
- Arguments are separated by `;`.
- `{{moduleId.field}}` references; array indexes are 1-based.
- `now`, `timestamp` and `uuid` take no parentheses.
- AND/OR are `&`/`|`.

## Cost principles

- Most module runs cost operations and credits, so minimize executed modules within the connector rules above.
  Operation savings alone do not justify custom monday GraphQL.
- A Router costs nothing itself (no operations, no credits); only the modules on its routes do.
- Free of credits: if-else, Merge, "Name a run" (`scenario-service:NameExecution`), and `CallSubscenario`
  calls.
- Prefer if-else over a router when only one route should run or the branches must rejoin; choose by
  behavior, not cost.
- Prefer one multi-variable `util:SetVariables` over several single-variable modules.
- Map `{{setId.name}}` directly instead of adding a Get Variable module.
- Don't add an Iterator after search/list modules; they already iterate.
- Always state the operation cost of each proposed approach.

## Handling arguments

`$ARGUMENTS` is a URL or ID → Phase 1. A description → Phase 2. Both → fetch first, then clarify in Phase 2.
For customer work, start with automation-delivery. Never skip straight to editing.
