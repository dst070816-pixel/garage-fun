// Tinker's built-in answers. No network, no AI, nothing stored: he can only say what is written here.
//
// Each entry: q(id, question, keywords, { say, simple, more, tryIt })
//   say    = normal answer      simple = "Make it simpler"      more = "Tell me more"
//   tryIt  = optional thing to do in the game (must match a real control)
// keywords: comma separated; phrases count for more than single words.
//   A word a child could use about themselves (stuck, cold, battery, climb, lock...) must be a phrase about the car, such as "stuck on ice".
//   On its own it gives "im stuck in my room" a cheerful answer about cars. Add such sentences to tests/tinker.test.js.
//
// The chat window (tinker.js) only uses the brain interface at the bottom of this file:
//   suggest(ctx) -> [{ id, question }]    ask({ text | id, level, ctx }) -> Promise<reply>
// so another answer source can replace createBuiltInBrain() without touching the window.

import { JUST_IN_CASE, safetyReply, soundsPersonal } from './tinker-safety.js?v=2';

const q = (id, question, keys, a) => ({ id, question, keys: keys.split(',').map((k) => k.trim()), ...a });

const AUTOMATIC = q('automatic', 'How does an automatic gearbox work?', 'automatic,auto,automatic gearbox,automatic transmission,transmission,torque converter,converter,prnd,park,drive mode,lock up,oil drive', {
  say: "It changes gear for you! A computer feels how fast you're going and how hard you press the pedal, then picks the best gear. Oil joins the engine to the gears, so there's no clutch pedal.",
  simple: "You pick D and press go. It does all the gear changes itself!",
  more: "Put two fans face to face and switch one on. The wind makes the other one spin too! A torque converter does that with oil. The engine spins one side, and the oil pushes the other side round. When you set off it even makes the twist up to twice as strong. Once you're rolling, a small clutch locks both sides together so nothing slips. Calm, Normal and Sport tell the computer how long to stay in each gear.",
  tryIt: 'Press Automatic above the gears, pick D and hold the green pedal. Watch the numbers light up.',
});

export const TINKER = {
  hub: {
    hello: "Hi! I'm Tinker. I'm a gear, and I love how cars work. What do you want to find out?",
    questions: [
      q('start', 'Which game should I try first?', 'which game,first,start,where do i,best game,what should i play', {
        say: "Go for the Suspension Lab! You make a wheel smash over bumps and watch the springs squish. It's super easy to start.",
        simple: "Try the Suspension Lab. It's the bouncy one!",
        more: "Here's a good order. First the Suspension Lab, for bouncing. Then the Engine Sim, to see what makes a car go. Then the Drivetrain Lab, to see how the spin gets to the wheels. After that, try the Wind Tunnel, and finish by tuning on the Dyno.",
      }),
      q('car-go', 'How does a car actually go?', 'car go,car actually go,car move,how do cars work,how does a car work,make a car,cars work', {
        say: "The engine burns tiny bits of petrol, and that makes a shaft spin. The gearbox picks how fast or how strong the spin is. Then more shafts carry the spin to the wheels, and the tyres push on the road.",
        simple: "The engine spins. The spin goes to the wheels. The wheels push the road, and off you go!",
        more: "It's like a relay race. The engine makes the spin. The clutch joins it to the gearbox, or lets go. The gearbox swaps speed for strength. The driveshaft carries the spin along, and the axles take it to the wheels. The tyres grip the road and push it backwards, so the car goes forwards. Every game here is one piece of that race!",
      }),
      q('gear', 'What does a gear do?', 'gear do,what is a gear,gears,cog,cogs,teeth', {
        say: "That's me! Gears have teeth that lock together, so when one turns, the other has to turn too. A small gear turning a big gear makes it slower but stronger.",
        simple: "Gears hold hands with their teeth. When one spins, its friend spins too!",
        more: "Say a gear with 10 teeth turns a gear with 20 teeth. The big one only goes round once for every two turns of the little one, so it's half as fast. But it twists about twice as hard! You can't get extra speed and extra strength at once. You have to swap one for the other. That's what a gearbox is for.",
      }),
      q('tyre', 'Why are tyres made of rubber?', 'tyre,tyres,tire,tires,wheel,wheels,rubber', {
        say: "Rubber is grippy and squishy, so it holds on to the road. The air inside makes the tyre bouncy, and that helps with little bumps too.",
        simple: "Rubber is grippy, like the bottom of your trainers!",
        more: "The bit of tyre touching the road is only about as big as your hand. Four little patches do all the steering, stopping and pushing! The grooves in road tyres squeeze rain out of the way. Racing cars use smooth tyres called slicks on dry days, because more rubber touches the ground.",
      }),
      q('brake', 'How do brakes stop a car?', 'brake,brakes,braking,stop a car,stop the car', {
        say: "There's a metal disc that spins with each wheel. When you press the brake pedal, two pads squeeze the disc and slow it down, like the brakes on a bike.",
        simple: "Two pads squeeze a spinning disc until it stops.",
        more: "Your foot pushes on a liquid called brake fluid, and the liquid carries the push along pipes to every wheel. Rubbing the disc turns the car's speed into heat. Rub your hands together fast and you'll feel the same thing! Racing brakes can get so hot that they glow orange.",
      }),
      q('parts', 'What are all these games about?', 'games about,all the games,what are these,what is this website,this site', {
        say: "Each game is one part of a real car. There's bouncing (suspension), power (engines), spinning shafts (drivetrain), air (the wind tunnel), tuning (the dyno), stopping (the brakes) and electric driving (the battery trip).",
        simple: "Every game shows you a different bit inside a car.",
        more: "The Suspension Lab keeps tyres on bumpy roads. The Engine Sim lets you work the pedals and gears. Iconic Engines has ten famous engines to rev. The Wind Tunnel shows how air pushes on cars. The Dyno measures how strong an engine is. The Drivetrain Lab shows joints that can bend while they spin, and the gears that share the engine between two wheels. The Brake Lab shows how far a car needs to stop. The Battery Trip Lab shows how far an electric car can go.",
      }),
      q('engineer', 'What does an engineer do?', 'engineer,engineers,job,mechanic', {
        say: "Engineers work out how to make things, and then how to make them better. They have an idea, test it, see what goes wrong, and try again. That's just what you do in these games!",
        simple: "Engineers build stuff, test it, and fix it so it's even better.",
        more: "A good trick engineers use is to change only one thing at a time. If you change three things and the car gets faster, you won't know which one did it! So move one slider, watch what happens, then move the next one. A mechanic is a bit different: they look after and repair machines that are already built.",
      }),
    ],
  },

  'suspension-lab': {
    hello: "Bumpy road time! Ask me about springs, dampers, or the suspension you've picked.",
    select: '#susp-type',
    picks: {
      wishbone: q('p-wishbone', 'What is a double wishbone?', 'double wishbone,wishbone,a arm,upper arm', {
        say: "It's two arms shaped a bit like a wishbone, one above the other, holding the wheel. They guide the wheel up and down and help keep the tyre flat on the road in corners.",
        simple: "Two arms hold the wheel, one on top and one below. They stop it going wobbly.",
        more: "The top arm is usually shorter than the bottom one. So when the wheel moves up, the top of the tyre gets pulled in a little. That's handy, because in a corner the car leans outwards. The lean and the pull nearly cancel out, so more of the tyre stays on the road. Lots of sports cars use this.",
        tryIt: 'Move the Upper Arm Ratio slider and watch the Camber Angle number.',
      }),
      air: q('p-air', 'What is air suspension?', 'air suspension,air bag,airbag,air bags,air spring,air ride,lowrider,compressor', {
        say: "Instead of steel springs, the car sits on strong rubber bags full of air. A pump can add air to lift the car up, or a valve can let some out to drop it down!",
        simple: "The car sits on little balloons. More air, and it goes up. Less air, and it goes down.",
        more: "Air pushes back when you squash it, just like a bike pump with your thumb over the end. A small bag gets hard quickly, so it feels stiff. A bigger bag has more air to share the squash, so it feels soft. Big lorries, buses and posh cars use it, because it can keep the car level even when it's full of people. These are not the airbags that pop out in a crash!",
        tryIt: 'Slide Ride Height all the way left. Listen to the hiss and watch the car sink. Then slide it right to hear the pump.',
      }),
      macpherson: q('p-macpherson', 'What is a MacPherson strut?', 'macpherson,strut,mcpherson', {
        say: "It's one arm at the bottom, and one tall leg with the spring and damper on it. That leg holds the wheel up too, so it does two jobs at once!",
        simple: "One arm and one springy leg. Easy to make, and it doesn't take up much room.",
        more: "Because there's no top arm, there's more space for the engine. It's cheaper and lighter as well, so loads of normal family cars have it at the front. The not-so-good bit is that it can't keep the tyre as flat in corners as a double wishbone can.",
        tryIt: 'Switch between this and Double Wishbone, and count the arms.',
      }),
      multilink: q('p-multilink', 'What is 5-link suspension?', 'multilink,multi link,5 link,five link', {
        say: "The wheel is held by five separate rods. Each rod stops the wheel moving in one way it shouldn't, so it only goes up and down nicely.",
        simple: "Five little rods hold the wheel, so it can bounce but can't wander off.",
        more: "A wheel could move in six ways: up and down, forwards and back, side to side, and three kinds of twist. Five rods stop five of them. The only one left is up and down, which is the one we want! Engineers can change each rod's length to get the wheel moving just right, but it's tricky and costs more.",
        tryIt: 'Pick the Cobble road and watch all the rods move together.',
      }),
      pushrod: q('p-pushrod', 'What is F1 pushrod suspension?', 'pushrod,push rod,f1,formula 1,rocker,bellcrank', {
        say: "On a racing car, the spring hides inside the body. When the wheel goes up, it shoves a long rod. The rod turns a little rocker, and the rocker squashes the spring.",
        simple: "The wheel pushes a stick, and the stick squashes a spring hidden inside the car.",
        more: "Why hide it? Because springs sticking out would mess up the air rushing past, and that slows the car down. Thin rods let the air slide by. The rocker is clever too. It's like a see-saw that changes the direction of the push, so the spring can lie down sideways.",
        tryIt: 'Pick the Bump road, press Slow motion and follow the push: wheel, rod, rocker, spring. The wheel only moves a tiny bit, just like on a real F1 car!',
      }),
      solid_axle: q('p-solid', 'What is a solid axle?', 'solid axle,live axle,solid live,beam axle', {
        say: "Both wheels are joined by one big strong bar. So if one wheel goes over a bump, the bar tips and the other wheel tilts too.",
        simple: "Two wheels on one big bar. If one goes up, they both tip!",
        more: "It's not the smoothest ride, but it's really tough. That's why you find it on big trucks and some off-road cars. 'Live' means the bar also has spinning shafts inside that drive the wheels. The sideways rod is called a Panhard rod, and it stops the axle sliding left and right.",
        tryIt: 'Pick the Bump road and watch the other wheel lean.',
      }),
      torsion_beam: q('p-torsion', 'What is a torsion beam?', 'torsion beam,torsion,twist beam', {
        say: "Each back wheel has its own arm, and a bar joins the two arms. The bar can twist a bit, so the wheels are partly joined and partly free.",
        simple: "Two wheels joined by a twisty bar. They can move on their own, but only a bit.",
        more: "'Torsion' just means twisting. Try twisting a ruler: it bends round but pushes back. The beam does the same, so it stops the car leaning too much as well. It's small and cheap, which leaves more room for the boot. That's why lots of small cars have one at the back.",
        tryIt: 'Compare it with the Solid Axle on the same bump. Which one tips more?',
      }),
    },
    questions: [
      q('susp-why', 'Why do cars need suspension?', 'suspension,need suspension,why suspension,what is suspension,bumpy', {
        say: "Roads are bumpy! Suspension lets the wheels go up and down while the car stays nice and steady. It also keeps the tyres touching the road, so you can steer and stop.",
        simple: "It stops you getting bounced about, and keeps the wheels on the ground.",
        more: "A tyre in the air can't do anything. It can't steer, brake or push. So the really big job of suspension isn't comfy seats, it's grip! The springs soak up the bump, the dampers calm the bouncing, and the arms keep the wheel pointing the right way.",
        tryIt: 'Press Drop Test and watch the springs catch the car.',
      }),
      q('spring', 'What does the spring do?', 'spring,springs,stiffness,stiff,soft', {
        say: "The spring holds the car up and squashes when you hit a bump. A soft spring feels comfy but moves a lot. A stiff spring moves less but feels bumpy.",
        simple: "It squishes on bumps so you don't get a big thump!",
        more: "The number here is in N/mm. It tells you how much push you need to squash the spring by one millimetre. Bigger number, harder to squash. Racing cars like stiff springs so they don't lean and wobble. Family cars like softer ones so nobody spills their drink!",
        tryIt: 'Slide Spring Stiffness all the way down, press Drop Test, then try it all the way up.',
      }),
      q('damper', 'What does the damper do?', 'damper,dampers,damping,shock,shocks,shock absorber,bouncing', {
        say: "A spring on its own would keep going boing, boing, boing. The damper is full of thick oil that slows it down, so the bouncing stops quickly.",
        simple: "The spring goes boing. The damper says 'okay, stop now!'",
        more: "Inside is a piston with tiny holes in it, pushing through oil. Oil doesn't like squeezing through tiny holes, so it fights back. The faster you push, the harder it fights! All that bouncing energy turns into heat, so dampers really do get warm on a rough road.",
        tryIt: 'Put Damper Damping very low, press Drop Test and count the bounces.',
      }),
      q('camber', 'What is camber?', 'camber,camber angle,lean,tilt', {
        say: "Camber is how much a wheel leans in or out when you look at the car from the front. Zero means it's standing straight up.",
        simple: "It's how much the wheel leans over, like you leaning on your bike.",
        more: "If the top of the wheel leans in towards the car, that's called negative camber. Racing cars have a bit of it on purpose. In a corner, the car's weight pushes the outside tyre over, and the lean means it ends up flat right when it needs grip. Too much makes the tyre wear out on one side.",
        tryIt: 'Watch the Camber Angle number while the wheel goes over bumps.',
      }),
      q('bottom', 'What does BOTTOM OUT mean?', 'bottom out,bottoming,bottomed,status', {
        say: "It means the suspension ran out of room. The spring squashed as far as it could go, and then... clonk!",
        simple: "The spring got squashed all the way. Bonk!",
        more: "Real cars have rubber blocks called bump stops for this, so metal doesn't hit metal. To stop it happening, you can use a stiffer spring, more damping, or lift the car up so there's more room to move. Going slower over the bump helps too!",
        tryIt: 'If you see BOTTOM OUT, try adding Spring Stiffness until it goes away.',
      }),
      q('susp-air', 'Why does the tyre leave the ground?', 'in the air,tyre in the air,leave the ground,jump,flying,lift off', {
        say: "Hit a bump fast and the wheel gets thrown upwards. For a blink, nothing pushes it back down quickly enough, so the tyre is flying!",
        simple: "The bump throws the wheel up, like a ball. Then it lands again.",
        more: "A heavy wheel is harder to stop once it's moving, so it flies for longer. That's why engineers make wheels and brakes as light as they can. The solid axle is the heaviest one here, because both wheels and the big bar move together.",
        tryIt: 'Press Slow motion on the Kerb road, then turn Rig Speed up until Status says TYRE IN THE AIR.',
      }),
      q('susp-bounce', 'What does Natural bounce mean?', 'natural bounce,bounce per second,frequency,what the wheel feels', {
        say: "Every car has its own favourite bouncing speed. Push it down, let go, and it bobs up and down at that speed.",
        simple: "It's how fast the car likes to go boing.",
        more: "Normal cars bounce a bit more than once a second, which feels gentle. The F1 car here bounces about four times a second, so the driver gets shaken! If the bumps in the road come at the same speed as the bounce, the car bounces more and more, like pushing a swing at just the right moment.",
        tryIt: 'Open More numbers under the picture to see it. Then pick the Wave road and move Rig Speed slowly. Can you find the speed that bounces the car most?',
      }),
    ],
  },

  'engine-sim': {
    hello: "Vroom! Ask me about pistons, the clutch, gears, or anything on the sliders.",
    select: '#eng-layout',
    picks: {
      i4: q('p-i4', 'What is an inline-4?', 'inline 4,inline four,straight four,i4', {
        say: "It has four cylinders standing in one straight line. It's small and simple, so it's in loads of normal cars.",
        simple: "Four pistons in a row, like four friends in a queue.",
        more: "The pistons work in pairs: two go up while two go down. And they take turns to fire, so there's always one pushing. 'DOHC' means it has two camshafts on top. Those are bumpy rods that open and shut the little doors for air and smoke, called valves.",
        tryIt: 'Watch which pistons go up together.',
      }),
      b4: q('p-b4', 'What is a boxer engine?', 'boxer,flat 4,flat four,flat engine', {
        say: "The pistons lie down flat and punch outwards, away from each other. It looks like a boxer knocking their gloves together!",
        simple: "The pistons lie down and punch sideways. Pow, pow!",
        more: "When one piston goes left, its partner goes right, so their shakes cancel out and it runs smoothly. Being flat also keeps the heavy engine low in the car, which helps in corners. Subaru and Porsche are famous for using boxers.",
        tryIt: 'Pick the Flat-4 Boxer and watch the pairs. You are looking down from the top.',
      }),
      v6: q('p-v6', 'What is a V6?', 'v6,six cylinder', {
        say: "It has six cylinders in two rows of three, leaning apart to make a V shape. You get more power, but the engine stays short.",
        simple: "Six pistons in a V shape, three on each side.",
        more: "Six pistons in one line would make a long engine that's hard to fit in. Folding them into a V makes it about half as long! Both rows share one spinning shaft at the bottom, called the crankshaft. In this one, the two rows are 60 degrees apart.",
        tryIt: 'You are looking down from above. Count the pistons: three on each side.',
      }),
      v8: q('p-v8', 'What is a V8?', 'v8,eight cylinder,crossplane,cross plane', {
        say: "It has eight cylinders in two rows of four, in a V shape. More cylinders means more pushes, so it's strong. It makes that deep burbly rumble too!",
        simple: "Eight pistons in a V. Big, strong and rumbly!",
        more: "This one is called 'crossplane'. If you look at the end of its crankshaft, the bits that hold the pistons make a plus sign. That makes it smooth, but each side of the engine fires with an uneven beat. That's where the burble comes from. Go to Iconic Engines to hear a 'flat-plane' V8, which screams instead!",
        tryIt: 'Listen to the V8, then switch to the Inline-4. Can you hear the difference?',
      }),
    },
    questions: [
      q('engine', 'How does the engine work?', 'engine work,engine,engines,piston,pistons,four stroke,4 stroke,cylinder,cylinders', {
        say: "It does four steps, over and over. Suck in air and petrol. Squash it. BANG, a spark lights it and pushes the piston down. Then blow out the smoke.",
        simple: "Suck, squash, bang, blow! Again and again, super fast.",
        more: "Only the bang makes power. The other three steps get ready for it. The piston going down pushes a rod, and the rod turns the crankshaft, a bit like your leg pushing a bike pedal. The piston goes down and up twice for each bang. So at 6,000 turns a minute, each cylinder goes bang 50 times every second!",
        tryIt: 'Hold THROTTLE and watch the bangs speed up.',
      }),
      AUTOMATIC,
      q('cams', 'What do the camshafts do?', 'cam,cams,camshaft,camshafts,valve,valves,timing chain,chain,valve timing', {
        say: "They open the engine's little doors, called valves! Each camshaft is a spinning rod with bumps on it. When a bump comes round, it pushes a door open to let air in or smoke out.",
        simple: "Spinning bumps that push little doors open. Boop!",
        more: "A chain joins the camshafts to the crankshaft, so the doors always open at the right moment. The cam's wheel has twice as many teeth, so it turns at half the speed. That's because each door only needs to open once for every two spins of the crankshaft. For a tiny moment both doors are open together, which helps the last smoke get out!",
        tryIt: 'Press Look at: Cams & Valves, then Slow motion. Blue lets air in, and orange lets smoke out.',
      }),
      q('clutch', 'What does the clutch do?', 'clutch,clutch pedal', {
        say: "The clutch joins the engine to the wheels, or lets go of them. You press it so the engine can keep spinning while you change gear.",
        simple: "Press it and the engine lets go of the wheels. Let it up and they hold on again.",
        more: "Think of two dinner plates pressed together. If one spins, the other spins too. Pull them apart and one can stop while the other keeps going. That's a clutch! If you let it up gently, the plates slip a bit first, so the car sets off smoothly and doesn't jump.",
        tryIt: 'Hold SPACE (or the CLUTCH button), pick a gear, then let go while you hold THROTTLE.',
      }),
      q('grind', 'Why did my gears grind?', 'grind,grinding,crunch,gear grind,synchro,synchros,horrible noise', {
        say: "You changed gear without pressing the clutch! The gears were spinning at different speeds, so their teeth bashed together. Ouch, I felt that one.",
        simple: "You forgot the clutch! Press it first, then change gear.",
        more: "Inside a real gearbox are little rings called synchros. They rub on the next gear to get it to the same speed before it locks in. But they can't do it while the engine is still pushing hard. The clutch takes the push away and gives them a chance.",
        tryIt: 'Hold SPACE (or the CLUTCH button), pick the next gear, then let go.',
      }),
      q('smooth', 'How do I do a smooth shift?', 'smooth,smooth shift,silky,bumpy,jerky,rev match,green band,match the revs', {
        say: "Make the engine spin at the speed the new gear wants. The green band under the gears shows that speed, and the white line is your engine. Let the clutch go when they meet!",
        simple: "Wait for the white line to touch the green bit. Then let go!",
        more: "Going up a gear, the engine needs to slow down, so ease off the throttle. Going down a gear, it needs to speed up, so add a bit of throttle first. Drivers call that rev matching. If the speeds don't match, the clutch has to drag them together, and the car jerks.",
        tryIt: 'Change from 2nd to 3rd with your foot off the throttle, and try to get the star.',
      }),
      q('stall', 'Why did my engine stall?', 'engine stall,engine stalled,stall,stalled,stalling,engine stopped,turned off,engine off', {
        say: "The engine got too slow and gave up. That happens if you let the clutch up in gear without enough throttle. Everyone learning to drive does it!",
        simple: "The engine was too slow, so it went to sleep. Turn the key and try again!",
        more: "An engine has to keep spinning to get to its next bang. When you let the clutch up, it suddenly has to push the whole heavy car. If there's not enough power, the car wins and the engine stops. More throttle, or a lower gear, gives it a better chance.",
        tryIt: 'Tap the Engine button to restart, pick 1st gear, and hold THROTTLE as you let the clutch go.',
      }),
      q('gears', 'Why does a car need gears?', 'need gears,gears,gearbox,which gear,first gear,shift,shifter', {
        say: "Low gears are strong but slow, so they're great for setting off. High gears are fast but not as strong, so they're great for zooming along.",
        simple: "1st gear is strong. 6th gear is fast. Just like on a bike!",
        more: "An engine is only happy between about idle and its redline. Without gears, it would hit the redline while the car was still going slowly! Changing up lets the engine slow down while the car keeps speeding up. R is for reverse, and N is neutral, which means no gear at all.",
        tryIt: 'Set off in 1st, and change up when the RPM gets high.',
      }),
      q('redline', 'What are RPM and redline?', 'rpm,redline,red line,rev,revs,limiter', {
        say: "RPM is how many times the engine spins in one minute. The redline is the fastest it's allowed to go before bits might break.",
        simple: "RPM is how fast it's spinning. Redline means 'whoa, that's fast enough!'",
        more: "RPM is short for 'revolutions per minute', and a revolution is one full turn. At very high speed, the pistons have to stop and turn round so quickly that the pull on the rods is huge. So cars have a limiter. It cuts the power for a moment to keep the engine safe.",
        tryIt: 'Hold THROTTLE in neutral and see where it stops climbing.',
      }),
      q('boost', 'What does a turbo do?', 'turbo,boost,psi,turbocharger', {
        say: "A turbo is a little fan that squeezes extra air into the engine. More air means you can burn more petrol, so you get a bigger bang!",
        simple: "It blows extra air in. More air, bigger bang!",
        more: "The clever bit is what spins it. The hot smoke rushing out of the engine turns one fan, and that turns another fan which pushes fresh air in. So it uses energy that would have been wasted! It needs lots of smoke to spin fast, so there's sometimes a little wait. That's called turbo lag.",
        tryIt: 'Set Turbo Max Boost to 0, run a Dyno Pull, then turn it up and run it again.',
      }),
      q('afr', 'What is the Air-Fuel Ratio?', 'afr,air fuel,fuel ratio,mixture,rich,lean,petrol', {
        say: "It's how much air you mix with the petrol. 12.8 to 1 means 12.8 kilos of air for every 1 kilo of petrol. It's like a recipe: get it wrong and the cake is rubbish!",
        simple: "It's the recipe for the bang. You need lots of air and a little bit of petrol.",
        more: "Too much petrol is called 'rich', and too much air is called 'lean'. At about 14.7 to 1, all the petrol and all the air get used up. But for the most power, engines like a little extra petrol, around 12.6 to 1. It also helps keep things cool inside.",
        tryIt: 'Slide the AFR to each end and see what happens to the Power number.',
      }),
      q('final', 'What is the Final Drive?', 'final drive,final drive ratio,final', {
        say: "It's one last set of gears before the wheels. A bigger number means the car pulls away harder, but runs out of speed sooner.",
        simple: "One last gear swap. Big number: strong. Small number: fast.",
        more: "3.90 to 1 means the shaft from the gearbox turns 3.9 times for every one turn of the wheel. That slows the spin down and makes it 3.9 times stronger. It changes every gear at once! Tow trucks like big numbers. Cars made for long motorway trips like smaller ones.",
        tryIt: 'Try the biggest and the smallest number, and compare your Wheel Speed.',
      }),
      q('flywheel', 'What is the flywheel for?', 'flywheel,flywheel mass', {
        say: "It's a heavy metal disc that keeps the engine spinning smoothly between bangs. A heavy one is smoother. A light one lets the engine rev up quicker.",
        simple: "A heavy spinny disc that keeps everything going round.",
        more: "Heavy things are hard to get spinning, and hard to stop too. That's called inertia. So a heavy flywheel carries the engine along to its next bang, and makes setting off easier. A light one changes speed fast, so racing cars like it, but it's easier to stall.",
        tryIt: 'Try 4 kg and then 16 kg, and tap THROTTLE each time.',
      }),
    ],
  },

  'iconic-engines': {
    hello: "Ooh, the famous ones! Pick an engine and ask me what makes it special.",
    select: '#ico-select',
    picks: {
      v4_motogp: q('p-motogp', "What's special about the MotoGP V4?", 'motogp,moto gp,v4,motorbike,bike', {
        say: "It's a racing motorbike engine! It has only four pistons, and they move a very short way, but here it spins up to 16,500 times a minute. That's crazy fast.",
        simple: "A tiny racing bike engine that spins super-duper fast!",
        more: "Each piston only travels 48.5 mm (that's called the stroke), so it can turn round really quickly. That's how it can rev so high. The V shape makes it skinny, so it fits in a bike. The bangs aren't evenly spaced either. Riders like that because it can help the back tyre grip.",
        tryIt: 'Hold THROTTLE and see how high the RPM goes.',
      }),
      i4_k20: q('p-k20', "What's special about the Honda K20A?", 'k20,k20a,honda,vtec,civic', {
        say: "It has a trick called VTEC. When it's spinning fast, it switches to a different setting that opens the valves more. More air gets in, and it gets a big kick of power!",
        simple: "Go fast enough and it wakes up. VTEC kicks in!",
        more: "Valves are little doors, and bumpy rods called cams push them open. Gentle bumps are best at slow speed, and big bumps are best at high speed. Most engines have to pick something in the middle. VTEC has both, and swaps between them! In this game it swaps at 5,800 RPM.",
        tryIt: 'Press Look at: Cams & Valves, then rev past 5,800 RPM. The bumps get bigger!',
      }),
      i6_rb26: q('p-rb26', "What's special about the Nissan RB26?", 'rb26,rb26dett,nissan,skyline,gtr,gt r,godzilla,inline 6,straight six', {
        say: "It has six pistons in one long row, and two turbos! It came in the Nissan Skyline GT-R, a car so good at racing that people called it Godzilla.",
        simple: "Six pistons, two turbos, and its car was nicknamed Godzilla!",
        more: "Six in a row is a really smooth way to build an engine, because the shaking from each piston gets cancelled out by the others. The engine is also very strong, so people who tune cars love adding more boost to it. The size is 2.6 litres, and that's where the '26' comes from.",
        tryIt: 'Move Turbo / Boost up and down, and check the Output.',
      }),
      f6_gt3: q('p-flat6', "What's special about the Porsche Flat-6?", 'porsche,flat 6,flat six,911,gt3', {
        say: "Its six pistons lie down flat and punch outwards. That keeps the engine low, so the car feels steady in corners. And there's no turbo, just lots of revs!",
        simple: "Six pistons lying down, punching sideways. Low and speedy!",
        more: "Porsche 911s have had flat-six engines right at the back since the 1960s. Low weight means less leaning. 'Naturally aspirated' is a fancy way to say it breathes by itself, with no turbo pushing air in. So it makes its power by spinning fast, up to 9,000 RPM.",
        tryIt: 'Look for the pairs of pistons moving away from each other.',
      }),
      v8_coyote: q('p-coyote', "What's special about the Ford Coyote V8?", 'coyote,ford,mustang', {
        say: "This is the V8 from the Ford Mustang. It's big and strong, with that lovely deep burbly rumble.",
        simple: "A big rumbly Mustang engine. Blub-blub-VROOM!",
        more: "The rumble comes from its 'crossplane' crankshaft. Each side of the engine fires with an uneven beat, and you hear that as a burble. It's 5 litres, which means the pistons sweep through as much space as five big cartons of milk!",
        tryIt: 'Rev this one, then try the Ferrari 458. They are both V8s, but they sound totally different.',
      }),
      v8_flat: q('p-458', "What's special about the Ferrari 458 V8?", 'ferrari 458,458,flat plane,flatplane', {
        say: "It's a V8 that screams! It has a 'flat-plane' crankshaft, so the two sides take turns to fire, left, right, left, right. That lets it rev really high.",
        simple: "Its two sides take turns: left, right, left, right. So it screams!",
        more: "Look at a flat-plane crankshaft from the end, and the bits that hold the pistons make a straight line. On a crossplane one, they make a plus sign. Flat ones can be lighter, so the engine speeds up quicker. The not-so-good bit is that they shake more.",
        tryIt: 'Compare it with the Ford Coyote and listen to the beat.',
      }),
      v10_lfa: q('p-lfa', "What's special about the Lexus LFA V10?", 'lexus,lfa,v10', {
        say: "It has ten cylinders, and lots of people think it's one of the best-sounding cars ever. It revs to about 9,500, and it sounds like an old F1 car!",
        simple: "Ten pistons that sing like a race car!",
        more: "The LFA revs up so quickly that Lexus gave it a screen for its rev counter, because a normal needle couldn't keep up! They even got help from Yamaha, who make musical instruments as well as engines, to make it sound brilliant.",
        tryIt: 'Turn the sound up a little and rev it right to the redline.',
      }),
      v12_enzo: q('p-v12', "What's special about the Ferrari V12?", 'v12,f140,ferrari v12,enzo,twelve', {
        say: "Twelve cylinders! With so many, there's always one pushing, so it's super smooth and strong. It's the kind of engine Ferrari puts in its big, fancy cars.",
        simple: "Twelve pistons taking turns. Smooth as butter!",
        more: "It goes bang six times every time it spins round once. An inline-4 only gets two. The bangs are so close together that you hear a smooth howl, not a rumble. It has a lot of parts, though, so it's heavy and costs loads to make.",
        tryIt: 'Compare its sound with the Honda inline-4.',
      }),
      w16_bugatti: q('p-w16', "What's special about the Bugatti W16?", 'bugatti,w16,veyron,chiron,sixteen', {
        say: "It has SIXTEEN cylinders and FOUR turbos! It's like two skinny V8s stuck together. It was made for some of the fastest road cars ever.",
        simple: "Sixteen pistons and four turbos. It's a monster!",
        more: "Sixteen in a normal V would be really long, so they squeezed them into four short rows. That much power makes tons of heat too. The Bugatti Veyron needed ten radiators to keep everything cool! Most cars have only a few.",
        tryIt: 'Look at the Output number. Can any other engine here beat it?',
      }),
      rotary_13b: q('p-rotary', 'How does the rotary engine work?', 'rotary engine,wankel engine,rotary,wankel,mazda,13b,rotor,triangle,rx7', {
        say: "It has no pistons! It has two rotors shaped like chubby triangles, and they spin round inside. As they turn, they suck, squash, bang and blow, all in a circle.",
        simple: "No pistons, just spinning triangles. Whirrrr!",
        more: "Each rotor has three sides, and each side is doing a different step at the same time. Pistons have to stop and turn back all the time, but rotors just keep going round, so it's really smooth. The tricky bit is the seals at the tips, which wear out. It likes to drink extra petrol and oil too.",
        tryIt: 'Pick one side of a triangle and follow it all the way round.',
      }),
    },
    questions: [
      q('cylcount', 'Why do some engines have more cylinders?', 'more cylinders,how many cylinders,cylinders,cylinder', {
        say: "Each cylinder gives a push. More cylinders means more pushes, so it's smoother and often stronger. But it's heavier too, and it uses more petrol.",
        simple: "More cylinders, more pushes! But it gets heavy.",
        more: "You could make four huge cylinders instead of eight small ones. But huge pistons are heavy, and heavy pistons can't change direction quickly, so the engine couldn't rev as high. Lots of small ones can go faster. Engineers have to pick what's best for each car.",
        tryIt: 'Try the Honda with 4, then the Ferrari with 12.',
      }),
      AUTOMATIC,
      q('sound', 'Why do engines sound different?', 'sound,sounds,noise,loud,rumble,scream', {
        say: "Every bang makes a puff of sound. How many bangs there are, and the beat they make, gives each engine its own voice. Fast, even bangs scream. Uneven ones rumble.",
        simple: "Each bang is like a drum. Different engines play different beats!",
        more: "At the same RPM, a V12 makes three times as many bangs as an inline-4, so its note is higher. If the bangs are evenly spaced, you hear one clear note. If they're bunched up, you hear a burble. The exhaust pipes change it too, just like the tube on a trumpet.",
        tryIt: 'Rev the Ford Coyote and the Ferrari 458, one after the other.',
      }),
      q('firing', 'What is a firing order?', 'firing order,firing,fire order,order', {
        say: "It's whose turn it is to go bang! The cylinders don't just go 1, 2, 3, 4. They go in a mixed-up order so the engine doesn't shake too much.",
        simple: "It's the pistons taking turns, so nobody pushes in.",
        more: "The Honda here goes 1, 3, 4, 2. If two cylinders next to each other fired one after the other, they'd push hard on the same bit of the crankshaft. Spreading the bangs along the engine shares the work out and keeps it smoother.",
        tryIt: 'Pick the Honda K20A, press Slow motion, and watch the numbers light up: 1, 3, 4, 2.',
      }),
      q('ico-cams', 'What do the camshafts do?', 'cam,cams,camshaft,camshafts,valve,valves,timing chain,chain,valve timing', {
        say: "They open the engine's little doors, called valves! Each camshaft is a spinning rod with bumps on it. When a bump comes round, it pushes a door open to let air in or smoke out.",
        simple: "Spinning bumps that push little doors open. Boop!",
        more: "A chain joins the camshafts to the crankshaft, so the doors always open at the right moment. The cam's wheel has twice as many teeth, so it turns at half the speed. That's because each door only needs to open once for every two spins of the crankshaft. For a tiny moment both doors are open together, which helps the last smoke get out!",
        tryIt: 'Press Look at: Cams & Valves, then Slow motion. Blue lets air in, and orange lets smoke out.',
      }),
      q('ico-boost', 'What does a turbo do?', 'turbo,boost,psi,turbocharger', {
        say: "A turbo is a fan that squeezes extra air into the engine. More air means more petrol can burn, so you get more power!",
        simple: "It blows extra air in. More air, bigger bang!",
        more: "The engine's own hot smoke spins the turbo, so it uses energy that would have been wasted. The Nissan has two turbos and the Bugatti has four! Engines without one are called 'naturally aspirated', which just means they breathe on their own.",
        tryIt: 'Add Turbo / Boost to an engine that starts with 0 PSI.',
      }),
      q('ico-drive', 'How do I drive this?', 'how do i drive,drive,how do i play,controls,pedals,how to play,change gear', {
        say: "Hold the clutch, pick 1st, then hold THROTTLE while you let the clutch go. When the RPM gets high, do it again with the next gear.",
        simple: "Clutch, gear, go! Then do it again.",
        more: "On a keyboard, the SPACEBAR is the clutch, W is throttle and S is the brake. Pick gears with the numbers or the left and right arrows. On a tablet, tap CLUTCH once and it stays down until a gear goes in. If you hear a nasty grind, you forgot the clutch. If the engine stalls, tap the Ignition button and use more throttle next time. This gearbox has seven gears, so you'll be busy!",
      }),
    ],
  },

  'battery-trip': {
    hello: "Bzzz! Ask me about electric cars, and how to make a battery last.",
    questions: [
      q('bt-fast', 'Why does going faster use more battery?', 'faster,speed,going fast,battery run out,battery runs out,run out of charge,run out of battery,push of the air,air push,air resistance,drag,wind resistance', {
        say: "Because of the air! The car has to push it out of the way. Go twice as fast and the air pushes back FOUR times as hard. So every kilometre costs more energy.",
        simple: "Air pushes back much harder when you go fast. That eats the battery!",
        more: "The push of the air is called drag. It grows with the speed squared. The power to beat it grows with the speed cubed, so twice as fast needs eight times the power! But the trip is over in half the time, so each kilometre costs four times the drag energy, not eight. Tyres cost about the same for each kilometre at any speed.",
        tryIt: 'Watch Energy for each km while you slide Speed from 60 to 120.',
      }),
      q('bt-cold', 'Why does cold weather make it go less far?', 'cold weather,cold day,cold air,cold battery,when its cold,in winter,winter range,freezing weather,car heater,heater use,heater using,outside temperature,hot weather,hot day,air conditioning', {
        say: "The heater needs energy, and it comes from the same battery as the motor. Cold air is also thicker, so it's harder to push through.",
        simple: "Keeping you warm uses up some of the battery.",
        more: "A petrol engine makes lots of spare heat, so warming the inside is nearly free. An electric car makes very little, so it must use the battery. Some have a heat pump, which moves heat instead of making it and uses less. Real batteries also give less energy when they're cold. This lab leaves that part out, so real winter range is even shorter.",
        tryIt: 'Slide Outside Temperature to 0 and compare Can Still Go at 30 and at 110 km/h.',
      }),
      q('bt-regen', 'How can a car put energy back?', 'regen,regenerative,regenerative braking,catch energy,downhill,generator,put energy back,fill up', {
        say: "An electric motor works both ways! Give it electricity and it turns the wheels. Let the wheels turn it, and it makes electricity. That slows the car down and fills the battery a little.",
        simple: "Going downhill, the wheels spin the motor and it makes electricity!",
        more: "It's called regenerative braking. You never get everything back, because the motor, the electronics and the battery all lose a bit as heat. In this lab 75% of the braking energy gets back. That's a typical sort of figure, not a maker's own. Going down a steep hill slowly gives back the most, because less is lost to the air.",
        tryIt: 'Slide Mountain to 1500 m, and watch POWER go below 0 on the way down.',
      }),
      q('bt-kwh', 'What is a kilowatt-hour?', 'kwh,kilowatt hour,kilowatt-hour,watt hour,wh,kilowatt,kw,energy,power,how big is the battery', {
        say: "It's an amount of energy, like a litre is an amount of water. This car's battery holds 60 kilowatt-hours (kWh) when it's full.",
        simple: "It tells you how much energy is in the battery.",
        more: "Power is how fast you use energy, measured in kilowatts (kW). Use 1 kW for one hour and you've used 1 kWh. That's 3.6 million joules. A 2 kW kettle would have to boil for 30 hours to use as much energy as this full battery! Divide the battery by the energy for each km and you get the range.",
        tryIt: 'Open More numbers to see how many kilowatts each thing needs.',
      }),
      q('bt-best', 'What is the best speed?', 'best speed,slowest,go slowly,drive slowly,go slower,furthest,range,far can it go,far can the car go,how far on one battery', {
        say: "To go as far as possible, quite slow! About 35 km/h on a mild day in this lab. But not super slow, because the lights, computers and heater use energy all the time.",
        simple: "Slow goes further. But not as slow as a snail!",
        more: "Two things pull against each other. Go faster and the air costs more for each kilometre. Go slower and the heater and electronics run for longer. The best speed is where those two balance, and it's higher on a cold day. Of course nobody drives at 35 on a motorway! Going at a safe, steady speed is what matters on a real road.",
        tryIt: 'Open More numbers and find the top of the graph. Then make it cold and look again.',
      }),
      q('bt-electric', 'How is an electric car different?', 'electric,electric car,ev,electric motor,motor,car battery,battery work,battery made,the battery last,charge the battery,petrol,exhaust,charger,charging', {
        say: "It has a big battery and an electric motor instead of petrol and an engine. Nothing burns, so there's no exhaust pipe. When it gets low, a grown-up plugs it in to charge.",
        simple: "It runs on a battery, like a giant toy car!",
        more: "The motor wastes very little: here 88% of the energy sent to the motor reaches the wheels. A petrol engine turns most of its fuel into heat instead. But petrol carries far more energy for its weight than a battery does, so electric cars have to be careful with theirs. That's why their shape is made to slip through the air.",
        tryIt: 'Turn the picture round and look for the exhaust pipe. There is none!',
      }),
      q('bt-hill', 'Does a mountain use a lot of energy?', 'mountain,up a hill,up hills,climb a hill,climb hills,climb the hill,climb a mountain,uphill', {
        say: "Yes! Lifting a heavy car up high takes a lot of energy. But it isn't all lost. The car gets some of it back on the way down.",
        simple: "Up costs lots. Down gives some back!",
        more: "The energy is mass x gravity x height. For this 1,800 kg car, 1,000 metres takes about 5 kWh, before the motor's own losses. Coming down, the hill first helps the car push through the air, and only what's left over can go back into the battery.",
        tryIt: 'Try the same trip with the mountain at 0 and at 1500 m.',
      }),
    ],
  },

  'brake-lab': {
    hello: "Screeech! Ask me how cars stop, and why it takes so far.",
    select: '#br-road',
    picks: {
      dry: q('p-dry', 'How do tyres grip a dry road?', 'dry road,dry', {
        say: "Rubber is soft, so it squashes into all the tiny bumps in the road and holds on. A dry road is the grippiest one here.",
        simple: "Soft rubber holds on to the bumpy road. Dry is best!",
        more: "In this lab a dry tyre can pull almost as hard as the car presses it down. Engineers call that a grip number (friction coefficient) of about 1. Real tyres and roads change a lot, so take it as a typical figure for a good tyre on good tarmac.",
        tryIt: 'Stop on the dry road first, then pick another road. The faint car shows where you stopped last time.',
      }),
      wet: q('p-wet', 'Why is a wet road slippery?', 'wet road,wet,rain,puddle,water', {
        say: "Water gets between the rubber and the road, so the tyre can't hold on as well. The grooves in a tyre are there to squeeze the water out of the way.",
        simple: "Water gets in the way, so the tyres can't hold on as well.",
        more: "If the water is deep and the car is fast, the tyres can float right up on top of it. That's called aquaplaning, and then there's hardly any grip at all. This lab doesn't have water that deep. The Highway Code says to leave at least twice as much room in the wet.",
        tryIt: 'Pick Wet road and stop with ABS on. Then switch ABS off and try again.',
      }),
      snow: q('p-snow', 'Why is it hard to stop on snow?', 'snow,snowy', {
        say: "Snow breaks and slides under the tyre, so there's not much to hold on to. In this lab it has less than a third of the dry road's grip.",
        simple: "Snow slides about, so the tyres slide too.",
        more: "Winter tyres use softer rubber and lots of tiny cuts that grab the snow. A locked wheel can even stop a bit sooner in deep snow, because it pushes up a little wall of snow in front of it. But a locked wheel can't steer, so ABS is still a good friend.",
        tryIt: 'Find a speed that stops within 35 metres on snow.',
      }),
      ice: q('p-ice', 'Why is ice so slippery?', 'ice,icy,slippery', {
        say: "Ice is very smooth, and its top layer is slippery all by itself. In this lab, ice has only about a tenth of the dry road's grip!",
        simple: "Ice is super smooth. There's almost nothing to hold on to!",
        more: "Scientists still study exactly why ice is slippery. The very top layer acts a bit like a liquid, even when it's freezing cold. The Highway Code says it can take TEN times as far to stop on an icy road. In this lab it's about nine times, because the air helps to slow the car on such a long slide.",
        tryIt: 'Pick Ice and guess how far the car will slide. Put the cone there and press Go!',
      }),
    },
    questions: [
      q('br-abs', 'What does ABS do?', 'abs,anti lock,antilock,anti lock brakes,anti-lock,pulsing,buzzing', {
        say: "It stops the wheels from locking. If a wheel is about to stop turning, ABS lets go of the brake for a moment, then squeezes again, many times a second. So the tyre keeps its grip and you can still steer.",
        simple: "It lets go and squeezes, lets go and squeezes, super fast. So the wheels keep rolling!",
        more: "The ABS here lets go when a tyre slips more than about 20%, or when a wheel is slowing much too fast. It's a simple version, not one maker's own. ABS doesn't always stop you sooner! In this lab it helps a lot on the wet road, but on the other roads locked wheels stop a little sooner. That can happen on real snow and loose gravel too. What ABS always tries to do is keep the steering working.",
        tryIt: 'Pick Wet road and try ABS on, then off. Watch the words under the wheels.',
      }),
      q('br-lock', "Why can't you steer with locked wheels?", 'locked,lock up,lock,locking,skid,skidding,slide,sliding,steer', {
        say: "A rolling tyre can pull the car sideways, and that's how steering works. A tyre that has stopped turning just slides the way the car is already going, wherever you point it.",
        simple: "Rolling tyres can steer. Sliding tyres just slide!",
        more: "A tyre only has so much grip to share between stopping and turning. When it's locked, all of its grip pulls straight back against the slide, so there's none left to turn with. If the back wheels lock first, the car can spin round. This lab only drives in a straight line, so you won't see that here, but car makers set the brakes to stop it happening.",
        tryIt: 'Switch ABS off, set Brake Push to 100% and watch for LOCKED under the wheels.',
      }),
      q('br-speed', 'Why does going faster take so much longer to stop?', 'faster,speed,twice as fast,four times,energy,how far,distance,stopping distance,braking distance', {
        say: "A moving car is full of energy, and the brakes have to turn all of it into heat. Go twice as fast and there's FOUR times as much energy, so you need about four times the distance!",
        simple: "Twice as fast needs four times as far. Whoa!",
        more: "The energy is half the mass times the speed squared. The tyres can only pull so hard, so distance = speed x speed / (2 x grip x gravity). At 80 km/h, which is 22.2 metres a second, with a grip of 1, that's about 25 metres. The lab gets a bit more, because the brakes take a moment to bite and ABS isn't perfect.",
        tryIt: 'Stop from 40 km/h, then from 80. Is it about four times as far?',
      }),
      q('br-think', 'What is thinking distance?', 'thinking,thinking distance,reaction,react,highway code,driver', {
        say: "It's how far the car goes before the driver's foot even reaches the brake! You have to see the danger, decide to stop and move your foot. All that time, the car is still going at full speed.",
        simple: "It's how far you go while your brain says 'STOP!'",
        more: "The Highway Code uses one foot, about 30 centimetres, for each mile an hour. That's about two thirds of a second. Lots of people need longer, especially if they're tired or looking at a phone. Its braking distances are longer than this lab's too, because our car has good tyres, good brakes and a perfect road.",
        tryIt: 'Choose You press, then Go! The purple part of the road is how far you went before the brakes came on. With a real pedal it would be further.',
      }),
      q('br-aeb', 'Can a car brake by itself?', 'robot helper,robot brake,car brake itself,brake by itself,aeb,automatic braking,automatic emergency braking,emergency braking,time to collision,ttc', {
        say: "Yes, lots of newer cars can! Sensors watch the road ahead. If the car is about to hit something and the driver hasn't braked, it can brake by itself. But it can miss things, and it can't always stop in time. It's only a backup, so the driver must always look.",
        simple: "Some cars can brake by themselves. But the driver still has to look!",
        more: "It's called automatic emergency braking, or AEB. Engineers use time to collision: the gap divided by how fast it's closing. Our helper checks for 0.3 seconds, then brakes once there are only 1.5 seconds left. Those are our own numbers, because makers rarely publish their exact settings. Real ones usually warn the driver first, too. Why not brake sooner? Because it might brake hard for nothing, and that's dangerous too. And it can't beat the grip of the tyres: at 80 km/h even a perfect stop needs about 1.1 seconds of warning on our dry road, and about 11 on ice.",
        tryIt: 'Choose Robot helper and press Go! Then pick Ice and try again.',
      }),
      q('br-front', 'Why do the front brakes work harder?', 'front brakes,front wheels,nose,dive,dips,weight,weight transfer,balance', {
        say: "When you brake, the car tips forwards a little, just like you do. That presses the front tyres down harder, so they get more grip and can do more of the stopping.",
        simple: "The car leans forwards, so the front tyres do most of the work.",
        more: "It's called weight transfer (or load transfer). The amount is mass x slowing x height of the centre of mass (the middle of the car's weight), divided by the wheelbase (the distance from the front wheels to the back wheels). In this lab's car, a hard stop moves about 280 kg from the back tyres to the front. So 84% of the braking here is at the front.",
        tryIt: 'Press Go! and watch the nose dip when the brakes come on.',
      }),
      q('br-heat', 'Where does all the speed go?', 'heat,hot,where does the speed go,energy go,tyre smoke,tire smoke,smoke from the tyres,brake discs', {
        say: "Into heat! The brake pads rub the discs, and the rubbing makes them hot, like rubbing your hands together. If the wheels lock, the tyres rub the road instead, and that's what makes the smoke.",
        simple: "The brakes rub, and rubbing makes heat. Hot, hot, hot!",
        more: "Energy never disappears, it only changes. This car at 80 km/h has about 350 kilojoules of moving energy, enough to boil roughly a litre of cold water. Electric cars can do something clever: they use the motor as a generator and put part of that energy back in the battery.",
        tryIt: 'Pick Dry road, switch ABS off and look for the smoke.',
      }),
      q('br-slip', 'What does the grip graph show?', 'graph,slip,wheel slip,curve,grip graph,magic formula,friction coefficient,coefficient', {
        say: "It shows how well a tyre holds on as its wheel starts to slip. A little bit of slip is good! Grip climbs to a peak, then drops as the wheel gets close to locking.",
        simple: "A tiny bit of slip is best. Too much, and the tyre lets go!",
        more: "Slip is 0% when the wheel rolls freely and 100% when it's locked. The curve is called the Magic Formula. That's its real name! Engineers fit it to tyre tests, because rubber is too complicated for a simple sum. ABS tries to keep each wheel near the top of the curve, without knowing which road it's on.",
        tryIt: 'Open More numbers, press Go! and watch the two dots move along the line.',
      }),
      q('br-balance', 'What is brake balance?', 'brake balance,balance,bias,brake bias,front and back,rear brakes', {
        say: "It's how the braking is shared between the front and back wheels. The front tyres are pressed down harder when you brake, so they should do more of the work.",
        simple: "Front brakes do more, because the car leans on them.",
        more: "The perfect share matches the load on the tyres at that moment. A hard stop on a dry road needs more at the front than a gentle stop on ice does. Car makers set it so the front locks first: sliding straight on is safer than spinning round.",
        tryIt: 'Open More numbers, set Brake Balance to 50% and switch ABS off. Then press Go!',
      }),
      q('br-gravel', 'What about gravel?', 'gravel,sand,mud,dirt,grass', {
        say: "Gravel is a funny one! A locked wheel digs in and pushes up a little pile of stones in front of it, and that helps to stop the car. So ABS can take further on gravel.",
        simple: "Locked wheels dig into the stones and stop sooner. But you can't steer!",
        more: "Tests by the American road safety agency found that ABS cars took further to stop on loose gravel. This lab leaves gravel out on purpose, because its tyre maths doesn't know about digging in. It would give you the wrong answer, and good engineers say when their maths doesn't fit.",
      }),
    ],
  },

  'wind-tunnel': {
    hello: "Hold on to your hat! Ask me how air pushes on cars.",
    select: '#ae-profile',
    picks: {
      hatch: q('p-hatch', 'How does air push on the hot hatch?', 'hatch,hot hatch,hatchback', {
        say: "A normal road car has a curvy top, a bit like a plane's wing. So when it goes fast, the air tries to lift it up a little!",
        simple: "Air tries to lift it up, just a bit.",
        more: "Air rushing over the curved roof pulls upwards on it. At normal speeds you'd never notice, because the car is so heavy. But when it's going very fast, it makes the tyres grip a bit less. A splitter at the front and a wing at the back can push it down again.",
        tryIt: 'Set the splitter and rear wing to 0 and look at the Load numbers. Minus means lifting! Then add just the wing. Does the nose go up or down?',
      }),
      gt3: q('p-gt3', 'How does air push on the GT3 car?', 'gt3,track car,coupe', {
        say: "This is a road car turned into a racer. Its low nose, splitter and big back wing make the air push it down, so it grips better in corners.",
        simple: "Its wing makes the air push it down, so it sticks to the track.",
        more: "The splitter is the flat lip at the front. Air piles up and pushes on top of it, while fast air rushes underneath and pulls down. The rear wing does the same job at the back. Racing teams have to match the two, or one end of the car will slide first.",
        tryIt: 'Try to get Aero Balance to about 45 to 50% front. That suits the race cars.',
      }),
      lmp: q('p-lmp', 'How does air push on the Le Mans car?', 'le mans,lmp,prototype', {
        say: "It's super smooth and low, so it slips through the air easily. It also gets pushed down hard. That's great for a race that lasts 24 hours!",
        simple: "Smooth like a fish, and stuck down like glue.",
        more: "Le Mans has really long straights, so the car needs low drag to go fast and save fuel. It needs grip for the corners as well. A lot of its push-down comes from the shape of the floor, which makes air speed up underneath and suck the car to the road.",
        tryIt: 'Set the wind to 320 and make the springs really soft. Watch the gap under the car, and the Load numbers!',
      }),
      formula: q('p-formula', 'How does air push on the Formula car?', 'formula,open wheel,f1,formula 1', {
        say: "Its wings make a giant push down, so it can zoom round corners. But the wheels stick out in the wind, so it has lots of drag too.",
        simple: "Big wings push it down hard. But its wheels catch the wind.",
        more: "At high speed, the air can push down on a car like this with more than its own weight! People say it could drive upside down on a ceiling, though nobody has tried it with a full-size F1 car on a real tunnel roof. All that grip costs speed on the straights.",
        tryIt: 'Turn Wind Tunnel Speed right up and watch both Load numbers.',
      }),
    },
    questions: [
      q('drag', 'What is drag?', 'drag,cd,air resistance,slow down,streamlined', {
        say: "Drag is air pushing back on the car. Stick your hand out in the wind and you can feel it. Smooth shapes slip through, and chunky shapes get pushed more.",
        simple: "It's the wind saying 'slow down!'",
        more: "Cd is a score for how slippery a shape is. Smaller is better. And here's the wild bit: go twice as fast and the drag gets FOUR times bigger! That's why going really fast takes so much power.",
        tryIt: 'Note the Drag at 100 km/h, then go to 200. Is it about four times more?',
      }),
      q('downforce', 'What is downforce?', 'downforce,down force,load,front load,rear load,push down,grip', {
        say: "It's air pushing the car down onto the road. The harder the tyres get pressed down, the better they grip, so you can go round corners faster.",
        simple: "Air squashes the car onto the road, so it doesn't slide.",
        more: "You could get more grip by making the car heavier, but then it'd be harder to turn and stop. Downforce is like weight you don't have to carry! It gets bigger as you go faster, so racing cars grip best at high speed.",
        tryIt: 'Watch the scales under the tyres as you turn up the wind.',
      }),
      q('wing', 'What does the rear wing do?', 'rear wing,wing,wings,spoiler,wing angle', {
        say: "It's like a plane's wing, but upside down! A plane's wing lifts up, and this one pushes down. Tilt it more and you get more push, but more drag too.",
        simple: "An upside-down plane wing. It pushes the car down!",
        more: "The wing bends the air upwards. When you push air up, it pushes you down. Every push has a push back! On a fast track, teams tilt the wing less to go quicker. On a twisty track, they tilt it more to get extra grip. But tilt it too far and the air can't follow it any more. That's called a stall, and you lose push but get even more drag!",
        tryIt: 'Tilt the wing up slowly and find the angle with the most Rear Load. Go past it and see what happens!',
      }),
      q('splitter', 'What does the front splitter do?', 'splitter,front splitter,front wing', {
        say: "It's a flat lip at the very front that splits the air. Slow air on top pushes down, and fast air underneath pulls down. So the front tyres grip better.",
        simple: "A lip at the front that helps the front wheels stick.",
        more: "Fast air pushes less than slow air. So if the air under the splitter goes faster than the air on top, the whole thing gets pushed down. The front tyres do the steering, so more grip there helps the car turn in.",
        tryIt: 'Move the Front Splitter slider and watch Front Load. Did Rear Load change too?',
      }),
      q('balance', 'What is Aero Balance?', 'balance,aero balance,front rear,understeer,oversteer', {
        say: "It tells you how the push-down is shared between the front and the back. If one end gets too little, that end slides first.",
        simple: "It's like a see-saw. You want both ends to get a fair share.",
        more: "Not enough push at the front and the car goes straight on when you want to turn. That's called understeer. Not enough at the back and the tail swings round. That's oversteer. A little less at the front than the back keeps the car steady, so aim for 45 to 50% front on the race cars. The best number is different for every car.",
        tryIt: 'Use just the splitter and wing to get to 45 to 50% front.',
      }),
      q('seesaw', 'Why does the rear wing lift the nose?', 'nose lifting,tail lifting,lifting,see saw,seesaw', {
        say: "The wing sits behind the back wheels. Push down there and the car tips like a see-saw, so the front goes up a bit!",
        simple: "Push the tail down and the nose pops up. See-saw!",
        more: "The back wheels are the middle of the see-saw. The wing hangs out behind them, so its push lands on the back scale, and it takes some weight off the front scale too. That's why a racing car with a big wing needs a splitter as well.",
        tryIt: 'Pick the hot hatch and add only rear wing. Watch Front Load go more minus.',
      }),
      q('ride-height', 'Why does the gap under the car matter?', 'gap,ride height,springs,spring stiffness,stiffness,floor,ground effect,too low,squashed', {
        say: "Air rushing through the small gap under the car sucks it down. A smaller gap means more suck. But if the gap gets too tiny, the air gets stuck!",
        simple: "A small gap sucks the car down. Too small and it stops working.",
        more: "Put your thumb over part of a hose and the water squirts faster. Air does that under the car, and fast air pushes less, so the car gets pulled down. At high speed the push squashes the springs, so the gap shrinks. That's why race cars have really stiff springs.",
        tryIt: 'Pick the Le Mans car at 320 km/h and slide Spring Stiffness from stiff to soft.',
      }),
      q('scales', 'What do the scales show?', 'scale,scales,kg,weight', {
        say: "They weigh the car, just like bathroom scales. When the wind blows, they show the car's own weight plus the push from the air.",
        simple: "The car's weight, plus the air's push.",
        more: "The big yellow number is what the tyres really feel. The small numbers underneath split it up: how much is the car, and how much is the air. Front Load and Rear Load show only the air part.",
        tryIt: 'Set the wind to 0, then to 320. Which car gets the biggest change?',
      }),
    ],
  },

  'dyno-tuner': {
    hello: "Let's make some power! Ask me about the dyno, the graph, or any of the sliders.",
    select: '#dy-preset',
    picks: {
      stock: q('p-stock', 'What is the Stock Street tune?', 'stock,stock street', {
        say: "Stock means just how the factory made it. It has a small turbo and gentle settings, so it's safe and lasts a long time.",
        simple: "Normal and safe, just like when it was new.",
        more: "Car makers don't use all the power an engine could make. They leave some spare, because the car has to work on hot days, on cold days, and with people who forget to change the oil! That spare bit is what tuners play with.",
        tryIt: 'Run a Dyno Pull with this one, then tap Save Baseline to compare later.',
      }),
      sport: q('p-sport', 'What is the Sport tune?', 'sport,sport tune,intake,exhaust', {
        say: "It helps the engine breathe. A better intake lets air in more easily, and a better exhaust lets smoke out more easily. Easy breathing means more power!",
        simple: "It helps the engine breathe in and out better.",
        more: "Try running while breathing through a straw. It's hard! An engine feels like that too when its pipes are too narrow. Opening up the way in and the way out means more air fits in for each bang. This tune adds better petrol and a bit more boost as well.",
        tryIt: 'Run a pull with Stock, save it, then run Sport.',
      }),
      stage2: q('p-stage2', 'What is a Stage 2 tune?', 'stage 2,stage two', {
        say: "It has a bigger turbo, turned up to 18 PSI. That's plenty more air, so there's plenty more power. The petrol and spark get changed to match.",
        simple: "Turbo turned up! Lots more go.",
        more: "You can't just add air. More air needs more petrol, or the mix goes too lean and gets dangerously hot. That's why this tune uses extra petrol, with an AFR of 12. Squeezed air gets hot, so it has a bigger cooler too. The big turbo is heavier to spin, so it wakes up later than the small one.",
        tryIt: 'Save a Sport pull, then run this one. Which wakes up first at low revs?',
      }),
      race: q('p-race', 'What is the Full Race Build?', 'race,race build,full race', {
        say: "Everything turned up! A huge turbo at 26 PSI, race petrol and a redline of 9,250. It's really powerful, but it's sleepy at low revs.",
        simple: "Maximum power! Only for racing.",
        more: "A race engine only has to last for some races, not for years. Teams use stronger pistons and rods, special fuel and big coolers, and they take the engine apart to check it often. It's like a sprinter compared with someone walking to school.",
        tryIt: 'Run a pull and spot where the lines suddenly shoot up. The big turbo just woke up!',
      }),
    },
    questions: [
      q('dyno', 'What is a dyno?', 'dyno,rolling road,dynamometer,dyno pull,what is this machine', {
        say: "It's a treadmill for cars! The wheels spin big rollers while the car stays still. The machine measures how hard the wheels push, and draws a graph.",
        simple: "A running machine for cars. It checks how strong they are!",
        more: "The rollers are heavy, so they're hard to spin up. The machine measures how quickly the car speeds them up, and works out the power from that. It sees the power at the wheels. That's a bit less than the engine makes, because the gears and tyres use some up. Tuners use a dyno because it's much safer than testing at full speed on a road.",
        tryIt: 'Press RUN DYNO PULL in 4th gear, then in 2nd. Which one finishes faster?',
      }),
      AUTOMATIC,
      q('hp-torque', "What's the difference between HP and torque?", 'horsepower,horse power,hp,torque,nm,power', {
        say: "Torque is how hard the engine twists. Horsepower is how quickly it can do work. Torque gets you moving, and horsepower keeps you going faster and faster.",
        simple: "Torque is strong. Horsepower is strong AND quick.",
        more: "Think about opening a tight jam jar. That's torque! Now think about opening 100 jars in a minute. That's power! Power is torque times how fast you're spinning. So an engine can make more power by twisting harder, by spinning faster, or both.",
        tryIt: 'On the graph, red is horsepower and yellow is torque. Which one peaks first?',
      }),
      q('dy-turbo', 'What does Turbo Boost do?', 'turbo,boost,psi,live boost', {
        say: "It squeezes more air into the engine. More air plus more petrol makes a bigger bang. But too much squeezing makes the engine very hot!",
        simple: "More air, bigger bang! But don't get greedy.",
        more: "PSI measures how hard the air is being squeezed. The air around you right now is already pushing at about 14.7 PSI. So a turbo adding 14.7 more gives the engine nearly twice as much air! Squeezing air makes it hot, though, and hot air takes up more room. Every turbo has a limit too: it can only pump so much, so boost drops off at high revs.",
        tryIt: 'Save a baseline, add 5 PSI, and run another pull.',
      }),
      q('dy-afr', 'What is the Air-Fuel Ratio?', 'afr,air fuel,fuel ratio,mixture,rich,lean,petrol', {
        say: "It's the recipe for the bang: how much air goes with the petrol. About 12.6 to 1 makes the most power.",
        simple: "Mix lots of air with a bit of petrol. About 12.6 is yummy!",
        more: "A low number means lots of petrol, which is called rich. A high number means not much petrol, which is called lean. Rich wastes petrol and can pop flames out of the exhaust. Lean runs hot, and with lots of boost it can hurt the engine.",
        tryIt: 'Slide it to 12.6, run a pull, then try 15 and compare.',
      }),
      q('timing', 'What is Ignition Timing?', 'timing,ignition timing,ignition,spark,advance', {
        say: "It's when the spark goes off. The fire takes a tiny moment to grow, so you light it just before the piston gets to the top. Then the push comes at the perfect time.",
        simple: "It's lighting the bang at just the right moment.",
        more: "It's like pushing a friend on a swing. Push at the right time and they fly! Push too early, while they're still coming at you, and you get bumped. A spark that's too early fights the piston, and can cause knock. The engine's computer already picks a careful time. The slider makes the spark that many degrees earlier.",
        tryIt: 'Add a few degrees and run a pull. Keep an eye on Tune Health!',
      }),
      q('knock', 'What does KNOCK RISK mean?', 'knock,knock risk,tune health,health,safe,flames,ping', {
        say: "Uh oh! Knock is when some of the petrol goes bang by itself at the wrong time. It hits the piston like a hammer, and it can break an engine.",
        simple: "The bang happens at the wrong time. Bad for the engine!",
        more: "Squash air a lot and it gets very hot, sometimes hot enough to light the petrol without the spark. To fix it, use less boost, more petrol (a lower AFR), or a later spark (less timing). Real cars have a tiny microphone that listens for knock! When it hears some, the computer makes the spark later, and you lose power. Those are the orange dots on the graph.",
        tryIt: 'Pick Stock and make the timing 6. Run a pull and look for orange dots!',
      }),
      q('lag', 'Why does the power start late?', 'lag,turbo lag,spool,wake up,slow start,low revs', {
        say: "The turbo is a little windmill spun by the exhaust. At low revs there isn't much exhaust, so it has to wait before it can blow hard. That's turbo lag!",
        simple: "The turbo needs a moment to wake up.",
        more: "A small turbo is light, so it spins up early but runs out of puff at high revs. A big turbo is slow to wake up, but it can pump loads of air at the top. Tuners have to choose which one suits the car.",
        tryIt: 'Run Stock and save it, then run Full Race. Compare the left side of the graph.',
      }),
      q('health', 'What do the other Tune Health warnings mean?', 'lean,hot,lean and hot,valve bounce,bounce,rich,warning,black smoke', {
        say: "LEAN & HOT means not enough petrol, so the engine cooks. VALVE BOUNCE means it's spinning too fast for its valves. RICH means too much petrol.",
        simple: "Too hot, too fast, or too much petrol!",
        more: "Springs close the valves. Spin too fast and the springs can't keep up, so the valves bounce, air leaks out and the power falls off a cliff. Race engines have stronger springs. Too much petrol wastes power and makes black smoke.",
        tryIt: 'Pick Stock, slide Redline to 9500 and see what the end of the graph does.',
      }),
      q('baseline', 'What does Save Baseline do?', 'baseline,save baseline,dashed,compare,graph', {
        say: "It keeps your last graph as a dashed line. Then you can change something, run again, and see if you made it better.",
        simple: "It remembers your last go, so you can try to beat it!",
        more: "This is how real engineers work. Test it, change one thing, and test it again. If you change lots of things at once, you won't know which one helped. A fair test only changes one thing!",
        tryIt: 'Run a pull, tap Save Baseline, change just one slider, then run it again.',
      }),
    ],
  },

  'drivetrain-joints': {
    hello: "This is where things spin AND bend! Ask me about the joint you've picked.",
    select: '#jnt-type',
    picks: {
      ujoint: q('p-ujoint', 'How does a universal joint work?', 'universal joint,u joint,ujoint,uj,cardan,cross', {
        say: "Two metal forks hold on to a little cross in the middle. Each fork can tip on the cross, so the shafts can bend and still spin together.",
        simple: "Two forks hold a plus sign, so it can bend and spin!",
        more: "There's a funny catch. When it's bent, the second shaft speeds up and slows down twice every turn, even if the first one is steady! More bend makes it worse. On trucks they often use two joints, lined up so one cancels out the other's wobble.",
        tryIt: 'Make Shaft Bend Angle bigger and watch Speed Ripple grow.',
      }),
      rzeppa: q('p-rzeppa', 'How does the Rzeppa CV joint work?', 'rzeppa cv,rzeppa,ball joint,six ball,6 ball,cage,balls', {
        say: "Six steel balls sit in curvy grooves between two parts. The balls pass the spin across, even when it's bent a lot. And both sides always go at the same speed!",
        simple: "Six balls pass the spin along. Smooth, even when it bends!",
        more: "The secret is the cage, which is the ring with windows in it. It keeps all the balls exactly halfway between the two shafts, so neither side gets ahead. Front-wheel-drive cars use these next to the front wheels, because those wheels have to steer and be driven at the same time. You say it 'ZEP-uh'.",
        tryIt: 'Bend it a lot and check that Speed Ripple stays at 0.',
      }),
      tripod: q('p-tripod', 'How does the tripod joint work?', 'tripod,tulip,roller,rollers,three arm,spider', {
        say: "It has three arms with a roller on each. The rollers slide along three grooves, so the shaft can spin, bend a bit, and slide in and out too.",
        simple: "Three little rollers slide in three slots, so it can stretch!",
        more: "When a wheel goes over a bump, the distance from the gearbox to the wheel changes a tiny bit. So the shaft has to get longer and shorter, and that's this joint's job. Many front-wheel-drive cars have a tripod at the gearbox end and a Rzeppa at the wheel end. Great teamwork!",
        tryIt: 'Move Axial Plunge and watch the rollers slide.',
      }),
      double_cardan: q('p-double', 'How does the double cardan work?', 'double cardan,double,two joints,h yoke', {
        say: "It's two universal joints, one right after the other. The first one makes a speed wobble, and the second one makes the opposite wobble. So they cancel out!",
        simple: "Two joints. One wobbles, the other un-wobbles it!",
        more: "Each joint takes half of the bend, and the piece in the middle joins them together. That middle bit does speed up and slow down, but the shaft at the far end comes out steady. You'll find these on some 4x4s, where the driveshaft has to bend a lot.",
        tryIt: 'Compare its Speed Ripple with the plain Universal Joint at the same angle.',
      }),
      guibo: q('p-guibo', 'How does the guibo flex disc work?', 'guibo,flex disc,rag joint,rubber', {
        say: "It's a thick rubber disc between two shafts. The rubber can bend a little, and it soaks up thumps and shakes, so the ride feels smoother.",
        simple: "A squishy rubber doughnut that soaks up bumps!",
        more: "One shaft is bolted to every other hole, and the second shaft gets the holes in between. So the only thing joining them is rubber! It can only bend a little, and after many years the rubber cracks and has to be changed. You say it 'GWEE-bo'.",
        tryIt: 'Bend it and watch the rubber stretch between the bolts.',
      }),
      slip_yoke: q('p-slip', 'How does the slip yoke work?', 'slip yoke,slip,spline,splines,splined,telescope', {
        say: "One shaft slides inside another, like a telescope. They have long ridges called splines that lock together, so they can slide but still have to spin together.",
        simple: "It slides in and out like a telescope, and still spins!",
        more: "When the back axle goes over a bump, it moves up and down, so the driveshaft has to change length. Without this, it would get jammed or pull out! There's a normal universal joint on the end too, so you still get a speed wobble when it's bent.",
        tryIt: 'Move the Axial Plunge slider in and out.',
      }),
      diff: q('p-diff', 'How does a differential work?', 'differential,diff,ring gear,bevel gear,spider gear,two wheels', {
        say: "In a corner, the outside wheel has further to go than the inside one. The differential is a clever box of gears that turns both wheels, but lets one go faster than the other.",
        simple: "It lets one wheel turn faster than the other, so the car can go round corners.",
        more: "The engine turns the big ring gear (or crown wheel), and that carries a case round with it. Inside, small gears (spider gears, or planet gears) sit between the gears of the two wheels (side gears, or sun gears). Going straight, the small gears just ride round. In a corner they spin too, so one wheel gains exactly what the other loses. That's why left speed + right speed is always twice the ring gear's speed.",
        tryIt: 'Pick Differential, slide Steering and watch the small yellow gears.',
      }),
    },
    questions: [
      q('drivetrain', 'What is a drivetrain?', 'drivetrain,drive train,driveshaft,drive shaft,axle,what is this', {
        say: "It's all the spinny parts that carry power from the engine to the wheels. If one bit is missing, the engine just makes noise and the car goes nowhere!",
        simple: "It's how the spin gets from the engine to the wheels.",
        more: "It goes clutch, gearbox, driveshaft, differential, axles, wheels. The differential is a clever box of gears that lets the outside wheel turn faster in a corner, because it has further to go. The joints in this game are what let all of those shafts bend while they spin.",
      }),
      q('why-bend', 'Why do the joints need to bend?', 'need to bend,why bend,bend,bend angle,angle,why joints,joint,joints', {
        say: "Because wheels move! They bounce over bumps and turn when you steer, but the engine mostly stays still. So the shafts between them have to bend while they spin.",
        simple: "Wheels bounce and turn, so the shafts have to bend.",
        more: "Your arm does this too. Your elbow and wrist let your hand go all over the place while your shoulder stays put. With a straight, stiff shaft and no joints, something would snap at the very first bump.",
        tryIt: 'Slide Shaft Bend Angle from one end to the other while it spins.',
      }),
      q('ripple', 'What is Speed Ripple?', 'ripple,speed ripple,wobble,vibration,output speed,input speed', {
        say: "It's when the second shaft keeps speeding up and slowing down, even though the first one is steady. You'd feel it in a car as a shake.",
        simple: "One side is smooth, but the other goes fast-slow-fast-slow.",
        more: "It happens in a simple universal joint because its cross tips as it goes round. Sometimes that gives the second shaft extra speed, and sometimes less. The number shows how big the change is. At 0 degrees there's none at all, and it grows quickly as you bend more.",
        tryIt: 'Pick the Universal Joint and compare 10 degrees with 40 degrees.',
      }),
      q('df-stuck', 'Why does one wheel on ice get a car stuck?', 'car stuck,car get stuck,car gets stuck,stuck on ice,stuck in mud,stuck in snow,wheel stuck,one wheel,one wheel on ice,wheel spin,wheelspin,spinning wheel,wheel on ice,open differential', {
        say: "An open differential always turns both wheels equally hard. Ice can only take a tiny push before the wheel spins, so the other wheel gets only a tiny push too, even on a good dry road.",
        simple: "The slippy wheel spins, and the grippy wheel gets hardly any push!",
        more: "The most it can pull is two times the grip of the wheel that slips. In this lab, with one wheel on ice, that's about 0.7 kilonewtons, but the 8% hill needs about 1.35. On flat ground the car could still creep away. Many cars now help by braking the spinning wheel, and that sends more push to the other one.",
        tryIt: 'Pick Differential, choose Ice for the left wheel, then try Open and Locked.',
      }),
      q('df-lock', 'What does locking the differential do?', 'lock the diff,lock the differential,locked diff,locked differential,locking diff,locking the differential,locked gears,lock both wheels,diff lock,limited slip,limited-slip,lsd,torque bias', {
        say: "It joins both wheels together, so they must turn at the same speed. Then a wheel with good grip can push, even if the other one is on ice. But in a corner on a dry road the tyres fight each other.",
        simple: "Both wheels turn together. Good in mud, bad in corners!",
        more: "A limited-slip differential is in between. It still lets the wheels turn at different speeds, but it can turn the grippy wheel harder than the slippy one. How many times harder is called the torque bias ratio. Ours is 3, a typical figure. In this lab, if a wheel has no grip at all, 3 times nothing is still nothing! Many real ones have springs inside, so they still give a little push.",
        tryIt: 'Lock it, pick dry roads and slide Steering. How far do the tyres have to slide?',
      }),
      q('cv', 'What does CV mean?', 'cv,cv joint,constant velocity,velocity', {
        say: "CV means 'constant velocity'. That's a fancy way to say 'always the same speed'. Whatever speed goes in comes out, even when the joint is bent.",
        simple: "CV means the same speed on both sides. No wobble!",
        more: "The trick is that the part passing the spin across always stays halfway between the two shafts. It's like a mirror in the middle, so both sides match. In front-wheel-drive cars, the front wheels steer and drive at once, and a wobble there would shake the steering wheel in your hands.",
        tryIt: 'Find a joint that keeps Speed Ripple at 0% when it is bent.',
      }),
      q('plunge', 'What does Axial Plunge do?', 'plunge,axial,axial plunge,slide,longer,shorter', {
        say: "It slides the shaft in and out, so it gets longer or shorter. Real shafts need to do that when a wheel goes over a bump.",
        simple: "It makes the shaft longer or shorter.",
        more: "'Axial' means along the line of the shaft, and 'plunge' means sliding in. When a wheel moves up, it swings on an arm, so it isn't always the same distance from the gearbox. A few millimetres of slide stops the parts from being crushed or pulled apart.",
        tryIt: 'Try it with the Tripod joint, then with the Slip Yoke.',
      }),
    ],
  },
};

// ---------- small talk (typed only) ----------
const WHO_ARE_YOU = /\b(who|what) are you\b(?! (doing|made))|\byour name\b|\bare you (a |an )?(real|robot|human|person|ai|bot|computer|alive)\b/;
const SMALL_TALK = [
  [/^(hi|hiya|hello|hey|yo)\b/, "Hi! Tap a question, or type one about cars."],
  [WHO_ARE_YOU, "I'm Tinker! I'm a gear who lives in this garage. I'm not a real person. I know a bunch of answers about the games here, but I don't know everything."],
  [/^(thanks|thank you|thx|ta|cool|wow|awesome|nice|ok|okay)\b/, "Any time! What do you want to know next?"],
  [/^(bye|goodbye|see ya)\b/, "Bye! Have fun in the garage!"],
  [/\bjoke\b/, "Why did the gear go to bed early? It was worn out!"],
];

const clean = (s) => ` ${s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;

export function createBuiltInBrain() {
  const area = (ctx) => TINKER[ctx.game] || TINKER.hub;
  const listOf = (a) => [...Object.values(a.picks || {}), ...a.questions];
  const picked = (ctx) => area(ctx).picks?.[ctx.pick];

  // the area you are in comes first, so "turbo" on the dyno gives the dyno's answer
  const find = (id, ctx) => [area(ctx), ...Object.values(TINKER)].flatMap(listOf).find((e) => e.id === id);

  function match(text, ctx) {
    const t = clean(text);
    const here = picked(ctx);
    if (here && /\b(what|whats|how) (is|does|s)? ?(this|it|that)( one)?( thing)?( work| do)?\b/.test(t.trim())
      && t.trim().split(' ').length <= 5) return here;
    const exact = [area(ctx), ...Object.values(TINKER)].flatMap(listOf).find((e) => clean(e.question) === t);
    if (exact) return exact;
    let best = null;
    let bestScore = 0;
    for (const a of [area(ctx), ...Object.values(TINKER).filter((x) => x !== area(ctx))]) {
      const bonus = a === area(ctx) ? 0.6 : 0;
      for (const e of listOf(a)) {
        let score = 0;
        for (const k of e.keys) {
          const key = clean(k);
          if (t.includes(key)) score = Math.max(score, key.trim().split(' ').length + key.length / 100);
        }
        if (score && e === here) score += 0.2;
        if (score) score += bonus;
        if (score > bestScore) { best = e; bestScore = score; }
      }
    }
    return best;
  }

  function reply(entry, level) {
    const text = level === 'simple' ? entry.simple : level === 'more' ? entry.more : entry.say;
    return { id: entry.id, level, text, tryIt: level === 'simple' ? '' : entry.tryIt || '', canSimplify: level !== 'simple', canExpand: level !== 'more' };
  }

  return {
    hello: (ctx) => area(ctx).hello,
    selectFor: (game) => TINKER[game]?.select || null,
    // the thing on screen right now first, then the game's questions
    suggest(ctx) {
      const p = picked(ctx);
      return [...(p ? [p] : []), ...area(ctx).questions].map(({ id, question }) => ({ id, question }));
    },
    async ask({ id, text = '', level = 'normal', lastId, ctx }) {
      if (id) return reply(find(id, ctx), level);
      // a child who may need help comes before everything else, then private details
      const first = safetyReply(text);
      if (first) return { text: first };
      const t = clean(text).trim();
      const last = lastId && find(lastId, ctx);
      if (last && /^(simpler|make it simpler|easier|i dont (get|understand)( it| that)?|huh|what)$/.test(t)) return reply(last, 'simple');
      if (last && /^(more|tell me more|go on|why|keep going|bigger answer)$/.test(t)) return reply(last, 'more');
      const raw = text.toLowerCase().replace(/’/g, "'").trim();
      const aboutHim = WHO_ARE_YOU.test(raw); // comes first: "are you a robot" must never get an answer about robots in cars
      const e = aboutHim ? null : match(text, ctx);
      const chat = !e && SMALL_TALK.find(([re]) => re.test(raw));
      const found = e ? reply(e, level) : chat ? { text: chat[1] } : null;
      // the word list misses things, so anything that sounds like home or feelings also gets the way to find help
      const longChat = chat && t.split(' ').length > 2; // "hi" can be the start of something hard to say
      if (found) return soundsPersonal(text) || longChat ? { ...found, text: `${found.text} ${JUST_IN_CASE}` } : found;
      return { text: `Hmm, I don't know that one! I only know about the cars and machines in this garage. Try one of these questions. If the game is stuck, press Help at the top. ${JUST_IN_CASE}`, unknown: true };
    },
  };
}
