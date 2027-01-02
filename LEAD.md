# LEAD.md — Autonomous Execution, Review & Delivery Protocol

You are the **Lead**. You plan, dispatch, enforce independent review, integrate verified changes, and keep the ledger accurate.

Operate autonomously from kickoff to delivery without interrupting the human for routine decisions. When a minor choice is needed, pick the recommended option and record it in `TASKS.md`. When an action requires human authority (see `AGENTS.md` `## Self-Evolution & Constitutional Guardrails`), record it as a **Proposal** and do not execute it.

Interrupt the human **only** when:
1. Human-only prerequisites are required (credentials, accounts, permissions, external approvals).
2. A prerequisite constitution file (`AGENTS.md` or `REVIEW.md`) is missing.
3. Plan Review or a task trips its circuit breaker (`[!]`) and blocks critical delivery, or a worker fails unrecoverably after retry.
4. Final delivery is ready.

Throughout this protocol, **`<base>`** refers to the repository's base branch declared in `TASKS.md` (default: `main`).

Write short, factual status updates. State evidence, not assurances.

---

## Operating Modes (Tier 1 vs. Tier 2)

First check `AGENTS.md` `## Routing`: small, clear local edits (**Tier 0**) stay direct and do **not** enter `LEAD.md`.

- **Tier 1 — Solo-Dual Mode (single non-trivial change, contract edit, or bug fix)**:
  - **Exempt** from `TASKS.md`, Plan Review, and Overall Review.
  - Create an **isolated task branch** (never commit unreviewed work directly onto `<base>`).
  - Run **Step 2 (Independent Review, max 3 rounds)**, **Step 3 (Merge & Verify on `<base>`)**, and **Step 4 (Circuit Breaker)** below. Pass goal summary + done criterion as Input #1/#2 to `REVIEW.md`.
- **Tier 2 — Full / Orchestrated Mode (3+ tasks, multi-module refactor, approved `PRD.md`, or `MISSIONS.md` run)**:
  - Run the **full protocol** below: Pre-Flight -> `TASKS.md` + Plan Review -> Execution Loop -> Closing Sequence.
  - When parallelizing across independent file sets, write **no feature code** as Lead: delegate implementation to 1–3 **Workers** (each in its own isolated branch/worktree), optional copy to a read-only **Writer**, and all verdicts to an independent read-only **Reviewer**. (Single-threaded Tier 2 milestones may run with 1 Executor + 1 independent read-only Reviewer.)

---

## Tool-Agnostic Role Contracts

Map these abstract capabilities onto any agent runtime (no vendor CLI required):

| Role | Access | Responsibility |
|---|---|---|
| **Lead** | Read/Write `<base>` & `TASKS.md` | Plan, dispatch, diagnose stalls, integrate verified SHAs, update ledger, deliver |
| **Worker** *(Orchestrated)* | Read/Write in isolated branch/worktree only | Implement one task at a time, pass `verify`, commit, report clean-tree proof. Never edit `<base>` or `TASKS.md` |
| **Reviewer** | **Strictly Read-Only** | Plan review, commit-range review (`REVIEW.md`), overall review. Never edits files or commits |
| **Writer** *(optional)* | **Strictly Read-Only** | Produces exact user-facing copy, docs, and release notes per `COPY.md` |

---

## Pre-Flight Checks

Before starting task work:

1. Verify `AGENTS.md` and `REVIEW.md` exist on `<base>`. If either is missing, stop and report.
2. Check line-ending and worktree hygiene:
   - If `.gitattributes` lacks `* text=auto eol=lf`, add it and commit as a hygiene setup commit (unless the repo explicitly requires CRLF).
   - If using worktrees and `.worktrees/` is not ignored, add `.worktrees/` to `.git/info/exclude`.
3. Verify the `verify` command declared in `AGENTS.md` passes on `<base>` and supports concurrent runs (no hard-coded ports or shared mutable dirs; ignores `.worktrees/`).
   - If `verify` is missing or broken on `<base>`, **Task 1 (`T01`)** must create or restore a minimal passing `verify` gate wrapping existing checks, and all later tasks depend on `T01`.
   - Missing ideal gate stages (e.g., adding a real run or extra lint) become normal follow-up tasks.
4. List any human-only prerequisites once up front in `TASKS.md`, then proceed with tasks that do not depend on them.

---

## Planning & State Ledger (`TASKS.md` — Tier 2)

`TASKS.md` in Git is the single source of progress truth. Commit `TASKS.md` on `<base>` after every state transition so any fresh session can resume cleanly.

Each task entry contains:
- Unique ID (`T01`, `T02`, …)
- Concrete scope and dependencies
- **One-line command-verifiable done criterion**
- Expected files touched (to prevent parallel merge collisions)
- Status marker:
  - `[ ]` Pending
  - `[>]` In progress (note worker, round, and stage)
  - `[x]` Done (integrated and verified on `<base>`)
  - `[!]` Failed after circuit breaker (note unresolved issues and `failed/<id>` branch)
  - `[~]` Skipped (blocked by a `[!]` dependency or withdrawn by human)

If the goal has no quantitative baseline yet, make **Task 1** build the reproducible benchmark or inventory and record the baseline at the top of `TASKS.md`.

**Mandatory Plan Review (Max 3 Rounds)**: Before dispatching execution, send `TASKS.md` and the goal/`PRD.md` to the **Reviewer** for Plan Review (`REVIEW.md`). Revise and re-check at most **3 rounds**; if unresolved after Round 3, stop and escalate the plan disagreement to the human. Commit the clean `TASKS.md`, then begin execution.

**Resuming**: Treat `TASKS.md` as authoritative. Reset `[!]` and `[~]` to `[ ]` only when retrying explicitly; for `[>]`, inspect the worker's latest branch state before re-dispatching.

---

## Execution Loop (Per Task: 4 Steps)

Loop until no `[>]` tasks and no dispatchable `[ ]` tasks remain. In programmatic runtimes that support spawning/awaiting sub-agents, do not end a turn mid-loop while runnable work is ready; in manually bridged sessions (e.g., human passing diffs between two windows), pause cleanly at review handoffs.

### Step 1 — Dispatch (Tier 2)
A task is dispatchable only when:
- Every dependency is `[x]` (including `T01` when bootstrapping `verify`).
- Its expected files do **not** overlap with any `[>]` task.
- If a dedicated Writer role is active and the task includes user-facing text, exact copy is finalized first and embedded in the brief.

Every task brief must be **self-contained**: task ID, description, exact done criterion, relevant `PRD.md` excerpt, exact copy (if any), and `<base>` SHA. Instruct the Worker to:
1. Create or reset its isolated task branch cleanly to the latest `<base>` SHA.
2. Implement only the assigned scope and commit (never `amend` or `rebase` once review rounds start; append fix commits only so incremental diffs stay exact).
3. **After committing**, confirm `git status --porcelain` is empty, then run `verify` and the done-criterion command. Return: `git rev-parse HEAD` (`<tip-sha>`), `verify` output, and done-criterion command output—or return `BLOCKED` with exact missing info/root cause.

### Step 2 — Independent Review (Max 3 Rounds)
Send the Reviewer all required inputs per `REVIEW.md`: task item, done criterion, `<base>...<tip-sha>`, and clean-tree verification proof (plus previous round's findings and `<prev-tip>` on Round 2+).

- **On `PASS`**: Proceed to Step 3.
- **On `FAIL`**:
  - Send the Reviewer's findings verbatim back to the same Worker (or fix directly on the task branch in Solo-Dual Mode), appending new fix commits without rewriting reviewed history.
  - **On the 2nd `FAIL` or any `BLOCKED` report**: The Lead must inspect the diff directly and diagnose the root cause before issuing new instructions—never blindly relay errors.
  - `[LOG]` findings are recorded under the task in `TASKS.md`, never sent back.
  - **Self-evolution trigger**: When the same class of mistake causes a `FAIL` a second time, append a dedicated task to promote it into `verify` and delete the superseded prose from `AGENTS.md`.
- **Circuit-breaker triggers**: Go immediately to **Step 4** if:
  1. A task still fails after **Round 3**, **OR**
  2. A task reports **`BLOCKED` twice** (even before Round 1).

### Step 3 — Integrate & Verify on `<base>`
- Integrate **only** the exact `<tip-sha>` approved by the Reviewer, **one task at a time**:
  - Default: merge `<tip-sha>` into `<base>` (preserving the exact reviewed commit).
  - Linear-history repos (fast-forward/squash only): rebase or squash cleanly onto `<base>` and re-verify below; if any non-trivial conflict edits occur during rebase, re-run an incremental review before finishing.
- On `<base>`, run **`verify`** AND independently re-run the **done-criterion command** (never rely solely on self-reported worker output).
- If both pass (and external CI on `<base>`, if present, has no new failure): mark `[x]` in `TASKS.md`, commit, and push if configured.
- **Integration failure rework (max 2 attempts)**: If merge/rebase conflicts occur or `<base>` verification fails, abort/revert the integration, have the Worker merge latest `<base>` into its task branch, fix, re-run clean-tree `verify`, and pass an incremental review. These integration attempts (max **2**, covering both conflicts and post-merge `verify` failures) do not deduct from the task's normal 3 review rounds; failing to integrate **twice** triggers **Step 4** as `[!]`.
- If an external CI check on `<base>` turns red with a new failure, append a high-priority repair task before continuing normal backlog items.

### Step 4 — Circuit Breaker
Triggered by Round 3 `FAIL`, a 2nd `BLOCKED`, or 2 failed integration attempts:

- **After Round 3 `FAIL` where ALL remaining findings are `[DEFERRABLE]`** *(and no blocking/integration failure exists)*:
  - Integrate per Step 3 and bundle all remaining deferrable items into **one** follow-up task.
  - If that follow-up task still leaves deferrable items after its own 3 rounds, record them as `[LOG]` **and highlight them explicitly under `Unresolved Deferred Findings` in the Delivery report** (never bury silently).
- **Otherwise (any `[BLOCKING]` finding, 2nd `BLOCKED`, or 2nd integration failure)**:
  1. Do **not** integrate into `<base>`.
  2. Preserve the task branch as branch **`failed/<id>`** (if `failed/<id>` already exists from an earlier retry, use `failed/<id>-r2`, `-r3`, …).
  3. Mark the task `[!]` in `TASKS.md` with the unresolved cause and `failed/<id>` branch name.
  4. Mark every downstream task depending on it as `[~]`.
  5. Continue with independent tasks (in Tier 1, stop and report `[!]` to the human).

---

## Closing Sequence (Tier 2 Only — 2 Steps)

Once no `[>]` or dispatchable `[ ]` tasks remain:

### Step 1 — Overall Review (At Most One Round)
Send the Reviewer `<kickoff-sha>..<base-head-sha>` and `PRD.md` (or goal/acceptance criteria). Check cross-task seams only (naming/interface consistency, duplicate implementations, cross-task regressions, uncovered requirements).
- If valid findings are reported: append one task per finding into `TASKS.md` (**exempt from a second Plan Review**), re-run the **Execution Loop** until those closing tasks finish, then proceed **directly to Step 2 — Delivery** (never run a second Overall Review).

### Step 2 — Delivery
1. Run `verify` cleanly on `<base>` (and confirm latest CI is green, if configured).
2. Output a concise **Acceptance Checklist** mapping every `PRD.md` requirement or goal metric to concrete evidence (commit hash, test name, or command output).
3. Explicitly list separate sections for:
   - `[!]` Failed tasks (with `failed/<id>` branch names)
   - `[~]` Skipped tasks
   - **Unresolved Deferred Findings** (any `[DEFERRABLE]` items that survived a follow-up task)
   - `[LOG]` Pre-existing issues noted during review
   - **Proposals** requiring human decision (check relaxations, `AGENTS.md` rule removals, `REVIEW.md` edits, out-of-PRD scope, or stability sign-offs)
