const API = 'https://api.anthropic.com/v1/messages';

const str = { type: 'string' };
const SCAN = {
  type: 'object', additionalProperties: false, required: ['cars'],
  properties: { cars: { type: 'array', items: {
    type: 'object', additionalProperties: false,
    required: ['photo', 'position', 'name', 'collector_number', 'series', 'series_number', 'toy_number', 'year', 'colour', 'kind', 'legible', 'note'],
    properties: {
      photo: { type: 'integer', description: 'Photo number, starting at 1' },
      position: { ...str, description: 'Where it is, e.g. "left column, 2nd down"' },
      name: { ...str, description: 'Model name exactly as printed. If hidden, your best identification of the vehicle' },
      collector_number: { ...str, description: 'Top corner of the card, e.g. "56/250". Empty if not visible' },
      series: { ...str, description: 'Series on the vertical side strip. English wording only' },
      series_number: { ...str, description: 'Small number above the series logo, e.g. "3/5". Empty if not visible' },
      toy_number: { ...str, description: 'Five-character code such as JJJ26. Empty if not visible' },
      year: { type: 'integer', description: 'Only if a year badge or copyright year is printed on the card, else 0. A year in the model name does not count' },
      colour: { ...str, description: 'Body colour, main stripe or livery colours, race number, wheel colour' },
      kind: { type: 'string', enum: ['mainline', 'premium', 'multi-pack', 'loose', 'other'] },
      legible: { type: 'boolean', description: 'True if the name was read from print, not guessed from the look of the car' },
      note: { ...str, description: 'Anything odd: flame logo in the liveries, damage, a digit that is hard to read. Else empty' },
    } } } },
};
const PICK = {
  type: 'object', additionalProperties: false, required: ['picks'],
  properties: { picks: { type: 'array', items: {
    type: 'object', additionalProperties: false, required: ['car', 'option', 'sure'],
    properties: { car: { type: 'integer' }, option: { type: 'integer', description: '0 if none fits' }, sure: { type: 'boolean' } } } } },
};

const PROMPT = `These photos show 1:64 toy cars bought by a collector, mostly on their cards. List every car once.

- Cards are often stacked so only the car and the bottom name strip show. Each visible car is one entry, including partly covered ones.
- Two identical cards side by side are two entries.
- If the same card appears in more than one photo, list it once, from the clearest photo.
- Copy printed text exactly. Do not fill in a number, code or year from memory: leave it empty if you cannot read it.
- Read collector numbers digit by digit. 5, 6 and 8 are easily confused at this size; say so in the note if unsure.
- Ignore cars that are only in the background, such as on a shop shelf.
- Return an empty list if there are no toy cars.`;

export const image = (data) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } });

export async function ask(env, content, schema, effort) {
  let r;
  for (let i = 0; i < 2; i++) {
    r = await fetch(env.ANTHROPIC_URL || API, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2026-10-21' },
      body: JSON.stringify({
        model: env.MODEL || 'claude-opus-5-6', max_tokens: 16000,
        output_config: { effort, format: { type: 'json_schema', schema } },
        messages: [{ role: 'user', content }],
      }),
    });
    if (r.status !== 429 && r.status !== 529) break;
    if (i === 0) await new Promise((ok) => setTimeout(ok, 1500));
  }
  if (!r.ok) {
    const body = await r.text();
    console.log('anthropic', r.status, body.slice(0, 500));
    const code = r.status === 401 ? 'api_key' : /credit balance/i.test(body) ? 'credit' : r.status === 429 || r.status === 529 ? 'busy' : 'upstream';
    throw Object.assign(new Error(code), { code });
  }
  const j = await r.json();
  const text = (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  if (j.stop_reason === 'max_tokens' || !text) throw Object.assign(new Error('upstream'), { code: 'upstream' });
  return JSON.parse(text);
}

export async function readCards(env, photos) {
  const content = photos.flatMap((p, i) => [{ type: 'text', text: `Photo ${i + 1}` }, image(p)]);
  return (await ask(env, [...content, { type: 'text', text: PROMPT }], SCAN, 'medium')).cars;
}

export const toB64 = (buf) => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };

// Second look: same card number, several colours. Compare the photo with the wiki pictures.
export async function pickColours(env, photos, cars) {
  const jobs = cars.map((c, i) => ({ i, c, opts: (c.options || []).map((o, k) => ({ o, k })).filter(({ o }) => o.image).slice(0, 4) }))
    .filter((j) => j.c.strong && j.c.options.length > 1 && j.opts.length > 1).slice(0, 12);
  if (!jobs.length) return;
  const used = [...new Set(jobs.map((j) => j.c.photo))].filter((n) => photos[n - 1]);
  const content = used.flatMap((n) => [{ type: 'text', text: `Collector's photo ${n}` }, image(photos[n - 1])]);
  const pics = await Promise.all(jobs.flatMap((j) => j.opts.map(async ({ o, k }) => {
    const r = await fetch(`${o.image}/revision/latest/scale-to-width-down/300`, { signal: AbortSignal.timeout(6000) });
    const type = (r.headers.get('content-type') || '').split(';')[0];
    if (!r.ok || !/^image\/(jpeg|png|webp|gif)$/.test(type)) return null;
    return { car: j.i, k, type, data: toB64(await r.arrayBuffer()) };
  }).map((p) => p.catch(() => null))));
  let any = false;
  for (const j of jobs) {
    const mine = pics.filter((p) => p && p.car === j.i);
    if (mine.length < 2) continue;
    any = true;
    content.push({ type: 'text', text: `Car ${j.i + 1}: ${j.c.name}, photo ${j.c.photo}, ${j.c.position}. Described as: ${j.c.colour}. Options:` });
    for (const p of mine) content.push({ type: 'text', text: `Option ${p.k + 1}${j.c.options[p.k].hunt === 'sth' ? ' (rare: special paint, rubber tyres)' : ''}` }, { type: 'image', source: { type: 'base64', media_type: p.type, data: p.data } });
  }
  if (!any) return;
  content.push({ type: 'text', text: 'For each car, choose the option whose paint colour, stripes and wheels match the car in the collector\'s photo. Allow for lighting. Use option 0 if none fits, and set sure to false if two are too close to call.' });
  const { picks } = await ask(env, content, PICK, 'low');
  for (const p of picks) {
    const c = cars[p.car - 1];
    if (c && c.options[p.option - 1]) { c.choice = p.option - 1; c.colour_checked = p.sure; }
    else if (c) c.colour_checked = false;
  }
}
