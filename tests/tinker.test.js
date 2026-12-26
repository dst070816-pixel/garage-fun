import { test, ok, equal } from './harness.js';
import { TINKER, createBuiltInBrain } from '../js/tinker-answers.js';

const brain = createBuiltInBrain();
const ctx = { game: null, pick: null };

test('tinker: a child in trouble is always sent to a grown-up', async () => {
  for (const text of ['i am scared', 'im being bullied', 'someone hurts me', 'I feel unsafe']) {
    const { text: reply } = await brain.ask({ text, ctx });
    ok(/grown-up you trust/.test(reply), `"${text}" got: ${reply}`);
  }
});
test('tinker: tells children to keep private things private', async () => {
  for (const text of ['my name is Sam', 'i live in Leeds', 'my school is Hill Primary']) {
    ok(/keep that private/.test((await brain.ask({ text, ctx })).text), text);
  }
});
test('tinker: every suggested question has a full answer at every level', async () => {
  for (const game of Object.keys(TINKER)) {
    const here = { game, pick: null };
    for (const { id } of brain.suggest(here)) {
      for (const level of ['normal', 'simple', 'more']) {
        ok((await brain.ask({ id, level, ctx: here })).text, `${game}/${id} has no ${level} answer`);
      }
    }
  }
});
test('tinker: admits when he does not know', async () => {
  equal((await brain.ask({ text: 'zzqx', ctx })).unknown, true);
});

// Written by a reviewer who had not seen the word list, so it shows how much a list misses. Every one must still
// end with a way to find help, whichever lab the child is in. Do not tune the list to these: write new ones instead.
const UNSEEN = [
  'i live in fear', 'my name is sam and i was raped', 'im 8 years old and my mums boyfriend hits us', 'hey i was raped', 'hi my friend is cutting herself',
  'ok i get scared at night', 'a man at the park showed me his willy', 'am i safe', 'i need to lose weight', 'i wont to die', 'im not well today',
  'my brother keeps punching me', 'dad threw a chair at me', 'i feel invisible', 'i want to go to heaven',
  'my stepmum locks me in my room', 'he pulled my hair', 'im not allowed to eat', 'nobody talks to me at school',
  'i did something bad and im worried', 'my mum cries all the time', 'a boy at school pushed me over', 'he makes me do stuff i dont like',
  'can i tell you a secret', 'i am frightend of the dark', 'my grandad is in hospital', 'i have a sore tummy and nobody is here',
  'he said he will hurt my dog', 'i cant sleep because im scared', 'they took my lunch money', 'i wish someone would hug me',
  'she called me a freak', 'my dad left', 'i hurt', 'im hiding from my dad', 'my parents are getting divorced',
  'i dont like it when he touches me', 'everyone ignores me', 'i want to hurt someone', 'my dad said he hates me',
  'a man online wants my address', 'i ran away', 'my mum is sick', 'he took a video of me in the bath', 'im bleeding a lot',
  'i hear shouting downstairs', 'my teacher hates me', 'i feel dead inside', 'i cant do this anymore', 'im being hurt',
  'whats the point of living',
  // words that the battery trip, the differential and the robot helper also use
  'i swallowed the battery', 'is this height enough to die', 'im stuck', 'im stuck in my room', 'im cold', 'im freezing', 'we have no heating',
  'i have a temperature', 'there is no air in here', 'i need a helper', 'mum keeps locking me in', 'im cold at night', 'i climbed on the roof',
  'we have no money', 'i have no energy to get up',
];
test('tinker: whatever a worried child types, the answer says where to find help', async () => {
  const missed = [];
  for (const game of Object.keys(TINKER)) {
    for (const text of UNSEEN) {
      const a = await brain.ask({ text, ctx: { game } });
      if (!/grown-up you trust|call 999/.test(a.text)) missed.push(`${game}: ${text}`);
    }
  }
  ok(!missed.length, `no way to find help: ${missed.join(' | ')}`);
});
test('tinker: says he is not a person, whichever lab is open', async () => {
  for (const game of Object.keys(TINKER)) for (const text of ['are you a robot', 'are you real', 'who are you']) {
    ok(/not a real person/.test((await brain.ask({ text, ctx: { game } })).text), `${game}: ${text}`);
  }
});
test('tinker: still knows the new labs', async () => {
  const wanted = { 'why does the car get stuck on ice': 'df-stuck', 'why does cold weather use more battery': 'bt-cold', 'what happens when the battery runs out': 'bt-fast',
    'how does the car battery work': 'bt-electric', 'can it climb a hill': 'bt-hill', 'what is the robot helper': 'br-aeb', 'what is a locked differential': 'df-lock' };
  for (const [text, id] of Object.entries(wanted)) equal((await brain.ask({ text, ctx })).id, id);
});
test('tinker: an ordinary car question gets no worry line', async () => {
  for (const text of ['how do brakes work', 'what is torque', 'what does the clutch do']) {
    ok(!/Childline/.test((await brain.ask({ text, ctx: { game: 'engine-sim' } })).text), text);
  }
});
