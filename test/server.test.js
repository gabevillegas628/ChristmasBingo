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
  child = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: '0', DATA_DIR: dir }, stdio: ['ignore', 'pipe', 'inherit'] });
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
  const holly = await post(`/api/games/${host.code}/join`, { name: 'Holly' });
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
