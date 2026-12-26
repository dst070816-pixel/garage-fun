// The words and fixes behind the Help button. The window itself is help.js.
//
// Help = "something is stuck, how do I work this?"  Tinker = "how does this car part work?"
//
// topic: { id, q, steps, show?, fix?, spot?, spotted?, links? }
//   steps    = short lines a 7 year old can follow (may hold <strong>)
//   show     = selector of the real control to point at
//   fix      = { label, run(h), done }  one tap that sorts it out; may return a promise
//   spot(h)  = true when the problem is happening right now; it then goes to the top with `spotted` as its line
//   links    = ids of topics to try next
// h (from help.js): $(selector), press(selector), slide(selector, value), pick(selector, value), wait(ms), restartLab(), restartSite(), askTinker(), startGuide()

const touch = window.matchMedia('(hover: none)').matches;
const CLUTCH = touch ? 'the blue <strong>Clutch</strong> button' : 'the <strong>SPACE</strong> bar';
const isOff = (h, sel) => h.$(sel)?.getAttribute('aria-pressed') === 'false';
const reads = (h, sel, re) => re.test(h.$(sel)?.textContent || '');

// ---------- the same everywhere ----------
const SOUND = {
  id: 'no-sound',
  q: "I can't hear anything",
  spot: (h) => isOff(h, '#sound-toggle'),
  spotted: 'The sound is switched off.',
  steps: [
    'Press <strong>Settings</strong> at the top of the page. The switch should say <strong>Sound on</strong>.',
    'Turn up the volume on your computer or tablet.',
    'On an iPad or phone, check that silent mode is off.',
    'Are headphones plugged in or connected? The sound might be going there.',
  ],
  show: '#sound-toggle',
  fix: {
    label: 'Turn the sound on',
    run(h) {
      if (isOff(h, '#sound-toggle')) h.press('#sound-toggle');
    },
    done: 'The sound is on. Still quiet? Turn up the volume on your computer or tablet.',
  },
};

const NO_MUSIC = {
  id: 'no-music',
  q: 'The music has stopped',
  spot: (h) => isOff(h, '#music-toggle') || Number(h.$('#music-vol')?.value) === 0,
  spotted: 'The music is off or turned right down.',
  steps: [
    'Press <strong>Settings</strong> at the top of the page. The switch should say <strong>Music on</strong>.',
    'Slide the <strong>Volume</strong> slider under it to the right.',
  ],
  show: '#music-toggle',
  fix: {
    label: 'Turn the music on',
    run(h) {
      if (isOff(h, '#music-toggle')) h.press('#music-toggle');
      if (Number(h.$('#music-vol').value) < 40) h.slide('#music-vol', 70);
    },
    done: 'The music is on.',
  },
};

const OTHER_MUSIC = {
  id: 'other-music',
  q: 'I want different music',
  steps: [
    'Press <strong>Settings</strong> at the top of the page, then pick <strong>Drum &amp; bass</strong> or <strong>Jersey club</strong>. Each one has ten tracks.',
    'To skip to the next track, press the button with the track name on it.',
  ],
  show: '#playlist-pick',
};

const TOO_LOUD = {
  id: 'too-loud',
  q: "It's too loud",
  steps: [
    'Press <strong>Settings</strong> at the top of the page. For quieter music, slide <strong>Volume</strong> to the left.',
    'For no music, press <strong>Music on</strong> so it says <strong>Music off</strong>.',
    'For no engine or wind noise, press <strong>Sound on</strong> so it says <strong>Sound off</strong>.',
  ],
  show: '#music-vol',
  fix: {
    label: 'Make it all quiet',
    run(h) {
      if (!isOff(h, '#music-toggle')) h.press('#music-toggle');
      if (!isOff(h, '#sound-toggle')) h.press('#sound-toggle');
    },
    done: 'Shhh. Music and sound are both off.',
  },
};

const MESSED_UP = {
  id: 'messed-up',
  q: 'I changed lots of things and now it looks wrong',
  steps: [
    "That's fine! You can't break anything here.",
    'Start the lab again and every slider goes back to where it was.',
  ],
  fix: { label: 'Start this lab again', run: (h) => h.restartLab(), done: 'All back to the start.' },
};

const HARD_WORDS = {
  id: 'hard-words',
  q: "I don't understand a word",
  steps: [
    'Car people use lots of odd words. Nobody knows them all at first!',
    'Tinker, the gear in the corner, can tell you what they mean.',
    'If his answer is too tricky, press <strong>Make it simpler</strong>.',
  ],
  fix: { label: 'Ask Tinker', run: (h) => h.askTinker() },
};

const GO_BACK = {
  id: 'go-back',
  q: 'I want to play a different lab',
  steps: ['Press <strong>All labs</strong> at the top of the page.', 'Then pick any lab you like.'],
  show: '#back-btn',
};

const STUCK = {
  id: 'stuck',
  q: "It's frozen, slow or something else is wrong",
  steps: [
    'Start this lab again. That fixes most things.',
    'Still wrong? Press <strong>Settings</strong> at the top, then <strong>Restart</strong>, to start the whole site again.',
    'If it is slow, close other tabs and games.',
    'Still stuck? Ask a grown-up to have a look with you.',
  ],
  show: '#restart-btn',
  fix: { label: 'Start this lab again', run: (h) => h.restartLab(), done: 'Fresh start! Is it better now?' },
};

const EVERY_LAB = [SOUND, NO_MUSIC, OTHER_MUSIC, TOO_LOUD, MESSED_UP, HARD_WORDS, GO_BACK, STUCK];

// ---------- the three labs with a gear shifter ----------
const KEYS = (gas, gasName) => ({
  id: 'keys',
  q: touch ? 'The pedals do nothing' : 'The keys do nothing',
  steps: touch
    ? [
      'Press and <strong>hold</strong> a pedal. If you let go, it comes back up.',
      `The green <strong>${gasName}</strong> pedal makes the engine go faster.`,
    ]
    : [
      'Close Tinker if he is open, then try the keys again.',
      'Look in <strong>Settings</strong>. <strong>Keyboard driving</strong> must be on.',
      `<strong>W</strong> is ${gasName}, <strong>S</strong> is Brake and <strong>SPACE</strong> is Clutch (the automatic has no clutch).`,
      'Hold the key down. If you let go, the pedal comes back up.',
      'You can also press the coloured pedals with the mouse.',
    ],
  show: gas,
});

const GEAR_STUCK = (gate) => ({
  id: 'gear-stuck',
  q: "The gear won't go in, or it goes CRUNCH",
  steps: [
    touch ? `Tap ${CLUTCH} once. It stays down for you.` : `Hold down ${CLUTCH}. That is the clutch.`,
    'Now press the gear number you want.',
    ...(touch ? [] : ['Let go of <strong>SPACE</strong>.']),
    'Does it say <strong>Too fast</strong>? Brake first, or pick a bigger number.',
    '<strong>R</strong> is reverse. It only goes in when the car has stopped.',
  ],
  show: gate,
  links: ['automatic'],
});

const STALLED = ({ ign, gate, gas }) => ({
  id: 'stalled',
  q: 'The engine stopped',
  spot: (h) => reads(h, ign, /STALLED|OFF/),
  spotted: 'The engine is not running.',
  steps: [
    'An engine stops if it has to pull before it is spinning fast enough. That is called a stall. Real drivers do it too!',
    'Press <strong>N</strong> on the gear shifter. N means no gear.',
    'Press the big button that says <strong>Click to Restart</strong> or <strong>Click to Start</strong>.',
    'Next time, hold the <strong>Throttle</strong> before you let the clutch go.',
  ],
  show: ign,
  fix: {
    label: 'Start the engine for me',
    async run(h) {
      h.press(`${gate} [data-gear="N"]`); // in gear it would only stall again
      await h.wait(450);
      if (reads(h, ign, /STALLED|OFF/)) h.press(ign);
    },
    done: 'The engine is running, and it is in N.',
  },
  links: ['not-moving', 'automatic'],
});

const NOT_MOVING = (gas, gasName, what) => ({
  id: 'not-moving',
  q: `The engine revs but ${what}`,
  steps: touch
    ? [
      `Hold the green <strong>${gasName}</strong> pedal with one finger.`,
      `Tap ${CLUTCH} once with another finger.`,
      'Tap <strong>1</strong> on the gear shifter. Off you go!',
      'In <strong>N</strong> the engine spins on its own and nothing else moves.',
      'Using the <strong>Automatic</strong>? Just press <strong>D</strong> and hold the green pedal.',
    ]
    : [
      `Hold down ${CLUTCH}.`,
      'Press <strong>1</strong> for first gear.',
      `Hold down <strong>W</strong> to rev the engine.`,
      'Now let go of <strong>SPACE</strong> and keep holding <strong>W</strong>. Off you go!',
      'In <strong>N</strong> the engine spins on its own and nothing else moves.',
      'Using the <strong>Automatic</strong>? Just press <strong>D</strong> and hold the green pedal.',
    ],
  show: gas,
});

const AUTOMATIC = {
  id: 'automatic',
  q: 'Changing gear is too hard',
  steps: [
    'Press <strong>Automatic</strong> above the gear shifter. It has no clutch and it changes gear by itself.',
    'Press <strong>D</strong> for Drive, then hold the green pedal.',
    '<strong>P</strong> is Park, <strong>R</strong> is Reverse and <strong>N</strong> is no gear. Stop the car before you pick P or R.',
    'Does it change too early? Press <strong>Sport</strong>. Too late? Press <strong>Calm</strong>.',
    'Want to change gears yourself again? Press <strong>Manual</strong>.',
  ],
  show: '.gb-modes',
  fix: { label: 'Give me the automatic', run: (h) => h.press('[data-box="auto"]'), done: 'You have an automatic now. Press D and hold the green pedal.' },
};

const SLOW_MO = {
  id: 'slow-mo',
  q: 'The engine is moving really slowly',
  spot: (h) => reads(h, '[data-v="slow"]', /Normal speed/),
  spotted: 'Slow motion is on.',
  steps: ['Slow motion might be on. Press <strong>Normal speed</strong> under the picture.'],
  show: '[data-v="slow"]',
  fix: {
    label: 'Go back to normal speed',
    run(h) {
      if (reads(h, '[data-v="slow"]', /Normal speed/)) h.press('[data-v="slow"]');
    },
    done: 'Back to normal speed.',
  },
};

const ENGINE = { ign: '#btn-ignition', gate: '#eng-gearbox', gas: '#btn-gas' };
const ICONIC = { ign: '#ico-ign', gate: '.gb-gate', gas: '#ico-gas' };
const STRIP = '.telemetry-strip';

export const HELP = {
  hub: [
    {
      id: 'what-do-i-do',
      q: 'What do I do here?',
      steps: [
        'Scroll down and pick a lab. Press <strong>Play</strong> on its picture.',
        'Not sure which one? Try the <strong>Suspension Physics Lab</strong> first. It is the bouncy one.',
        'Press the toys on the bench too. They make noises!',
      ],
      show: '#games-grid .game-card',
    },
    SOUND, NO_MUSIC, OTHER_MUSIC, TOO_LOUD, HARD_WORDS,
    {
      ...STUCK,
      steps: STUCK.steps.slice(1).map((s) => s.replace('Still wrong? Press', 'Press')),
      fix: { label: 'Restart the whole site', run: (h) => h.restartSite() },
    },
  ],

  'suspension-lab': [
    {
      id: 'what-do-i-do',
      q: 'What do I do here?',
      steps: [
        'Pick a road, like <strong>Bump</strong> or <strong>Pothole</strong>, and watch the wheel hit it.',
        'Slide <strong>Spring Stiffness</strong> and see how the bounce changes.',
        'Press <strong>Drop Test</strong> to drop the car!',
        'Your challenge: get the car body to stay as still as you can.',
      ],
      show: '[data-road="bump"]',
    },
    {
      id: 'road-stopped',
      q: 'The road has stopped moving',
      spot: (h) => Number(h.$('#sl-speed')?.value) === 0 || !!h.$('[data-road="manual"].is-active'),
      spotted: 'The road is not moving.',
      steps: [
        'Slide <strong>Rig Speed</strong> to the right.',
        'If <strong>Manual</strong> is picked, there is no road. You move the wheel yourself with the <strong>Manual Hydraulic Jack</strong> slider or the arrow keys.',
      ],
      show: '#road-btns',
      fix: {
        label: 'Get the road moving',
        run(h) {
          if (h.$('[data-road="manual"].is-active')) h.press('[data-road="bump"]');
          if (Number(h.$('#sl-speed').value) < 20) h.slide('#sl-speed', 45);
        },
        done: 'The road is moving again.',
      },
    },
    {
      id: 'bouncing',
      q: "It won't stop bouncing",
      steps: [
        'Slide <strong>Damper Damping</strong> to the right. The damper is the part that calms the bounce.',
        'Press <strong>Reset</strong> to settle the car.',
      ],
      show: '#sl-damper',
      fix: { label: 'Calm it down', run(h) { h.slide('#sl-damper', 70); h.press('#btn-reset'); }, done: 'The damper is stronger now.' },
    },
    {
      id: 'bottom-out',
      q: 'It says BOTTOM OUT!',
      steps: [
        'The bump was so big that the suspension ran out of room and went clonk.',
        'Slide <strong>Spring Stiffness</strong> to the right, or go slower with <strong>Rig Speed</strong>.',
        'On <strong>Air Suspension</strong>, slide <strong>Ride Height</strong> up to give the wheel more room.',
      ],
      show: '#road-btns',
    },
    {
      id: 'air-slow',
      q: 'The air suspension moves really slowly',
      steps: [
        'That is how real ones work. The pump needs a few seconds to push enough air into the bags.',
        'Letting air out is a bit quicker. Watch the pipe light up while the air moves.',
      ],
      show: '#sl-ride',
    },
    {
      id: 'no-spring',
      q: 'Where is the Spring Stiffness slider?',
      steps: ['<strong>Air Suspension</strong> has no steel spring. Use <strong>Air Bag Size</strong> instead: a bigger bag is softer.', 'Pick any other type and Spring Stiffness comes back.'],
      show: '#susp-type',
    },
    {
      id: 'in-the-air',
      q: 'It says TYRE IN THE AIR',
      steps: [
        'The bump threw the wheel up so fast that the tyre let go of the road. A tyre in the air has no grip!',
        'Slow down with <strong>Rig Speed</strong> and it will stay on the ground.',
      ],
      show: '#sl-speed',
    },
    {
      id: 'slow-mo',
      q: 'Everything is moving really slowly',
      spot: (h) => reads(h, '[data-v="slow"]', /Normal speed/),
      spotted: 'Slow motion is on.',
      steps: ['Slow motion might be on. Press <strong>Normal speed</strong> under the picture.'],
      show: '[data-v="slow"]',
      fix: {
        label: 'Go back to normal speed',
        run(h) {
          if (reads(h, '[data-v="slow"]', /Normal speed/)) h.press('[data-v="slow"]');
        },
        done: 'Back to normal speed.',
      },
    },
    {
      id: 'arm-locked',
      q: 'Where is the Upper Arm Ratio slider?',
      steps: ['Only two types have one top arm you can change. Pick <strong>Double Wishbone</strong> or <strong>F1 Pushrod</strong> from the list and the slider comes back.'],
      show: '#susp-type',
      fix: { label: 'Pick the Double Wishbone', run: (h) => h.pick('#susp-type', 'wishbone'), done: 'There it is, under Damper Damping.' },
    },
    {
      id: 'numbers',
      q: 'What do the numbers mean?',
      steps: [
        '<strong>Camber Angle</strong> is how much the wheel leans.',
        '<strong>Wheel Travel</strong> is how far the wheel has moved up (+) or down (-) compared with the car.',
        '<strong>Chassis Load</strong> is how hard the bump shoves the car. 1 G is just sitting still.',
        '<strong>Status</strong> says NOMINAL when all is well. HIGH LOAD means the wheel is squashing the rubber stop.',
        'The scale on the right shows how much room the wheel has left. Red means it is on the rubber stop.',
        'Open <strong>More numbers</strong> to see the bouncing drawn as a graph.',
      ],
      show: STRIP,
    },
    ...EVERY_LAB,
  ],

  'engine-sim': [
    {
      id: 'what-do-i-do',
      q: 'What do I do here?',
      steps: [
        touch ? 'Hold the green <strong>Throttle</strong> pedal and listen to the engine rev.' : 'Hold down <strong>W</strong> and listen to the engine rev.',
        'Press <strong>Slow motion</strong> under the picture to see every part move.',
        'Pick another engine from the list called <strong>Engine Architecture</strong>.',
        'Ready for more? Put it in first gear and drive.',
      ],
      show: ENGINE.gas,
      links: ['not-moving'],
    },
    STALLED(ENGINE), GEAR_STUCK(ENGINE.gate), AUTOMATIC, NOT_MOVING(ENGINE.gas, 'Throttle', 'the speed stays at 0'),
    KEYS(ENGINE.gas, 'Throttle'), SLOW_MO,
    {
      id: 'numbers',
      q: 'What do the numbers mean?',
      steps: [
        '<strong>RPM</strong> is how many times the engine spins in one minute. <strong>Redline</strong> is the fastest it is allowed to go.',
        '<strong>Wheel Speed</strong> is how fast you are going.',
        '<strong>Power</strong> and <strong>Torque</strong> tell you how strong the engine is right now.',
        '<strong>Gear &amp; Clutch</strong> shows your gear. CLUTCH IN means the clutch is pressed. With the automatic, D3 means it picked 3rd for you.',
      ],
      show: STRIP,
    },
    ...EVERY_LAB,
  ],

  'iconic-engines': [
    {
      id: 'what-do-i-do',
      q: 'What do I do here?',
      steps: [
        'Pick a famous engine from the <strong>Choose Engine</strong> list.',
        touch ? 'Hold the green <strong>Throttle</strong> pedal to hear it roar.' : 'Hold down <strong>W</strong> to hear it roar.',
        'Try a few. Which one sounds best to you?',
        'Press <strong>Slow motion</strong> to see how the parts move.',
      ],
      show: '#ico-select',
    },
    STALLED(ICONIC), GEAR_STUCK(ICONIC.gate), AUTOMATIC, NOT_MOVING(ICONIC.gas, 'Throttle', 'the speed stays at 0'),
    KEYS(ICONIC.gas, 'Throttle'), SLOW_MO,
    {
      id: 'numbers',
      q: 'What do the numbers mean?',
      steps: [
        '<strong>RPM</strong> is how many times the engine spins in one minute. <strong>Redline</strong> is the fastest it is allowed to go.',
        '<strong>Speed</strong> is how fast you are going.',
        '<strong>Output</strong> tells you how strong the engine is right now.',
        '<strong>Gear &amp; Clutch</strong> shows your gear. CLUTCH IN means the clutch is pressed. With the automatic, D3 means it picked 3rd for you.',
      ],
      show: STRIP,
    },
    ...EVERY_LAB,
  ],

  'battery-trip': [
    {
      id: 'what-do-i-do',
      q: 'What do I do here?',
      steps: [
        'Press <strong>Go!</strong> The electric car sets off for the charger at the end of the map.',
        'If the battery runs out on the way, slide <strong>Speed</strong> down and try again.',
        'You can change <strong>Speed</strong> while it drives. Changing anything else starts a new trip.',
        'Your challenge: find the quickest trip that still reaches the charger.',
      ],
      show: '#bt-go',
    },
    {
      id: 'always-empty',
      q: 'The battery always runs out',
      steps: [
        'Slide <strong>Speed</strong> down if you are going fast. That helps a lot.',
        'Slide <strong>Battery at the Start</strong> up, or <strong>Charger Distance</strong> down.',
        'Cold weather, wind against you and a mountain all make it harder.',
      ],
      show: '#sl-btspeed',
      fix: {
        label: 'Set up an easy one',
        run(h) {
          for (const [key, value] of [['speed', 80], ['distance', 200], ['charge', 80], ['temp', 20], ['wind', 0], ['mountain', 0]]) h.slide(`#sl-bt${key}`, value);
          h.press('#bt-regen [data-regen="on"]');
        },
        done: 'A warm day and a charger that is not too far. Press Go!',
      },
    },
    {
      id: 'too-long',
      q: 'The trip is too long, or too quick',
      steps: ['Too quick? Press <strong>Pause</strong>, change <strong>Speed</strong> if you like, then press <strong>Carry on</strong>.', 'Press <strong>Skip to the end</strong> to see what happens.', 'The trip is already shown much faster than real life. The words beside the button tell you how much.'],
      show: '#bt-go',
    },
    {
      id: 'numbers',
      q: 'What do the numbers mean?',
      steps: [
        '<strong>Battery Left</strong> is how full the battery is.',
        '<strong>Can Still Go</strong> is how far it would get at this speed on a flat road. It does not know about the mountain.',
        '<strong>Energy for each km</strong> is in watt-hours (Wh). A smaller number is better. It is for a flat road, so it does not know about the mountain. The full battery holds 60,000 Wh, which is 60 kWh.',
        '<strong>Trip Time</strong> is how long the drive would take in real life.',
        '<strong>POWER</strong> on the picture is how fast energy leaves the battery, in kilowatts (kW). Below 0, the battery is filling up. <strong>More numbers</strong> shows it in words too.',
      ],
      show: STRIP,
    },
    ...EVERY_LAB,
  ],

  'brake-lab': [
    {
      id: 'what-do-i-do',
      q: 'What do I do here?',
      steps: [
        'Press <strong>Go!</strong> The car drives to the yellow line and brakes by itself.',
        'Change the <strong>Speed</strong>, the <strong>Road</strong> or the <strong>Brake Push</strong>, then press it again.',
        'Your challenge: guess where it will stop, and put the cone there.',
        'Want to brake yourself? Press <strong>You press</strong> under <strong>Who brakes?</strong>',
      ],
      show: '#br-go',
    },
    {
      id: 'surprise',
      q: 'How does the surprise cone work?',
      steps: [
        'Under <strong>Who brakes?</strong> press <strong>You press</strong>. Then press <strong>Go!</strong>',
        'Wait for the cone to pop up. Then press <strong>BRAKE!</strong> On a keyboard, the <strong>SPACE</strong> bar works too.',
        '<strong>Too soon</strong> means you pressed before the cone was there. Just try again.',
        'Too quick for you? <strong>Tinker presses</strong> brakes for you. You choose the <strong>Thinking Time</strong>.',
        '<strong>Robot helper</strong> lets the car brake by itself. It cannot always stop in time, and real ones can miss things.',
      ],
      show: '#br-who',
    },
    {
      id: 'always-hits',
      q: 'It always hits the cone',
      steps: [
        'Slide <strong>Speed</strong> down. That helps the most.',
        'Slide <strong>Cone Distance</strong> up to give the car more room.',
        'Wet road? Switch <strong>ABS</strong> on. On snow and ice it may not stop sooner, but it keeps the wheels rolling so a driver could steer.',
      ],
      show: '#sl-brspeed',
      fix: {
        label: 'Set up an easy one',
        run(h) {
          h.press('#br-who [data-who="line"]');
          h.pick('#br-road', 'dry');
          h.slide('#sl-brspeed', 50);
          h.slide('#sl-brpush', 100);
          h.slide('#sl-brcone', 35);
          h.slide('#sl-brbal', 84);
          h.press('#br-abs [data-abs="on"]');
        },
        done: 'A dry road and a slower car. Press Go!',
      },
    },
    {
      id: 'takes-ages',
      q: 'It takes ages to stop',
      steps: [
        'On ice, or with a gentle push, a car really does take that long.',
        'Press <strong>Skip to the end</strong> to see where it stopped.',
        'Very long stops are shown faster than real life. The picture tells you when.',
      ],
      show: '#br-go',
    },
    {
      id: 'numbers',
      q: 'What do the numbers mean?',
      steps: [
        '<strong>Braking Distance</strong> is how far the car went after the yellow line.',
        'With a surprise cone that box says <strong>Before braking + braking</strong>. It shows how far the car went before the brakes, then how far while braking.',
        '<strong>Time to Stop</strong> is how long that took. With a surprise cone, it counts from when the cone pops up.',
        '<strong>Hardest Slowing</strong> is how hard the brakes slowed the car. 1 g is as strong as gravity.',
        'The <strong>Highway Code</strong> is the UK\'s book of road rules. Its number is how far you go while you think, plus how far you go while you brake.',
        'It is for a dry road. It is longer than our car needs, because real drivers, tyres and roads are not perfect.',
      ],
      show: STRIP,
    },
    {
      id: 'share',
      q: 'How do I save or share a stop?',
      steps: [
        'Open <strong>More numbers</strong> under the picture.',
        '<strong>Copy a link to this setup</strong> copies an address you can paste to a friend. It opens the lab with the same settings.',
        '<strong>Download the data</strong> saves the whole stop as a file for a spreadsheet. Press <strong>Go!</strong> first.',
        'Both hold only numbers from this lab, nothing about you.',
      ],
      show: '#br-more',
    },
    ...EVERY_LAB,
  ],

  'wind-tunnel': [
    {
      id: 'what-do-i-do',
      q: 'What do I do here?',
      steps: [
        'Slide <strong>Wind Tunnel Speed</strong> to the right and watch the air rush over the car.',
        'Move the <strong>Front Splitter</strong> and <strong>Rear Wing</strong> sliders. They use the air to press the car down.',
        'Your challenge: get <strong>Aero Balance</strong> to between 45% and 50% front on a race car.',
      ],
      show: '#sl-wind',
    },
    {
      id: 'no-wind',
      q: 'There is no wind',
      spot: (h) => Number(h.$('#sl-wind')?.value) < 10,
      spotted: 'The wind is switched off.',
      steps: ['Slide <strong>Wind Tunnel Speed</strong> to the right.', 'Give the big fan a moment to speed up.'],
      show: '#sl-wind',
      fix: { label: 'Turn the wind on', run: (h) => h.slide('#sl-wind', 180), done: 'Here comes the wind!' },
    },
    {
      id: 'balance',
      q: "I can't get the balance right",
      steps: [
        'Change one slider at a time, and only a little.',
        'Is the front number too big? Slide <strong>Rear Wing Angle</strong> up a bit.',
        'Is the front number too small? Slide <strong>Front Splitter</strong> up a bit.',
      ],
      show: '#sl-fwing',
    },
    {
      id: 'too-steep',
      q: 'It says WING TOO STEEP',
      steps: [
        'The wing is tipped up so far that the air can not follow it any more.',
        'Slide <strong>Rear Wing Angle</strong> to the left until the message goes away.',
      ],
      show: '#sl-rwing',
      fix: { label: 'Flatten the wing', run: (h) => h.slide('#sl-rwing', 12), done: 'The air is holding on to the wing again.' },
    },
    {
      id: 'too-low',
      q: 'It says CAR TOO LOW',
      steps: [
        'The air has pushed the car so close to the floor that no more air fits underneath.',
        'Slide <strong>Spring Stiffness</strong> to the right to hold the car up.',
        'Still there? Turn the wind down a bit.',
      ],
      show: '#sl-aspring',
      fix: { label: 'Hold the car up', run: (h) => h.slide('#sl-aspring', 9999), done: 'The springs are as strong as they go, so the car sits higher.' },
    },
    {
      id: 'numbers',
      q: 'What do the numbers mean?',
      steps: [
        '<strong>Front Load</strong> and <strong>Rear Load</strong> show how hard the air presses on each end of the car.',
        'A number with a minus means the air is lifting that end up.',
        '<strong>Aero Balance</strong> shows how much of the push is at the front.',
        '<strong>Drag</strong> is how hard the air holds the car back.',
      ],
      show: STRIP,
    },
    ...EVERY_LAB,
  ],

  'dyno-tuner': [
    {
      id: 'what-do-i-do',
      q: 'What do I do here?',
      steps: [
        'Press <strong>Run Dyno Pull</strong> and watch the line climb. It shows how strong the car is.',
        'Press <strong>Save Baseline</strong> to keep that line.',
        'Change one slider, then run it again.',
        'Your challenge: beat your first line and keep <strong>Tune Health</strong> on SAFE.',
      ],
      show: '#dy-pull',
    },
    {
      id: 'health',
      q: 'Tune Health has a warning',
      spot: (h) => !!h.$('#dy-health.is-warning'),
      spotted: 'Your tune has a warning.',
      steps: [
        '<strong>KNOCK RISK</strong>: slide <strong>Turbo Boost</strong> or <strong>Ignition Timing</strong> to the left.',
        '<strong>LEAN &amp; HOT</strong>: slide <strong>Air-Fuel Ratio</strong> to the left, to add more fuel.',
        '<strong>RICH (FLAMES)</strong>: slide <strong>Air-Fuel Ratio</strong> to the right, for less fuel.',
        '<strong>VALVE BOUNCE</strong>: slide <strong>Redline RPM</strong> to the left.',
        "It's only a pretend engine, so you can't hurt it.",
      ],
      show: '#dy-health',
      fix: { label: 'Put a safe tune on', run: (h) => h.pick('#dy-preset', 'stock'), done: 'The car is on its safe street tune.' },
    },
    {
      id: 'orange-dots',
      q: 'What are the orange dots on the graph?',
      steps: [
        'Orange dots mean knock. The fuel went bang at the wrong moment.',
        'Slide <strong>Turbo Boost</strong> or <strong>Ignition Timing</strong> to the left, then run it again.',
      ],
      show: '#sl-dboost',
    },
    {
      id: 'baseline',
      q: 'Save Baseline does nothing',
      steps: [
        'It needs a line to save. Press <strong>Run Dyno Pull</strong> first.',
        'When the run has finished, press <strong>Save Baseline</strong>.',
        'Change a slider and run it again. Now you can compare both lines.',
      ],
      show: '#dy-pull',
    },
    {
      id: 'short-run',
      q: 'My run stopped early',
      steps: [
        'Does it say the rollers hit their top speed? The gear is too high.',
        'Pick <strong>4</strong> on the gear shifter, then press <strong>Run Dyno Pull</strong> again.',
        "You can't change gear or brake during a run. Wait for it to finish.",
      ],
      show: '#dy-pull',
    },
    GEAR_STUCK('.gb-gate'), AUTOMATIC, NOT_MOVING('#dy-gas', 'Rev', "the wheels don't turn"), KEYS('#dy-gas', 'Rev'),
    {
      id: 'numbers',
      q: 'What do the numbers mean?',
      steps: [
        '<strong>Peak HP</strong> is the most power your car made. Bigger means more power.',
        '<strong>Peak Torque</strong> is the strongest twist it made.',
        '<strong>Live Boost</strong> is how hard the turbo is blowing right now.',
        '<strong>Tune Health</strong> tells you if the engine is happy.',
      ],
      show: STRIP,
    },
    ...EVERY_LAB,
  ],

  'drivetrain-joints': [
    {
      id: 'what-do-i-do',
      q: 'What do I do here?',
      steps: [
        `${touch ? 'Drag sideways across' : 'Click and drag'} the picture to look round the joint. The arrows below it do the same.`,
        'Slide <strong>Shaft Bend Angle</strong> and watch it spin and bend at once.',
        'Pick another joint from the list and see what is different.',
        'Your challenge: find a joint that keeps <strong>Speed Ripple</strong> at 0% when it is bent.',
        'Then pick <strong>Differential</strong> from the same list, and put one wheel on ice.',
      ],
      show: '#jnt-type',
    },
    {
      id: 'diff-stuck',
      q: 'The car is stuck and one wheel spins',
      spot: (h) => h.$('#jnt-type')?.value === 'diff' && reads(h, '#df-note', /^Stuck/),
      spotted: 'The car cannot climb the hill.',
      steps: [
        'That is meant to happen! A wheel on ice has very little grip.',
        'Press <strong>Locked</strong> to make both wheels turn together.',
        'Ice under both wheels? Then no gears can help. Pick a better road, or slide <strong>Hill</strong> down.',
      ],
      show: '#df-gears',
      fix: {
        label: 'Get it moving',
        run(h) {
          h.pick('#jnt-type', 'diff');
          h.press('#df-gears [data-gears="locked"]');
          h.pick('#df-road-r', 'dry');
          h.slide('#sl-dfhill', 8);
        },
        done: 'The right wheel has grip now, and the gears are locked. Up it goes!',
      },
    },
    {
      id: 'diff-numbers',
      q: 'What do the differential numbers mean?',
      steps: [
        '<strong>Left Wheel</strong> and <strong>Right Wheel</strong> are how fast each wheel turns. RPM means turns in one minute.',
        '<strong>Ring Gear</strong> is the big gear that the engine turns. Its speed is always halfway between the speeds of the two wheels.',
        '<strong>Pull it can give / needs</strong> compares two forces, in kilonewtons (kN). If the first is smaller, the car is stuck.',
        'The little map shows how far each back wheel goes for every metre the car drives.',
      ],
      show: '#df-stats',
    },
    {
      id: 'lost-view',
      q: "I've lost the picture",
      steps: ['Press <strong>Reset view</strong> under the picture. The joint comes straight back.', 'For the differential, the button is called <strong>Put it back</strong>.'],
      show: '#jnt-reset-cam',
      fix: { label: 'Bring it back', run: (h) => h.press(h.$('#jnt-type').value === 'diff' ? '#df-stage .turn-btns button:last-child' : '#jnt-reset-cam'), done: 'There it is!' },
    },
    {
      id: 'not-spinning',
      q: "It isn't spinning",
      spot: (h) => h.$('#jnt-type')?.value !== 'diff' && Number(h.$('#sl-jrpm')?.value) === 0,
      spotted: 'The shaft is not spinning.',
      steps: ['Slide <strong>Input Shaft RPM</strong> to the right.', 'For the differential, slide <strong>Speed</strong> to the right.'],
      show: '#sl-jrpm',
      fix: { label: 'Make it spin', run: (h) => (h.$('#jnt-type').value === 'diff' ? h.slide('#sl-dfspeed', 3) : h.slide('#sl-jrpm', 90)), done: 'Round and round it goes.' },
    },
    {
      id: 'wont-bend',
      q: "It won't bend any further",
      steps: [
        'Each joint can only bend so far, just like your elbow.',
        'The <strong>Guibo</strong> bends the least. The <strong>Rzeppa</strong> bends the most.',
      ],
      show: '#jnt-type',
    },
    {
      id: 'plunge',
      q: 'The Plunge slider does nothing',
      steps: [
        'Only two of the joints can slide in and out.',
        'Pick <strong>Tripod</strong> or <strong>Splined Slip Yoke</strong> from the list, then try the slider again.',
      ],
      show: '#jnt-type',
      fix: { label: 'Pick the Tripod', run: (h) => h.pick('#jnt-type', 'tripod'), done: 'Now try the Plunge slider.' },
    },
    {
      id: 'drag-moves',
      q: 'Dragging moves it but does not turn it',
      spot: (h) => h.$('#jnt-type')?.value !== 'diff' && reads(h, '#jnt-mode', /Pan/),
      spotted: 'Dragging is set to move, not turn.',
      steps: ['Press the button that says <strong>Drag: Pan View</strong> so it says <strong>Drag: 3D Orbit</strong>.'],
      show: '#jnt-mode',
      fix: {
        label: 'Let me turn it',
        run(h) {
          if (reads(h, '#jnt-mode', /Pan/)) h.press('#jnt-mode');
        },
        done: 'Now drag the picture to turn it.',
      },
    },
    {
      id: 'numbers',
      q: 'What do the numbers mean?',
      steps: [
        '<strong>Input Speed</strong> is how fast the first shaft spins.',
        '<strong>Output Speed</strong> is how fast the other end spins.',
        '<strong>Speed Ripple</strong> is how much the spin speeds up and slows down on each turn. 0% is perfectly smooth.',
        '<strong>Bend Angle</strong> is how far the joint is bent.',
      ],
      show: STRIP,
    },
    ...EVERY_LAB,
  ],
};

// "What do I do here?" in every lab can start that lab's step-by-step guide
for (const [game, topics] of Object.entries(HELP)) {
  if (game !== 'hub') topics[0].fix = { label: 'Show me step by step', run: (h) => h.startGuide() };
}
