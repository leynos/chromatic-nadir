//! The single-step driving port. A flight owns all of its mutable state.

#[cfg(test)]
mod tests;

use crate::{
    Bullet,
    ClockExhausted,
    FlightPath,
    Hit,
    Input,
    LIFETIME,
    Pattern,
    Player,
    Point,
    Warning,
    geometry::{Approach, Motion},
};

/// One deployment. Cloning forks a search branch with its own live bullets.
/// The validated firing schedule remains shared and immutable.
///
/// ```
/// use nadir_danmaku::{Flight, FlightPath, Input, Pattern, Rule, Shot};
/// let pack = Pattern::new(180, vec![Rule::single(Shot::Dart, 1, 90)])?;
/// let start = Flight::new(pack, FlightPath::Tern, 0);
/// let mut branch = start.clone();
/// branch.step(Input::new(-1, 0, true)?)?;
/// assert_eq!(start.tick(), 0, "the original branch has not moved");
/// assert_eq!(branch.tick(), 1, "only the new branch advanced");
/// # Ok::<(), Box<dyn std::error::Error>>(())
/// ```
#[derive(Debug, PartialEq)]
pub struct Flight {
    pattern: Pattern,
    approach: Approach,
    seed: u32,
    tick: u32,
    player: Player,
    enemy: Point,
    bullets: Vec<Bullet>,
    serial: u64,
    hit: Option<Hit>,
}

impl Clone for Flight {
    /// Preserve the reservation even when branching before the first shot.
    fn clone(&self) -> Self {
        let mut bullets = Vec::with_capacity(self.pattern.capacity());
        bullets.extend_from_slice(&self.bullets);
        Self {
            pattern: self.pattern.clone(),
            approach: self.approach,
            seed: self.seed,
            tick: self.tick,
            player: self.player,
            enemy: self.enemy,
            bullets,
            serial: self.serial,
            hit: self.hit,
        }
    }
}

impl Flight {
    /// Start just before the first trigger. For example, seeds 6 and 7
    /// reflect the same path, player start and muzzle offsets horizontally.
    #[must_use]
    pub fn new(pattern: Pattern, path: FlightPath, seed: u32) -> Self {
        let approach = Approach::new(path, seed);
        let player = Player {
            position: approach.start(seed),
            focus: false,
        };
        let bullets = Vec::with_capacity(pattern.capacity());
        Self {
            pattern,
            approach,
            seed,
            tick: 0,
            player,
            enemy: approach.pose(0),
            bullets,
            serial: 0,
            hit: None,
        }
    }

    /// Current tick within the pattern, including the tick-zero boundary.
    fn local_tick(&self) -> u32 { self.tick.rem_euclid(u32::from(self.pattern.cycle())) }

    /// Observe each gun's next warning in source order, without advancing.
    /// For example, a volley due next tick has `in_ticks == 1`.
    pub fn warnings(&self) -> impl Iterator<Item = Warning> + '_ {
        let local = self.local_tick();
        self.pattern.rules().iter().filter_map(move |rule| {
            let in_ticks = rule.timing.cue(local, self.pattern.cycle())?;
            Some(Warning {
                position: self.approach.muzzle(self.enemy, rule.muzzle),
                in_ticks,
                shot: rule.shot,
            })
        })
    }

    /// Take one pilot input and commit one tick, even after first contact.
    /// For example, `flight.step(Input::default())?` holds position.
    ///
    /// # Errors
    ///
    /// Returns [`ClockExhausted`] without changing the flight if the next
    /// completed tick would exceed `u32::MAX`.
    pub fn step(&mut self, input: Input) -> Result<(), ClockExhausted> {
        let next = self.tick.checked_add(1).ok_or(ClockExhausted)?;
        self.emit();
        let movement = Motion::new(self.player.position, input);
        self.advance_bullets(&movement, next);
        self.player = Player {
            position: movement.end,
            focus: input.focus,
        };
        self.tick = next;
        self.enemy = self.approach.pose(next);
        Ok(())
    }

    /// Read the pilot and gun at the start of the tick before either moves.
    fn emit(&mut self) {
        let local = self.local_tick();
        for rule in self.pattern.rules() {
            let Some(index) = rule.timing.ordinal(local) else {
                continue;
            };
            let origin = self.approach.muzzle(self.enemy, rule.muzzle);
            let to_pilot = self.player.position.relative_to(origin);
            let volley = self.approach.aim(to_pilot, rule.fan, index);
            for child in 0..rule.fan.count {
                let velocity = volley.velocity(child, rule.speed);
                self.serial += 1;
                self.bullets.push(Bullet {
                    position: origin,
                    velocity,
                    id: self.serial,
                    shot: rule.shot,
                    age: 0,
                });
            }
        }
    }

    /// Stable compaction preserves tie-breaking by birth order. Contact
    /// precedes removal, even for a projectile on its final active tick.
    fn advance_bullets(&mut self, movement: &Motion, tick: u32) {
        self.bullets.retain_mut(|bullet| {
            if self.hit.is_none() && movement.touches(bullet) {
                self.hit = Some(Hit {
                    tick,
                    id: bullet.id,
                });
            }
            bullet.position = bullet.position.moved(bullet.velocity);
            bullet.age += 1;
            bullet.age < LIFETIME && bullet.position.visible()
        });
    }

    /// Seed that fixes this deployment, e.g. 7 for the gallery recordings.
    #[must_use]
    pub const fn seed(&self) -> u32 { self.seed }

    /// Completed steps, starting at zero before any input.
    #[must_use]
    pub const fn tick(&self) -> u32 { self.tick }

    /// All shots fired so far, including those already retired.
    #[must_use]
    pub const fn serial(&self) -> u64 { self.serial }

    /// The pilot at this boundary, e.g. `flight.player().focus` after a hold.
    #[must_use]
    pub const fn player(&self) -> Player { self.player }

    /// The enemy pivot used by the next release and any current cues.
    #[must_use]
    pub const fn enemy(&self) -> Point { self.enemy }

    /// Live shots in stable birth order. A new flight has an empty slice.
    #[must_use]
    pub fn bullets(&self) -> &[Bullet] { &self.bullets }

    /// First contact, or `None` while the pilot has a clean run.
    #[must_use]
    pub const fn hit(&self) -> Option<Hit> { self.hit }
}
