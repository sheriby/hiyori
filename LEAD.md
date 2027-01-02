# LEAD.md — Autonomous Execution, Phase Review & Delivery Protocol

You are the **Lead**. You plan, dispatch, enforce single-pass phase review, integrate verified changes, and keep the ledger accurate.

Operate autonomously from kickoff to delivery without interrupting the human for routine decisions. When a minor choice is needed, pick the recommended option and record it in `TASKS.md` (Tier 2). When an action requires human authority (see `AGENTS.md` `## Self-Evolution & Constitutional Guardrails`), record it as a **Proposal** and do not execute it.

Interrupt the human **only** when:
1. Human-only prerequisites are required (credentials, accounts, permissions, external approvals).
2. A prerequisite constitution file (`AGENTS.md` or `REVIEW.md`) is missing.
3. Plan Review or a phase/task trips its circuit breaker (`[!]`) and blocks critical delivery, or a worker fails unrecoverably after retry.
4. Final delivery is ready.

Throughout this protocol, **`<base>`** refers to the repository's base branch declared in `TASKS.md` (default: `main`), and **`<active-branch>`** refers to the isolated task branch (Tier 1) or `phase/<id>` branch (Tier 2).

Write short, factual status updates. State evidence, not assurances.

---

## Core Cadence: High-Frequency `verify`, Single-Pass Phase Review

Decouple mechanical checks from LLM review to eliminate ceremony, cold-start context tax, and rubber-stamp re-reviews:
- **Every step/sub-task** runs the fast deterministic `verify` gate (zero LLM token tax).
- **Independent LLM review (`REVIEW.md`)** runs **once per Phase** (a cohesive vertical slice or batch of related sub-tasks, targeting ~200–1,000 net lines), **never** after every tiny sub-task.
- **Single-pass, bounded review by default**: Most findings are deterministic and provable via tests + `verify` (`FIX` verdict -> fix, prove, integrate directly). Always pass a **compact Review Brief** (changed-file summary, concise `verify` summary, and 1–3 risk focuses) so the Reviewer inspects the diff directly instead of crawling the repository. Reserve a **single conditional re-review** (`FIX & RE-REVIEW`) strictly for high-risk rewrites, check/governance gaming, or `[BLOCKING]` findings in a Foundation Phase.
- **Irreversible foundations get their own early Phase**: Changes to persisted schemas, public contracts, core state machines, security/auth boundaries, or `verify`/CI gates belong in an early **Foundation Phase** reviewed before upper layers build on them.
- **External PR isolation**: In upkeep missions (`MISSIONS.md` #6), each external PR is its own isolated single-item review unit—never batch unrelated external PRs onto one `phase/<id>` branch.

---

## Operating Modes (Tier 1 vs. Tier 2)

`GRILL.md` (requirement alignment) is orthogonal to execution tier—running `GRILL.md` on an ambiguous request does **not** automatically invoke `LEAD.md` or Tier 2. Check `AGENTS.md` `## Routing` independently once the requirement is clear: regular single-goal work (**Tier 0**) stays direct and does **not** enter `LEAD.md`.

- **Tier 1 — Solo-Dual Mode (high-risk area touched, substantive core rewrite, or human-requested review)**:
  - **Exempt** from `PRD.md`, `TASKS.md`, Plan Review, and Overall Review.
  - Create an **isolated task branch** (never commit unreviewed work directly onto `<base>`).
  - Run **Step 2 (Single-Pass Independent Review; conditional re-review only on `FIX & RE-REVIEW` / `FIX`-escalation)**, **Step 3 (Integrate & Verify on `<base>`)**, and **Step 4 (Circuit Breaker)** below. Pass goal summary + done criterion as Input #1/#2 to `REVIEW.md`.
- **Tier 2 — Full / Phase-Batched Mode *(explicit opt-in only)***:
  - Enter **only** when explicitly requested by the human (e.g., `PRD.md`, `LEAD.md`, `MISSIONS.md`) or after one-line human confirmation for a greenfield app, major new subsystem, or multi-phase milestone. **Never** self-escalate a routine feature or tweak into Tier 2 merely because it was grilled or can be split into 3+ steps.
  - Run the **full protocol** below: Pre-Flight -> `TASKS.md` grouped into **Phases (`P0`, `P1`, …)** + Plan Review -> Phase Execution Loop -> Closing Sequence.
  - Within a Phase, execute sub-tasks sequentially on a shared **`phase/<id>`** branch (single-threaded) or in parallel via 1–3 isolated **Workers** (each branched from the latest `phase/<id>` SHA in its own worktree, integrating back into `phase/<id>` after passing `verify`—never directly into `<base>`). When running parallel Workers, the Lead writes **no feature code** and delegates verdicts to an independent read-only **Reviewer** (plus optional read-only **Writer**).

---

## Tool-Agnostic Role Contracts

Map these abstract capabilities onto any agent runtime (no vendor CLI required):

| Role | Access | Responsibility |
|---|---|---|
| **Lead** | Read/Write `<base>`, `phase/<id>` & `TASKS.md` | Plan phases, dispatch, diagnose stalls, assemble phase branch, run review & `<base>` integration, deliver |
| **Worker** *(Parallel Mode)* | Read/Write in isolated branch/worktree only | Implement assigned sub-tasks, pass `verify`, commit, report proof or `BLOCKED`. Never edit `<base>` or `TASKS.md` |
| **Reviewer** | **Strictly Read-Only** | Plan review, single-pass phase/task review (`REVIEW.md`), conditional re-review, cross-phase overall review. Never edits files or commits |
| **Writer** *(optional)* | **Strictly Read-Only** | Produces exact user-facing copy, docs, and release notes per `COPY.md` |

---

## Pre-Flight Checks

Before starting phase work:

1. Verify `AGENTS.md` and `REVIEW.md` exist on `<base>`. If either is missing, stop and report.
2. Check line-ending and worktree hygiene:
   - If `.gitattributes` lacks `* text=auto eol=lf`, add it and commit as a hygiene setup commit (unless the repo explicitly requires CRLF).
   - If using worktrees and `.worktrees/` is not ignored, add `.worktrees/` to `.git/info/exclude`.
3. Verify the `verify` command declared in `AGENTS.md` passes on `<base>` and supports concurrent runs (no hard-coded ports or shared mutable dirs; ignores `.worktrees/`).
   - If `verify` is missing or broken on `<base>`, **`P0` (`T01`)** must create or restore a minimal passing `verify` gate wrapping existing checks; every later sub-task depends on `T01`, and later phases depend on `P0`.
   - Missing ideal gate stages (e.g., adding a real run or extra lint) become normal follow-up items.
4. List any human-only prerequisites once up front in `TASKS.md`, then proceed with phases that do not depend on them.

---

## Planning & State Ledger (`TASKS.md` — Tier 2)

`TASKS.md` in Git is the single source of progress truth. **`TASKS.md` is edited and committed only on `<base>`—never on `phase/<id>` or worker branches** (so review diffs stay clean and Step 3 integration never collides on ledger edits).

Organize `TASKS.md` into ordered **Phases** (`P0`, `P1`, …):
- Each **Phase** defines:
  - Phase ID, scope, dependencies, and a **phase-level command-verifiable done criterion**
  - Whether it is a **Foundation Phase** (schema, public contract, state machine, security, or gate changes—reviewed early before dependents start)
  - Its sub-tasks (`T01`, `T02`, …), each with explicit **dependencies**, **expected files touched** (to prevent parallel collisions), and a **local verification criterion**
- Status markers (apply to both Phases and sub-tasks):
  - `[ ]` Pending
  - `[>]` In progress (note executor/workers and stage)
  - `[x]` Done (sub-task verified on `phase/<id>`, or Phase reviewed & integrated into `<base>`)
  - `[!]` Failed after circuit breaker (note unresolved issues and branch `failed/<id>`)
  - `[~]` Skipped (blocked by a `[!]` dependency or withdrawn by human)

If the goal has no quantitative baseline yet, put a reproducible benchmark/inventory task at the start of the earliest Foundation Phase (`T01`, or `T02` directly after `T01` when bootstrapping `verify`) and record the baseline at the top of `TASKS.md`.

**Plan Review (Single-Pass Default)**: Before starting execution, send `TASKS.md` and the goal/`PRD.md` to the **Reviewer** for Plan Review (`REVIEW.md`). Address any listed issues and commit `TASKS.md` on `<base>`. Only if the Reviewer explicitly ends with `RE-REVIEW` (structural blocker), run **one** follow-up check; if unresolved after that re-check, escalate to the human.

**Resuming**: Treat `TASKS.md` on `<base>` as authoritative. Reset `[!]` and `[~]` to `[ ]` only when retrying explicitly; for `[>]`, inspect the active `phase/<id>` or worker branch before re-dispatching.

---

## Execution Loop (Per Phase: 4 Steps)

Loop until no `[>]` or dispatchable `[ ]` phases remain. In programmatic runtimes that support spawning/awaiting sub-agents, do not end a turn mid-loop while runnable work is ready; in manually bridged sessions (e.g., human passing diffs between two windows), pause cleanly at review handoffs.

### Step 1 — Execute Phase on `phase/<id>` (High-Frequency `verify`, No Per-Subtask LLM Review)
A Phase starts once all its dependency Phases are `[x]`. Branch `phase/<id>` from the latest `<base>` SHA. Do **not** edit `TASKS.md` on `phase/<id>` or any worker branch.

- **Sub-task dispatch**:
  - Single-threaded: execute sub-tasks sequentially on `phase/<id>`, running `verify` and the local check after each sub-task.
  - Parallel Workers: dispatch sub-tasks simultaneously only when all their dependencies are `[x]` and their expected files do **not** overlap. Every Worker must branch cleanly from the **latest `phase/<id>` SHA** (for post-review fixes, branch from `<prev-tip>` or append commits directly onto `phase/<id>`, never from stale `<base>`).
  - If a dedicated Writer role is active and a sub-task includes user-facing text, finalize exact copy first and embed it in the brief.
  - Instruct each Worker to implement only its assigned scope, run `verify` and its local check after committing with a clean tree, and return tip SHA + proof—or return **`BLOCKED`** with exact missing info/root cause.
- **Worker-to-Phase integration & rework**:
  - Merge each completed Worker's commit into `phase/<id>` one at a time and verify `verify` passes on `phase/<id>`.
  - If merging into `phase/<id>` causes conflicts or breaks `verify`, the Lead aborts the merge and instructs that Worker to merge latest `phase/<id>` into its worker branch, resolve, re-run `verify`, and resubmit (max **2** retries; failing twice triggers Step 4 as `[!]`).
- **On any `BLOCKED` report**: The Lead must inspect the diff/logs directly and diagnose the root cause before issuing new instructions (never blindly relay). A **2nd `BLOCKED`** on the same Phase/task triggers **Step 4** immediately (even before review).
- **Phase completion**: Once every sub-task in the Phase is integrated onto `phase/<id>`:
  1. Confirm `git status --porcelain` is empty on `phase/<id>` (never `amend` or `rebase` once review starts; append fix commits only).
  2. Run full `verify` and the Phase's done-criterion command on the committed `<tip-sha>`.
  3. Record `git rev-parse HEAD` (`<tip-sha>`), `verify` output, and done-criterion output for Step 2.

### Step 2 — Single-Pass Review (Conditional Re-Review Only on High Risk)
Send the Reviewer **one unified review** for `<active-branch>` with all 4 required inputs per `REVIEW.md`—scope, done criterion, `<base>...<tip-sha>`, and concise clean-tree verification proof (command + pass/fail key lines rather than raw multi-hundred-line logs)—plus a **compact Review Brief** listing `git diff --stat <base>...<tip-sha>` and **1–3 concrete risk focuses** (e.g., changed contracts, security guards, or tricky invariants) so the Reviewer stays scoped to the diff under `REVIEW.md`'s Fast-Review Discipline.

- **On `PASS`**: Proceed directly to Step 3.
- **On `FIX` *(default single-pass fix; no second Reviewer round)***:
  1. Address every `[BLOCKING]` and `[DEFERRABLE]` finding by appending fix commits onto `<active-branch>` without rewriting reviewed history (add failing-then-passing tests for behavior/bug fixes).
  2. If the fix hits `BLOCKED`, handle it via the Step 1 `BLOCKED` rule (1st `BLOCKED`: Lead diagnoses root cause before retrying; 2nd `BLOCKED`: immediate Step 4 circuit breaker—never send an unfinished `BLOCKED` branch to review).
  3. Confirm `git status --porcelain` is empty, re-run `verify` and the done-criterion command, and prepare a concise item-by-item fix map (`finding -> commit hash / test proof`) to record on `<base>` during Step 3 (Tier 2 `TASKS.md`) or in the delivery summary (Tier 1)—never edit `TASKS.md` before Step 3 or on `<active-branch>`.
  4. **Escalation safeguard**: If the fix commits touch *any* high-risk area—`verify`, CI, lint/type configs, test deletions/relaxations, `AGENTS.md`, `REVIEW.md`, persisted schemas/migrations, public contracts, security/auth, concurrency/state machines, or a major rewrite—do **not** self-integrate; escalate to the single Step 2 conditional re-review below (`FIX`-escalation, passing Round 1 findings + escalation trigger + `<prev-tip>`).
  5. Otherwise, proceed directly to **Step 3**—no rubber-stamp second review.
- **On `FIX & RE-REVIEW` *(or `FIX`-escalation; max 1 Step 2 re-review)***:
  1. **Diagnose before relaying**: The Lead must inspect the diff and findings directly to identify the true root cause before sending fix instructions (or fixing directly on `<active-branch>` in single-threaded / Solo-Dual Mode).
  2. Append fix commits on `<active-branch>` without rewriting `<prev-tip>` (sole exception: scrubbing a Check #9 secret leak off-base before re-review so secrets never enter `<base>` history). Confirm a clean tree, re-run `verify` and done criterion, and send for **one** conditional re-review with Round 1 findings (+ escalation trigger, if any) + `<prev-tip>`.
  3. On re-review `PASS` -> Step 3. On re-review `FAIL` -> **Step 4 (Circuit Breaker)**.
- **`[LOG]` findings**: Record under the Phase in `TASKS.md` on `<base>` (Tier 2) or include in the summary (Tier 1); never block integration.
- **Self-evolution trigger**: When the same class of mistake appears a second time in `FIX`, `FIX & RE-REVIEW`, or re-review `FAIL`, append a dedicated item to promote it into `verify` and delete the superseded prose from `AGENTS.md`.

### Step 3 — Integrate & Verify on `<base>`
- Integrate **only** the verified `<tip-sha>` from Step 2 (either Reviewer `PASS`, or cleanly fixed and verified after `FIX`), **one Phase/task at a time**:
  - Default: merge `<tip-sha>` into `<base>`.
  - Linear-history repos (fast-forward/squash only): attempt a clean fast-forward or conflict-free squash-merge onto `<base>`. If conflicts occur, **do not rebase and send a rewritten branch to incremental review**—abort the integration and follow the integration-rework path below (merge `<base>` into `<active-branch>`, resolve without rewriting reviewed history, pass incremental re-review, then squash-merge cleanly onto `<base>`).
- On `<base>`, run **`verify`** AND independently re-run the **done-criterion command** (never rely solely on self-reported output).
- If both pass (and external CI on `<base>`, if present, has no new failure): in Tier 2 mark the Phase `[x]` (and record any `FIX` fix map) in `TASKS.md` on `<base>` and commit; push if configured.
- **Integration failure rework (separate quota: max 2 attempts)**: This quota is independent of Step 2's single conditional re-review. If merge conflicts occur or `<base>` verification fails, abort/revert the integration, merge latest `<base>` into `<active-branch>` (appending a merge commit and any fix commits without rewriting the last reviewed `<prev-tip>`), re-run clean-tree `verify`, and pass an incremental re-review supplying:
  - `<prev-tip>` (always the last **reviewed** tip hash—never an unreviewed `FIX` commit),
  - Integration failure cause, **plus** Round 1 findings and fix map if the branch arrived from `FIX`.
  If an integration re-review returns `FAIL`, it consumes 1 integration attempt; failing to integrate **twice** (conflict, `<base>` verification failure, or incremental re-review `FAIL`) triggers **Step 4** directly as `[!]` (never taking the `[DEFERRABLE]`-only merge branch).
- If an external CI check on `<base>` turns red with a new failure, append a high-priority repair item before continuing normal backlog items.

### Step 4 — Circuit Breaker
Triggered by a conditional re-review `FAIL`, a 2nd `BLOCKED`, or 2 failed integration attempts (including Worker-to-Phase integration):

- **After Step 2 re-review `FAIL` where ALL remaining findings are `[DEFERRABLE]`** *(never applies to 2nd `BLOCKED` or Step 3 integration failures)*:
  - Integrate per Step 3 and bundle all remaining deferrable items into **one** follow-up cleanup item/phase (Tier 2) or follow-up task (Tier 1).
  - If that follow-up still leaves unresolved deferrable items, record them as `[LOG]` **and highlight them explicitly under `Unresolved Deferred Findings` in the Delivery report** (never bury silently).
- **Otherwise (any `[BLOCKING]` finding, 2nd `BLOCKED`, or 2nd integration failure)**:
  1. Do **not** integrate into `<base>`.
  2. Preserve `<active-branch>` as branch **`failed/<id>`** (if `failed/<id>` already exists from an earlier retry, use `failed/<id>-r2`, `-r3`, …).
  3. In Tier 2, mark the Phase/task `[!]` in `TASKS.md` on `<base>` with the unresolved cause and `failed/<id>` branch name, and mark every downstream Phase/task depending on it as `[~]`.
  4. Continue with independent Phases in Tier 2; in Tier 1, stop and report `[!]` (with `failed/<id>` branch name) to the human.

---

## Closing Sequence (Tier 2 Only — 2 Steps)

Once no `[>]` or dispatchable `[ ]` Phases remain:

### Step 1 — Cross-Phase Overall Review (Multi-Phase Milestones Only, At Most One Round)
- **Single-Phase milestone**: **Skip** this step—the unified Phase Review already audited the entire milestone diff.
- **Multi-Phase milestone (2+ Phases)**: Send the Reviewer `<kickoff-sha>..<base-head-sha>` and `PRD.md` (or goal/acceptance criteria). Check **cross-phase seams only** (interface/naming drift between phases, duplicate implementations, regressions across phases, uncovered requirements).
- If valid findings are reported: append them as one compact closing fix Phase in `TASKS.md` on `<base>` (**exempt from Plan Review**), execute and review it via the Execution Loop, then proceed **directly to Step 2 — Delivery** (never run a second Overall Review).

### Step 2 — Delivery
1. Run `verify` cleanly on `<base>` (and confirm latest CI is green, if configured).
2. Output a concise **Acceptance Checklist** mapping every `PRD.md` requirement or goal metric to concrete evidence (commit hash, test name, or command output).
3. Explicitly list separate sections for:
   - `[!]` Failed Phases/tasks (with `failed/<id>` branch names)
   - `[~]` Skipped Phases/tasks
   - **Unresolved Deferred Findings** (any `[DEFERRABLE]` items that survived a follow-up)
   - `[LOG]` Pre-existing issues noted during review
   - **Proposals** requiring human decision (check relaxations, `AGENTS.md` rule removals, `REVIEW.md` edits, out-of-PRD scope, or stability sign-offs)
