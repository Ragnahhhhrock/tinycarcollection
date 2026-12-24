// Picks the right model for a car, and the views to offer with something to say about each.
import { car } from './kit.js';
import { CAST } from './castings.js';
import { LOOK } from './looks.js';
import { SPECIAL } from './specials.js';
import { silverado, SILVERADO_SPOTS } from './silverado.js';

export function make(c) {
  if (c.id === 'TC125') return { ...silverado(), size: { h: 3.8, H: 2.5, W: 2.8 }, spots: SILVERADO_SPOTS, note: 'A simplified model built by hand from a photo of the car, not a scan. Logos are left off, and the underside is approximate.' };
  const m = SPECIAL[c.id] ? SPECIAL[c.id](c, CAST) : car(CAST[c.name], { wheels: c.wheels, ...LOOK[c.id] }), { h, H, W, front, y = H * 0.45, cx = 0 } = m.size, d = Math.max(h, H * 1.05, W * 0.45) / 3.6;
  const card = c.num ? `Card ${c.num}/${c.total}` : '', T = [cx, y, 0], at = (p) => [cx + p[0] * d, y + p[1] * d, p[2] * d], place = [c.series, card].filter(Boolean).join(', ');
  m.spots = [
    ['Whole model', at([6.2, 2.7, 7.4]), T, `${c.name}, ${c.year}`, [`${c.colour}.`, place && `${place}.`, c.designer && `Designed by ${c.designer}.`, c.debut && `First released in ${c.debut}.`].filter(Boolean).join(' ')],
    ['Side', at([0.4, 1.1, 9]), T, 'From the side', c.decoration && c.decoration !== 'None' ? `Markings on the real one: ${c.decoration}.` : 'The real one has no printed markings listed.'],
    ['Front', at([8.6, 1.4, 2.6]), T, 'From the front', c.windows ? `Windows: ${c.windows.toLowerCase()}.` : 'Looking at the nose.'],
    ...(m.parts.wheels.children.length ? [['Wheels', [front + 1.6 * d, 0.9 * d + 0.3, W / 2 + 3 * d], [front, 0.6, W / 2 - 0.2], 'Wheels', c.wheels ? `Wheel type on the real one: ${c.wheels}.` : 'The wheels and axles.']] : []),
    ['Back', at([-7.4, 3.0, 4.6]), T, 'From the back', 'The tail, seen from behind.'],
    ['Top', at([0.9, 9.4, 1.2]), T, 'From above', 'Stripes and numbers on top show best from here.'],
    ['Underneath', at([0.8, -7.6, 3.4]), T, 'Underneath', c.base ? `Base on the real one: ${c.base}.` : 'The base and axles.'],
  ];
  m.note = 'A simplified model based on photos, not a scan. Shapes and markings are approximate, and brand logos are left off.';
  return m;
}
