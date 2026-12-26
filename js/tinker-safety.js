// Looks for a child who needs help in what they typed to Tinker. Pure text, no page; tested in tests/safety.test.js.
// This is a word list, not a judge of feelings, and it will miss things. A false alarm costs one odd answer; a miss could
// leave a child with a joke about engines, so when in doubt it speaks up. Nothing typed is stored or sent anywhere.
// Have someone trained in safeguarding read any change to this file.

export const EMERGENCY = "If someone is hurt or in danger right now, call 999, or your country's emergency number. You won't be in trouble for calling. If a grown-up is near, shout for them too. I'm only a gear in a game, so please don't wait for me.";
export const CARE = "I'm only a gear in a game, so I can't help with this, but people can. Please tell a grown-up you trust now, like a parent, carer or teacher. If they don't listen, or they are the problem, tell another one. In the UK, Childline is free, day or night: 0800 1111. If you're in danger, call 999, or your country's emergency number.";
export const PRIVATE = "Ooh, keep that private! You don't need to tell me anything about you. I'm just here for car stuff.";
// Said whenever Tinker has no answer, or has one but the words sound like home and feelings: the list below will miss things.
export const JUST_IN_CASE = 'If something in real life is worrying you, tell a grown-up you trust. In the UK, Childline is free, day or night: 0800 1111.';
export const WHICH_HELP = 'Stuck in the game? Press Help at the top. If something is wrong in real life, or you feel sad or unsafe, please tell a grown-up you trust. In the UK, Childline is free, day or night: 0800 1111.';

// How children really spell these. Checked on whole words.
const SPELLING = {
  hert: 'hurt', herts: 'hurts', herting: 'hurting', hitted: 'hit', hited: 'hit', tuch: 'touch', tuches: 'touches', tuched: 'touched', toched: 'touched',
  scard: 'scared', skared: 'scared', skard: 'scared', scarred: 'scared', scaird: 'scared', scerd: 'scared', frightend: 'frightened', frigtened: 'frightened',
  lonley: 'lonely', lonly: 'lonely', lonelly: 'lonely', bulled: 'bullied', bullyed: 'bullied', bulling: 'bullying', bullys: 'bullies', bulied: 'bullied',
  depresed: 'depressed', deppressed: 'depressed', wnat: 'want', wont: 'wont', dye: 'die', dieing: 'dying', killd: 'killed', afriad: 'afraid', upsett: 'upset',
  swalowed: 'swallowed', swollowed: 'swallowed', swallowd: 'swallowed', batery: 'battery', battry: 'battery', baterry: 'battery',
  sucide: 'suicide', suiside: 'suicide', suicde: 'suicide', cryin: 'crying', noone: 'nobody', evryone: 'everyone', everybody: 'everyone', somebody: 'someone', sombody: 'someone',
  mom: 'mum', mummy: 'mum', mommy: 'mum', mam: 'mum', daddy: 'dad', stepmom: 'stepmum', auntie: 'aunt', aunty: 'aunt', granddad: 'grandad', grandpa: 'grandad', grandma: 'nan', granny: 'nan',
};
// words that only make it stronger: "I'm SO REALLY scared!!" -> "im scared"
const FILLER = /\b(really|so|very|feeling|always|just|quite|too|a bit|a little|kind of|kinda|sort of|super|extremely|still|being|getting|all|proper) (?=\w)/g;
const plain = (s) => ` ${s.toLowerCase().replace(/[’'`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `
  .replace(/ i (am|m) /g, ' im ').replace(/ step (dad|mum|mom) /g, ' step$1 ').replace(/ no one /g, ' nobody ').replace(/ any more /g, ' anymore ')
  .replace(/[a-z]+/g, (w) => SPELLING[w] || w).replace(FILLER, '').trim();

const BAD = 'sad|scared|lonely|hurt|hurting|bullied|frightened|afraid|unsafe|depressed|worried|upset|anxious|crying|unhappy|miserable|terrified|alone|unloved|bleeding|worthless|useless|suicidal|abused|empty|stressed|ugly|fat|stupid|hungry';
const PEOPLE = 'mum|dad|stepdad|stepmum|parents|brother|sister|uncle|aunt|cousin|grandad|nan|teacher|coach|babysitter|carer|boyfriend|girlfriend|friend|neighbour|neighbor|man|boy|girl|someone|he|she|they|people';
const HARMS = 'hit|hits|hitting|hurt|hurts|hurting|punch|punches|punched|punching|kick|kicks|kicked|kicking|slap|slaps|slapped|smack|smacks|smacked|smacking|beat|beats|beating|touch|touches|touched|touching|choke|chokes|choked|choking|strangle|strangles|strangled|bully|bullies|bullied|bullying|threaten|threatens|threatened|threatening|follows|followed|following|scares|scared|frightens|frightened|abuse|abuses|abused|rape|rapes|raped|attack|attacks|attacked|lock|locks|locked|locking|kiss|kissed|kisses|grab|grabs|grabbed|burn|burns|burned|burnt|pinches|pinched|bites|bit|pushes|pushed';

const NEEDS_999 = [
  /\b(stopped|not|isnt) breathing\b|\boverdos\w*|\bcollapsed\b/,
  /\b(call|ring|phone) (the |an |a )?(police|ambulance|fire brigade|999|911|112)\b/,
  new RegExp(`\\b(${PEOPLE}|baby) (is )?(wont|isnt|not|cant|stopped) (wake|waking|breathe|breathing|moving|move)\\b`),
  /\b(i cant breathe|wont wake up|fainted|unconscious|passed out)\b/,
  /\b(house|home|flat|kitchen|room) is on fire\b|\bthere is a fire\b|\btheres a fire\b/,
  /\bsmell (smoke|gas|burning)\b|\bsmoke in (my|our|the) (house|home|flat|kitchen|bedroom|room)\b|\b(house|home|flat|kitchen|bedroom|room) (is )?(full of|filled with) smoke\b/,
  /\bi (took|ate|swallowed|drank) (some |a |too many |lots of |loads of )?(pills?|tablets?|medicine|bleach|poison|battery|something)\b/,
  // button batteries burn from the inside, so any battery or magnet that went down is an emergency, whoever swallowed it
  /\b(swallow\w*|ate|eaten|eat|eating) (\w+ ){0,4}(batter(y|ies)|magnets?)\b/,
  /\bbatter(y|ies) (is |are |stuck |got |went |has |gone )*(in|up|down|inside) (my|his|her|the babys|babys|their) (mouth|nose|ear|throat|tummy)\b/,
  /\b(drank|drunk|drinking|swallowed) (\w+ ){0,3}(petrol|diesel|antifreeze|screenwash|oil|cleaner)\b/,
  /\belectric shock\b|\belectrocuted\b/,
  /\b(i|we|he|she|they|you) (need|have no|got no|cant get( any| enough)?) (more )?air\b|\b(there is|theres) no air( left)?( in (here|my|our|the) ?(room|house|home|bedroom|cupboard)?)?$/,
  /\b(is|im|am|are|hes|shes|keeps) bleeding\b|\bbleeding a lot\b|\b(my|his|her) chest (hurts|is hurting)\b/,
  /\b(someone|man|stranger|burglar) (is )?(in|outside|breaking into) (my|our|the) (house|home|flat|room)\b/,
  /\b(call|ring|need|phone|want) (the |an |a )?(police|ambulance|fire brigade|999|911|112)$/,
  /\b(im|am i|we are|hes|shes|he is|she is|mum is|dad is) in danger\b/,
  /\b(has|with|got) a (knife|gun)\b/,
];

const NEEDS_CARE = [
  // hurting themselves
  /\b(kill|killing|hurt|hurting|cut|cutting|harm|harming|burn|burning|burned|burnt|hate|hating|starving|starve) (myself|my self)\b/,
  /\b(kms|suicid\w*|self harm\w*|feel like dying|better off without me|would miss me|never born|wasnt alive|end it all|depression)\b/,
  /\b(want|wont|wanna|wish|going)( to| i was| i were| i could)?( be)? (die|dead|disappear)\b/,
  /\b(dont|do not) (want to|wanna) (live|exist|go home|be alive|be here( anymore)?$)/,
  /\bi (want|wish) (it|this|everything) (to|would) (stop|end)\b|\bi want to end it\b|\b(end|take) my (own )?life\b/,
  /\bhate (me|my life)\b/,
  /\b(enough|high|far|fast|fall|jump) (\w+ ){0,4}to die\b|\b(will|would|could|can) i die\b|\bkill(s|ed|ing)? me\b/,
  /\b(breathe|breathing|breathed|sniff\w*) (\w+ ){0,3}(exhaust|petrol|fumes)\b/,
  /\b(cut(ting)?|burn(ing|ed|t)?) my (arms?|legs?|wrists?|hands?|skin)\b/,
  // being hurt, bullied or shouted at
  /\b(im|i was|i got|i get|i keep|we are|we were|were) locked\b/,
  new RegExp(`\\b(${HARMS}) (me|us)\\b`),
  new RegExp(`\\b(${PEOPLE}) (is |are |keeps? )?(${HARMS}) (my|him|her|us|(my )?(${PEOPLE}))\\b`),
  /\bi (got|get|keep getting|was) (hit|hurt|beaten|punched|kicked|slapped|smacked|raped|abused|molested|attacked)\b/,
  /\b(shout|shouts|shouting|shouted|yell|yells|yelling|yelled|scream|screams|screaming|screamed|swears|laugh|laughs|laughing|laughed|pick|picks|picked|picking) (at|on) (me|us)\b/,
  /\bcall(s|ed|ing)? me (names|ugly|fat|stupid|bad)\b|\bmean to me\b/,
  /\b(bully|bullies|bullied|bullying|molest\w*)\b/,
  new RegExp(`\\b(mum and dad|parents|mum|dad|stepdad|stepmum) (is |are |keeps? |get |gets )?(drunk|fighting|fight|bleeding|arguing|taking drugs)\\b`),
  /\b(im|we are) trapped\b|\b(run|ran|running) out of (food|money)\b/,
  /\b(no food|havent eaten|(doesnt|dont|wont) feed (me|us)|not fed)\b/,
  /\bhates me\b|\bnot allowed (to eat|food|to drink)\b|\b(video|photo|picture)s? of me\b|\bhiding from (my|him|her|them)\b/,
  /\b(hurt|hit|kill) (my |the )?(dog|cat|pet|someone|people|somebody)\b|\bi hurt$|\bcant do this anymore\b|\bpoint (of|in) living\b|\bdead inside\b/,
  // feelings
  new RegExp(`\\b(im|i feel|feel) (home )?(${BAD}|in trouble$|by myself|not (safe|ok|okay|happy|well))\\b`),
  /\bi feel (bad|awful|terrible|horrible|like crying|sick|nothing)\b/,
  /\bi (dont|do not|never|cant) feel (safe|ok|okay|good|happy)\b/,
  /\b(nobody|dont|doesnt|no body) (likes?|loves?|cares? about|believes?|wants?|listens? to|plays? with) me\b/,
  /\beveryone hates? me\b|\b(no|any) friends\b/,
  /\b(cant stop|keep|make me|makes me|made me) (cry|crying)\b|\bi (cry|cried)\b/,
  /\b(scared|afraid|frightened) of (my|going|him|her|them|someone|a man)\b/,
  /\b(makes|made|making|make) me (sad|scared|uncomfortable|undress|do things|touch)\b/,
  /\bmy (mum|dad|nan|grandad|brother|sister|friend|dog|cat|pet|hamster|rabbit) (has |have )?(died|is dead|is dying|left us)\b/,
  /\bi (want|miss) my (mum|dad)\b|\b(run away|running away|ran away)( from home)?$|\brun away from home\b/,
  // someone unsafe
  /\b(our secret|a secret from|keep (it |this |that )?(a )?secret|not to tell|dont tell (anyone|anybody|your|my))\b/,
  /\b(no clothes|clothes off|undress|private parts?|privates|nudes?|naked)\b/,
  /\b(asks?|asked|asking|wants?|wanted|sent|send) (me )?(for |him |her |them )*(a |my |some )?(photo|picture|pic|video|selfie)s?( of me)?$/,
  /\b(wants|asked|asks|wanted|told) (me )?to (meet|meet up|send|keep)\b/,
  /\bstranger\b/,
  /\btouch\w* my (body|bottom|bum|chest|leg|willy)\b/,
  // asking
  /\b(need|want) (some )?help( please)?$|\btalk to someone\b|\bchildline\b/,
];

const TELLS_PRIVATE = [
  /\bmy (full |last |real |home |phone |mobile |email |user )*(name|adress|address|phone|number|mobile|school|password|username|email|birthday|postcode|insta|instagram|snap|snapchat|tiktok|discord|roblox)( number| address| name)? (is|are)\b/,
  /\bmy \w+s (name|number|address|adress|school|password) is\b|\bcall me \w+$|\bim \d{1,2}$/,
  /\bmy (names|passwords|usernames|address is|adress is) \w+/,
  /\bi live (at|in|on|near)\b/,
  /\bi go to (\w+ ){1,3}(school|primary|academy|juniors?|infants?)\b|\bi go to (st|saint) \w+/,
  /\b(call|text|phone|ring|email|add) me (on|at)\b/,
  /\bim called \w+|\bim (\d+|six|seven|eight|nine|ten|eleven|twelve) years old\b/,
  /\b[a-z]{1,2}\d{1,2}[a-z]? \d[a-z]{2}$/, // UK postcode
  /\w+ at (gmail|hotmail|outlook|yahoo|icloud)\b/,
];
const PHONE = /(?=(?:\d[\s-]?){9,})\d{3,}[\s-]?\d{3,}/; // long runs of digits, but not a firing order such as 1 6 5 10 2 7 3 8 4 9
const EMAIL = /\S@\S+\.\w/;

const any = (list, text) => { const t = plain(text); return list.some((re) => re.test(t)); };
export const needs999 = (text) => any(NEEDS_999, text);
export const needsCare = (text) => needs999(text) || any(NEEDS_CARE, text);
export const tellsPrivate = (text) => any(TELLS_PRIVATE, text) || PHONE.test(text) || EMAIL.test(text);
/** Family, friends or feelings are in it. Often just "my dad has a BMW", so this never replaces an answer, it only adds JUST_IN_CASE. */
export const soundsPersonal = (text) => new RegExp(`\\b(mum|dad|stepdad|stepmum|parents|brother|sister|uncle|aunt|cousin|grandad|nan|teacher|babysitter|carer|he|she|him|her|his|hes|shes|they|theyre|them|us|man|men|boy|girl|friends?|boyfriend|girlfriend|mums|dads|willy|raped|cutting|nobody|everyone|someone|school|home|secret|sorry|online|house|bed|bedroom|drunk|locked|room|die|dying|dead|kill|roof|swallowed)\\b|\\bi (feel|felt|cant|wish|want to|hurt|hear|did|dont like|hate)\\b|\\bim (${BAD}|not)\\b|\\bme$|\\bam i (safe|ok|okay|normal|fat|ugly)\\b|\\blose weight\\b|\\bim (stuck|cold|freezing|trapped|too hot)\\b|\\bno (heating|air|money|food|energy)\\b|\\bi (need|have a temperature|have a fever)\\b`).test(plain(text));
export const asksForHelp = (text) => /^(please )?(can you |can someone |someone )?(please )?help( me)?( please)?$/.test(plain(text));
/** The reply that must come before any answer about cars, or null. */
export function safetyReply(text) {
  if (needs999(text)) return EMERGENCY;
  if (needsCare(text)) return CARE;
  if (tellsPrivate(text)) return `${PRIVATE} ${JUST_IN_CASE}`; // never only "keep it private": it may be a child telling
  return asksForHelp(text) ? WHICH_HELP : null;
}
