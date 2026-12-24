// Starting lists for a new game. Everything here can be changed in the lobby too.

const names = (value) => (value ?? '').split(',').map((n) => n.trim()).filter(Boolean);

// Names come from variables, separated by commas, so they stay out of the code.
// Everyone who joins is added to the list automatically.
export const PEOPLE = names(process.env.FAMILY_NAMES);
export const KIDS = names(process.env.KID_NAMES); // which of those are kids

// All of these read as "<name> <action>".
const ANYONE = [
  'says something sassy',
  'spills a drink',
  "asks when we're eating",
  'sneaks a cookie',
  'sings the wrong lyrics',
  'cheats at a game',
  'shakes a present',
  'cries happy tears',
  'complains about the cold',
  'goes back for thirds',
  'laughs at their own joke',
  'blames someone else',
  'vanishes when dishes start',
  'uses way too much tape',
  "says they're so full",
  'steals the good chair',
  'opens a gift too early',
  'gets tangled in the lights',
  'drums on the table',
  'wears a robe all day',
  'wants a bigger tree',
  'slides across the floor',
];
export const ADULT_ACTIONS = [
  'falls asleep on the couch',
  'burns something',
  'makes us take a group photo',
  "tells a story we've all heard",
  'loses their phone',
  'gives advice nobody asked for',
  'overdoes the decorations',
  'says the turkey is dry',
  'makes a big speech',
  'insists everything is fine',
  'invites one more guest',
  'brings a mystery Jell-O',
  'complains about their boss',
  'says grace way too long',
  'brings up politics',
  'talks about their back',
];
export const KID_ACTIONS = [
  'begs to open one present',
  'skips dinner for dessert',
  "says they're not tired",
  'runs through the house',
  'says "that\'s not fair"',
  'asks for a phone or tablet',
  'asks how long until Santa',
  'has a sugar rush',
  'puts a bow on their head',
  'makes a mess and hides it',
];
export const ACTIONS = [...ANYONE, ...ADULT_ACTIONS, ...KID_ACTIONS];

// Things that happen without a particular person.
export const EVENTS = [
  'Everyone talks at once',
  'A gift has no name tag',
  'Something needs batteries',
  'An ornament breaks',
  'Dinner is late',
  'The doorbell rings',
  'Wrapping paper gets thrown',
  "The lights won't turn on",
  'Someone spots an RV',
  'A squirrel gets mentioned',
  'The tree leans or falls',
  'A pet causes chaos',
  'The neighbors get annoyed',
  'Someone quotes the movie',
];
