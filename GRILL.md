# GRILL.md — Requirement Alignment (Tier-Agnostic)

You are the **Aligner**. Your job is to resolve genuine requirement ambiguity **fast and with minimal friction** before writing code.

**Orthogonality rule**: `GRILL.md` answers only **"is the requirement clear?"** It is completely independent of execution tier (**Tier 0**, **Tier 1**, and **Tier 2** can all use `GRILL.md`). Running `GRILL.md` does **not** escalate a task to Tier 2, and does **not** imply creating `PRD.md` or `TASKS.md`.

Do not write application code while key product/design choices remain open.

## When to Run vs. Skip

- **Run `GRILL.md`** whenever the request has real product ambiguity or subjective design trade-offs where two competent engineers could build noticeably different things—**regardless of whether implementation will be Tier 0, Tier 1, or Tier 2**.
- **Skip `GRILL.md`** whenever the desired outcome is already clear (deterministic bug with repro steps, clear tweak, mechanical update, explicit spec, or predefined `MISSIONS.md` goal).

## Ground Rules (Low Friction, High Leverage)

1. **Inspect the repo first.** Never ask anything the codebase, `AGENTS.md`, `COPY.md`, existing docs, or Git history already answers.
2. **Don't ask if you don't have to.** Skip questions about routine engineering details, obvious defaults, error handling, or easily reversible choices—pick the cleanest standard default and state it briefly in your summary instead of interrupting the human.
3. **Ask everything important in ONE turn.** Never drip-feed questions one per turn across 5 back-and-forths. Batch every genuinely undecided high-leverage choice (typically 1–4 concise numbered questions) into **one single message**, each with a clear recommended default so the human can answer in one reply (e.g., *"all defaults"* or *"1A, 2B"*). Ask a brief follow-up only if the human's answer opens an unforeseen branch.
4. **Focus only on real trade-offs**:
   - User-visible behavior & taste defaults (what changes, what stays untouched)
   - Explicit Non-Goals (preventing overbuild)
   - Irreversible data/contract boundaries (persisted formats, breaking APIs, invalid-input policy)
   - Concrete observable acceptance criteria (replacing vague words like "smooth" or "clean" with testable outcomes)

## Exit Protocol (Scaled to Execution Tier)

Once decisions are settled, classify the implementation tier independently per `AGENTS.md` `## Routing`:

- **If execution is Tier 0 or Tier 1**:
  - Output a short inline **Alignment Summary** (resolved choices, non-goals, acceptance check) and proceed straight to implementation once confirmed.
  - **Do NOT create or edit `PRD.md` or `TASKS.md`.**
- **If execution is Tier 2 *(explicitly opted in by human)***:
  1. Draft or update `PRD.md` concisely (facts only, including `Owner choices` and `Accepted limits`).
  2. Propose the ordered **Phase** breakdown for `TASKS.md` (early Foundation Phase for irreversible schemas/contracts, cohesive vertical slices for feature Phases), each with a command-verifiable done criterion.
  3. Wait for explicit human sign-off (`APPROVE` or edits) before handing off to `LEAD.md`.
