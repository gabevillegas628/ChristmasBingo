const app = document.getElementById('app');
const sheet = document.getElementById('sheet');
const snowCanvas = document.getElementById('snow');
const toastEl = document.getElementById('toast');

// ---------- small helpers ----------

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

const store = {
  get(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode: play on without it */ }
  },
  remove(key) {
    try { localStorage.removeItem(key); } catch { /* same */ }
  },
};

async function post(url, body) {
  let res;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Error('No connection. Try again in a moment.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something broke. Try again.'), data);
  return data;
}

let toastTimer;
function toast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3200);
}

const spaceText = (s) => (s.person ? `${s.person} ${s.text}` : s.text);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function svg(markup) {
  const t = document.createElement('template');
  t.innerHTML = markup;
  return t.content.firstElementChild;
}
// Bulbs hang along both eaves. They come on with the rest of the house.
const eaves = Array.from({ length: 27 }, (_, i) => {
  const x = 18 + i * 14;
  const y = 80 - (1 - Math.abs(x - 200) / 191) * 57;
  return `<circle class="bulb${i % 2 ? ' odd' : ''}" cx="${x}" cy="${y.toFixed(1)}" r="3.2"/>`;
}).join('');
const roof = () => svg(`<svg class="roof" viewBox="0 0 400 84" aria-hidden="true">
  <path class="chimney" d="M300 14h30v44h-30z"/><path d="M295 8h40v10h-40z" fill="#f3f7f6"/>
  <path class="gable" d="M9 85V74L200 16l191 58v11z"/>
  <path d="M200 4 2 62c-4 9 4 14 12 10 9 5 16 0 22-6 8 5 16 1 21-6 9 4 17 0 22-7 9 4 16 0 21-7 9 4 16 0 22-7 8 4 16 0 21-6 9 4 17 0 23-7 8 3 14 1 34-7 20 8 26 10 34 7 6 7 14 11 23 7 5 6 13 10 21 6 6 7 13 11 22 7 5 7 12 11 21 7 5 7 13 11 22 7 5 7 13 11 21 6 6 6 13 11 22 6 8 4 16-1 12-10z" fill="#f3f7f6"/>${eaves}</svg>`);
// The family wagon, with a tree that is far too big for it.
const wagon = () => svg(`<svg class="wagon" viewBox="0 0 170 74" aria-hidden="true">
  <path d="M4 20l24-15 8 7 20-10 8 7 22-8 8 8 24-7 10 10 34 8-34 8-10 9-24-6-8 7-22-7-8 7-20-9-8 6z" fill="#2f7d5b"/>
  <path d="M10 20h140M40 20l-10-8M40 20l-10 8M66 20 56 11M66 20l-10 9M94 20l-10-9M94 20l-10 9M120 20l-9-8M120 20l-9 8" stroke="#1f5e43" stroke-width="2.5" fill="none"/>
  <path d="M34 33h70l20 17h30c6 0 8 3 8 8v7H22V46z" fill="#7d9a63"/>
  <path d="M40 37h18v12H33zM62 37h18v12H62zM84 37h18l14 12H84z" fill="#16304c"/>
  <path d="M22 52h122v8H22z" fill="#a06a3a"/><path d="M22 56h122" stroke="#7b4d26" stroke-width="1"/>
  <circle cx="157" cy="56" r="3.5" fill="#ffcb5e"/>
  <circle cx="48" cy="64" r="9" fill="#0c1b2e"/><circle cx="48" cy="64" r="4" fill="#b4c6d6"/>
  <circle cx="132" cy="64" r="9" fill="#0c1b2e"/><circle cx="132" cy="64" r="4" fill="#b4c6d6"/></svg>`);
const house = (windows, lightsOn, attrs = {}) => h('div', { class: `house${lightsOn ? ' on' : ''}`, ...attrs },
  roof(), h('div', { class: 'grid' }, windows), h('div', { class: 'ground' }, wagon()));
const wreath = () => svg(`<svg viewBox="0 0 48 48" role="img" aria-label="Free space">
  <circle cx="24" cy="23" r="14" fill="none" stroke="#2f7d5b" stroke-width="9"/>
  <circle cx="24" cy="23" r="14" fill="none" stroke="#1f5e43" stroke-width="9" stroke-dasharray="2.5 5"/>
  <g fill="#c23a2e"><circle cx="13" cy="15" r="2.4"/><circle cx="35" cy="15" r="2.4"/><circle cx="24" cy="9" r="2.4"/><circle cx="11" cy="28" r="2.4"/><circle cx="37" cy="28" r="2.4"/>
  <path d="m24 37-11-6v13zM24 37l11-6v13z"/><circle cx="24" cy="37" r="3.4" fill="#99281f"/></g></svg>`);

// ---------- sheet ----------

function openSheet(...content) {
  sheet.replaceChildren(h('div', { class: 'stack' }, content));
  if (!sheet.open) sheet.showModal();
}
const closeSheet = () => sheet.open && sheet.close();
sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });

function confirmSheet({ title, body, yes, action }) {
  openSheet(
    h('h2', {}, title),
    body && h('p', {}, body),
    h('button', { class: 'btn', onclick: () => { closeSheet(); action(); } }, yes),
    h('button', { class: 'btn quiet', onclick: closeSheet }, 'Cancel'),
  );
}

// ---------- front page ----------

const keyFor = (code) => `bingo:${code}`;

function enter({ code, token }) {
  store.set(keyFor(code), token);
  history.pushState(null, '', `/${code}`);
  route();
}

function nameField() {
  return h('input', { id: 'name', maxlength: 18, autocomplete: 'given-name', autocapitalize: 'words', placeholder: 'What the family calls you', value: store.get('bingo-name') });
}

function submitter(error, button, work) {
  return async (e) => {
    e.preventDefault();
    error.textContent = '';
    button.disabled = true;
    try { await work(); } catch (err) { error.textContent = err.message; } finally { button.disabled = false; }
  };
}

function welcome(...content) {
  const litCells = [1, 5, 8, 12, 16, 18, 19, 23];
  const windows = Array.from({ length: 25 }, (_, i) => h('div', { class: `window${litCells.includes(i) ? ' lit' : ''}` }));
  app.replaceChildren(h('div', { class: 'welcome' },
    house(windows, true, { 'aria-hidden': 'true' }),
    h('h1', {}, 'Fun Old-Fashioned Family Bingo'),
    content,
  ));
}

function showHome() {
  const name = nameField();
  const error = h('p', { class: 'error', role: 'alert' });
  const create = h('button', { class: 'btn' }, 'Start a new game');
  const code = h('input', { id: 'code', class: 'code-input', maxlength: 5, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'Five-letter code' });
  const codeError = h('p', { class: 'error', role: 'alert' });
  const join = h('button', { class: 'btn quiet' }, 'Join that game');

  welcome(
    h('p', { class: 'lead' }, 'Everyone gets a house full of things the family might do tonight. Spot one, light the window. Get five in a row and the whole house lights up.'),
    h('form', {
      class: 'stack',
      onsubmit: submitter(error, create, async () => {
        const lists = store.get('bingo-lists') ?? {};
        const made = await post('/api/games', { name: name.value, ...lists });
        store.set('bingo-name', name.value.trim());
        enter(made);
      }),
    }, h('div', {}, h('label', { for: 'name' }, 'Your name'), name), error, create),
    h('hr', { class: 'divider', style: 'margin:26px 0' }),
    h('form', {
      class: 'stack',
      onsubmit: submitter(codeError, join, async () => {
        const value = code.value.trim().toUpperCase();
        if (!/^[A-Z]{5}$/.test(value)) throw new Error('The code is five letters.');
        const res = await fetch(`/api/games/${value}`);
        if (!res.ok) throw new Error((await res.json()).error);
        history.pushState(null, '', `/${value}`);
        route();
      }),
    }, h('div', {}, h('label', { for: 'code' }, 'Already have a code?'), code), codeError, join),
  );
}

let joinTimer = null;

async function showJoin(code) {
  clearTimeout(joinTimer);
  const load = async () => {
    const res = await fetch(`/api/games/${code}`);
    const info = await res.json();
    if (!res.ok) throw new Error(info.error);
    return info;
  };
  let info;
  try { info = await load(); } catch (err) {
    welcome(h('div', { class: 'stack' },
      h('p', { class: 'lead' }, err.message),
      h('button', { class: 'btn', onclick: () => { history.pushState(null, '', '/'); route(); } }, 'Go to the front page')));
    return;
  }

  const join = async (name, itsMe) => {
    try {
      const joined = await post(`/api/games/${code}/join`, { name, itsMe });
      clearTimeout(joinTimer);
      store.set('bingo-name', name);
      enter(joined);
    } catch (err) {
      toast(err.message);
      showJoin(code);
    }
  };
  const nameButton = (name, joined) => h('button', {
    class: `name${joined ? ' joined' : ''}`,
    onclick: () => confirmSheet(joined ? {
      title: `${name} already joined`,
      body: 'If that is you on another phone or browser, you can pick up the same board here. If not, go back and pick your own name.',
      yes: `I’m ${name}`,
      action: () => join(name, true),
    } : { title: `Join as ${name}?`, yes: `Yes, I’m ${name}`, action: () => join(name, false) }),
  }, name, joined && h('small', {}, 'Joined'));

  const names = h('div', { class: 'names' });
  const fill = () => names.replaceChildren(
    ...info.waiting.map((n) => nameButton(n, false)),
    ...info.joined.map((n) => nameButton(n, true)),
  );
  fill();
  welcome(
    h('p', { class: 'lead' }, `${info.host} is hosting. Spot the family being themselves, light five windows in a row, and the whole house lights up.`),
    h('h2', { style: 'margin-bottom:12px' }, 'Who are you?'),
    names,
    h('p', { class: 'hint muted' }, `Not on the list? Ask ${info.host} to add you, and your name will show up here.`),
  );
  // Keep the list fresh while people decide.
  const refresh = async () => {
    if (!names.isConnected) return;
    try {
      const next = await load();
      if (JSON.stringify(next) !== JSON.stringify(info)) { info = next; fill(); }
    } catch { /* try again next time */ }
    if (names.isConnected) joinTimer = setTimeout(refresh, 4000);
  };
  joinTimer = setTimeout(refresh, 4000);
}

// ---------- live game ----------

let live = null; // { code, token, source, state, online, settings }
let rendering = false;

function leaveLive() {
  live?.source?.close();
  live = null;
}

function connect() {
  const mine = live;
  mine.source?.close();
  mine.source = new EventSource(`/api/games/${mine.code}/stream?token=${mine.token}`);
  mine.source.onmessage = (e) => {
    if (mine !== live) return;
    const next = JSON.parse(e.data);
    if (next.removed) {
      store.remove(keyFor(mine.code));
      leaveLive();
      closeSheet();
      showJoin(mine.code);
      return;
    }
    const before = mine.state;
    mine.state = next;
    mine.online = true;
    if (before && before.round !== next.round) mine.settings = false;
    if (next.me.host) store.set('bingo-lists', { people: next.people, actions: next.actions, events: next.events, tags: next.tags });
    render(before);
    if (before) announce(before, next);
  };
  mine.source.onerror = () => {
    if (mine !== live) return;
    if (mine.online !== false) { mine.online = false; if (mine.state) render(mine.state); }
    if (mine.source.readyState === EventSource.CLOSED) setTimeout(() => mine === live && connect(), 2000);
  };
}
// Phones drop the connection when locked, so pick it up again on return.
document.addEventListener('visibilitychange', () => { if (!document.hidden && live) connect(); });
window.addEventListener('pageshow', (e) => { if (e.persisted && live) connect(); });

async function act(body) {
  try {
    await (live.pending = post(`/api/games/${live.code}/act`, { token: live.token, ...body }));
    return true;
  } catch (err) {
    toast(err.message);
    return false;
  }
}

function announce(before, now) {
  if (before.me.name !== now.me.name) {
    store.set('bingo-name', now.me.name);
    toast(`Your name is now ${now.me.name}.`);
  }
  if (before.round !== now.round || before.status !== now.status) {
    closeSheet();
    window.scrollTo(0, 0);
    if (before.status === 'playing') toast('New boards! Everyone starts fresh.');
    return;
  }
  if (now.status === 'playing' && !cardOpened(now)) return; // no spoilers before the note
  const newWins = now.bingos.filter((b) => !before.bingos.some((o) => o.player === b.player));
  if (newWins.length) {
    const mine = newWins.some((b) => b.player === now.me.id);
    const names = newWins.map((b) => (b.player === now.me.id ? 'You' : b.name));
    openSheet(
      h('h2', { class: 'big' }, 'Bingo!'),
      h('p', { class: 'center' }, `${names.join(' and ')} got five in a row${before.bingos.length ? '' : ' first'}.`),
      mine && h('p', { class: 'center' }, 'Your whole house is lit. Somebody check the breaker.'),
      h('button', { class: 'btn', onclick: closeSheet }, 'Keep playing'),
    );
    if (mine || !before.bingos.length) snowfall();
    return;
  }
  const newCalls = now.calls.filter((c) => c.by !== now.me.id && !before.calls.some((o) => o.space === c.space));
  if (newCalls.length) {
    const c = newCalls.at(-1);
    const onMine = now.board?.some((s) => s.id === c.space);
    toast(`${c.byName} spotted: ${spaceText(c)}${onMine ? '. It lit your window too!' : ''}`);
  }
}

function render(before) {
  const s = live.state;
  // Keep half-typed text and the cursor when somebody else's update arrives.
  const typing = [...app.querySelectorAll('input[data-keep]')]
    .filter((i) => i.value !== i.defaultValue || i === document.activeElement)
    .map((i) => ({ key: i.dataset.keep, value: i.value, focused: i === document.activeElement, caret: i.selectionStart }));
  const screen = live.settings ? settings(s) : s.status === 'lobby' ? lobby(s) : cardOpened(s) ? game(s, before) : closedCard(s);
  rendering = true;
  app.replaceChildren(
    ...(live.online === false ? [h('p', { class: 'offline', role: 'status' }, 'Reconnecting…')] : []),
    ...screen,
  );
  rendering = false;
  for (const { key, value, focused, caret } of typing) {
    const input = app.querySelector(`input[data-keep="${CSS.escape(key)}"]`);
    if (!input) continue;
    input.value = value;
    if (focused) {
      input.focus({ preventScroll: true });
      input.setSelectionRange(caret, caret);
    }
  }
}

// ---------- lobby ----------

async function share(code) {
  const url = `${location.origin}/${code}`;
  if (navigator.share) {
    try { await navigator.share({ title: 'Fun Old-Fashioned Family Bingo', text: 'Join our Christmas Eve bingo:', url }); return; } catch (err) {
      if (err.name === 'AbortError') return;
    }
  }
  try { await navigator.clipboard.writeText(url); toast('Link copied. Paste it in the family chat.'); } catch { toast(url); }
}

// ---------- host settings ----------

function openSettings(open) {
  closeSheet();
  live.settings = open;
  render(live.state);
  window.scrollTo(0, 0);
}

// Each tag button steps to the next option when tapped.
const TAGS = {
  people: [['adult', 'Adult'], ['kid', 'Kid']],
  actions: [['anyone', 'Anyone'], ['adults', 'Adults'], ['kids', 'Kids']],
};
function tagOf(s, list, text) {
  if (list === 'people') return s.tags.kids.includes(text) ? 'kid' : 'adult';
  if (s.tags.adultActions.includes(text)) return 'adults';
  return s.tags.kidActions.includes(text) ? 'kids' : 'anyone';
}
function tagButton(list, tag, about, onchange) {
  const options = TAGS[list];
  const at = options.findIndex(([key]) => key === tag);
  const [next, nextLabel] = options[(at + 1) % options.length];
  return h('button', {
    type: 'button', class: `tag ${tag}`, 'aria-label': `${about}: ${options[at][1]}. Change to ${nextLabel}`,
    onclick: () => onchange(next),
  }, options[at][1]);
}

function editableList(s, { list, title, note, placeholder, max }) {
  const rows = s[list].map((text) => {
    const input = h('input', {
      'data-keep': `${list}:${text}`, value: text, maxlength: max, 'aria-label': `Edit ${text}`, autocomplete: 'off', enterkeyhint: 'done',
      onkeydown: (e) => { if (e.key === 'Enter') input.blur(); },
      onblur: async () => {
        if (rendering || input.value === text) return;
        const next = input.value;
        if (!next.trim() || !await act({ type: 'edit', list, from: text, text: next })) input.value = text;
      },
    });
    return h('li', {}, input,
      TAGS[list] && tagButton(list, tagOf(s, list, text), text, (tag) => act({ type: 'tag', list, text, tag })),
      h('button', { class: 'remove', 'aria-label': `Remove ${text}`, onclick: () => act({ type: 'remove', list, text }) }, '×'));
  });
  const newTag = TAGS[list] && (live.newTags?.[list] ?? TAGS[list][0][0]);
  const adding = h('input', { 'data-keep': list, maxlength: max, placeholder, 'aria-label': placeholder, autocomplete: 'off' });
  return h('section', { class: 'section' },
    h('h2', {}, `${title} (${s[list].length})`),
    h('p', { class: 'muted' }, note),
    h('form', {
      class: 'add',
      onsubmit: async (e) => {
        e.preventDefault();
        const text = adding.value;
        adding.value = '';
        if (!await act({ type: 'add', list, text, tag: newTag })) {
          const current = app.querySelector(`input[data-keep="${list}"]`);
          if (current && !current.value) current.value = text;
        }
      },
    }, adding,
    newTag && tagButton(list, newTag, 'New one is for', (tag) => {
      live.newTags = { ...live.newTags, [list]: tag };
      render(live.state);
    }),
    h('button', { class: 'btn quiet' }, 'Add')),
    list === 'actions' && s.kidIdeas >= 5 && h('button', { class: 'link', onclick: () => act({ type: 'addKidIdeas' }) }, `Add ${s.kidIdeas} ideas just for kids`),
    h('ul', { class: `edits ${list}` }, rows),
  );
}

function dealButton(s) {
  const deal = () => act({ type: 'deal', round: s.round });
  return [
    h('button', {
      class: 'btn',
      disabled: !s.enough,
      onclick: () => (s.status === 'lobby' ? deal() : confirmSheet({
        title: 'Deal new boards?',
        body: 'This clears every lit window and gives everyone a new random board from your lists.',
        yes: 'Deal new boards',
        action: deal,
      })),
    }, s.status === 'lobby' ? 'Deal the boards' : 'Deal new boards'),
    !s.enough && h('p', { class: 'hint' }, 'Add more people or things to fill a board.'),
  ];
}

async function showSample() {
  const mine = live;
  try {
    await mine.pending?.catch(() => {}); // let an edit that is still saving land first
    const { name, board } = await post(`/api/games/${mine.code}/sample`, { token: mine.token });
    if (mine !== live) return;
    const cells = [...board.slice(0, 12), null, ...board.slice(12)];
    openSheet(
      h('h2', {}, `A card ${name} could get`),
      h('p', { class: 'muted' }, 'Just an example. Real boards are dealt fresh.'),
      house(cells.map((space) => (space
        ? h('div', { class: `window${sizeClass(space)}` }, windowText(space))
        : h('div', { class: 'window lit' }, wreath()))), false),
      h('div', { class: 'pair sheet-buttons' },
        h('button', { class: 'btn quiet', onclick: closeSheet }, 'Close'),
        h('button', { class: 'btn', onclick: showSample }, 'Show another')),
    );
    sheet.scrollTop = 0;
  } catch (err) {
    toast(err.message);
  }
}

function settings(s) {
  return [
    h('div', { class: 'top' },
      h('h1', {}, 'Settings'),
      h('button', { class: 'link', onclick: () => openSettings(false) }, s.status === 'lobby' ? 'Back to the lobby' : 'Back to my board')),
    h('p', { class: 'muted' }, s.status === 'lobby'
      ? 'Tap anything to change it. Dealing pairs names and actions at random.'
      : 'Tap anything to change it. Changes show up when you deal new boards.'),
    h('button', { class: 'btn quiet', style: 'margin-top:14px', onclick: () => share(s.code) }, `Share link (code ${s.code})`),
    h('section', { class: 'section' },
      h('h2', {}, `Who’s joined (${s.players.length})`),
      h('p', { class: 'muted' }, 'Tap a name to change it.'),
      playersChips(s),
      s.players.length === 1 && h('p', { class: 'muted' }, 'Just you so far. People show up here as they join.')),
    editableList(s, { list: 'people', title: 'Names', note: 'Everyone who will be there. People pick their name from this list when they join. Tap Adult or Kid to switch.', placeholder: 'Add a name', max: 18 }),
    editableList(s, { list: 'actions', title: 'Actions', note: 'Each one gets a random name in front of it. Tap the tag to pick whose names it can get: anyone, adults or kids.', placeholder: 'Add an action', max: 48 }),
    editableList(s, { list: 'events', title: 'Things that just happen', note: 'These go on boards without a name.', placeholder: 'Add a happening', max: 48 }),
    h('div', { class: 'start pair' },
      s.enough && h('button', { class: 'btn quiet', onclick: showSample }, 'Sample card'),
      dealButton(s)),
  ];
}

// ---------- lobby pieces ----------

function renameSheet(player) {
  const s = live.state;
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  const input = h('input', { id: 'rename', maxlength: 18, value: player.name, autocomplete: 'off', autocapitalize: 'words' });
  const free = s.people.filter((n) => !s.players.some((p) => same(p.name, n)));
  const drop = h('input', { type: 'checkbox', id: 'drop-old', checked: true });
  const error = h('p', { class: 'error', role: 'alert' });
  const save = h('button', { class: 'btn' }, 'Save');
  openSheet(
    h('h2', {}, `Change ${player.name}’s name`),
    h('p', {}, 'They stay in the game and keep their board.'),
    h('form', {
      class: 'stack',
      onsubmit: submitter(error, save, async () => {
        await post(`/api/games/${live.code}/act`, { token: live.token, type: 'rename', player: player.id, name: input.value, dropOld: drop.checked });
        closeSheet();
      }),
    },
    h('div', {}, h('label', { for: 'rename' }, 'New name'), input),
    free.length > 0 && h('div', {},
      h('p', { class: 'muted', style: 'margin-bottom:8px' }, 'On your list, not joined yet:'),
      h('div', { class: 'chips', style: 'margin:0' }, free.map((n) => h('button', { type: 'button', class: 'pick', onclick: () => { input.value = n; } }, n)))),
    s.people.some((n) => same(n, player.name)) && h('label', { class: 'check', for: 'drop-old' }, drop, `Take “${player.name}” off the names list`),
    s.status === 'playing' && h('p', { class: 'muted' }, 'Windows already on boards keep the old name until you deal new ones.'),
    error, save,
    h('button', { type: 'button', class: 'btn quiet', onclick: closeSheet }, 'Cancel')),
  );
}

function playersChips(s) {
  return h('ul', { class: 'chips', style: 'margin-top:12px' }, s.players.map((p) => h('li', { class: 'player' },
    s.me.host
      ? h('button', { class: 'rename', 'aria-label': `Change ${p.name}’s name`, onclick: () => renameSheet(p) }, p.name + (p.host ? ' (host)' : ''))
      : p.name + (p.host ? ' (host)' : ''),
    s.me.host && !p.host && h('button', {
      'aria-label': `Remove ${p.name} from the game`,
      onclick: () => confirmSheet({
        title: `Remove ${p.name}?`, body: 'They can join again with the link.', yes: 'Remove', action: () => act({ type: 'kick', player: p.id }),
      }),
    }, '×'))));
}

function lobby(s) {
  const host = s.players.find((p) => p.host).name;
  return [
    h('div', { class: 'top' }, h('h1', {}, 'Fun Old-Fashioned Family Bingo')),
    h('div', { class: 'invite' },
      h('img', { src: `/api/games/${s.code}/qr.svg`, alt: 'QR code to join this game', width: 128, height: 128 }),
      h('div', {},
        h('p', { class: 'muted' }, 'Scan to join, or use code'),
        h('p', { class: 'code' }, s.code),
        h('button', { class: 'btn quiet', onclick: () => share(s.code) }, 'Share link'))),
    h('h2', {}, `${plural(s.players.length, 'player')} here`),
    playersChips(s),
    s.me.host && h('section', { class: 'section' },
      h('h2', {}, 'What goes on the boards'),
      h('p', { class: 'muted' }, `${plural(s.people.length, 'name')} and ${plural(s.actions.length, 'action')} to mix, plus ${s.events.length} things that just happen.`),
      h('button', { class: 'btn quiet', onclick: () => openSettings(true) }, 'Change names and actions')),
    h('div', { class: 'start' }, s.me.host
      ? dealButton(s)
      : h('p', { style: 'text-align:center;font-weight:600' }, `Waiting for ${host} to deal the boards`)),
  ].filter(Boolean);
}

// ---------- board ----------

function tapWindow(space) {
  const s = live.state;
  const call = s.calls.find((c) => c.space === space.id);
  if (!call) {
    openSheet(
      h('h2', {}, spaceText(space)),
      h('p', {}, 'Did it really happen? This lights the window for everyone who has it.'),
      h('button', { class: 'btn', onclick: () => { closeSheet(); act({ type: 'call', space: space.id, round: s.round }); } }, 'It happened!'),
      h('button', { class: 'btn quiet', onclick: closeSheet }, 'Not yet'),
    );
    return;
  }
  openSheet(
    h('h2', {}, spaceText(space)),
    h('p', {}, `Spotted by ${call.by === s.me.id ? 'you' : call.byName} at ${timeOf(call.at)}.`),
    call.canUndo && h('button', { class: 'btn quiet', onclick: () => { closeSheet(); act({ type: 'undo', space: space.id, round: s.round }); } }, 'Undo, it did not count'),
    h('button', { class: 'btn', onclick: closeSheet }, 'Close'),
  );
}

const timeOf = (at) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

// Everyone reads this once per round, before they see their card.
const openedKey = (code) => `bingo-opened:${code}`;
const cardOpened = (s) => live.openedRound === s.round || store.get(openedKey(s.code)) === s.round;

function closedCard(s) {
  const windows = Array.from({ length: 25 }, () => h('div', { class: 'window' }));
  return [h('div', { class: 'welcome note' },
    h('div', { 'aria-hidden': 'true' }, house(windows, false)),
    h('h1', {}, 'Your card is ready'),
    h('p', { class: 'lead' }, 'The computer matched names and actions completely at random. Nobody chose what goes with your name, or anyone else’s, so please don’t take it personally. It’s all in good fun!'),
    h('button', {
      class: 'btn',
      onclick: () => {
        live.openedRound = s.round;
        store.set(openedKey(s.code), s.round);
        render(live.state);
        window.scrollTo(0, 0);
      },
    }, 'Open my card'))];
}

// One long word needs smaller type to stay on one line.
const sizeClass = ({ text }) => (/\S{10}/.test(text) ? ' wide' : text.length > 24 ? ' long' : '');
const windowText = (space) => [space.person && h('b', {}, space.person), h('span', {}, space.text)];

function game(s, before) {
  const called = new Set(s.calls.map((c) => c.space));
  const calledBefore = new Set(before?.round === s.round ? before.calls.map((c) => c.space) : called);
  const won = new Set(s.lines.flat());
  const cells = [...s.board.slice(0, 12), null, ...s.board.slice(12)];
  const windows = cells.map((space, i) => {
    const wonClass = won.has(i) ? ' won' : '';
    if (!space) return h('div', { class: `window lit${wonClass}` }, wreath());
    const lit = called.has(space.id);
    const fresh = lit && !calledBefore.has(space.id);
    return h('button', {
      class: `window${lit ? ' lit' : ''}${fresh ? ' fresh' : ''}${sizeClass(space)}${wonClass}`,
      'aria-pressed': String(lit),
      onclick: () => tapWindow(space),
    }, windowText(space));
  });
  const ranked = [...s.players].sort((a, b) => b.lines - a.lines || b.marks - a.marks);
  const place = s.bingos.findIndex((b) => b.player === s.me.id);
  return [
    h('div', { class: 'top' },
      h('h1', {}, `${s.me.name}’s house`),
      h('button', { class: 'link', onclick: gameMenu }, s.me.host ? 'Host menu' : 'Invite')),
    house(windows, s.lines.length > 0),
    s.bingos.length
      ? h('p', { class: 'banner' }, place === 0 ? 'You got the first bingo!' : `${s.bingos[0].name} got the first bingo${place > 0 ? ', and you have one too' : ''}`)
      : h('p', { class: 'hint muted' }, 'See it happen? Tap the window to light it.'),
    h('section', { class: 'section' },
      h('h2', {}, 'Spotted so far'),
      s.calls.length
        ? h('ul', { class: 'rows' }, [...s.calls].reverse().map((c) => h('li', {},
          h('span', {}, spaceText(c)), h('span', { class: 'count muted' }, `${c.byName}, ${timeOf(c.at)}`))))
        : h('p', { class: 'muted', style: 'margin-top:8px' }, 'Nothing yet. Keep an eye on everyone.')),
    h('section', { class: 'section' },
      h('h2', {}, 'Players'),
      h('ul', { class: 'rows' }, ranked.map((p) => h('li', {},
        h('span', {}, h('strong', {}, p.name), p.id === s.me.id ? ' (you)' : ''),
        h('span', { class: 'count muted' }, `${p.lines ? `${plural(p.lines, 'bingo')}, ` : ''}${p.marks} lit`))))),
  ];
}

function gameMenu() {
  const s = live.state;
  openSheet(
    h('h2', {}, `Game ${s.code}`),
    h('p', {}, 'Latecomers can still join and get a board.'),
    h('div', { style: 'width:190px;margin:0 auto' }, h('img', { src: `/api/games/${s.code}/qr.svg`, alt: 'QR code to join this game', style: 'width:100%;border-radius:12px;display:block' })),
    h('button', { class: 'btn', onclick: () => share(s.code) }, 'Share link'),
    s.me.host && h('button', { class: 'btn quiet', onclick: () => openSettings(true) }, 'Settings and new boards'),
    h('button', { class: 'btn quiet', onclick: closeSheet }, 'Close'),
  );
}

// ---------- celebration ----------

function snowfall() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = snowCanvas;
  // Dialogs sit in the top layer, so the snow has to move inside one to show over it.
  sheet.append(canvas);
  const ctx = canvas.getContext('2d');
  canvas.width = innerWidth;
  canvas.height = innerHeight;
  canvas.style.display = 'block';
  const colors = ['#f3f7f6', '#f3f7f6', '#ffcb5e', '#43b581', '#e2574a'];
  const flakes = Array.from({ length: 140 }, (_, i) => ({
    x: Math.random() * canvas.width, y: -Math.random() * canvas.height, r: 2 + Math.random() * 4,
    v: 130 + Math.random() * 190, sway: Math.random() * 6, color: colors[i % colors.length],
  }));
  const start = performance.now();
  let last = start;
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const f of flakes) {
      f.y += f.v * dt;
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.arc(f.x + Math.sin(now / 500 + f.sway) * 14, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (now - start < 6500 && sheet.open) requestAnimationFrame(frame);
    else { canvas.style.display = 'none'; document.body.append(canvas); }
  };
  requestAnimationFrame(frame);
}

// ---------- routing ----------

function route() {
  leaveLive();
  closeSheet();
  const code = location.pathname.replaceAll('/', '').toUpperCase();
  if (!code) return showHome();
  const token = store.get(keyFor(code));
  if (!token) return showJoin(code);
  live = { code, token, source: null, state: null, online: null };
  app.replaceChildren(h('p', { class: 'hint' }, 'Opening your game…'));
  connect();
}
window.addEventListener('popstate', route);
route();
