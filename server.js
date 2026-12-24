import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, randomInt } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { PEOPLE, KIDS, ACTIONS, ADULT_ACTIONS, KID_ACTIONS, EVENTS } from './defaults.js';
import { SPACES, buildDeck, dealBoard, finishedLines, possibleSpaces, sameName } from './game.js';

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || './data';
const DATA_FILE = path.join(DATA_DIR, 'games.json');
const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const KEEP_MS = 30 * 24 * 60 * 60 * 1000;
const MAX = { games: 2000, players: 40, text: 48, name: 18, people: 40, actions: 150, events: 80 };
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';

class UserError extends Error {
  constructor(message, status = 400, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

// ---------- storage ----------

fs.mkdirSync(DATA_DIR, { recursive: true });
const games = new Map();
if (fs.existsSync(DATA_FILE)) {
  for (const g of JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'))) {
    g.tags ??= makeTags(g); // games saved before kids and adults were told apart
    games.set(g.code, g);
  }
}

let saveTimer = null;
function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = null;
  for (const [code, g] of games) if (Date.now() - g.updatedAt > KEEP_MS) games.delete(code);
  fs.writeFileSync(`${DATA_FILE}.tmp`, JSON.stringify([...games.values()]));
  fs.renameSync(`${DATA_FILE}.tmp`, DATA_FILE);
}
function changed(game) {
  game.updatedAt = Date.now();
  saveTimer ??= setTimeout(saveNow, 300);
  broadcast(game);
}

// ---------- helpers ----------

const clean = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max).trim();

function cleanList(value, max, maxItems, fallback) {
  if (!Array.isArray(value)) return [...fallback];
  const out = [];
  for (const item of value) {
    const text = clean(item, max);
    if (text && !out.some((o) => sameName(o, text)) && out.length < maxItems) out.push(text);
  }
  return out;
}

// Tags say who is a kid and which actions are only for one group. Anything
// untagged is an adult, or an action for anyone.
function makeTags({ people, actions }, given) {
  const pick = (items, wanted) => items.filter((i) => wanted.some((w) => sameName(String(w), i)));
  const chosen = (key, fallback) => (Array.isArray(given?.[key]) ? given[key].slice(0, 200) : fallback);
  const adultActions = pick(actions, chosen('adultActions', ADULT_ACTIONS));
  return {
    kids: pick(people, chosen('kids', KIDS)),
    adultActions,
    kidActions: pick(actions, chosen('kidActions', KID_ACTIONS)).filter((a) => !adultActions.includes(a)),
  };
}

const TAG_LISTS = {
  people: { adult: null, kid: 'kids' },
  actions: { anyone: null, adults: 'adultActions', kids: 'kidActions' },
};
function setTag(game, list, text, tag) {
  const options = TAG_LISTS[list];
  if (!options) return;
  for (const key of Object.values(options)) {
    if (key) game.tags[key] = game.tags[key].filter((t) => t !== text);
  }
  const key = Object.hasOwn(options, tag) ? options[tag] : null;
  if (key) game.tags[key].push(text);
}

function newCode() {
  let code;
  do code = Array.from({ length: 5 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
  while (games.has(code));
  return code;
}

function requireName(value) {
  const name = clean(value, MAX.name);
  if (!name) throw new UserError('Type your name first.');
  return name;
}

function addPlayer(game, name) {
  const player = { id: randomBytes(6).toString('hex'), token: randomBytes(18).toString('hex'), name, board: null };
  game.players.push(player);
  if (!game.people.some((p) => sameName(p, name)) && game.people.length < MAX.people) {
    game.people.push(name);
    if (KIDS.some((k) => sameName(k, name))) setTag(game, 'people', name, 'kid');
  }
  if (game.status === 'playing') player.board = dealBoard(game.deck, name, calledIds(game));
  return player;
}

const calledIds = (game) => new Set(game.calls.map((c) => c.space));

function updateBingos(game) {
  const called = calledIds(game);
  for (const p of game.players) {
    const has = p.board && finishedLines(p.board, called).length > 0;
    const index = game.bingos.findIndex((b) => b.player === p.id);
    if (has && index < 0) game.bingos.push({ player: p.id, name: p.name, at: Date.now() });
    if (!has && index >= 0) game.bingos.splice(index, 1);
  }
}

const missingKidIdeas = (game) => KID_ACTIONS.filter((k) => !game.actions.some((a) => sameName(a, k)));

// What one player is allowed to see. Tokens never leave this file except to their owner.
function viewFor(game, me) {
  const called = calledIds(game);
  return {
    code: game.code,
    status: game.status,
    round: game.round,
    me: { id: me.id, name: me.name, host: me.id === game.host },
    people: game.people,
    actions: game.actions,
    events: game.events,
    tags: game.tags,
    kidIdeas: missingKidIdeas(game).length,
    enough: possibleSpaces(game) >= SPACES,
    board: me.board?.map((id) => game.deck[id]) ?? null,
    lines: me.board ? finishedLines(me.board, called) : [],
    calls: game.calls.map((c) => ({
      ...c,
      ...game.deck[c.space],
      canUndo: c.by === me.id || me.id === game.host,
    })),
    bingos: game.bingos,
    players: game.players.map((p) => ({
      id: p.id,
      name: p.name,
      host: p.id === game.host,
      marks: p.board ? p.board.filter((id) => called.has(id)).length : 0,
      lines: p.board ? finishedLines(p.board, called).length : 0,
    })),
  };
}

// ---------- live updates ----------

const streams = new Map(); // code -> Set of { res, playerId }

const send = (res, data) => res.write(`data: ${JSON.stringify(data)}\n\n`);

function broadcast(game) {
  for (const s of streams.get(game.code) ?? []) {
    const player = game.players.find((p) => p.id === s.playerId);
    if (player) send(s.res, viewFor(game, player));
    else {
      send(s.res, { removed: true });
      s.res.end();
    }
  }
}
setInterval(() => {
  for (const set of streams.values()) for (const s of set) s.res.write(': hi\n\n');
}, 20000).unref();

function openStream(req, res, game, player) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 1500\n\n');
  const entry = { res, playerId: player.id };
  if (!streams.has(game.code)) streams.set(game.code, new Set());
  streams.get(game.code).add(entry);
  res.on('close', () => {
    const set = streams.get(game.code);
    set?.delete(entry);
    if (set?.size === 0) streams.delete(game.code);
  });
  send(res, viewFor(game, player));
}

// ---------- actions ----------

const LISTS = {
  people: { max: MAX.name, items: MAX.people },
  actions: { max: MAX.text, items: MAX.actions },
  events: { max: MAX.text, items: MAX.events },
};

function act(game, me, body) {
  const isHost = me.id === game.host;
  const hostOnly = () => {
    if (!isHost) throw new UserError('Only the host can do that.', 403);
  };
  const during = (status) => {
    if (game.status !== status) throw new UserError('The game has moved on. Your screen will catch up.', 409);
  };
  const list = Object.hasOwn(LISTS, body.list ?? '') ? body.list : null;

  switch (body.type) {
    case 'add':
    case 'edit': {
      hostOnly();
      if (!list) throw new UserError('Unknown list.');
      const text = clean(body.text, LISTS[list].max);
      if (!text) throw new UserError('Type something first.');
      const at = body.type === 'edit' ? game[list].indexOf(body.from) : game[list].length;
      if (at < 0) throw new UserError('That one was already changed.', 409);
      if (game[list].some((t, i) => i !== at && sameName(t, text))) throw new UserError('That one is already on the list.');
      if (at >= LISTS[list].items) throw new UserError('That list is full.');
      game[list][at] = text;
      if (body.type === 'add') setTag(game, list, text, body.tag);
      else {
        for (const key of Object.keys(game.tags)) {
          if (Object.values(TAG_LISTS[list] ?? {}).includes(key)) {
            game.tags[key] = game.tags[key].map((t) => (t === body.from ? text : t));
          }
        }
      }
      break;
    }
    case 'remove': {
      hostOnly();
      if (!list) throw new UserError('Unknown list.');
      game[list] = game[list].filter((t) => t !== body.text);
      setTag(game, list, body.text, null);
      break;
    }
    case 'tag': {
      hostOnly();
      if (!list || !game[list].includes(body.text)) throw new UserError('That one was already changed.', 409);
      setTag(game, list, body.text, body.tag);
      break;
    }
    case 'addKidIdeas': {
      hostOnly();
      for (const text of missingKidIdeas(game)) {
        if (game.actions.length >= MAX.actions) break;
        game.actions.push(text);
        setTag(game, 'actions', text, 'kids');
      }
      break;
    }
    // Also deals a fresh round while one is running. The deck is a copy, so
    // editing the lists never changes boards that are already out.
    case 'deal': {
      hostOnly();
      if (body.round !== game.round) return;
      if (possibleSpaces(game) < SPACES) throw new UserError('Add more people or things to fill a board.');
      game.deck = buildDeck(game);
      game.calls = [];
      game.bingos = [];
      game.round += 1;
      game.status = 'playing';
      for (const p of game.players) p.board = dealBoard(game.deck, p.name);
      break;
    }
    case 'call': {
      during('playing');
      if (body.round !== game.round || !me.board?.includes(body.space)) {
        throw new UserError('That window is not on your house.', 409);
      }
      if (calledIds(game).has(body.space)) return;
      game.calls.push({ space: body.space, by: me.id, byName: me.name, at: Date.now() });
      updateBingos(game);
      break;
    }
    case 'undo': {
      during('playing');
      const call = game.calls.find((c) => c.space === body.space);
      if (!call || body.round !== game.round) return;
      if (call.by !== me.id && !isHost) throw new UserError(`Only ${call.byName} or the host can undo that.`, 403);
      game.calls = game.calls.filter((c) => c !== call);
      updateBingos(game);
      break;
    }
    // Players are known by id and token, so a new name changes nothing on their phone.
    case 'rename': {
      hostOnly();
      const player = game.players.find((p) => p.id === body.player);
      if (!player) throw new UserError('That player has left.', 409);
      const name = requireName(body.name);
      if (game.players.some((p) => p !== player && sameName(p.name, name))) {
        throw new UserError(`${name} is already playing.`);
      }
      const listed = game.people.some((p) => sameName(p, name));
      const at = game.people.findIndex((p) => sameName(p, player.name));
      if (at >= 0 && (body.dropOld === true || sameName(player.name, name))) {
        const old = game.people[at];
        const wasKid = game.tags.kids.includes(old);
        setTag(game, 'people', old, null);
        if (listed && !sameName(old, name)) game.people.splice(at, 1);
        else {
          game.people[at] = name;
          if (wasKid || KIDS.some((k) => sameName(k, name))) setTag(game, 'people', name, 'kid');
        }
      } else if (!listed && game.people.length < MAX.people) {
        game.people.push(name);
        if (KIDS.some((k) => sameName(k, name))) setTag(game, 'people', name, 'kid');
      }
      player.name = name;
      for (const c of game.calls) if (c.by === player.id) c.byName = name;
      for (const b of game.bingos) if (b.player === player.id) b.name = name;
      break;
    }
    case 'kick': {
      hostOnly();
      if (body.player === game.host) throw new UserError('The host has to stay.');
      game.players = game.players.filter((p) => p.id !== body.player);
      game.bingos = game.bingos.filter((b) => b.player !== body.player);
      break;
    }
    default:
      throw new UserError('Unknown action.');
  }
  changed(game);
}

// ---------- http ----------

async function readBody(req) {
  let raw = '';
  req.setEncoding('utf8');
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 50000) throw new UserError('That is too much text.', 413);
  }
  try {
    const body = JSON.parse(raw || '{}');
    if (body && typeof body === 'object') return body;
  } catch { /* handled below */ }
  throw new UserError('Could not read that.');
}

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

async function api(req, res, url) {
  const [, , root, rawCode, verb] = url.pathname.split('/');
  if (root !== 'games') throw new UserError('Not found.', 404);

  if (!rawCode) {
    if (req.method !== 'POST') throw new UserError('Not found.', 404);
    const body = await readBody(req);
    const name = requireName(body.name);
    if (games.size >= MAX.games) throw new UserError('Too many games right now. Try again later.', 503);
    const game = {
      code: newCode(),
      status: 'lobby',
      round: 0,
      people: cleanList(body.people, MAX.name, MAX.people, PEOPLE),
      actions: cleanList(body.actions, MAX.text, MAX.actions, ACTIONS),
      events: cleanList(body.events, MAX.text, MAX.events, EVENTS),
      players: [],
      deck: [],
      calls: [],
      bingos: [],
    };
    game.tags = makeTags(game, body.tags);
    const host = addPlayer(game, name);
    game.host = host.id;
    games.set(game.code, game);
    changed(game);
    return json(res, 201, { code: game.code, token: host.token });
  }

  const game = games.get(rawCode.toUpperCase());
  if (!game) throw new UserError('No game with that code. Check the letters and try again.', 404);

  if (req.method === 'GET' && !verb) {
    const joined = game.players.map((p) => p.name);
    const waiting = game.people.filter((n) => !joined.some((j) => sameName(j, n)));
    return json(res, 200, { code: game.code, host: game.players.find((p) => p.id === game.host).name, waiting, joined });
  }
  if (req.method === 'GET' && verb === 'qr.svg') {
    const proto = req.headers['x-forwarded-proto']?.split(',')[0] ?? 'http';
    const svg = await QRCode.toString(`${proto}://${req.headers.host}/${game.code}`, {
      type: 'svg', margin: 2, color: { dark: '#10233a', light: '#ffffff' },
    });
    res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
    return res.end(svg);
  }
  if (req.method === 'GET' && verb === 'stream') {
    const player = game.players.find((p) => p.token === url.searchParams.get('token'));
    if (!player) {
      // A plain event, because EventSource hides HTTP errors from the page.
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
      send(res, { removed: true });
      return res.end();
    }
    return openStream(req, res, game, player);
  }
  if (req.method === 'POST' && verb === 'join') {
    const body = await readBody(req);
    const name = requireName(body.name);
    const existing = game.players.find((p) => sameName(p.name, name));
    if (existing) {
      if (body.itsMe !== true) throw new UserError(`${existing.name} is already playing.`, 409, { taken: existing.name });
      return json(res, 200, { code: game.code, token: existing.token });
    }
    if (game.players.length >= MAX.players) throw new UserError('This game is full.');
    // Joining is by picking from the host's list, so names on boards always match.
    const listed = game.people.find((p) => sameName(p, name));
    if (!listed) throw new UserError('That name is not on the list. Refresh the page and pick yours.');
    const player = addPlayer(game, listed);
    changed(game);
    return json(res, 201, { code: game.code, token: player.token });
  }
  if (req.method === 'POST' && verb === 'act') {
    const body = await readBody(req);
    const player = game.players.find((p) => p.token === body.token);
    if (!player) throw new UserError('You are not in this game.', 403);
    act(game, player, body);
    return json(res, 200, { ok: true });
  }
  // A made-up card from the current lists. Nothing is saved, so real boards stay as they are.
  if (req.method === 'POST' && verb === 'sample') {
    const body = await readBody(req);
    const player = game.players.find((p) => p.token === body.token);
    if (player?.id !== game.host) throw new UserError('Only the host can do that.', 403);
    if (possibleSpaces(game) < SPACES) throw new UserError('Add more people or things to fill a board.');
    const name = game.people.length ? game.people[randomInt(game.people.length)] : player.name;
    const deck = buildDeck(game);
    return json(res, 200, { name, board: dealBoard(deck, name).map((id) => deck[id]) });
  }
  throw new UserError('Not found.', 404);
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};
const files = new Map();
for (const entry of fs.readdirSync(PUBLIC, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const full = path.join(entry.parentPath, entry.name);
  files.set(`/${path.relative(PUBLIC, full).split(path.sep).join('/')}`, fs.readFileSync(full));
}

function serveFile(req, res, pathname) {
  const isPage = pathname === '/' || /^\/[a-z]{5}\/?$/i.test(pathname);
  const name = isPage ? '/index.html' : pathname;
  const body = files.get(name);
  if (!body) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    return res.end('Not found');
  }
  const ext = path.extname(name);
  res.writeHead(200, {
    'Content-Type': TYPES[ext] ?? 'application/octet-stream',
    'Cache-Control': ext === '.woff2' ? 'public, max-age=31536000' : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/health') return json(res, 200, { ok: true });
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    serveFile(req, res, url.pathname);
  } catch (err) {
    if (!(err instanceof UserError)) console.error(err);
    if (res.headersSent) return res.end();
    json(res, err.status ?? 500, { error: err instanceof UserError ? err.message : 'Something broke. Try again.', ...err.extra });
  }
});
server.listen(PORT, () => console.log(`Christmas bingo on port ${server.address().port}, saving to ${DATA_DIR}`));

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    saveNow();
    process.exit(0);
  });
}
