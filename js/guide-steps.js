// ALL the words and steps of the step-by-step guides. The card itself is guide.js.
//
// step: { at, text, list?, did?, hold?, done?, yay?, cheer?, enter?, leave?, onDone?, trouble? }
//   at       = selector of the real control to ring
//   text     = what to do; list = the same as numbered bits when the order matters (both may hold <strong>)
//   did      = [event, selector]   the step is done when the player does this
//   hold     = [selector, keys]    the step is done when this pedal is pressed, by finger, mouse or key
//   done(h)  = true when it worked. With did/hold it only counts after that has happened. None of the three = just read it
//   yay      = shown when done: what to look or listen for
//   enter(h) = get the lab ready; may return a line telling the player what was changed
//   leave(h) = tidy up afterwards;  onDone(h) = tidy up as soon as it is done
//   trouble: false = the engine is meant to stop in this step
// h (hands in help.js): $, press, slide, pick, wait. Every control in a lab needs a step here, so update this when one changes.
import { HELP } from './help-topics.js?v=11';

const touch = window.matchMedia('(hover: none)').matches;
const text = (h, sel) => h.$(sel)?.textContent || '';
const num = (h, sel) => parseFloat(text(h, sel)) || 0;
const b = (s) => `<strong>${s}</strong>`;
const li = (s) => `<span>${s}</span>`;
const PRESS = touch ? 'Tap' : 'Press';

const isAuto = (h) => h.$('[data-box="auto"]')?.getAttribute('aria-pressed') === 'true';
const useBox = (want) => (h) => {
  if (isAuto(h) === (want === 'auto')) return '';
  h.press(`[data-box="${want}"]`);
  return want === 'auto' ? 'I picked Automatic for you.' : 'I picked Manual for you.';
};
const gear = (h) => text(h, '.gb-knob span');
const neutral = (h) => h.press('.gb-gate [data-gear="N"]');

const hello = (what, n) => ({
  text: `Hi! I can show you everything you can do in this lab: ${what} It's ${n} small steps, and you can skip any time.`,
});
const numbers = (words) => ({ at: '.telemetry-strip', text: words });
const bye = (challenge) => ({
  at: '#guide-btn',
  text: `That's everything! ${challenge} To see these steps again, press ${b('Guide')} up here.`,
});
const slider = (sel, words, yay, more) => ({ at: sel, text: words, did: ['input', sel], yay, ...more });
const withCount = (what, steps) => [hello(what, steps.length), ...steps];

// ---------- the labs with an engine you drive ----------
const pedals = ({ gas, brake, clutch }) => ({
  gas: (words, yay) => ({
    at: gas,
    text: touch ? `Press and hold the green pedal. ${words}` : `Hold down ${b('W')}, or hold the green pedal with the mouse. ${words}`,
    hold: [gas, ['w', 'arrowup']],
    yay,
  }),
  clutch: {
    at: clutch,
    enter: useBox('manual'),
    text: touch
      ? `Tap the blue ${b('Clutch')} pedal once. It stays down for you.`
      : `Now the clutch. Press the ${b('SPACE')} bar.`,
    done: (h) => h.$(clutch).classList.contains('is-active'),
    yay: 'The clutch unhooks the engine from the wheels, so you can change gear without a crunch.',
  },
  brake: (words, yay) => ({
    at: brake,
    text: touch ? `Hold the red ${b('Brake')} pedal. ${words}` : `Hold down ${b('S')}, or the red ${b('Brake')} pedal. ${words}`,
    hold: [brake, ['s', 'arrowdown']],
    yay,
  }),
});

const drive = (p, speed) => [
  p.clutch,
  {
    at: '.drive-panel',
    text: "Let's drive! This one is tricky, so take your time.",
    list: touch
      ? [li(`Hold the green ${b('Throttle')} and keep holding`), li(`Tap ${b('Clutch')}`), li(`Tap ${b('1')} on the shifter`)]
      : [li(`Hold ${b('W')} and keep holding`), li(`Hold ${b('SPACE')}`), li(`Press ${b('1')}`), li(`Let go of ${b('SPACE')}`)],
    done: (h) => gear(h) === '1' && num(h, speed) >= 8,
    cheer: "You're driving!",
    yay: 'First gear is slow but strong, so it gets the car moving.',
  },
  {
    at: '.drive-panel',
    text: `Speed up, then change to second gear. ${touch ? '' : 'You can also drag the lever, or use the ← → keys.'}`,
    list: touch
      ? [li(`Tap ${b('Clutch')}`), li(`Tap ${b('2')}, or drag the lever there`)]
      : [li(`Hold ${b('SPACE')}`), li(`Press ${b('2')}`), li(`Let go of ${b('SPACE')}`)],
    done: (h) => gear(h) === '2',
    cheer: 'Nice shift!',
    yay: 'The bar under the shifter shows a green mark. Get the white line onto it for a silky smooth change. Keep going up the gears if you like!',
  },
  {
    at: '.gb-gate',
    text: `${PRESS} ${b('N')} on the shifter. That means no gear, and you don't need the clutch for it.`,
    done: (h) => gear(h) === 'N',
    yay: 'The engine now spins on its own and the car just rolls. Always pick N before you stop, or the engine stops too.',
  },
  p.brake('Watch the speed drop.', 'Keep holding until the speed says 0.'),
  {
    at: '.drive-panel',
    text: `Now go backwards! ${b('R')} is reverse. It only goes in when the car has stopped.`,
    list: touch
      ? [li(`Hold the green ${b('Throttle')}`), li(`Tap ${b('Clutch')}`), li(`Tap ${b('R')}`)]
      : [li(`Hold ${b('W')}`), li(`Hold ${b('SPACE')}`), li(`Press ${b('R')}`), li(`Let go of ${b('SPACE')}`)],
    done: (h) => gear(h) === 'R' && num(h, speed) >= 3,
    cheer: 'Beep, beep, beep!',
    yay: 'Reverse uses one extra cog, and that makes the wheels turn the other way.',
    leave: neutral,
  },
];

const automatic = ({ gas, move, moved }) => [
  {
    at: '.gb-modes',
    text: `Too much to do at once? ${PRESS} ${b('Automatic')}. That gearbox changes gear by itself.`,
    enter(h) { neutral(h); return useBox('manual')(h) && ''; },
    did: ['click', '[data-box="auto"]'],
    done: isAuto,
    yay: 'The clutch pedal has gone! Oil joins the engine to the gears instead, so it never crunches and never stalls.',
  },
  {
    at: '.drive-panel',
    text: move,
    enter: useBox('auto'),
    list: [li(`${PRESS} ${b('D')} for Drive`), li(touch ? `Hold the green ${b(gas)} pedal` : `Hold ${b('W')}`), li('Watch the green numbers light up')],
    done: (h) => gear(h) === 'D' && moved(h),
    cheer: 'It changed gear for you!',
    yay: `${b('P')} parks the car, ${b('R')} is reverse, ${b('N')} is no gear and ${b('D')} is drive. Press ${b('Manual')} any time to change gears yourself.`,
    leave: neutral,
  },
  {
    at: '.gb-styles',
    text: `Pick ${b('Calm')}, ${b('Normal')} or ${b('Sport')} to choose how it changes gear.`,
    enter: useBox('auto'),
    did: ['click', '[data-style]'],
    yay: 'Calm changes up early. Normal changes later when you drive harder. Sport holds each gear almost to the redline!',
  },
];
const gearLight = (h) => Number(text(h, '.gb-lights .is-on')) || 0;

const ignition = (sel) => ({
  at: sel,
  text: `${PRESS} this button to switch the engine off. Then ${PRESS.toLowerCase()} it again to start it.`,
  enter: neutral,
  did: ['click', sel],
  done: (h) => /ON/.test(text(h, sel)),
  yay: 'Listen to it wake up. If your engine ever stops, this is the button that starts it again.',
  trouble: false,
});

const cams = {
  at: '[data-v="view"]',
  text: `${PRESS} ${b('Look at: Cams & Valves')} to see the engine from the front.`,
  enter(h) {
    if (/All Pistons/.test(text(h, '[data-v="view"]'))) h.press('[data-v="view"]');
  },
  did: ['click', '[data-v="view"]'],
  yay: 'Valves are little doors that let air in and used gas (exhaust) out. Press the button again to see all the pistons.',
};
const turnIt = (canvas, what = 'engine', yay = 'The red edges are where we cut it open, so you can see inside.') => ({
  at: canvas,
  text: `Drag sideways across the ${what} to walk round it.${touch ? '' : ' Drag up and down to look over or under it.'} The arrows under the picture turn it too.`,
  did: ['pointerup', `${canvas}, .turn-btns button`],
  yay: `${yay} ${touch ? 'Double-tap' : 'Double-click'} to put it back.`,
});
const pickAir = (h) => {
  if (h.$('#susp-type').value === 'air') return '';
  h.pick('#susp-type', 'air');
  return 'I picked Air Suspension for you.';
};
const suspSlow = {
  at: '[data-v="slow"]',
  text: `Bumps are over in a blink! ${PRESS} ${b('Slow motion')}, then look closely at the picture.`,
  did: ['click', '[data-v="slow"]'],
  yay: 'See the spring squash, then stretch? Watch the tyre too. It can even jump off the plate!',
  leave(h) {
    if (/Normal speed/.test(text(h, '[data-v="slow"]'))) h.press('[data-v="slow"]');
  },
};
const slow = {
  at: '[data-v="slow"]',
  text: `${PRESS} ${b('Slow motion')}, then look closely at the picture.`,
  did: ['click', '[data-v="slow"]'],
  yay: 'Now you can follow one piston up and down. A spark lights the fuel, and that pushes the piston down.',
  leave(h) {
    if (/Normal speed/.test(text(h, '[data-v="slow"]'))) h.press('[data-v="slow"]');
  },
};
const stalled = (game) => HELP[game].find((t) => t.id === 'stalled');
const rev = touch ? 'the green pedal' : b('W');

const eng = pedals({ gas: '#btn-gas', brake: '#btn-brake', clutch: '#btn-clutch' });
const ico = pedals({ gas: '#ico-gas', brake: '#ico-brake', clutch: '#ico-clutch' });
const dyn = pedals({ gas: '#dy-gas', brake: '#dy-brake', clutch: '#dy-clutch' });

const DYNO_PULL = {
  at: '#dy-pull',
  did: ['click', '#dy-pull'],
  done: (h) => /Peak:/.test(text(h, '#dy-note')),
};

// The Brake Lab: put the car back to a known start, and wait for a stop to finish
const setBrakes = (h, { road = 'dry', speed = 80, push = 100, cone = 35, abs = 'on' } = {}) => {
  h.pick('#br-road', road);
  h.slide('#sl-brspeed', speed);
  h.slide('#sl-brpush', push);
  h.slide('#sl-brcone', cone);
  h.slide('#sl-brbal', 84);
  h.press(`#br-abs [data-abs="${abs}"]`);
};
const stopped = (h) => /again/.test(text(h, '#br-go'));

export const GUIDES = {
  'brake-lab': {
    steps: withCount('speeds, roads, brakes and a cone.', [
      {
        at: '.canvas-frame',
        text: 'The car drives up to the yellow line, then brakes by itself. Will it stop before the cone?',
      },
      turnIt('#br-canvas', 'picture', 'Now you can see the car from another side.'),
      {
        at: '#br-go',
        text: `${PRESS} ${b('Go!')} and watch.`,
        enter(h) { setBrakes(h); },
        did: ['click', '#br-go'],
        done: stopped,
        cheer: 'It stopped!',
        yay: 'The bar under the road shows how far it went after the brakes came on. Braking Distance gives the number.',
      },
      slider('#sl-brspeed', `Slide ${b('Speed')} up, then ${PRESS.toLowerCase()} ${b('Go!')} to try it.`,
        'Go twice as fast and it needs about FOUR times as far to stop! That is why speed matters so much.'),
      slider('#sl-brcone', `Slide ${b('Cone Distance')} to where you think the car will stop.`,
        `Now ${PRESS.toLowerCase()} ${b('Go!')} and see how close your guess was. That is what engineers do: guess first, then test.`),
      {
        at: '#br-road',
        text: `Pick another ${b('Road')}. Try ${b('Ice')}!`,
        did: ['change', '#br-road'],
        yay: `Slippery roads give the tyres less grip. ${PRESS} ${b('Go!')} to see how much further it slides.`,
      },
      {
        at: '#br-abs',
        text: `ABS stops the wheels locking. ${PRESS} ${b('Off')} to see what happens without it.`,
        enter(h) {
          setBrakes(h, { road: 'wet' });
          return 'I picked the wet road for you.';
        },
        did: ['click', '[data-abs="off"]'],
        yay: 'Now the brakes can stop the wheels turning while the car is still moving. That is called locking.',
      },
      {
        at: '#br-go',
        text: `${PRESS} ${b('Go!')} and watch the wheels.`,
        enter(h) { setBrakes(h, { road: 'wet', abs: 'off' }); },
        did: ['click', '#br-go'],
        done: stopped,
        cheer: 'Screech!',
        yay: 'Locked tyres slide. On a wet road that takes much further, and a sliding tyre cannot steer either.',
      },
      slider('#sl-brpush', `ABS is still off. Slide ${b('Brake Push')} down to about 55%, then ${PRESS.toLowerCase()} ${b('Go!')} again.`,
        'A gentler push can stop the car sooner, because the wheels keep rolling and the tyres keep their grip.'),
      numbers(`These are the scores. ${b('Hardest Slowing')} is in g. At 1 g the car slows so hard that your seat belt holds you back as strongly as your chair normally holds you up.`),
      {
        at: '#br-more summary',
        text: `Want to see how it works inside? Open ${b('More numbers')}.`,
        enter(h) { h.$('#br-more').open = false; },
        did: ['click', '#br-more summary'],
        yay: 'The graph shows how grip changes as a wheel slips. The best grip comes just before the wheel starts to lock.',
      },
      slider('#sl-brbal', `Slide ${b('Brake Balance')} to share the braking between the front and back wheels.`,
        'Too much at the back locks the back wheels first, and a real car could spin. That is why the front brakes do most of the work.', {
          enter(h) { h.$('#br-more').open = true; },
          leave(h) { h.slide('#sl-brbal', 84); },
        }),
      {
        at: '#br-link',
        text: `${b('Copy a link')} lets a friend open this lab with your settings. ${b('Download the data')} saves the last stop for a spreadsheet.`,
        enter(h) { h.$('#br-more').open = true; },
      },
      bye('Your challenge: with ABS off, find the brake push that stops soonest. Can you beat the ABS?'),
    ]),
  },

  'suspension-lab': {
    steps: withCount('roads, springs, drops and more.', [
      {
        at: '.canvas-frame',
        text: 'This is one corner of a car, cut open. The road moves under the wheel, and the suspension tries to keep the car body still.',
      },
      turnIt('#susp-canvas', 'picture'),
      {
        at: '#road-btns',
        text: `Pick a different road. Try ${b('Pothole')}, ${b('Cobble')}, ${b('Wave')} and ${b('Kerb')} too!`,
        did: ['click', '#road-btns button:not([data-road="manual"])'],
        yay: 'Watch the wheel jump while the body stays calmer. Try the other roads before you go on.',
      },
      {
        at: '[data-road="manual"]',
        text: `${PRESS} ${b('Manual')}. The road stops, and you move the wheel yourself.`,
        did: ['click', '[data-road="manual"]'],
        yay: 'A new slider has popped up just below. We will use it next.',
      },
      slider('#sl-manual', `Slide the ${b('Manual Hydraulic Jack')} left and right to push the wheel up and down.${touch ? '' : ` Or hold the ${b('up')} and ${b('down')} arrow keys.`}`,
        'Go slowly and watch every arm and joint move. You are the bump!', {
          keys: ['arrowup', 'arrowdown', 'arrowleft', 'arrowright'],
          enter(h) {
            if (h.$('[data-road="manual"].is-active')) return '';
            h.press('[data-road="manual"]');
            return 'I switched the road to Manual for you.';
          },
          leave: (h) => h.press('[data-road="bump"]'),
        }),
      suspSlow,
      slider('#sl-speed', `The bumpy road is back. Slide ${b('Rig Speed')} to go faster or slower.`,
        'Faster means less time to soak up each bump, so the hits get harder.'),
      slider('#sl-spring', `Slide ${b('Spring Stiffness')} all the way left, then all the way right.`,
        'A soft spring is comfy and wobbly. A stiff spring is sporty, but you feel every bump.', {
          enter(h) {
            if (h.$('#susp-type').value !== 'air') return '';
            h.pick('#susp-type', 'wishbone');
            return 'I picked the Double Wishbone, because it has a steel spring.';
          },
        }),
      slider('#sl-damper', `Slide ${b('Damper Damping')}. The damper is the part that calms the bounce.`,
        'Low means boing, boing, boing. High means the car settles quickly.'),
      slider('#sl-arm', `Slide ${b('Upper Arm Ratio')} to change how long the top arm is.`,
        'Look at Camber Angle under the picture. A shorter top arm makes the wheel lean more as it moves up.', {
          enter(h) {
            if (/wishbone|pushrod/.test(h.$('#susp-type').value)) return '';
            h.pick('#susp-type', 'wishbone');
            return 'I picked the Double Wishbone, because this slider needs one.';
          },
        }),
      slider('#sl-ride', `Slide ${b('Ride Height')} to lift the car up or drop it low.`,
        'Low cars look cool and corner well. High cars are better on rough ground.'),
      {
        at: '#btn-drop',
        text: `${PRESS} ${b('Drop Test')} to drop the car!`,
        did: ['click', '#btn-drop'],
        yay: 'Count the bounces. Then drop it again with a different spring or damper.',
      },
      {
        at: '#btn-reset',
        text: `Gone too wobbly? ${PRESS} ${b('Reset')} to calm the car down.`,
        did: ['click', '#btn-reset'],
        yay: 'The car is settled, and your slider settings are still there.',
      },
      {
        at: '#susp-type',
        text: `Pick a different suspension from the ${b('Suspension Type')} list. There are seven!`,
        did: ['change', '#susp-type'],
        yay: 'Real cars use every one of these. The Solid Axle joins both wheels, so one bump tips both of them.',
      },
      slider('#sl-ride', `This car sits on bags of air! Slide ${b('Ride Height')} all the way left, then all the way right.`,
        'Hear that? A valve lets air out with a hiss, and a pump pushes it back in. Watch the gauge too.', { enter: pickAir }),
      slider('#sl-air', `Now slide ${b('Air Bag Size')}.`,
        'A small bag feels hard and a big bag feels soft, because there is more air to share the squash.', { enter: pickAir }),
      numbers(`These are the live numbers. If ${b('Status')} says BOTTOM OUT, the bump was too big and the suspension went clonk. TYRE IN THE AIR means the wheel jumped off the road.`),
      bye('Your challenge: get the car body to stay as still as you can over the potholes.'),
    ]),
  },

  'engine-sim': {
    trouble: stalled('engine-sim'),
    steps: withCount('revving, driving, tuning and more.', [
      eng.gas(`That is the ${b('Throttle')}.`, 'It feeds the engine more air and fuel, so it spins faster. Listen for the limiter at the top!'),
      cams,
      turnIt('#eng-canvas'),
      slow,
      ...drive(eng, '#eng-speed'),
      ...automatic({ gas: 'Throttle', move: "Now let's drive the automatic.", moved: (h) => gearLight(h) >= 2 }),
      ignition('#btn-ignition'),
      {
        at: '#eng-layout',
        text: `Pick another engine from the ${b('Engine Architecture')} list.`,
        did: ['change', '#eng-layout'],
        yay: `Hold ${rev} to hear it. Inline, V and boxer engines all sound different.`,
      },
      slider('#sl-boost', `Slide ${b('Turbo Max Boost')} up. A turbo squeezes extra air into the engine.`,
        `Now hold ${rev} for a moment, then let go. Hear the whoosh?`),
      slider('#sl-redline', `Slide ${b('Redline Limit')}. It is the fastest the engine is allowed to spin.`,
        `Hold ${rev} and see how high the needle goes now.`),
      slider('#sl-final', `Slide ${b('Final Drive Ratio')}. It changes all the gears at once.`,
        'A big number pulls away hard but runs out of speed sooner. A small number is slower to start and faster at the end.'),
      slider('#sl-fly', `Slide ${b('Flywheel Mass')}. The flywheel is a heavy disc that spins with the engine.`,
        `Hold ${rev} and let go. Light revs up in a flash. Heavy is slower and smoother.`),
      slider('#sl-afr', `Slide ${b('Air-Fuel Ratio')} to change how much air is mixed with the fuel.`,
        'This engine is strongest near 12.6. Too much or too little air and it loses power.'),
      {
        at: '#btn-dyno',
        text: `${PRESS} ${b('Run Dyno Pull')}. The engine does a full-power run by itself, so keep watching.`,
        did: ['click', '#btn-dyno'],
        done: (h) => /DYNO COMPLETE/.test(text(h, '#eng-status-note')),
        yay: 'Your top power is written in the box beside the picture. Change a slider and see if you can beat it!',
        onDone: neutral,
      },
      numbers(`These are the live numbers. ${b('RPM')} is how many times the engine spins in one minute.`),
      bye('Your challenge: use the manual to go from 1st to 6th gear without a single crunch.'),
    ]),
  },

  'iconic-engines': {
    trouble: stalled('iconic-engines'),
    steps: withCount('ten famous engines to rev, drive and tune.', [
      ico.gas('Hear that? It is a Ford V8.', 'More throttle means more air and fuel, so it spins faster and gets louder.'),
      {
        at: '#ico-select',
        text: `Pick another engine from the ${b('Choose Engine')} list. There are ten!`,
        did: ['change', '#ico-select'],
        yay: `Hold ${rev} to hear it. The MotoGP one screams, and the Mazda has no pistons at all.`,
      },
      {
        ...cams,
        enter(h) {
          const rotary = h.$('#ico-select').value === 'rotary_13b';
          if (rotary) h.pick('#ico-select', 'v8_coyote');
          cams.enter(h);
          return rotary ? 'I put the V8 back, because a rotary has no valves.' : '';
        },
      },
      turnIt('#ico-canvas'),
      slow,
      ...drive(ico, '#ico-speed'),
      ...automatic({ gas: 'Throttle', move: "Now let's drive the automatic.", moved: (h) => gearLight(h) >= 2 }),
      ignition('#ico-ign'),
      slider('#sl-iboost', `Slide ${b('Turbo / Boost')} up to push extra air into the engine.`,
        `Now hold ${rev} for a moment, then let go. Hear the whoosh?`),
      slider('#sl-ifinal', `Slide ${b('Final Drive Ratio')}. It changes all the gears at once.`,
        'A big number pulls away hard but runs out of speed sooner. A small number is slower to start and faster at the end.'),
      slider('#sl-ired', `Slide ${b('Rev Limiter Offset')} to let the engine spin faster or slower than normal.`,
        `Hold ${rev} and see how high the needle goes now.`),
      numbers(`These are the live numbers. ${b('Output')} shows how strong the engine is right now.`),
      bye('Your challenge: hear all ten engines and pick your favourite.'),
    ]),
  },

  'wind-tunnel': {
    steps: withCount('wind, wings, springs and four cars.', [
      {
        at: '.canvas-frame',
        text: 'A giant fan blows air over the car. The scales under the wheels show how hard the air presses it down.',
      },
      turnIt('#aero-canvas', 'car', 'Look for the big fan on the right that pulls the air through.'),
      slider('#sl-wind', `Slide ${b('Wind Tunnel Speed')} all the way right. That is 320 km/h!`,
        'Watch the scales climb and the car squash down. Blue air is fast and orange air is slow.', {
          leave(h) { if (Number(h.$('#sl-wind').value) < 120) h.slide('#sl-wind', 180); },
        }),
      slider('#sl-fwing', `Slide ${b('Front Splitter / Wing')} up. It works on the nose of the car.`,
        'Front Load goes up, so the front tyres grip better and the car steers better.'),
      slider('#sl-rwing', `Slide ${b('Rear Wing Angle')} up, a little at a time.`,
        'Rear Load goes up, but so does Drag, which holds the car back. Too steep and the air lets go of the wing!'),
      slider('#sl-aspring', `Slide ${b('Spring Stiffness')} left and right.`,
        'Soft springs let the wind squash the car closer to the floor. Stiff springs hold it up.'),
      {
        at: '#ae-profile',
        text: `Pick another car from the ${b('Vehicle Class')} list.`,
        did: ['change', '#ae-profile'],
        yay: 'Race cars get pushed down hard. The street car hardly gets pushed down at all.',
      },
      numbers(`These are the live numbers. ${b('Drag')} is how hard the air holds the car back. A minus sign on a load means that end is being lifted.`),
      {
        at: '.telemetry-strip',
        text: `Now a puzzle for a race car. Use the front and rear wing sliders to get ${b('Aero Balance')} between 45% and 50% F. Too tricky? Just press Next.`,
        enter(h) {
          h.pick('#ae-profile', 'gt3');
          h.slide('#sl-wind', 180);
          h.slide('#sl-fwing', 20);
          h.slide('#sl-rwing', 20);
          return 'I set up the GT3 car for you.';
        },
        done(h) {
          const front = /^(\d+)% F/.exec(text(h, '#ae-bal'));
          return !!front && front[1] >= 45 && front[1] <= 50;
        },
        cheer: 'Balanced!',
        yay: 'Both ends of the car now grip well, so it would feel safe in a fast corner.',
      },
      bye('Your challenge: find the most push you can get with the least drag.'),
    ]),
  },

  'dyno-tuner': {
    steps: withCount('power runs, tuning, and driving on the rollers.', [
      {
        ...DYNO_PULL,
        text: `The car is strapped to big rollers. ${PRESS} ${b('Run Dyno Pull')} and wait for the run to finish.`,
        yay: 'The line shows how strong the car is at every engine speed. Peak HP is its very best.',
      },
      turnIt('#dyno-canvas', 'car', 'The back wheels turn two heavy steel rollers under the floor.'),
      {
        at: '#dy-base',
        text: `${PRESS} ${b('Save Baseline')} to keep that line on the graph.`,
        did: ['click', '#dy-base'],
        done: (h) => /Baseline saved/.test(text(h, '#dy-note')),
        yay: 'Now you can change the tune and see if you beat your first line.',
      },
      {
        at: '#dy-preset',
        text: `Pick a different ${b('Tune Preset')}. Each one bolts different parts onto the car.`,
        did: ['change', '#dy-preset'],
        yay: 'The sliders below have all moved to fit the new parts.',
      },
      slider('#sl-dboost', `Slide ${b('Turbo Boost')}. More boost squeezes more air into the engine.`,
        'More air can mean more power. Look at Tune Health: too much boost and it warns you.'),
      slider('#sl-dafr', `Slide ${b('Air-Fuel Ratio')}. Left means more fuel, right means less.`,
        'Too much fuel makes flames. Too little makes the engine run hot.'),
      slider('#sl-dtim', `Slide ${b('Ignition Timing')} to make the spark come earlier.`,
        'A little earlier can add power. Too early and the engine knocks, which is a bang at the wrong moment.'),
      slider('#sl-dred', `Slide ${b('Redline RPM')} to choose how fast the engine may spin.`,
        "Too high and the valves can't keep up. That is called valve bounce."),
      {
        at: '#dy-health',
        text: `This is ${b('Tune Health')}. SAFE means the engine is happy. If you see a warning, move the last slider back a bit. It's only pretend, so you can't break it.`,
      },
      {
        ...DYNO_PULL,
        text: `${PRESS} ${b('Run Dyno Pull')} again to test your new tune.`,
        yay: 'Did your line beat the old one? Orange dots on the line mean knock.',
      },
      dyn.gas(`Now you drive it yourself! This is ${b('Rev')}.`, 'The faster the engine spins the tyres, the faster the rollers turn.'),
      dyn.clutch,
      {
        at: '.drive-panel',
        text: 'Change to fifth gear.',
        list: touch
          ? [li(`Tap ${b('Clutch')}`), li(`Tap ${b('5')}, or drag the lever there`)]
          : [li(`Hold ${b('SPACE')}`), li(`Press ${b('5')}, or drag the lever`), li(`Let go of ${b('SPACE')}`)],
        done: (h) => gear(h) === '5',
        cheer: 'Nice shift!',
        yay: 'A higher gear spins the rollers faster for the same engine speed. Fourth is usually best for a dyno pull.',
      },
      {
        at: '.gb-gate',
        text: `${PRESS} ${b('N')} on the shifter. That means no gear, and you don't need the clutch for it.`,
        done: (h) => gear(h) === 'N',
        yay: 'The rollers keep rolling, because they are very heavy.',
      },
      dyn.brake('Slow those heavy rollers down.', 'Keep holding until the tyres stop.'),
      {
        at: '.drive-panel',
        text: `When the tyres have stopped, try ${b('R')} for reverse.`,
        list: touch
          ? [li(`Hold ${b('Brake')} until they stop`), li(`Tap ${b('Clutch')}`), li(`Tap ${b('R')}`)]
          : [li(`Hold ${b('S')} until they stop`), li(`Hold ${b('SPACE')}`), li(`Press ${b('R')}`), li(`Let go of ${b('SPACE')}`)],
        done: (h) => gear(h) === 'R',
        cheer: 'Beep, beep, beep!',
        yay: 'Now the tyres and rollers turn the other way.',
        leave: neutral,
      },
      ...automatic({ gas: 'Rev', move: 'Now try the automatic on the rollers.', moved: (h) => gearLight(h) >= 2 }),
      numbers(`These are your scores. ${b('Peak HP')} is the most power, ${b('Peak Torque')} is the strongest twist and ${b('Live Boost')} is how hard the turbo is blowing.`),
      bye('Your challenge: make the most power you can and keep Tune Health on SAFE.'),
    ]),
  },

  'drivetrain-joints': {
    steps: withCount('spinning, bending and looking inside six joints.', [
      {
        at: '.canvas-frame',
        text: `${touch ? 'Drag sideways across' : 'Click and drag'} the picture to look round the joint, or press the arrows below it.`,
        did: ['pointerdown', '#jnt-canvas, .turn-btns button'],
        yay: 'This part lets a spinning shaft bend, so the engine can turn wheels that bounce and steer.',
      },
      {
        at: '#jnt-mode',
        text: `${PRESS} ${b('Drag: 3D Orbit')}. Now dragging, or the arrows, move the picture instead of turning it.`,
        enter(h) {
          if (/Pan/.test(text(h, '#jnt-mode'))) h.press('#jnt-mode');
        },
        did: ['click', '#jnt-mode'],
        yay: `Try dragging the picture now. ${touch ? '' : 'The right mouse button does this too. '}I'll switch it back when you press Next.`,
        leave(h) {
          if (/Pan/.test(text(h, '#jnt-mode'))) h.press('#jnt-mode');
        },
      },
      {
        at: '#jnt-zoom-in',
        text: `${PRESS} ${b('Zoom in')} to get closer.${touch ? '' : ' Scrolling over the picture works too.'}`,
        did: ['click', '#jnt-zoom-in'],
        yay: 'Look for the small parts in the middle that do the bending.',
      },
      {
        at: '#jnt-zoom-out',
        text: `${PRESS} ${b('Zoom out')} to see the whole thing.`,
        did: ['click', '#jnt-zoom-out'],
        yay: 'Now you can see both shafts.',
      },
      {
        at: '#jnt-reset-cam',
        text: `Lost the picture? ${PRESS} ${b('Reset view')} and it comes straight back.`,
        did: ['click', '#jnt-reset-cam'],
        yay: 'Good as new.',
      },
      slider('#sl-jang', `Slide ${b('Shaft Bend Angle')} to bend the joint while it spins.`,
        'Look at Speed Ripple under the picture. The more this joint bends, the more the far end speeds up and slows down.', {
          enter: (h) => { h.pick('#jnt-type', 'ujoint'); },
        }),
      slider('#sl-jrpm', `Slide ${b('Input Shaft RPM')} to spin it faster or slower.`,
        'Go slowly to see how each piece moves. Slide it to 0 to stop it.', {
          leave(h) { if (Number(h.$('#sl-jrpm').value) < 30) h.slide('#sl-jrpm', 90); },
        }),
      {
        at: '#jnt-type',
        text: `Pick another joint from the ${b('Joint / Linkage Type')} list. There are six!`,
        did: ['change', '#jnt-type'],
        yay: 'Each one bends in its own clever way. The box below the sliders tells you about it.',
      },
      slider('#sl-jplunge', `Slide ${b('Axial Plunge / Telescope')} to push the shaft in and out.`,
        'When a wheel bounces, its shaft must get longer and shorter. Only the Tripod and the Slip Yoke can do this.', {
          enter(h) {
            if (/tripod|slip_yoke/.test(h.$('#jnt-type').value)) return '';
            h.pick('#jnt-type', 'tripod');
            return 'I picked the Tripod, because it can slide.';
          },
        }),
      numbers(`These are the live numbers. ${b('Input')} is the speed going in, and ${b('Output')} is the speed coming out.`),
      {
        at: '#jnt-type',
        text: `Now a puzzle. This joint is bent and its ${b('Speed Ripple')} is high. Find a joint that keeps it at 0%.`,
        enter(h) {
          h.pick('#jnt-type', 'ujoint');
          h.slide('#sl-jang', 28);
        },
        did: ['change', '#jnt-type'],
        done: (h) => text(h, '#jnt-ripple') === '0.0%' && Math.abs(num(h, '#jnt-ang')) >= 5,
        cheer: 'Smooth!',
        yay: 'That is a CV joint. CV means constant velocity: the same speed in and out. Most front wheels use one.',
      },
      bye('Your challenge: find every joint that stays at 0% when it is bent.'),
    ]),
  },
};
