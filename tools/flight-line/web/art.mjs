// The same authored strips feed the viewer, thumbnails, and live playfield.
export const byId = id => document.getElementById(id);
export const padded = number => String(number).padStart(2, '0');
export const aircraft = s => ['boss', 'enemy', 'player'].includes(s.kind);
export const reduced = matchMedia('(prefers-reduced-motion: reduce)');
export const setText = (id, text) => { byId(id).textContent = text; };
export const stageNames = [
  'Technical grid', 'Automated Farms', 'Bondi Beach', 'Pilbara Ore Train',
  'Ho Chi Minh City', 'Kuala Lumpur', 'Hong Kong', 'Imabari', 'Vladivostok',
  'Bering Strait Dam', 'Charriot Harbor', 'Iqaluit', 'Daneborg', 'Bárðarbunga'
];

export const descriptions = {
  bastion: 'The carrier’s final form. Twin turbines spin in opposite directions as six cannons recoil and the central iris charges.',
  manta: 'A heavy bomber with a flexible wingspan. Four engines pulse as the wing panels lift and settle for the next sweep.',
  hermit: 'A dockside walker that shifts its weight from claw to claw. Watch the front legs brace for the next shot.',
  raptor: 'A twin-rotor gunship. The two ducted fans turn against each other as the guns fire from alternating sides.',
  ace: 'A command drone with two outriders. The wing pods move apart as the central lens builds up a pink charge.',
  skate: 'A light interceptor with two hinged blades. The wings open around a bright sensor, then snap back into formation.',
  scarab: 'An airborne mine. Two red shell plates open to expose a plasma core just before it releases a flower of rounds.',
  wasp: 'A close escort with two bright engine trails. The hull rolls from wing to wing as it lines up its next fan of shots.',
  tern: 'The smallest scout in the fleet. A deep bank shows its gold wing caps before it turns to fire three aimed darts.',
  miki: 'Miki banks the red and white Wyvern into a broad turn. Her five-way shot draws together when she focuses.',
  jo: 'Jo swings the two nozzles of the blue F-47 as she banks. Focus locks the firing angle so she can strafe past a target.',
  ren: 'Ren’s silver interceptor rolls around its long spine. A single piercing beam widens into a charged pulse under focus.',
  round: 'A slow, bright threat with a white centre and a dark rim. The pink edge pulses to keep it visible over the surf.',
  dart: 'The gold tip shows the direction of travel. Some darts track the pilot until release, while others follow fixed lanes.',
  compass: 'The gold dart in 32 directions. Pick the nearest heading as the dart leaves the gun. Frame one points down.',
  needle: 'Miki sends five cyan needles through a wide arc. Each needle keeps the bright leading point as its tail flickers.',
  lance: 'Jo fires a pair of long cyan lances. Their heading follows the nozzles as the F-47 swings across the field.',
  bolt: 'A compact shot for a wingman. Its short wake keeps the main pilot’s longer streams easy to follow.',
  beam: 'Ren’s narrow beam. Repeat the inner 32 rows along the line of fire to carry the white core all the way to the target.',
  pulse: 'The focused beam opens into a wide column. Gold filaments run along its outer edges as the central ray pulses.',
  core: 'The pilot’s white hit point. Draw this last so the centre of the fighter stays visible even under enemy fire.',
  focus: 'Two segmented arcs rotate around the hit point when the pilot slows the fighter for a precise dodge.',
  corona: 'A cyan flare that gathers around the nose of the MiG-41. It marks the point where the beam meets the fuselage.'
};

export const tactics = {
  bastion: 'Bait the gold darts away from the centre. Slip between the pink spokes as the iris opens.',
  manta: 'Start inside one wing. Follow its sweep towards the centre, then step aside for the fast darts.',
  hermit: 'Read the crossing fans one at a time. The second claw fires just after the first.',
  raptor: 'Lead the gold darts sideways. The slower pink fan leaves a gap down the middle.',
  ace: 'Find a space in the turning wheel. Move with it as the faster triplet cuts through.',
  skate: 'Follow one blade as the volleys cross. Wait for the two fans to part before changing sides.',
  scarab: 'Each new flower fills the gaps in the last. Take a short step, then prepare for the gold fan.',
  wasp: 'The pink fan splits around you. Let the gold dart commit before you move.',
  tern: 'Hold your line until the scout fires. A small step is enough to clear the middle dart.'
};

export function icon(button, id, label) {
  button.querySelector('use').setAttribute('href', '#' + id);
  button.title = label;
  button.setAttribute('aria-label', label);
}

export function playIcon(button, running, object) {
  icon(button, running ? 'pause' : 'play', (running ? 'Pause ' : 'Play ') + object);
}

export function ctx(canvas) {
  const painter = canvas.getContext('2d');
  painter.imageSmoothingEnabled = false;
  return painter;
}

export function drawFrame(c, sprite, frame, x, y, factor = 1) {
  const { image, width, height, pivot } = sprite;
  if (!image) return;
  c.drawImage(image, 0, frame * height, width, height,
    Math.round(x - pivot[0] * factor), Math.round(y - pivot[1] * factor),
    Math.round(width * factor), Math.round(height * factor));
}

export async function bitmap(path) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Missing artwork ' + path));
    image.src = path;
  });
}

async function json(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(path + ' returned ' + response.status);
  return response.json();
}

// Decode each strip once. Distant thumbnails should not delay the first flight.
const pending = new WeakMap();
export function loadStrip(sprite) {
  if (sprite.image) return Promise.resolve();
  if (pending.has(sprite)) return pending.get(sprite);
  const task = bitmap('sprites/' + sprite.id + '.png').then(image => {
    if (image.naturalHeight !== sprite.height * sprite.frames ||
        image.naturalWidth !== sprite.width) throw new Error('Incomplete ' + sprite.id);
    sprite.image = image;
  }).finally(() => pending.delete(sprite));
  pending.set(sprite, task);
  return task;
}

export async function loadAssets() {
  const [pack, book, tapes, bosses, enemies, campaign, takes, { stages }] = await Promise.all([
    json('sprites/manifest.json'), json('patterns.json'), json('watch.json'),
    json('campaign/bosses.json'), json('campaign/enemies.json'), json('campaign/tactics.json'),
    json('campaign/watch.json'), json('campaign/stages.json')
  ]);
  if (pack.scale !== 2 || pack.layout !== 'vertical' ||
      [book, bosses, enemies].some(group => group.hz !== 60 || group.version !== 1))
    throw new Error('Unknown pack format');
  const sprites = new Map(pack.sprites.map(sprite => [sprite.id, sprite]));
  const sequence = [...bosses.patterns, ...enemies.patterns, ...book.patterns];
  const patterns = new Map(sequence.map(pattern => [pattern.id, pattern]));
  const stageFor = (id, current) => {
    const choices = stages.filter(item => item.boss === id || item.enemies.includes(id));
    if (!choices.length || choices.some(item => Number(item.stage) === current)) return current;
    return Number(choices[0].stage);
  };
  const initial = location.hash.split('/')[1] || 'moongate';
  const essentials = [...sprites.values()].filter(s =>
    s.id === initial || s.id === 'bastion' || s.kind === 'player' || !aircraft(s));
  await Promise.all(essentials.map(loadStrip));
  return { sprites, patterns, tapes: { ...tapes, ...takes }, stages, stageFor, campaign };
}
