//! SF2 RMIDI, bank offset zero. Preserve source generator, modulator and sample data.
const assert = require('node:assert/strict');
const cat = Buffer.concat,
  ascii = (s) => Buffer.from(s, 'ascii'),
  u16 = (n) => {
    let b = Buffer.alloc(2);
    b.writeUInt16LE(n);
    return b;
  };
const chunk = (id, payload) => {
  let n = payload.length,
    header = Buffer.alloc(8);
  header.write(id, 0, 'ascii');
  header.writeUInt32LE(n, 4);
  return cat([header, payload, Buffer.alloc(n % 2)]);
};
const list = (id, contents) => chunk('LIST', cat([ascii(id), ...contents]));
// Scan only the known RIFF and LIST layouts from the production bank.
function chunks(buf) {
  let result = {};
  for (let off = 0; off < buf.length; ) {
    let tag = buf.toString('latin1', off, off + 4),
      len = buf.readUInt32LE(off + 4),
      start = off + 8,
      body = buf.subarray(start, start + len);
    assert(start + len <= buf.length, 'truncated sound bank');
    if (tag === 'LIST') result[body.toString('latin1', 0, 4)] = body.subarray(4);
    else result[tag] = body;
    off = start + len + (len & 1);
  }
  return result;
}
const name = (b) => b.toString('latin1', 0, 20).split('\0')[0];
// Walk preset → instrument → region → sample, renumbering every reference.
function bank(src, usage) {
  const lists = chunks(src.subarray(12)),
    samples = chunks(lists.sdta).smpl,
    all = chunks(lists.pdta);
  let sizes = [38, 4, 10, 4, 22, 4, 10, 4, 46],
    keys = ['phdr', 'pbag', 'pmod', 'pgen', 'inst', 'ibag', 'imod', 'igen', 'shdr'];
  let tables = keys.map((name, i) => {
    const size = sizes[i],
      src = all[name];
    assert.equal(src.length % size, 0);
    return Array.from({ length: src.length / size }, (_, j) => src.subarray(j * size, j * size + size));
  });
  const { 0: presets, 8: sample } = tables;
  let kept = keys.map(() => []),
    used = new Map();
  for (let [i, p] of presets.slice(0, -1).entries()) {
    let key = p.readUInt16LE(22) * 128 + p.readUInt16LE(20);
    if (usage.has(key)) {
      used.set(i, used.size);
      console.log(key, name(p));
    }
  }
  assert.equal(used.size, usage.size, 'missing preset');
  function copyZone(offset, need) {
    let [header, bags, mods, gens] = tables.slice(offset, offset + 4);
    let [h, b, m, g] = kept.slice(offset, offset + 4),
      field = offset === 0 ? 24 : 20;
    let link = offset === 0 ? 41 : 53,
      next = new Map();
    function addBag() {
      b.push(cat([u16(g.length), u16(m.length)]));
    }
    function addRecord(row) {
      let result = Buffer.from(row);
      result.writeUInt16LE(b.length, field);
      h.push(result);
    }
    for (let i of need.keys()) {
      addRecord(header[i]);
      let first = header[i].readUInt16LE(field),
        last = header[i + 1].readUInt16LE(field);
      for (let j = first; j < last; j++) {
        addBag();
        let v = bags[j],
          w = bags[j + 1];
        m.push(...mods.slice(v.readUInt16LE(2), w.readUInt16LE(2)));
        for (let k = v.readUInt16LE(); k < w.readUInt16LE(); k++) {
          let op = gens[k].readUInt16LE(),
            old = gens[k].readUInt16LE(2);
          if (op !== link) g.push(gens[k]);
          else {
            if (!next.has(old)) next.set(old, next.size);
            g.push(cat([u16(op), u16(next.get(old))]));
          }
        }
      }
    }
    addRecord(header.at(-1));
    addBag();
    m.push(Buffer.alloc(10));
    g.push(Buffer.alloc(4));
    return next;
  }
  let instruments = copyZone(0, used),
    sounds = copyZone(4, instruments);
  for (let i of sounds.keys()) {
    let a = sample[i],
      type = a.readUInt16LE(44) & 15,
      other = a.readUInt16LE(42);
    if (type > 1 && !sounds.has(other)) sounds.set(other, sounds.size);
  }
  let smpl = [],
    pos = 0;
  for (let i of sounds.keys()) {
    let rec = Buffer.from(sample[i]),
      from = rec.readUInt32LE(20),
      to = rec.readUInt32LE(24),
      link = rec.readUInt16LE(42);
    assert(to >= from && to * 2 <= samples.length);
    for (let at of [20, 24, 28, 32]) {
      let v = rec.readUInt32LE(at);
      rec.writeUInt32LE(v === 0 && at > 24 ? 0 : pos + v - from, at);
    }
    if ((rec.readUInt16LE(44) & 15) > 1) rec.writeUInt16LE(sounds.get(link), 42);
    kept[8].push(rec);
    smpl.push(samples.subarray(2 * from, 2 * to), Buffer.alloc(92));
    pos += to - from + 46;
  }
  kept[8].push(sample.at(-1));
  let hydra = list(
    'pdta',
    kept.map((arr, i) => chunk(keys[i], cat(arr))),
  );
  let data = list('sdta', [chunk('smpl', cat(smpl))]);
  console.log(
    'SF2',
    kept.map((a) => a.length - 1),
    'data',
    data.length,
  );
  return chunk('RIFF', cat([ascii('sfbk'), list('INFO', [lists.INFO]), data, hydra]));
}
function rmid(mid, sf) {
  const str = (id, t) => chunk(id, ascii(t + '\0'));
  const info = list('INFO', [
    str('INAM', 'Three Up, Three Home'),
    str('IART', 'Chromatic Nadir'),
    str('ICMT', 'Original score for the Summer Edition flight preview'),
    str('ISFT', 'Chromatic Nadir / RustySynth'),
    chunk('DBNK', u16(0)),
  ]);
  return chunk('RIFF', cat([ascii('RMID'), chunk('data', mid), info, sf]));
}

// Reuse the twelve instruments without requiring the upstream 215 MB source.
function session(bytes) {
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', 'missing RIFF header');
  assert.equal(bytes.toString('ascii', 8, 12), 'RMID', 'expected RMIDI');
  const samples = chunks(bytes.subarray(12)).RIFF;
  assert.equal(samples?.toString('ascii', 0, 4), 'sfbk', 'expected an embedded SF2 bank');
  return chunk('RIFF', samples);
}
module.exports = { bank, rmid, session };
