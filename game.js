// Pure game rules: no network, no files.
import { randomInt } from 'node:crypto';

export const SPACES = 24; // plus the free one in the middle
const DECK_SIZE = 60; // small enough that boards share plenty of spaces
const MAX_DECK_EVENTS = 12;

export const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Kids never get adults-only actions, and adults never get kids-only ones.
const fits = ({ tags }, person, action) =>
  !(tags.kids.includes(person) ? tags.adultActions : tags.kidActions).includes(action);

const countPairs = (lists) =>
  lists.people.reduce((n, p) => n + lists.actions.filter((a) => fits(lists, p, a)).length, 0);

export const possibleSpaces = (lists) => countPairs(lists) + lists.events.length;

// The deck is the set of spaces in play this round. People take turns so nobody
// is picked on, and the least-used action goes next so the deck stays varied.
export function buildDeck(lists) {
  const { people, actions, events } = lists;
  const pairs = countPairs(lists);
  const deck = shuffle(events)
    .slice(0, pairs ? MAX_DECK_EVENTS : events.length)
    .map((text) => ({ person: null, text }));

  const order = shuffle(people);
  const used = new Map(shuffle(actions).map((a) => [a, 0]));
  const taken = new Map(order.map((p) => [p, new Set()]));
  const size = deck.length + Math.min(pairs, DECK_SIZE - deck.length);
  for (let i = 0; deck.length < size; i++) {
    const person = order[i % order.length];
    let best = null;
    for (const [action, count] of used) {
      if (taken.get(person).has(action) || !fits(lists, person, action)) continue;
      if (best === null || count < used.get(best)) best = action;
    }
    if (best === null) continue; // this person has run out
    taken.get(person).add(best);
    used.set(best, used.get(best) + 1);
    deck.push({ person, text: best });
  }

  // A few leftover events can still be needed to fill a board.
  if (deck.length < SPACES) {
    for (const text of events) {
      if (!deck.some((s) => !s.person && s.text === text)) deck.push({ person: null, text });
    }
  }
  return deck.map((s, id) => ({ id, ...s }));
}

// Returns 24 space ids. Spaces about the player themselves, repeated actions and
// too many spaces about one person are only used when there is nothing else.
export function dealBoard(deck, playerName, calledIds = new Set()) {
  const people = new Set(deck.map((s) => s.person).filter(Boolean));
  const others = [...people].filter((p) => !sameName(p, playerName)).length;
  const perPerson = Math.ceil((SPACES - 4) / Math.max(1, others)) + 1;
  const isSelf = (s) => s.person !== null && sameName(s.person, playerName);
  const picked = [];
  const count = (test) => picked.filter(test).length;

  const pools = shuffle(deck);
  const passes = [
    (s) => !isSelf(s) && !calledIds.has(s.id)
      && !picked.some((p) => p.text === s.text)
      && count((p) => p.person === s.person) < (s.person ? perPerson : 5),
    (s) => !isSelf(s) && !calledIds.has(s.id),
    (s) => !isSelf(s),
    () => true,
  ];
  for (const allowed of passes) {
    for (const s of pools) {
      if (picked.length === SPACES) break;
      if (!picked.includes(s) && allowed(s)) picked.push(s);
    }
  }
  return shuffle(picked).map((s) => s.id);
}

const LINES = [];
for (let i = 0; i < 5; i++) {
  LINES.push([0, 1, 2, 3, 4].map((j) => i * 5 + j));
  LINES.push([0, 1, 2, 3, 4].map((j) => j * 5 + i));
}
LINES.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);

// Boards store 24 ids; cell 12 is free. Lines are lists of cell positions, 0 to 24.
export function finishedLines(board, calledIds) {
  const cells = [...board.slice(0, 12), null, ...board.slice(12)];
  return LINES.filter((line) => line.every((c) => cells[c] === null || calledIds.has(cells[c])));
}
