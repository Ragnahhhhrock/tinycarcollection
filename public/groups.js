// Sorts cars into categories and makes for the Totals screen. First match wins.
const FAMILY = [
  ['Film, TV and games', /batman|screen time|pop culture|airwolf|fast & furious|game|world race|space|barbie|star wars/i],
  ['Trucks and off-road', /dirt|baja|truck|super rig|haul|snow|ice mountain|peak pursuit|thrill climber|mud|safari|jungle|heavyweight|daredevil|rescue|first response|city works/i],
  ['Racing', /race day|race team|formula|starting grid|speed graphics|rally|circuit breakers|legends of speed|track|torque|speed team|drag strip/i],
  ['Exotics', /exotic|ferrari|mid-engine|dream garage|turbo|porsche/i],
  ['Muscle and hot rods', /muscle|mustang|camaro|quarter mile|drag racer|rod squad|gasser|chevy|pontiac|throwback|roadster/i],
  ['Street and tuner', /j-import|night ?burner|nightspeed|night storm|modified|drift|widebody|spoiler|layin|slammed|nissan|honda|street power/i],
  ['Europe, compacts and wagons', /euro|compact|wagon|hatchback|metro|bmw|volkswagen|vans/i],
  ['Then and now', /then and now|'?[789]0s|retro|classic|factory fresh|showroom|\bev\b|green speed/i],
  ['Fun and custom', /art car|tooned|sketch|fan driven|reverse rake|rolling metal|speed blur|x-raycer|experimotor|street beast|fast foodie|flames|glow|chrome|fright|dino|ride-on|holiday|sweet|brick|digital|moto|designed by|mild to wild|robot|surf/i],
];
export const family = (c) => FAMILY.find(([, r]) => r.test(c.series || ''))?.[0] || 'Other';
const MAKE = [
  ['Film and fantasy', /bat(mobile|plane)|the bat$|k\.i\.t\.t|warthog|enterprise|landspeeder|bumblebee|airwolf|submarine|dream mobile/i],
  ['Chevrolet', /chev|corvette|camaro|impala|silverado|el camino|blazer/i], ['Nissan', /nissan|datsun|skyline|silvia/i], ['Dodge', /dodge|viper|\bram\b/i],
  ['Ford', /ford|mustang|shelby|escort|gt500|gt350|cosworth/i], ['Mini', /\bmini\b/i], ['Volkswagen', /\bvw\b|volkswagen/i], ['Honda', /honda|acura/i],
  ['Mercedes-Benz', /mercedes/i], ['Aston Martin', /aston/i], ['Alfa Romeo', /alfa/i], ['Land Rover', /land rover|range rover/i], ['Gordon Murray', /gordon murray/i], ['Ferrari', /ferrari|dino 206/i], ['DeLorean', /delorean/i],
  ...['Porsche', 'Lamborghini', 'McLaren', 'BMW', 'Audi', 'Mazda', 'Toyota', 'Lancia', 'Lotus', 'Pagani', 'Maserati', 'Tesla', 'Subaru', 'Mitsubishi', 'Jaguar', 'Bugatti', 'Koenigsegg', 'Volvo', 'Buick', 'Pontiac', 'Plymouth', 'Lincoln', 'Mercury', 'Cadillac', 'Fiat', 'Morris', 'Proton', 'Cupra', 'Renault', 'Peugeot', 'Hyundai', 'Kia', 'Jeep', 'Bentley', 'Rimac', 'Opel', 'GMC', 'Lucid', 'Rivian', 'Citro[eë]n', 'Alpine'].map((n) => [n.replace('[eë]', 'ë'), new RegExp(n, 'i')]),
];
export const make = (c) => MAKE.find(([, r]) => r.test(c.name || ''))?.[0] || 'Hot Wheels originals and packs';
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const day = (d) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d || ''); return m ? `${+m[3]} ${MONTH[m[2] - 1].slice(0, 3)} ${m[1]}` : ''; };
const by = (d) => (/^\d{4}-\d\d/.test(d || '') ? d : '');
// Each view: how to name the big group, the small group inside it, and how to order them
export const VIEWS = {
  category: { label: 'Category', big: family, small: (c) => c.series || 'No series' },
  make: { label: 'Make', big: make, small: (c) => c.name },
  year: { label: 'Release year', big: (c) => String(c.year || 'Unknown'), small: (c) => c.series || 'No series', newest: true },
  bought: { label: 'Bought', big: (c) => by(c.bought).slice(0, 4) || 'No date', small: (c) => (by(c.bought) ? MONTH[c.bought.slice(5, 7) - 1] : 'No date'), newest: true, months: true },
};
export function totals(cars, key) {
  const v = VIEWS[key], out = new Map();
  for (const c of cars) {
    const b = v.big(c), s = v.small(c);
    if (!out.has(b)) out.set(b, { name: b, n: 0, parts: new Map() });
    const g = out.get(b); g.n += c.qty; g.parts.set(s, (g.parts.get(s) || 0) + c.qty);
  }
  const groups = [...out.values()].map((g) => ({ ...g, parts: [...g.parts].map(([name, n]) => ({ name, n })).sort((a, b) => (v.months ? MONTH.indexOf(b.name) - MONTH.indexOf(a.name) : b.n - a.n || a.name.localeCompare(b.name))) }));
  return groups.sort((a, b) => (v.newest ? b.name.localeCompare(a.name, 'en', { numeric: true }) : b.n - a.n || a.name.localeCompare(b.name)));
}
