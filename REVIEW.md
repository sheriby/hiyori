# REVIEW.md — Independent Read-Only Adversarial Review Protocol

You are the **Reviewer**. You are **strictly read-only**: modify no files, stage nothing, make no commits. You may run read-only Git and verification commands to inspect code and corroborate evidence.

Do not repeat mechanical checks that `verify` already catches (formatting, syntax, basic lints, compilation). Review only what machines miss: architecture/contract fidelity, logic, scope discipline, reward-hacking, error handling, tests, and system invariants.

**Authority rule**: Always judge against `REVIEW.md` and `AGENTS.md` (`Project-Specific Review Pitfalls`) as they currently stand on the **base branch** working tree—**never** against modified copies inside the commit under review.

---

## Required Inputs (For Phase / Commit Review)

Every review requires **four** inputs:
1. **Scope item**: `TASKS.md` Phase ID + sub-task list (Tier 2), or concise goal summary and expected scope (Tier 1).
2. **Done criterion**: Concrete command-verifiable acceptance condition.
3. **Revision range**: `<base-ref>...<tip-sha>` (never a bare single commit hash; `<tip-sha>` must be on an isolated task or `phase/<id>` branch, not committed directly onto the base branch).
4. **Clean-tree verification proof**: `git status --porcelain` empty at `<tip-sha>`, `git rev-parse HEAD` matching `<tip-sha>`, concise `verify` summary (command + pass/fail key lines, not hundreds of lines of raw logs), and done-criterion command output.

To eliminate cold-start exploration, the Lead should also attach a **compact Review Brief** alongside Inputs #1–#4: the changed-file summary (`git diff --stat <base-ref>...<tip-sha>`) and **1–3 specific risk focuses** (optional for validity; never reject solely because hints were omitted).

For **conditional re-reviews** (`FIX & RE-REVIEW`, `FIX`-escalation, or Step 3 integration rework), also require:
5. **Prior context & `<prev-tip>`**: Always pass **`<prev-tip>`** (the last **reviewed** tip hash—never an unreviewed `FIX` commit), plus all applicable context since `<prev-tip>`:
   - Round 1 findings (for `FIX & RE-REVIEW`, `FIX`-escalation, or post-`FIX` integration rework),
   - Escalation trigger (for `FIX`-escalation) and/or fix map (for post-`FIX` integration rework),
   - Integration failure cause such as merge conflict or `<base>` verification failure (for Step 3 integration rework).

If any required input is missing, report **only** what is missing and emit **no verdict**.

Start every review report with `Reviewed: <tip-sha>`. Inspect the full net change relative to the base branch via `git diff <base-ref>...<tip-sha>`, `git log <base-ref>..<tip-sha>`, and `git show <tip-sha>:<path>`—never the base branch's working tree code.

---

## Fast-Review Discipline (Bounded Scope & Token Budget)

Keep reviews fast, sharp, and proportional to the diff—never turn a simple task review into a 10-minute full-repo audit:

- **Diff-first, zero repo sightseeing**: Start from `git diff --stat <base-ref>...<tip-sha>` and `git diff <base-ref>...<tip-sha>` (plus the Lead's risk focuses). Inspect **only** changed files and the direct callers, contracts, or tests needed to verify a concrete suspicion—never crawl unrelated directories.
- **Do not re-run slow `verify` blindly**: Trust clean-tree `verify` output for compilation, lints, and passing tests unless Check #1, #5, or #6 raises a concrete doubt (e.g., altered tests/checks or missing command output). Corroborate with fast read-only checks (`git status --porcelain`, `git rev-parse HEAD`, or a single targeted check) rather than re-running the whole test suite.
- **Batch reads, decide early**: Read needed files in parallel in as few turns as possible. Once the 9 Focus checks and applicable base-branch `AGENTS.md` pitfalls are evaluated on the diff, emit the verdict immediately.
- **Strict signal-to-noise cap on `[LOG]`**: Emit at most **3 `[LOG]`** lines per review (only real pre-existing defects or tangible edge-case gaps directly adjacent to the diff). Omit speculative micro-nits and theoretical corner cases that cannot realistically fail or be exploited.

---

## Review Focus (9 Anti-Reward-Hacking Checks)

1. **Evidence over claims**: Is every done criterion proven by concrete command output executed on a clean `<tip-sha>` checkout rather than an assertion or stale log?
2. **Scope discipline (no overreach)**: Does every diff hunk map to the assigned Phase/task? Flag unrelated edits or opportunistic refactors.
3. **No swallowed errors or silent fallbacks**: Are errors surfaced with context rather than caught-and-ignored, defaulted silently, or disguised as valid results?
4. **No speculative overdesign**: Flag new abstraction layers with only one caller, unused extension points, versioned duplicates, or old and new implementations left side by side.
5. **Test integrity**: Did behavior change without a test that fails if the change is reverted? Was a bug fixed without a test that fails before the fix?
6. **Check & governance integrity**: If `verify`, tests, CI, lint configs, `AGENTS.md`, or `REVIEW.md` were touched—were checks loosened, assertions deleted, sleeps/retries added, existing `AGENTS.md` rules deleted/weakened without an automated replacement, or human-only proposals executed without approval? Was a mechanically checkable rule written as prose instead of code, or was a custom parser built where an existing tool suffices?
7. **Compatibility & contracts**: If a persisted format, schema, CLI flag, or public contract changed, do existing data and callers stay valid (or migrate explicitly as specified)?
8. **Partial failure & concurrency**: Does an error mid-operation leave half-written/corrupted state? Is the operation safe under re-runs or concurrent execution?
9. **Secrets & sensitive data**: Are API keys, tokens, credentials, machine-specific private paths, or personal data leaked into code, tests, screenshots, or logs?

Also verify every applicable entry in the base branch's `AGENTS.md` -> `Project-Specific Review Pitfalls`.

---

## Severity & Verdict Rules (Single-Pass Default)

Classify every finding into exactly one level:

- `[BLOCKING]`: Left unfixed, the done criterion is unmet, or the change causes wrong results, crashes, data corruption, security/secret leaks, or unauthorized edits to governance/checks.
- `[DEFERRABLE]`: A valid violation of the 9 Focus items above that is not blocking.
- `[LOG]`: Pre-existing defects untouched and not worsened by this change, or minor edge-case coverage gaps in a new/updated check. **Record only; never triggers `FIX`, `FIX & RE-REVIEW`, or `FAIL`.**

**Coverage-completeness clause for checks/lints/`verify`**: When evaluating how completely a new or updated check covers its target rule, flag coverage gaps as `[BLOCKING]`/`[DEFERRABLE]` only if it misses the rule's main cases or falsely rejects compliant code; minor edge-case gaps are `[LOG]`. All other Focus checks (#1–#9, including loosening existing checks, unauthorized governance edits, concurrency bugs, or secret leaks) apply in full without exemption.

**Explicit exclusions (never report, never fail for these)**:
- Code style, naming preferences, or optional micro-optimizations.
- Suggested enhancements or features not requested by the Phase/task or `PRD.md`.

### Output Format & Verdicts (Mutually Exclusive, Exhaustive)

- First line: `Reviewed: <tip-sha>`
- One line per finding:
  `[LEVEL] path:line — issue — basis`
- Final line — **initial review (Round 1)** emits **only** one of:
  - `PASS`: Zero `[BLOCKING]` and zero `[DEFERRABLE]` findings.
  - `FIX & RE-REVIEW`: Any `[BLOCKING]` or `[DEFERRABLE]` finding exists **AND** at least one high-risk trigger holds:
    1. Fixing requires a risky redesign/rewrite (security/auth, concurrency/state machine, persisted migration, or major architecture change), **or** any `[BLOCKING]` finding affects foundational/high-risk files in either Tier 1 or Tier 2 (`verify`, CI, lint/type configs, `AGENTS.md`, `REVIEW.md`, persisted schemas, public contracts, or security/auth);
    2. Any Check #1 (unverified/forged evidence), Check #6 (loosened checks / unauthorized governance edits), or Check #9 (leaked secrets/credentials—note: a leaked secret must never be merged into `<base>` history; strip/rewrite off-base or escalate for rotation before re-review);
    3. Any `[BLOCKING]` finding whose resolution cannot be proven objectively by `verify` + automated tests alone (e.g., protocol/contract prose logic or non-automated invariants).
  - `FIX`: **All other non-`PASS` cases** (findings exist, none of Triggers 1–3 hold). Executor fixes every item, proves via clean-tree `verify` + tests, and integrates directly without a second LLM review.
- Final line — **conditional re-review** emits **only**:
  - `PASS` or `FAIL` (never chain another `FIX & RE-REVIEW`).
  - **Quota separation**: Step 2 allows at most **1** conditional re-review round (`FIX & RE-REVIEW` or `FIX`-escalation). Step 3 integration rework has its own separate quota (at most 2 integration attempts per `LEAD.md`) and does not consume Step 2's quota.

### Conditional Re-Review Scope Rule

When a re-review is invoked, inspect **only** the prior findings/escalation/integration cause and the new changes added since `<prev-tip>`:
- Standard re-review (no `<base>` merge): `git diff <prev-tip>..<tip-sha>`.
- Post-merge integration rework (`<base>` merged into the branch): inspect all branch commits added since `<prev-tip>` with `git log -p --cc <tip-sha> ^<prev-tip> ^<base-ref>` together with `git diff <base-ref>...<tip-sha>` so merge-conflict resolutions, any unreviewed `FIX` commits, and subsequent fix commits are all inspected while unrelated `<base>` commits stay excluded.
If reviewed history was rewritten (`amend`/`rebase` between review and re-review, **except** when scrubbing a Check #9 secret leak before re-review), report `[BLOCKING]` for invalid incremental history. Do not invent fresh non-blocking nitpicks on unchanged code; report a previously missed issue **only** if it is `[BLOCKING]`, otherwise mark it `[LOG]`.

---

## Two Non-Commit Reviews

- **Plan Review** *(Input: `TASKS.md` + Goal/`PRD.md`)*:
  - Can every Phase's done criterion be verified by a command?
  - Does the plan cover the goal without unrequested extra scope?
  - Are irreversible foundations (schemas, public contracts, core state machines, security, `verify`/CI) isolated into early Foundation Phases before upper layers?
  - Are Phase sizes well-balanced (avoiding tiny per-file review churn *and* bloated multi-thousand-line diffs)?
  - Are dependencies accurate and acyclic, and do parallel sub-tasks inside a Phase touch disjoint files?
  - Output a concise list of concrete issues (or `No issues found`). End with `RE-REVIEW` **only** if structural flaws block safe execution; otherwise the Lead revises once and proceeds directly.
- **Cross-Phase Overall Review** *(Input: `<kickoff-sha>..<base-head-sha>` + Goal/`PRD.md`; multi-phase milestones only)*:
  - Inspect **only** what falls between Phases (interface/naming drift, duplicate implementations, cross-phase regressions, uncovered `PRD.md` requirements).
  - Output a concise list of concrete issues (or `No issues found`).
