# Give the pilot a reason to turn

Use this guide to design the decisions a pattern asks for, to vary a boss
phase, or to diagnose why a technically possible attack feels dull or unfair.
For timings and trajectories, use the [maths reference](motion.md).

## Separate three kinds of learning

The [player analysis][analysis] describes expert replays that look almost
still. At [20 minutes 48 seconds][read], the speaker attributes some of that
calm to anticipating distant bullets. At [22 minutes 56 seconds][route], the
speaker describes continuously revising a short route. Treat this account as a
design hypothesis. A quiet replay could also be a memorized safe spot.

Design for three different opportunities to improve.

- **Read the motion.** Recognize that a group shares a velocity, see where its
  edge will arrive, and filter out the shots already travelling away. Let the
  first few shots establish direction and speed against a recognizable part of
  the field. If speed will change, show the transition while there is still
  time to use the observation.
- **Revise the next few moves.** Pick an opening, watch for a second threat,
  and keep a fallback in reach. Put the information that distinguishes two
  exits in view before the last safe turning point. A late reveal can make a
  seemingly open choice a guess.
- **Learn the larger route.** Know which side to leave free, which enemy to
  destroy first, and when to give up damage to set up the next wave. Reward
  repeat play with a cleaner line or a better score. Give the first attempt
  enough information to teach something specific.

Check the distinction experimentally. Keep the movement vocabulary and mirror
the layout. Then try a different spacing with the same cue. Improvement that
survives these changes suggests the player learnt a transferable read. A
collapse can reveal dependence on one recorded input sequence. Inspect
handedness, starting position, and weapon asymmetry before attributing cause.

## Choose the pilot's task

Sketch the desired input over a few seconds before designing the formation.

- **Lead an aimed stream.** Lock a fresh shot at each audible or visible beat.
  Leave room to drift slowly, then omit a beat to let the pilot cross the
  stream. Early starts waste screen width. Late starts risk the first hit.
  Re-aiming in flight removes the benefit of a successful feint.
- **Follow a moving lane.** Offset consecutive rings by a fraction of the gap
  between spokes. Let the first offset establish motion. Signal the reversal
  with the emitter winding back. Check the lane's sideways speed near the
  edges, where the screen can erase an exit.
- **Buy time.** Offer room below the pilot to move with a descending row. A
  downward diagonal spends that room to delay contact. Require a visible chance
  to climb again. An attack that always ends on the bottom wall spends space
  that the next attack may assume is still available.
- **Thread a seam.** Present a short interval in which focus gives fine
  control. At the approach and departure, leave space for larger movements.
  Check whether the discrete focused step can actually reach the opening. One
  short correction can be the highlight of a long sweep.
- **Choose an enemy.** Let destroying one source remove its future volleys.
  Test both survival with the source alive and the benefit of an early kill.
  Arrange a trade between chasing the source and preserving a good exit. Decide
  explicitly whether in-flight fire survives the kill.
- **Take a risk for reward.** A wider path may lose firing time. A narrow
  path may line up two targets for a beam or collect a pickup before it drops
  out of reach. Verify that the incentive exists in the running game. A score
  route is only a meaningful choice if the safer route remains viable.

[Sparen's design guides][sparen] separate shot grouping, density, and the empty
space the player reads. Use that separation when describing difficulty. Twenty
parallel bullets may demand one decision. Two converging aimed shots can demand
several. Count changes of destination and the time to notice them.

## Make the phrase audible without sound

Design a cue, a commitment, a response, and a release. Mark each in simulation
ticks. Identify the first frame that reveals the required choice. For each
direction, focus state, and hold duration under test, replay every possible
start tick through the same deadline. Group consecutive successful starts into
separate windows. Keep isolated ticks and report empty results too. The
earliest and latest successes can enclose a long run of lethal starts, as in the
[Tern example](workshop.md#check-a-real-attack-past-the-end-of-its-cycle).

For a fresh read, exclude starts before the cue and budget for display and
input delay, recognizing the motion, and uncertainty. Check how much of each
window remains. Measure with the target players before adopting a threshold. A
muzzle flash that precedes two indistinguishable outcomes may contribute no
useful warning.

For example, an irrigation arm sweeps clockwise over a field. Its tip lights up
while still over bare ground. The first sweep lays an arc with a broad opening.
The second sweep uses the same opening and adds a short aimed volley from the
opposite edge. The pilot can bait it across the already travelled side or
abandon the best firing line for a wider exit. A visible turn of the arm
precedes the return sweep. Leave the gap free long enough to cross back.

For a boss, give each phase a recognizable consequence.

1. **Introduce** a repeatable relationship between a visible part and its
   fire. An exposed fan sends out slow spokes.
2. **Vary** one relationship. The same spokes now advance by half a gap. A
   second fan can turn silently during the lesson.
3. **Combine** known behaviours. Light the second fan before it releases an
   aimed burst. Offset the burst so the pilot chooses where to bait it.
4. **Resolve** the overlap. Stop one fan, allow existing shots to clear, and
   expose a target. Keep the firing opportunity long enough for a displaced
   player to use it.

Time the passage at the pilot's depth. Ending emission and ending pressure can
be seconds apart. Check the earliest phase change allowed by high damage, the
full timeout, and a kill during each cue. Declare whether pending volleys are
cancelled, converted, or carried forward. Make the visual transition agree with
that rule.

## Preserve the visual grammar

- Reserve distinct silhouettes for threats with different jobs. In Chromatic
  Nadir, pink rounds and gold darts are hostile. Cyan fire travels from the
  player. The white centre marks the pilot's core. Keep that centre above
  hostile fire and keep hostile fire above friendly effects. A dart facing
  along its velocity helps a pilot predict the crossing.
- Test the smallest supported view with live scenery, first in colour, then
  in greyscale. Compare Bondi foam, Hong Kong reflections, Icelandic spray, and
  lava. Check leading edges against exhausts, pickups, and hit flashes. If the
  threat disappears, change its contour, the background contrast, or the timing
  of the effect.
- Let a lock cue show which emitter will fire. A countdown can show *when*
  without showing *where*. Use both where a choice depends on direction. Give a
  laser a distinct harmless preview and a clear active state. Remove its
  collision when the dangerous beam disappears.
- Test motion with sound muted and optional flashes or shake reduced. Keep
  timing information visible in silhouette or displacement. Verify the first
  resumed tick after pause and the frame at the bottom of a scroll.
- Use a debug overlay for the actual core, damage shapes, and cue times.
  Switch it off before judging readability. A scene that only makes sense with
  the overlay needs another look.

## Change difficulty without losing the idea

Most changes affect more than one quantity. Increase speed at a fixed cadence
and same-stream bullets move farther apart, while the pilot has less time to
read each one. Slow a wave and it may overlap the next. Check arrival order and
occupied space again after changing either speed or period.

Prefer a change that isolates the lesson.

- To test prediction, move a visible lock earlier while keeping travel time
  fixed. Restore a longer cue for an introductory version.
- To test timing, keep the opening size and shorten the interval between its
  successive positions. Recalculate the last safe departure.
- To test precision, keep the route and arrival times and move only the two
  shots that flank the opening.
- To test adaptation, vary one phase within a checked range and make its
  direction visible. Test endpoints and interior coincidences with other
  emitters. Record the seed and distinguish each source's random sequence.
- To test planning, let a strong player trade a little damage now for a larger
  opening later. Compare the next wave's entry states, including recovery after
  a poor choice.

A harder version can ask for an extra decision using the same movement
vocabulary. A simple version can be beautiful.
[npaka's illustrated catalogue][forms] offers shapes to adapt. Judge the result
by the movement it invites, including the intervals when staying still is the
right choice.

## Observe fun directly

Watch a first attempt without giving away the route. Ask the player to point to
the moment they committed and describe what they thought the next volley would
do. Offer another attempt and ask what they changed. Compare a revised version
in both orders across players when possible.

- If the player cannot identify what hit them, inspect occlusion, shape,
  collision alignment, and the last readable frame before adjusting density.
- If the player reads correctly but reaches the lane too late, check travel
  time, the preceding wave's exit, and the control transition into focus.
- If the player feels constantly busy, look for an earlier readable way out.
  Compare a purposeful sweep with a run of forced corrections. Rapid taps can
  also be a deliberate choice. Ask the player.
- If standing still always wins, test neighbouring starts and the whole
  cycle. Decide whether the refuge rewards discovery, trades away damage, or
  bypasses the only decision in the encounter.
- If players like the first pass and dread the repeat, inspect dead time,
  compulsory clean-up, and whether improved play changes the outcome.

Record a player observation, its competing explanation, and the next change
that would distinguish them. The [workshop](workshop.md) gives a way to test
such explanations with paired trials.

[analysis]: https://www.youtube.com/watch?v=UYYws1JluMY
[read]: https://www.youtube.com/watch?v=UYYws1JluMY&t=1248s
[route]: https://www.youtube.com/watch?v=UYYws1JluMY&t=1376s
[sparen]: https://sparen.github.io/ph3tutorials/danmakudesign.html
[forms]: https://note.com/npaka/n/n5d38b7d84173?hl=en
