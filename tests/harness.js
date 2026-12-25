// A tiny test runner, so the tests run in Node and in the JavaScript engine that comes with macOS (no installs).
const tests = [];
const say = globalThis.print || console.log;

export const test = (name, fn) => tests.push([name, fn]);
export function ok(value, message) { if (!value) throw new Error(message || 'expected something true'); }
export function equal(got, want, message = '') {
  if (got !== want) throw new Error(`${message} got ${got}, wanted ${want}`);
}
export function near(got, want, within, message = '') {
  if (!(Math.abs(got - want) <= within)) throw new Error(`${message} got ${got}, wanted ${want} +/- ${within}`);
}

export async function run() {
  let failed = 0;
  for (const [name, fn] of tests) {
    try { await fn(); say(`ok   ${name}`); } catch (err) { failed++; say(`FAIL ${name}: ${err.message}`); }
  }
  say(`${tests.length - failed} of ${tests.length} passed`);
  if (!failed) return;
  if (globalThis.process) process.exitCode = 1;
  else throw new Error('tests failed'); // the macOS engine ignores quit(1) here, but a throw ends with an error
}
