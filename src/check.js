// Gift check: a visitor photographs cars in a shop and gets yes/no for each. The photo is never stored.
import { match, nameScore } from './match.js';
import { ask, image, toB64 } from './claude.js';

const str = { type: 'string' };
const READ = {
  type: 'object', additionalProperties: false, required: ['cars'],
  properties: { cars: { type: 'array', items: {
    type: 'object', additionalProperties: false,
    required: ['position', 'name', 'collector_number', 'series', 'toy_number', 'colour', 'legible'],
    properties: {
      position: { ...str, description: 'Where it is in the photo, e.g. "left, held in hand"' },
      name: { ...str, description: 'Model name exactly as printed. If hidden, your best identification of the vehicle' },
      collector_number: { ...str, description: 'Such as "56/250". Empty if not readable' },
      series: { ...str, description: 'Series name printed on the card. Empty if not readable' },
      toy_number: { ...str, description: 'Five-character code such as JJJ26. Empty if not readable' },
      colour: { ...str, description: 'Body colour in one to three words, plus race number if any' },
      legible: { type: 'boolean', description: 'True only if the name was read from print' },
    } } } },
};
const LOOK = {
  type: 'object', additionalProperties: false, required: ['picks'],
  properties: { picks: { type: 'array', items: {
    type: 'object', additionalProperties: false, required: ['car', 'option', 'sure'],
    properties: { car: { type: 'integer' }, option: { type: 'integer', description: '0 if none is the same' }, sure: { type: 'boolean' } } } } },
};
const PROMPT = `Someone in a shop photographed one or more 1:64 toy cars they might buy. List the cars they mean, once each, at most 12.
- If a car or card is held up or clearly in front, list only that, not the shelf behind it.
- If the photo is of a rack or a pile, list each car that can be seen clearly.
- Copy printed text exactly. Leave a number, code or series empty if you cannot read it. Do not fill it in from memory.
- Return an empty list if there are no toy cars.`;

// Owned cars this could be: same name, same release code, or one of the likely wiki releases
export function candidates(cat, owned, car) {
  const m = match(cat, car);
  const near = new Set(m.groups.flatMap((g) => g.options.map((o) => `${o.toy}|${o.year}`)));
  const toy = (car.toy_number || '').toUpperCase().trim();
  const list = owned.map((o) => ({ o, s: (toy.length === 5 && o.toy === toy ? 9 : 0) + nameScore(car.name, o.name) + (o.toy && near.has(`${o.toy}|${o.year}`) ? 0.5 : 0) }))
    .filter((x) => x.s >= 0.6).sort((a, b) => b.s - a.s).slice(0, 8).map((x) => x.o);
  // Card number and name point to one release that only came in one colour: no need to compare pictures
  const only = car.legible && m.strong && m.groups[0].options.length === 1 ? m.groups[0].options[0] : null;
  const exact = car.legible ? owned.find((o) => o.toy && ((toy.length === 5 && o.toy === toy) || (only && o.toy === only.toy && o.year === only.year))) : null;
  return { list, exact: exact || null };
}

// look: the picture comparison for this car, or undefined if it could not be done
export function verdict(car, { list, exact }, look) {
  if (exact) return { verdict: 'yes', match: exact };
  const hit = look && list[look.option - 1];
  if (hit) return { verdict: look.sure ? 'yes' : 'unsure', match: hit };
  if (!car.legible) return { verdict: 'unsure', match: null };
  if (list.length && !look?.sure) return { verdict: 'unsure', match: list[0] };
  return { verdict: 'no', match: null };
}

const OWN = /^TC\d{3}$/;
async function picture(env, c) {
  const r = OWN.test(c.id) ? await env.ASSETS.fetch(new Request(`https://assets.local/cars/${c.id}.webp`))
    : c.image ? await fetch(`${c.image}/revision/latest/scale-to-width-down/300`, { signal: AbortSignal.timeout(6000) }) : null;
  const type = (r?.headers.get('content-type') || '').split(';')[0];
  if (!r?.ok || !/^image\/(jpeg|png|webp|gif)$/.test(type)) return null;
  return { type: 'image', source: { type: 'base64', media_type: type, data: toB64(await r.arrayBuffer()) } };
}

async function compare(env, photo, jobs) {
  const content = [{ type: 'text', text: 'Shop photo' }, image(photo)];
  for (const j of jobs) {
    const pics = await Promise.all(j.c.list.map((o) => picture(env, o).catch(() => null)));
    content.push({ type: 'text', text: `Car ${j.i + 1}: ${j.car.name}, ${j.car.colour}, ${j.car.position}. Already owned:` });
    j.c.list.forEach((o, k) => content.push({ type: 'text', text: `Option ${k + 1}: ${o.name}, ${o.colour || o.wiki_colour}, ${o.year}` }, ...(pics[k] ? [pics[k]] : [])));
  }
  content.push({ type: 'text', text: 'For each car in the shop photo, is it the same model in the same paint colour and main graphics as one of the owned options? If so give that option. A different colour, different livery or different model is not the same: use option 0. Allow for lighting and glare. Set sure to false if it is too close to call.' });
  const { picks } = await ask(env, content, LOOK, 'low');
  return new Map(picks.map((p) => [p.car - 1, p]));
}

export async function check(env, cat, owned, photo) {
  const cars = (await ask(env, [image(photo), { type: 'text', text: PROMPT }], READ, 'low')).cars.slice(0, 12);
  const jobs = cars.map((car, i) => ({ i, car, c: candidates(cat, owned, car) }));
  const need = jobs.filter((j) => !j.c.exact && j.c.list.length);
  let looks = new Map();
  // If the comparison fails, those cars come back as "not sure", never as a wrong "no"
  if (need.length) try { looks = await compare(env, photo, need); } catch (e) { console.log('comparison failed', e.message); }
  const show = (o) => ({ id: o.id, name: o.name, year: o.year, colour: o.colour || o.wiki_colour, image: o.image });
  return jobs.map(({ i, car, c }) => {
    const v = verdict(car, c, looks.get(i));
    const others = v.verdict === 'no' ? c.list.filter((o) => nameScore(o.name, car.name) === 1).map(show) : [];
    return { verdict: v.verdict, name: car.name, colour: car.colour, match: v.match && show(v.match), others };
  });
}
