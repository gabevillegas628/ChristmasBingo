import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bingo-'));
let child;
let base;

async function boot() {
  child = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: '0', DATA_DIR: dir, FAMILY_NAMES: 'Ann,Bob,Timmy', KID_NAMES: 'Timmy' }, stdio: ['ignore', 'pipe', 'inherit'] });
  const [line] = await once(child.stdout, 'data');
  base = `http://127.0.0.1:${/port (\d+)/.exec(line)[1]}`;
}
async function stop() {
  child.kill('SIGTERM');
  await once(child, 'exit');
}
before(boot);
after(async () => { await stop(); fs.rmSync(dir, { recursive: true }); });

async function post(url, body) {
  const res = await fetch(base + url, { method: 'POST', body: JSON.stringify(body) });
  return { status: res.status, ...await res.json() };
}
async function view({ code, token }) {
  const res = await fetch(`${base}/api/games/${code}/stream?token=${token}`);
  let text = '';
  for await (const chunk of res.body) {
    text += Buffer.from(chunk).toString();
    const m = /data: (.*)\n\n/.exec(text);
    if (m) return JSON.parse(m[1]); // leaving the loop closes the stream
  }
}
const act = (who, body) => post(`/api/games/${who.code}/act`, { token: who.token, ...body });

test('a whole game: join, deal, call, bingo, undo, restart, new round', async () => {
  const host = await post('/api/games', { name: 'Nick' });
  assert.equal(host.status, 201);
  assert.equal((await post(`/api/games/${host.code}/join`, { name: 'Holly' })).status, 400);
  for (const text of ['Holly', 'Tardy']) await act(host, { type: 'add', list: 'people', text });
  const holly = await post(`/api/games/${host.code}/join`, { name: 'Holly' });
  const lobby = await (await fetch(`${base}/api/games/${host.code}`)).json();
  assert.deepEqual(lobby.joined, ['Nick', 'Holly']);
  assert.deepEqual(lobby.waiting, ['Ann', 'Bob', 'Timmy', 'Tardy']);
  assert.equal((await post(`/api/games/${host.code}/join`, { name: ' holly ' })).status, 409);
  assert.equal((await post(`/api/games/${host.code}/join`, { name: 'holly', itsMe: true })).token, holly.token);

  assert.equal((await act(holly, { type: 'deal', round: 0 })).status, 403);
  assert.equal((await act(holly, { type: 'add', list: 'actions', text: 'naps' })).status, 403);
  assert.equal((await act(host, { type: 'add', list: 'actions', text: 'naps' })).status, 200);
  assert.equal((await act(host, { type: 'edit', list: 'actions', from: 'naps', text: 'naps again' })).status, 200);
  assert.ok((await view(host)).actions.includes('naps again'));
  assert.equal((await act(holly, { type: 'remove', list: 'actions', text: 'naps' })).status, 403);
  assert.equal((await act(host, { type: 'deal', round: 0 })).status, 200);

  let s = await view(holly);
  assert.equal(s.board.length, 24);
  assert.ok(!JSON.stringify(s).includes(host.token));
  for (const space of s.board.slice(0, 5)) {
    assert.equal((await act(holly, { type: 'call', space: space.id, round: s.round })).status, 200);
  }
  s = await view(holly);
  assert.equal(s.lines.length, 1);
  assert.equal(s.bingos[0].name, 'Holly');

  const g = await view(host);
  const shared = g.board.filter((x) => s.calls.some((c) => c.space === x.id)).length;
  assert.equal(g.players.find((p) => p.name === 'Nick').marks, shared);
  const notMine = s.board.find((x) => !g.board.some((y) => y.id === x.id));
  assert.equal((await act(host, { type: 'call', space: notMine.id, round: 1 })).status, 409);

  await stop();
  await boot();
  assert.equal((await view(holly)).lines.length, 1);

  await act(host, { type: 'undo', space: s.board[0].id, round: 1 });
  assert.equal((await view(holly)).bingos.length, 0);

  // A sample never touches the real round.
  assert.equal((await post(`/api/games/${host.code}/sample`, { token: holly.token })).status, 403);
  const unchanged = await view(host);
  const sample = await post(`/api/games/${host.code}/sample`, { token: host.token });
  assert.equal(sample.board.length, 24);
  assert.ok(sample.board.every((x) => x.person !== sample.name));
  assert.deepEqual(await view(host), unchanged);

  const late = await post(`/api/games/${host.code}/join`, { name: 'Tardy' });
  assert.equal((await view(late)).board.length, 24);

  // Editing during a round leaves the boards alone until the next deal.
  const board = (await view(host)).board;
  await act(host, { type: 'edit', list: 'people', from: 'Holly', text: 'Aunt Holly' });
  assert.deepEqual((await view(host)).board, board);
  await act(host, { type: 'deal', round: 1 });
  await act(host, { type: 'deal', round: 1 }); // a double tap deals once
  s = await view(holly);
  assert.equal(s.round, 2);
  assert.equal(s.calls.length, 0);
  assert.equal(s.players.length, 3);
});

test('bad requests are refused without breaking the server', async () => {
  assert.equal((await post('/api/games', { name: '  ' })).status, 400);
  assert.equal((await post('/api/games/ZZZZZ/join', { name: 'x' })).status, 404);
  assert.equal((await fetch(`${base}/api/games`, { method: 'POST', body: '{nope' })).status, 400);
  assert.equal((await fetch(`${base}/../server.js`)).status, 404);
  assert.equal((await fetch(`${base}/%ff`)).status, 404);
  assert.equal((await fetch(`${base}/health`)).status, 200);
});

test('tags follow edits, and games saved without tags still open', async () => {
  const host = await post('/api/games', { name: 'Nick' });
  let s = await view(host);
  assert.deepEqual(s.tags.kids, ['Timmy']);
  await act(host, { type: 'add', list: 'actions', text: 'brings up taxes', tag: 'adults' });
  await act(host, { type: 'edit', list: 'actions', from: 'brings up taxes', text: 'brings up the news' });
  await act(host, { type: 'edit', list: 'people', from: 'Timmy', text: 'Tim' });
  await act(host, { type: 'tag', list: 'people', text: 'Bob', tag: 'kid' });
  s = await view(host);
  assert.ok(s.tags.adultActions.includes('brings up the news'));
  assert.deepEqual(s.tags.kids, ['Tim', 'Bob']);
  await act(host, { type: 'remove', list: 'people', text: 'Tim' });
  assert.deepEqual((await view(host)).tags.kids, ['Bob']);

  // Turn it into a game saved by the first version, mid-round, with edited lists.
  await act(host, { type: 'deal', round: 0 });
  const board = (await view(host)).board;
  await stop();
  const file = path.join(dir, 'games.json');
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const g of saved) {
    delete g.tags;
    if (g.code === host.code) {
      g.people = ['Nick', 'Timmy', 'Grandpa'];
      g.actions = ['naps', 'burns something'];
    }
  }
  fs.writeFileSync(file, JSON.stringify(saved));
  await boot();
  s = await view(host);
  assert.deepEqual(s.board, board);
  assert.deepEqual(s.people, ['Nick', 'Timmy', 'Grandpa']);
  assert.deepEqual(s.actions, ['naps', 'burns something']);
  assert.deepEqual(s.tags, { kids: ['Timmy'], adultActions: ['burns something'], kidActions: [] });
  await act(host, { type: 'addKidIdeas' });
  s = await view(host);
  assert.equal(s.kidIdeas, 0);
  assert.equal(s.tags.kidActions.length, s.actions.length - 2);
});

test('the host can rename a player, who keeps their board and marks', async () => {
  const host = await post('/api/games', { name: 'Nick' });
  await act(host, { type: 'add', list: 'people', text: "TETE'" });
  const oops = await post(`/api/games/${host.code}/join`, { name: "TETE'" });
  await act(host, { type: 'deal', round: 0 });
  let s = await view(oops);
  const { board, me } = s;
  await act(oops, { type: 'call', space: board[0].id, round: 1 });
  const rename = (who, name, dropOld = true) => act(who, { type: 'rename', player: me.id, name, dropOld });
  assert.equal((await rename(oops, 'Ann')).status, 403);
  assert.equal((await rename(host, 'nick')).status, 400);
  assert.equal((await rename(host, 'Ann')).status, 200);
  s = await view(oops);
  assert.equal(s.me.name, 'Ann');
  assert.deepEqual(s.board, board);
  assert.equal(s.calls[0].byName, 'Ann');
  assert.deepEqual(s.people, ['Ann', 'Bob', 'Timmy', 'Nick']);

  await rename(host, 'Zed', false); // Ann is a real person, so she stays listed
  assert.deepEqual((await view(host)).people, ['Ann', 'Bob', 'Timmy', 'Nick', 'Zed']);
  await rename(host, 'ZED');
  assert.deepEqual((await view(host)).people, ['Ann', 'Bob', 'Timmy', 'Nick', 'ZED']);
  await rename(host, 'Timmy');
  s = await view(host);
  assert.deepEqual(s.people, ['Ann', 'Bob', 'Timmy', 'Nick']);
  assert.deepEqual(s.tags.kids, ['Timmy']);
});
