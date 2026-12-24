// Starting lists for a new game. Everything here can be changed in the lobby too.

// Names come from the FAMILY_NAMES variable, separated by commas, so they stay
// out of the code. Everyone who joins is added to the list automatically.
export const PEOPLE = (process.env.FAMILY_NAMES ?? '').split(',').map((n) => n.trim()).filter(Boolean);

// Read as "<name> <action>".
export const ACTIONS = [
  'says something sassy',
  'spills a drink',
  'falls asleep on the couch',
  'burns something',
  "asks when we're eating",
  'sneaks a cookie',
  'makes us take a group photo',
  "tells a story we've all heard",
  'sings the wrong lyrics',
  'loses their phone',
  'cheats at a game',
  'shakes a present',
  'cries happy tears',
  'complains about the cold',
  'goes back for thirds',
  'gives advice nobody asked for',
  'laughs at their own joke',
  'blames someone else',
  'vanishes when dishes start',
  'uses way too much tape',
  "says they're so full",
  'steals the good chair',
  'opens a gift too early',
  'gets tangled in the lights',
  'overdoes the decorations',
  'says the turkey is dry',
  'makes a big speech',
  'drums on the table',
  'wears a robe all day',
  'insists everything is fine',
  'wants a bigger tree',
  'invites one more guest',
  'brings a mystery Jell-O',
  'slides across the floor',
  'complains about their boss',
  'says grace way too long',
];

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
