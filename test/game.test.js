import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTIONS, ADULT_ACTIONS, KID_ACTIONS, EVENTS } from '../defaults.js';
import { buildDeck, dealBoard, finishedLines, possibleSpaces } from '../game.js';

const PEOPLE = ['Ann', 'Bob', 'Cat', 'Dan', 'Eve', 'Fay', 'Gil', 'Hal'];
const family = { people: PEOPLE, actions: ACTIONS, events: EVENTS, tags: { kids: ['Gil', 'Hal'], adultActions: ADULT_ACTIONS, kidActions: KID_ACTIONS } };
const noTags = { kids: [], adultActions: [], kidActions: [] };

test('boards have 24 different spaces, none about the player', () => {
  for (let i = 0; i < 200; i++) {
    const deck = buildDeck(family);
    for (const name of [...PEOPLE, 'Somebody else']) {
      const board = dealBoard(deck, name.toUpperCase());
      assert.equal(new Set(board).size, 24);
      assert.ok(board.every((id) => deck[id].person !== name));
    }
  }
});

test('boards are full even with the smallest lists', () => {
  const cases = [
    { people: ['A'], actions: ACTIONS.slice(0, 24), events: [] },
    { people: ['A', 'B'], actions: ACTIONS.slice(0, 12), events: [] },
    { people: ['A'], actions: ACTIONS.slice(0, 4), events: Array.from({ length: 20 }, (_, i) => `event ${i}`) },
    { people: [], actions: [], events: Array.from({ length: 24 }, (_, i) => `event ${i}`) },
  ];
  for (const lists of cases) {
    assert.equal(new Set(dealBoard(buildDeck({ ...lists, tags: noTags }), 'A')).size, 24);
  }
});

test('the deck treats people evenly and never repeats a space', () => {
  const deck = buildDeck(family);
  const counts = PEOPLE.map((p) => deck.filter((s) => s.person === p).length);
  assert.ok(Math.max(...counts) - Math.min(...counts) <= 1);
  assert.equal(new Set(deck.map((s) => `${s.person}|${s.text}`)).size, deck.length);
});

test('rows, columns and diagonals count, with the middle free', () => {
  const board = Array.from({ length: 24 }, (_, i) => i);
  const lines = (...ids) => finishedLines(board, new Set(ids)).length;
  assert.equal(lines(0, 1, 2, 3, 4), 1);
  assert.equal(lines(0, 1, 2, 3), 0);
  assert.equal(lines(10, 11, 12, 13), 1); // middle row
  assert.equal(lines(2, 7, 16, 21), 1); // middle column
  assert.equal(lines(0, 6, 17, 23), 1); // diagonal
  assert.equal(lines(4, 8, 15, 19), 1); // other diagonal
  assert.equal(lines(...board), 12);
});

test('kids and adults only get actions that fit them', () => {
  for (let i = 0; i < 100; i++) {
    for (const { person, text } of buildDeck(family)) {
      if (!person) continue;
      const wrong = family.tags.kids.includes(person) ? ADULT_ACTIONS : KID_ACTIONS;
      assert.ok(!wrong.includes(text), `${person} ${text}`);
    }
  }
});

test('the deck stops cleanly when some people have nothing to do', () => {
  const lists = { people: ['A', 'B'], actions: ACTIONS.slice(0, 24), events: [], tags: { kids: ['B'], adultActions: ACTIONS.slice(0, 24), kidActions: [] } };
  assert.equal(possibleSpaces(lists), 24);
  const deck = buildDeck(lists);
  assert.equal(deck.length, 24);
  assert.ok(deck.every((s) => s.person === 'A'));
});
