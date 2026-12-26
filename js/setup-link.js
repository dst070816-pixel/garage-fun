// Links that open a lab with settings already chosen: .../#brake-lab?road=wet&speed=80. Pure text, no page; tested in tests/brake.test.js.
// A link is written by whoever sends it, so nothing in it is trusted: only the names and values listed here are used, as numbers
// or as one of our own words. Everything after the # stays in the browser and is never sent to the server.
export const SETUPS = {
  'brake-lab': { // [least, most, step] for a slider, or the words to choose from
    road: ['dry', 'wet', 'snow', 'ice'], speed: [20, 130, 5], push: [10, 100, 2], balance: [40, 95, 1], cone: [5, 400, 5], abs: ['on', 'off'],
    who: ['line', 'you', 'tinker', 'aeb'], think: [50, 300, 10], // think: hundredths of a second
  },
};

/** { id, setup } from the part of an address after the #, or null if it is not one of ours. Bad values are left out. */
export function readSetup(hash) {
  const [id, query = ''] = String(hash).slice(0, 300).replace(/^#/, '').split('?');
  if (!Object.hasOwn(SETUPS, id)) return null;
  const setup = {};
  for (const pair of query.split('&')) {
    const [name, value = ''] = pair.split('=');
    if (!Object.hasOwn(SETUPS[id], name)) continue;
    const allowed = SETUPS[id][name];
    if (typeof allowed[0] === 'string') {
      if (allowed.includes(value)) setup[name] = value;
    } else if (/^\d{1,3}$/.test(value)) {
      const [least, most, step] = allowed;
      if (Number(value) >= least && Number(value) <= most) setup[name] = least + Math.round((Number(value) - least) / step) * step;
    }
  }
  return { id, setup };
}

export const writeSetup = (id, setup) => `#${id}?${Object.keys(SETUPS[id]).map((name) => `${name}=${setup[name]}`).join('&')}`;
