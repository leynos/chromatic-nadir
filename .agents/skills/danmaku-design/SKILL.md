---
name: danmaku-design
description: >-
  Design, explain, tune, or review original danmaku and bullet hell attacks.
  Use for emitter maths, readable movement puzzles, difficulty, visual
  fairness, boss phases, and evaluating bullet patterns through play.
---

# Design danmaku that rewards reading ahead

Start with the movement worth learning. A good brief might ask a pilot to lure
three shots to one side, see the next lane developing, then change direction
before the first row arrives. Name the cue that makes the turn predictable.
Design the bullets around that decision.

## Choose the work

- For an original encounter or a question about fun, use
  [player decisions and rhythm](references/play.md). Pick a skill, a reason to
  move, and a reason to hesitate.
- For a trajectory, emitter, spacing calculation, or collision bug, use
  [pattern maths and algorithms](references/motion.md). Transcribe the game's
  time, angle, and collision conventions before doing arithmetic.
- For a difficulty dispute, a claimed safe route, or a test plan, use
  [the two-gate workshop](references/workshop.md). Follow a failed dodge,
  reproduce a successful alternative, and test a one-variable repair.

For Chromatic Nadir, consult the checkout's `docs/danmaku-policy.md`,
`docs/danmaku-language.md`, and `docs/danmaku-evaluation.md` as needed. Check
which features the running implementation supports. A paper design can exercise
an idea before the language can express it. Label that distinction in the
result.

## Build the encounter

1. **Define success from the cockpit.** Identify the pilot, difficulty,
   starting region, objective, and available resources. Distinguish a required
   survival route from an optional score route. During review, reconstruct the
   actual loss and the immediately preceding choice before changing values.
2. **Draw the openings first.** Mark where the core can go at successive
   arrival times. Include a viable entry from the preceding wave and an exit
   into the next. Trace an early response and a late correction. If only one
   works, decide whether that precision is the lesson.
3. **Specify the mechanism.** Give each source a position, cue, lock time,
   release schedule, projectile shape, heading rule, speed law, lifetime, and
   end condition. State when aim and randomness are sampled. Use the smallest
   set of rules that produces the intended movement. A clear repeat with one
   changed property gives the player something to recognize.
4. **Set the contrast.** Teach the motion on its own. Add a second pressure
   only when it changes a choice. Schedule a release the pilot can actually use
   after the last bullet has travelled through the playing area.
5. **Try to break it.** Run the actual movement and collision rules with
   delayed starts, early turns, edge entries, and previous-wave survivors. Look
   for stationary wins, accidental seals, invisible hits, and magnetic aiming
   that follows a player past the advertised lock. Compare the smallest useful
   change under the same conditions.
6. **Watch a player.** Ask what they saw, what they expected, and what they
   would try next. Include a blind first pass and a repeat. A simulated escape
   establishes a possible route under its assumptions. Only a person can report
   whether finding it felt satisfying.

## Deliver what can be checked

For a proposed attack, give a short playable description, a timed emitter
recipe, and at least one route with numbers. Include the most informative
failure case and a knob that changes the intended skill demand. State which
conclusions came from arithmetic, simulation, or human play, and which still
need a test. For a narrower question, return the relevant part directly.

When reviewing an existing pattern, prioritize the earliest decision that
became unreadable or impossible. Show a trace with its inputs and outcome, a
specific repair, and a comparison with the original. Preserve a demanding
attack if the evidence supports it. Keep experimental settings separate from
defaults unless the task includes changing them.
