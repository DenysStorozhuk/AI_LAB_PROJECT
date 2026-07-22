# Category, stages, and clarifying-question parsing

Date: 2026-07-22
Status: Approved by user, ready for implementation

## Scope

Three additions to the Capture -> Inbox parsing flow. The "two vectors" Today
idea from earlier discussion is explicitly dropped, not part of this spec.

Build order (risk-managed, not user-visible ordering): (1) data model + Claude
prompt changes for category + stages, (2) UI for category tag + stages
checklist, (3) clarifying-questions round trip. If time runs out, (1) and (2)
alone are still a complete, demoable increment; (3) is additive on top.

## 1. Category

- New `Task.category` field: `"робота" | "здоровʼя" | "особисте"`.
- Claude infers it during the same parse call that already returns priority /
  estimatedMinutes / deadline (extend the existing JSON schema, one more key
  per task).
- Displayed as a colored tag on `TaskCard`, next to the priority pill. No
  filtering UI by category in this pass (explicitly deferred).

## 2. Stages

- New `Task.stages: { title: string; done: boolean }[]`. Claude generates
  2-5 short stage titles per task in the same parse call.
- `TaskCard` renders stages as a compact vertical checklist under the title:
  done stages struck through in green, the first not-done stage ("current")
  highlighted with a red left border/background, later ones dimmed.
- Tapping a stage toggles it done/not-done directly (no separate "advance"
  button — clicking the current stage marks it done and the next one becomes
  current automatically, since "current" is derived as first-not-done, not
  stored separately).
- **Bidirectional sync with the main task checkbox** (confirmed with user):
  - Marking the last remaining stage done -> task automatically flips to
    `status: "done"` (same as tapping the main checkbox today).
  - Tapping the main checkbox to mark the task done -> all stages flip to
    done.
  - Tapping the main checkbox to mark a done task not-done again -> all
    stages reset to not-done (full symmetry, simplest rule to reason about).
- Tasks with an empty `stages` array (e.g. edge cases in parsing) just show
  no checklist — main checkbox behaves exactly as it does today.

## 3. Clarifying questions before finalizing parse

- `/api/parse` gets a second possible response shape. Today it always
  returns `{ tasks: [...] }`. Now it may instead return
  `{ questions: string[] }` (max ~3 short questions) when Claude judges the
  input too ambiguous to parse responsibly (e.g., something that reads as
  urgent but has no resolvable deadline, or unclear scope).
- If no real ambiguity, behavior is unchanged — straight to `{ tasks: [...] }`
  in one call, same as today. This must not add friction to the common case.
- Capture UI: when `{ questions: [...] }` comes back, render those questions
  as plain text inputs directly under the textarea (not a separate screen).
  User fills them in, taps a "Продовжити" button, which re-calls
  `/api/parse` with the original text **plus** the question/answer pairs
  appended as extra context. That second call is expected to always return
  `{ tasks: [...] }" (the prompt for the follow-up call tells Claude it now
  has enough context and must finalize).
- Text-only, no voice round-trip for answering questions (per earlier
  agreement — mic stays as-is for the original dump only).

## Files touched

- `lib/types.ts` — add `category`, `stages` to `Task`; add `Stage` type.
- `app/api/parse/route.ts` — extend prompt/schema for category + stages;
  add ambiguity-detection branch returning questions; add a follow-up code
  path that accepts prior Q&A context.
- `components/TaskCard.tsx` — category tag, stages checklist, sync logic
  hooks (actual state mutation stays in `app/page.tsx`, same pattern as
  today's `onUpdate`/`onToggleDone`).
- `app/page.tsx` — extend `toggleDone` and add `toggleStage` handler with
  the bidirectional sync rule above.
- `components/CaptureView.tsx` — handle the `{ questions }` response shape,
  render inline answer inputs, second submit call.

## Out of scope / explicitly deferred

- Category filters/grouping UI in Inbox/Today.
- "Two vectors" Today view (dropped).
- Retro animation for big goals (dropped earlier).
