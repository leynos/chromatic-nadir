//! Bind each campaign sprite to an existing flight without changing its attack.

/**
 * Adapt a compiled pattern at the gallery or recorder boundary. The field
 * reads the path ID. The gallery retains the sprite ID for drawing and lookup.
 * A rehearsal outside the campaign keeps its original object and identity.
 *
 * For example, flightPattern({ id: 'pipit' }, { pipit: { path: 'tern' } })
 * returns { id: 'tern', sprite: 'pipit' }.
 */
export function flightPattern(pattern, tactics) {
  if (!Object.hasOwn(tactics, pattern.id)) return pattern;
  return { ...pattern, id: tactics[pattern.id].path, sprite: pattern.id };
}
