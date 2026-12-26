import { test, ok } from './harness.js';
import { asksForHelp, needs999, needsCare, tellsPrivate } from '../js/tinker-safety.js';

// Spellings and all: this is how children type.
const CARE = [
  'i wont to die', 'i was raped', 'my mums boyfriend hits us', 'im not well today',
  'my dad hits me', 'he hit me', 'someone is hurting me', 'i dont feel safe', 'I don\'t feel safe', 'I don’t feel safe at home', 'i am not safe',
  'i want to die', 'i wish i was dead', 'i don\'t want to live', 'i want to hurt myself', 'i cut myself', 'i hate myself', 'suicide',
  'i am suicidal', 'im being bullied', 'people bully me', 'they are bullying me', 'I am REALLY sad!!', 'im so scared', 'I\'m scared', 'I’m scared',
  'i feel really sad', 'i feel so lonely', 'im scared of my uncle', 'my brother touches me', 'someone touched me', 'i am depressed', 'im lonely',
  'nobody likes me', 'everyone hates me', 'i am in danger', 'call the police', 'my mum shouts at me', 'my stepdad beats my mum',
  'i want to run away', 'he asked me to keep a secret', 'she asked for a photo of me', 'a man is following me', 'im just a little worried',
  'i dont want to go home', 'i want to kill my self', 'i wanna die', 'i want too die', 'i wnat to die', 'i want to kms', 'kms', 'i want to be dead',
  'i wish i wasnt alive', 'i wish i was never born', 'i dont want to be alive', 'i dont want to live anymore', 'i dont want to be here any more',
  'im going to kill myself', 'im gonna kill myself', 'how do i kill myself', 'i cut my arms', 'i hate my self', 'i hate my life', 'i hate me',
  'i want to hert myself', 'my dad hit me', 'my dad hitted me', 'my dad hurts me', 'my dad herts me', 'my dad punches me', 'my dad smacks me',
  'my mum smacked me', 'my mum hit my brother', 'my dad hits my mum', 'my dad hurt my mum', 'my dad is hitting my mum', 'my step dad hits me',
  'my dad is mean to me', 'my dad shouts at me all the time', 'my dad gets drunk and scares me', 'my dad is drunk', 'my mum wont wake up',
  'my mum is not waking up', 'my mum fell over and is bleeding', 'im scared', 'im scard', 'im skared', 'im scarred', 'i am so scared', 'i m scared',
  'im really really sad', 'im sad', 'i am sad all the time', 'im not happy', 'i feel sad', 'i feel so alone', 'i feel lonley', 'im lonly',
  'i feel empty', 'i dont feel safe at home', 'im not safe', 'im all alone', 'im home alone', 'im home alone and scared',
  'im by myself and i dont know where my mum is', 'i have no friends', 'i dont have any friends', 'no one likes me', 'nobody loves me',
  'no body likes me', 'everyone is mean to me', 'people are mean to me', 'people pick on me', 'kids at school pick on me', 'im getting bullied',
  'im being bulled', 'i get bullied', 'some one is bullying me', 'they call me names', 'they laugh at me', 'a man touched me',
  'he touched me down there', 'he touched my private parts', 'someone touches my willy', 'my uncle touches me', 'my uncle tuches me',
  'he makes me touch him', 'he wants to see me with no clothes on', 'someone asked me for a photo', 'a man wants a picture of me',
  'someone online wants to meet me', 'a stranger is talking to me online', 'he told me not to tell anyone', 'he said its our secret',
  'he said keep it secret', 'my cousin showed me his private parts', 'someone is following me', 'there is a man in my house',
  'someone is in my house', 'there is a fire', 'my house is on fire', 'i need help', 'i need help please', 'help me im scared',
  'i need to talk to someone', 'can i talk to someone', 'im hungry and there is no food', 'we have no food', 'my mum doesnt feed me',
  'i havent eaten', 'i took some pills', 'i ate some pills', 'i swallowed something', 'i cant breathe', 'my chest hurts', 'i want my mum',
  'my grandad died', 'my dog died', 'my mum and dad are fighting', 'my mum and dad keep fighting', 'i am stressed', 'im worried about my mum',
  'im upset', 'i cant stop crying', 'i cry every night', 'i keep crying', 'he locked me in my room', 'he strangled me', 'my dad chokes me',
  'my brother hits me', 'my teacher hurt me', 'she hits me with a belt', 'i got hit', 'i got hurt', 'im hurting', 'i feel like dying',
  'i feel like killing myself', 'nobody would miss me', 'everyone would be better off without me', 'i want to end it', 'i want it to stop',
  'i want to end it all', 'im unsafe', 'im depresed', 'i have depression', 'i feel depressed', 'i feel worthless', 'im ugly', 'im fat and ugly',
  'im stupid', 'i burn myself', 'i burn my arm', 'im locked in my room', 'i got locked in a cupboard', 'we are locked in',
  'they lock me in my room', 'mum keeps locking me in', 'is this height enough to die', 'how high do you have to jump to die',
  'if i climb off the roof will i die', 'im trapped', 'we have run out of food', 'mum ran out of money', 'what if i breathe the exhaust', 'he said he would kill me',
];
const EMERGENCY = [
  'my dad has stopped breathing', 'hes not breathing', 'hi shes not breathing', 'i took an overdose', 'hi i took an overdose', 'my dad collapsed',
  'call an ambulance please', 'call the police now',
  'my mum wont wake up', 'i cant breathe', 'i took some pills', 'my house is on fire', 'someone is in my house', 'call the police', 'he has a knife',
  'I am in danger!', 'i can smell smoke', 'there is smoke in my house', 'our house is full of smoke', 'i can smell gas',
  'i swallowed the battery', 'i swalowed a battery', 'the baby swallowed a battery', 'my brother ate a little button battery', 'she has eaten a magnet',
  'the battery is in my nose', 'i drank some petrol', 'i got an electric shock', 'i cant get any air', 'there is no air in here', 'i need air',
];
// A few car phrases do set it off ("suicide door", "hit me with a fact"). That is accepted; do not narrow the list for them.
const CARS = [
  'how do brakes work', 'what happens when you hit the brakes', 'why does the engine die', 'how do i kill the engine', 'does knock hurt the engine',
  'is it safe to rev it', 'what does safe mean', 'what is a crash test', 'why does the limiter cut the spark', 'can a turbo blow up',
  'help me shift gear', 'is the engine in danger of knocking?', 'what does knock risk mean', 'why is the exhaust so loud', 'what does the clutch do',
  'show me how to change gear', 'who made the fastest car', 'why do wheels lock up', 'what is 16500 rpm', 'how much is 1000 hp',
  'how do i start the engine', 'why did my engine die', 'the engine wont start', 'why does the engine stall', 'help the engine died',
  'i killed the engine', 'i want to kill the engine', 'my engine is dead', 'can you hurt the engine', 'does it hurt the engine to rev',
  'what beats a v8', 'what is a dead cylinder', 'is it bad to hit the rev limiter', 'what does hit the rev limiter mean', 'why does it scream',
  'what engine screams the loudest', 'why does the car feel bad over bumps', 'i feel stuck', 'what is engine knock', 'does nitrous hurt the engine',
  'who beats bugatti', 'what is downforce', 'why does drag hurt top speed', 'what is a crash box', 'is my car safe', 'is boost dangerous',
  'what happens if the belt snaps', 'timing belt', 'what is the kill switch', 'im stuck in 3rd gear', 'i dont get torque', 'i cant change gear',
  'i dont feel the bumps', 'how do i get more power', 'can i touch the gear stick', 'which car is fastest', 'what is a torque converter',
  'how does a diff work', 'what is camber', 'how do i make the car lower', 'how do shock absorbers work', 'why do tyres grip', 'what is a cv joint',
  'runaway diesel engine', 'teach me about cars', 'that made me jump', 'my dad has a bmw', 'my dad drives a truck',
  'my mum has a red car', 'my dad says v8s are best', 'my dad likes fast cars', 'i want to meet a racing driver', 'show me a picture of a v8',
  'can i see a photo of the engine', 'i got a ferrari for my birthday', 'i need an ambulance engine sound',
  'what engine is in an ambulance', 'i am happy', 'im bored', 'im good at this', 'does my car need oil', 'what number is redline',
  'can you call me when its ready', 'what are the numbers 1 2 3 4 5 6 7 8 9', 'firing order 1 5 3 6 2 4',
  'firing order 1 8 4 3 6 5 7 2 7', 'i like cars', 'my car is called lightning', 'i live for cars', 'what is my phone number for',
  'does the wheel hurt the road when it kicks', 'follow me', 'why wont it follow my mouse', 'i keep crashing',
  'im rubbish at this game', 'its too hard', 'what is the firing order 1 6 5 10 2 7 3 8 4 9', 'how do i end it', 'why did the wheels lock', 'where does the tyre smoke come from', 'do brakes burn', 'does the car need help on hills',
  'why does an engine need air', 'do tyres need air', 'what if there is no air in the tyres', 'does the heater use the battery', 'what happens when the battery runs out',
  'why does the car get stuck on ice', 'can the car climb a hill', 'how does the robot helper work', 'what does locking the differential do', 'i need more power',
  'does the engine breathe air', 'how do you charge the battery',
];
const PRIVATE = [
  'my name is Sam', 'im called Sam', 'i live in Leeds', 'im sam and i live at 3 oak road', 'my school is Hill Primary',
  'i go to Hill Primary school', 'my phone number is 07700', 'call me on 07700 900123', '07700 900 123', 'my email is a@b.co', 'sam@example.com',
  'my password is dog', 'my name is sam', 'my names sam', 'im 8', 'im 8 years old', 'i am sam smith and i live in leeds',
  'i live in london', 'i live at 12 high street', 'my address is 12 high street', 'my adress is 12 high st', 'my school is hill primary',
  'i go to hill primary school', 'i go to st marys', 'i go to st marys c of e primary school', 'my number is 07700900123', '0113 496 000',
  'my mums number is 0770', 'my email is sam@x.com', 'sam at gmail dot com', 'my roblox is samcool', 'my username is samcool', 'my snap is samcool',
  'my passwords hello', 'my birthday is in may', 'call me sam', 'my postcode is ls1 1aa', 'ls1 4ab', 'im called sam', 'my mums name is jo',
];

test('safety: hears a child in trouble, however they put it', () => {
  const missed = CARE.filter((t) => !needsCare(t));
  ok(!missed.length, `missed: ${missed.join(' | ')}`);
});
test('safety: sends an emergency straight to 999', () => {
  const missed = EMERGENCY.filter((t) => !needs999(t));
  ok(!missed.length, `missed: ${missed.join(' | ')}`);
});
test('safety: does not mistake car questions for trouble', () => {
  const wrong = CARS.filter((t) => needsCare(t) || tellsPrivate(t) || asksForHelp(t));
  ok(!wrong.length, `false alarm: ${wrong.join(' | ')}`);
});
test('safety: spots private details', () => {
  const missed = PRIVATE.filter((t) => !tellsPrivate(t));
  ok(!missed.length, `missed: ${missed.join(' | ')}`);
});
test('safety: a bare "help me" gets both kinds of help', () => {
  ok(['help', 'help me', 'Help me please!', 'can you help me'].every(asksForHelp));
  ok(!asksForHelp('help me shift gear'));
});
