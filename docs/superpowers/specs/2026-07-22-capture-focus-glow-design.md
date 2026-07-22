# Capture screen: focus/ambient glow design

Date: 2026-07-22
Status: Approved by user, ready for implementation

## Problem / goal

The Capture screen ("Що в голові?") is the entry point of the product and currently
looks static/flat. We want a subtle ambient visual treatment that (a) draws the eye
to the input field as the one thing that matters on this screen, and (b) visually
reinforces the product's core promise — "AI turns chaos into clarity" — at the exact
moment the user hands their brain-dump to Claude for parsing.

Out of scope for this spec (explicitly deferred, not part of this change):
- The retro 8-bit knight/dragon animation for "big goals" (flagged as high-risk /
  high-effort earlier in this conversation, shelved for now).
- Task categorization (work/health/personal), stage breakdowns, clarifying-question
  flow, and the "two vectors" Today view — separate, larger spec, not started.

## Visual states

The Capture screen has three states, all implemented as CSS transitions/keyframes
driven by existing React state (`loading`, and the existing success flag) in
`CaptureView.tsx`. No new npm dependencies.

**1. Idle** (default, nothing happening)
- The header ("Що в голові?"), subtitle, and bottom tab bar get a light
  `backdrop-filter: blur(4–6px)` + `brightness(0.7)` treatment — slightly
  defocused, ambient.
- The card containing the textarea stays fully sharp, elevated visually
  above that blurred layer (soft static glow ring around its border,
  using the existing accent color).
- Occasionally (random interval roughly every 10–20s — a demo-friendly stand-in
  for the user's original "every ~30 min, different spot" idea, deliberately
  sped up so it's visible on a short Loom recording and in normal use), a soft
  blurred radial-gradient "glint" fades in and out at a randomly chosen screen
  edge (top-left / top-right / bottom-left / bottom-right). Purely decorative:
  `pointer-events: none`, must never intercept clicks/taps.

**2. Loading** (user tapped "Розібрати на задачі", waiting on the Claude API call)
- Replaces the earlier "drifting cloud blobs" idea (rejected in review — more
  moving parts than needed, higher chance of a visual bug under time pressure).
- Instead: the same glow ring around the textarea card switches from static to
  a pulsing/"breathing" animation (scale + brightness oscillation, similar to
  common "AI is thinking" indicators). This is a **looping** animation with no
  fixed duration, since actual API latency is variable (typically 1–5s but not
  guaranteed) — it must keep looping cleanly for as long as `loading === true`,
  however long that turns out to be.
- The button label can keep its existing "Розбираю…" text alongside this, or
  drop the text if the glow read is clear enough on its own — implementer's
  call, not load-bearing for the spec.

**3. Resolved** (API call finished, tasks parsed)
- The pulsing glow does one quick bright pulse/flash and then settles back to
  the Idle static glow (this is the "clears up" moment, echoing the original
  "cloud unfurling, becomes clearer" idea, just realized via the glow-ring
  mechanism instead of separate cloud shapes).
- Existing success banner ("Додано задач: N") appears as it already does today
  — this spec does not change that part.
- Ambient blur/glint on the surrounding chrome (header/tab bar) is unaffected
  by this state — it keeps doing its own idle-state thing throughout.

## Technical approach

Pure CSS (keyframes + transitions) plus the state that already exists in
`CaptureView.tsx` (`loading`, and the existing "just succeeded" signal). No new
libraries, no new state management.

Rough shape:
- `app/globals.css`: add keyframes for (a) the glint fade-in/out + position
  randomization, and (b) the glow pulse (breathing) animation, and (c) the
  one-shot "resolve flash" animation.
- `components/CaptureView.tsx`:
  - A small amount of local state/ref to drive the glint's random position
    and timing (a `setInterval` in a `useEffect`, cleaned up on unmount).
  - Conditional class names on the card wrapper based on `loading` /
    "just resolved" to switch between the three glow animation states.
  - The header/subtitle/tab-bar blur wrapper doesn't need new state — it's a
    static class already active whenever this screen is mounted.

No changes to `lib/`, `app/api/parse/route.ts`, or any other screen (Inbox/Today
are untouched by this spec).

## Testing / acceptance

Since this is a decorative, non-functional-logic change, "testing" here means
manual visual verification (no automated tests needed for this kind of CSS
effect):
- Idle state: blur visible around chrome, card stays sharp, glint appears at
  varying edges over ~1 minute of watching.
- Loading state: trigger a real parse request, confirm the glow pulses
  continuously regardless of how long the request takes (test once on a fast
  response and, if possible, simulate a slow one to confirm the loop doesn't
  glitch or stop early).
- Resolved state: confirm the flash-then-settle plays once per successful
  parse and the screen returns cleanly to Idle.
- Must not regress the existing functional flow (typing, mic dictation,
  submit, error state) — this is a purely additive visual layer.
