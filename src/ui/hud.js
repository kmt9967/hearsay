// What you see while walking about: time, money, how exposed you are, prompts, labels and speech.
import { CAST, JURORS } from '../core/cast.js';
import { HEARING, HOUR } from '../core/game.js';
import { KINDS } from '../core/mind.js';
import { dist } from '../core/rng.js';
import { codeOf, keyName } from '../input.js';
import { $, blame, clock, deed, fill, first, h, list } from './dom.js';
import { drawMini, inSight } from './map.js';

const LABELS = 9;
const SAW = { knock: ['Watch where you drive!', 'Somebody help them!', 'I saw who that was!'], any: ['Hey! I saw that!', 'What do you think you are doing?', 'Did you see that?'] };
const SMALL = { rain: ['Wet again.', 'My shoes will never dry.', 'Good day for ducks.'], fog: ['I can hardly see the quay.', 'Mind how you go in this fog.', 'Somebody is out there. I think.'], any: ['Cold one today.', 'How is your mother?', 'Bread has gone up again.', 'Still no ferry, then.', 'You look tired.', 'Business is slow.', 'See you at the gardens?'] };
/** What two people say when neither has news. */
function smallTalk(game, id) { const lines = [...(SMALL[game.weather().kind] ?? []), ...SMALL.any]; return lines[(CAST.findIndex((p) => p.id === id) * 5 + Math.floor(game.state.t / 9)) % lines.length]; }

export class Hud {
  constructor(app) {
    this.app = app; this.bubbles = new Map(); this.holding = null; this.sel = 0; this.ids = '';
    this.labels = Array.from({ length: LABELS }, () => { const e = h('div', { class: 'label' }); $('#labels').append(e); return e; });
    this.marker = h('div', { class: 'marker' }, h('b'), h('span')); $('#labels').append(this.marker);
  }
  toast(text, mood = '') {
    const e = h('p', { class: `toast ${mood}` }, text), box = $('#toasts');
    box.append(e); while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => { e.classList.add('gone'); setTimeout(() => e.remove(), 400); }, (2600 + text.length * 48) * this.app.options.stay);
  }
  say(id, text, mood = '', sec = 3.6) { this.bubbles.set(id, { text, mood, until: performance.now() + sec * 1000 * this.app.options.stay }); const g = this.app.game.state; this.app.sound.voice(id, text, 0.8 * (1 - dist(g.npcs[id], g.player) / 26)); }

  /** Turns what happened in the simulation into words, speech and sound. */
  hear(e) {
    const { game, sound } = this.app, s = game.state, you = s.player;
    const close = (id) => dist(s.npcs[id], you), name = (id) => (s.met.includes(id) ? first(id) : 'a stranger'), cap = (t) => t[0].toUpperCase() + t.slice(1);
    if (e.type === 'act') {
      const n = e.seenBy.length, who = [...new Set(e.seenBy.map(name))];
      if (e.good) { if (n) this.toast(`${list(who)} saw you do a good turn.`, 'good'); else if (e.kind === 'delivery') this.toast('Nobody saw you do it. Good deeds only count when they are seen.'); return; }
      if (n) { this.toast(`You ${deed(e.kind)}. ${cap(list(who))} saw it.`, 'bad'); sound.play('seen'); for (const id of e.seenBy.slice(0, 3)) this.say(id, SAW[e.kind === 'knock' ? 'knock' : 'any'][e.seenBy.indexOf(id)], 'bad'); } else this.toast(`You ${deed(e.kind)}. Nobody saw.`, 'good');
    } else if (e.type === 'gossip') {
      const d = close(e.a); if (d > 30) return;
      const b = e.said?.belief, near = d < 10, fire = Math.abs(e.shift) > 0.015;
      if (!near && d < 14) sound.play('murmur', 1 - d / 16);
      if (!near) return this.say(e.a, '...', '', 2.4);
      if (b) this.say(e.a, b.who === 'player' ? `You know who ${KINDS[b.kind].text}? Them.` : `Someone in a ${b.paint ? `${b.paint} car` : `${b.coat} coat`} ${KINDS[b.kind].text}.`, b.good ? 'good' : 'bad');
      else if (fire) this.say(e.a, e.shift > 0 ? 'It was the newcomer. Everyone says so.' : `I am not so sure about the fire. I think of ${first(blame(s, e.a).top) === 'you' ? 'someone else' : first(blame(s, e.a).top)}.`, e.shift > 0 ? 'bad' : 'good');
      else this.say(e.a, smallTalk(game, e.a), '', 2.4);
    } else if (e.type === 'report' && close(e.id) < 34) { this.say(e.id, 'Warden! A word about something I heard...', 'bad'); this.toast(`${name(e.id)} is talking to a warden.`, 'bad'); sound.play('seen'); }
    else if (e.type === 'approach') {
      this.say(e.id, e.text, { warn: 'good', tip: 'good' }[e.kind] ?? 'bad', 6.5); if (e.kind !== 'warn' && e.kind !== 'tip') sound.play('seen');
      this.toast({ demand: `${name(e.id)} wants money for silence. Talk to them soon, or they go to the wardens.`, warn: `${name(e.id)} came to warn you: "${e.text}"`, tip: `${name(e.id)} has a tip: "${e.text}"`, accuse: `${name(e.id)} is turning the street against you.` }[e.kind], e.kind === 'warn' || e.kind === 'tip' ? 'good' : 'bad');
    } else if (e.type === 'spurned') this.toast(`${name(e.id)} is done waiting, and goes to look for a warden.`, 'bad');
    else if (e.type === 'word') { if (close(e.a) < 30) this.say(e.a, 'Listen to me about the newcomer. They did not do it.', 'good'); this.toast(`${first(e.a)} has spoken to ${first(e.b)} for you${e.shift < -0.02 ? `. ${Math.round(-e.shift * 100)} points less sure it was you` : ', but it changed little'}.`, 'good'); sound.play('good'); }
    else if (e.type === 'wordlost') this.toast(`${first(e.id)} could not find ${first(e.to)} today.`);
    else if (e.type === 'smear') { if (close(e.a) < 30) this.say(e.a, 'You know it was the newcomer. Surely you can see that.', 'bad', 5); }
    else if (e.type === 'overheard') { this.toast(e.how === 'ear' ? `You overheard ${first(e.id)} telling a juror it was you. Tell people. Why would they care?` : `${first(e.id)} has been working on the jury. You can tell others about it.`, 'good'); sound.play('clue'); }
    else if (e.type === 'stop') { sound.play('coin'); this.toast(`${e.left} to go.`); }
    else if (e.type === 'chase') { this.say(e.id, 'You there! Stand still!', 'bad'); sound.play('whistle'); this.toast('A warden fits you to a story. Get out of sight, then change how you look.', 'bad'); }
    else if (e.type === 'lost') { if (!game.exposure().chased) { this.toast('You lost them.', 'good'); sound.play('good'); } }
    else if (e.type === 'caught') { this.toast(`Held for two hours. Fine paid: ${e.fine}. The wardens call it settled. The neighbours do not.`, 'bad'); sound.play('bad'); }
    else if (e.type === 'job') { sound.play('click'); this.toast(e.job.text); }
    else if (e.type === 'jobstage') { sound.play('coin'); this.toast(`Got it. You have ${Math.round(e.job.left)} seconds.`); }
    else if (e.type === 'jobdone') { sound.play('good'); this.toast(`Paid ${e.job.pay}. ${first(e.job.giver)} will remember that.`, 'good'); }
    else if (e.type === 'jobfail') { sound.play('bad'); this.toast(e.why, 'bad'); }
    else if (e.type === 'crash') sound.play('crash');
    else if (e.type === 'entercar') sound.play('door');
    else if (e.type === 'look') { sound.play('door'); this.toast(e.what === 'coat' ? `A ${e.to} coat. Stories about your old one no longer fit you.` : `The van is ${e.to} now.`, 'good'); }
    else if (e.type === 'slept') this.toast(`You slept ${e.hours} hours. The town kept talking.`);
    else if (e.type === 'noticed') { this.say(e.id, 'Are you following me?', 'bad'); this.toast('They noticed you. Stay further back, and out of their eyes.', 'bad'); sound.play('bad'); }
    else if (e.type === 'salvage') { sound.play('click'); if (e.n < 3) this.toast('Ash, rope, broken glass. Keep looking.'); }
    else if (e.type === 'paper') { const p = e.issue; this.toast(`The Bell: "${p.head}." ${p.sky}`.replace('?.', '?'), p.top === 'player' ? 'bad' : p.top ? 'good' : ''); }
    else if (e.type === 'gather') { this.toast("Lantern Night. The town is gathering in Lantern Gardens, and anyone may take the step and speak.", 'good'); sound.play('bell'); }
    else if (e.type === 'speech') {
      const near = e.by === 'player' || close(e.by) < 24, moved = Math.round(Math.abs(e.shift) * 100), how = e.shift < -0.005 ? 'good' : e.shift > 0.005 ? 'bad' : '';
      if (near && e.by !== 'player') this.say(e.by, e.text, how, 8);
      if (near) for (const q of e.loudest) if (q.id !== e.by) setTimeout(() => this.say(q.id, q.shift < -0.01 ? 'There is something in that.' : q.shift > 0.01 ? 'I thought so all along.' : 'Hm.', q.shift < 0 ? 'good' : 'bad', 4), 2200);
      this.toast(`${e.by === 'player' ? `You: "${e.text}"` : near ? `${name(e.by)} takes the step.` : `${name(e.by)} spoke at Lantern Night while you were away.`} ${e.heard} heard it. ${how ? `On average they are ${moved} points ${e.shift < 0 ? 'less' : 'more'} sure it was you.` : 'It changed little.'}`, how); sound.play(how || 'murmur');
    }
    else if (e.type === 'press') { const g = s.minds.juno.guilt.player; this.toast(`Juno Reyes is writing tomorrow's Bell. ${g >= 0.5 ? 'She means to print your name.' : g < 0.34 ? 'She does not think it was you.' : 'She has not made up her mind.'} The town reads it at eight.`, g >= 0.5 ? 'bad' : ''); }
    else if (e.type === 'morning') { sound.play('bell'); const d = Math.ceil((HEARING - s.t) / HOUR / 24); if (d > 0) this.toast(d > 1 ? `Morning of day ${e.day}. The hearing is on day 4 at noon.` : 'The hearing is today, at noon.'); if (e.day === 2) this.toast('Tonight is Lantern Night. From half past seven the whole town will be in Lantern Gardens.'); }
  }

  update(yaw) {
    const { game, view } = this.app, s = game.state, you = s.player, ex = game.exposure(), left = Math.max(0, HEARING - s.t) / HOUR;
    const sky = game.weather();
    $('#time').textContent = `Day ${game.day()}, ${clock(game.hour())}`; $('#sky').hidden = sky.kind === 'clear'; $('#sky').textContent = sky.kind === 'fog' ? 'Fog: people see half as far' : 'Rain: people see less far';
    $('#left').textContent = left >= 24 ? `${Math.floor(left / 24)}d ${Math.floor(left % 24)}h to the hearing` : `${Math.floor(left)} hours to the hearing`;
    $('#money').textContent = s.money;
    const word = ex.chased ? 'Wanted on sight' : ex.warden > 0.75 ? 'Wardens have heard about you' : ex.people > 5 ? 'The whole street knows' : ex.people > 0 ? `${ex.people} could point at you` : 'Nobody fits you to anything';
    const el = $('#word'); if (el.textContent !== word) el.textContent = word;
    $('#heat').style.transform = `scaleX(${ex.chased ? 1 : Math.max(ex.warden, Math.min(0.6, ex.people * 0.07))})`;
    document.body.classList.toggle('chased', ex.chased);
    const key = JURORS.map((id) => (s.met.includes(id) ? (blame(s, id).clears ? 'y' : 'n') : 'q')).join('');
    if (key !== this.jury) {
      this.jury = key; const MARK = { y: ['✓', 'would clear you'], n: ['✕', 'would convict you'], q: ['?', 'you have not spoken'] };
      fill($('#jury'), JURORS.map((id, i) => h('i', { class: key[i], title: `${first(id)}: ${MARK[key[i]][1]}` }, MARK[key[i]][0])));
      $('#juryText').textContent = `${[...key].filter((k) => k === 'y').length} of 4 jurors needed`;
    }
    this.task(); this.prompts(); this.follow();
    this.tick = (this.tick ?? 0) + 1; if (this.tick % 2) drawMini($('#mini'), game, yaw, this.app.goal());
    this.placeLabels(view, s, you);
  }
  task() {
    const t = this.app.task(), key = JSON.stringify(t); if (key === this.taskKey) return; this.taskKey = key;
    fill($('#task'), h('b', {}, t.title), h('span', {}, t.text), t.left !== undefined && t.left !== null && h('em', { class: t.left < 15 ? 'short' : '' }, `${t.left}s`));
  }
  follow() {
    const s = this.app.game.state, id = s.tailing, e = $('#tail'); e.hidden = !id; if (!id) return;
    const d = dist(s.npcs[id], s.player); $('#tailName').textContent = s.notice > 0.35 ? `${first(id)} is getting suspicious` : d > 22 ? `Following ${first(id)}: do not lose them` : `Following ${first(id)}`;
    $('#tailBar').style.transform = `scaleX(${(s.tail[id] ?? 0) / 22})`; e.classList.toggle('warn', s.notice > 0.35);
  }
  prompts() {
    const list = (this.list = this.app.game.actions().slice(0, 9)), ids = list.map((a) => a.id + a.label + (a.off ? 1 : 0)).join('|') + this.sel;
    if (this.sel >= list.length) this.sel = 0;
    if (ids !== this.ids) {
      this.ids = ids;
      fill($('#prompts'), list.map((a, i) => h('li', { class: `${i === this.sel ? 'on ' : ''}${a.off || !a.id ? 'off ' : ''}${a.crime || a.hold === 3 ? 'crime' : ''}` }, h('kbd', {}, i === this.sel ? keyName(codeOf(this.app.options, 'act')) : String(i + 1)), h('span', {}, a.label + (a.hold ? (this.app.options.tap ? ' (takes a moment)' : ' (hold)') : '')), h('i'))));
    }
  }
  /** E, a digit, or a button press on one of the prompts. */
  use(index = this.sel) {
    const a = this.list?.[index]; if (!a || a.off || !a.id) { if (a) this.app.sound.play('close'); return; }
    if (a.hold && this.app.options.tap && this.holding?.id === a.id) return this.hold(0, false);
    if (a.hold) { this.holding = { id: a.id, need: a.hold, t: 0, index }; return; }
    this.app.act(a.id);
  }
  hold(dt, down) {
    const q = this.holding; if (!q) return;
    const row = $('#prompts').children[q.index];
    if (!down || !this.list.some((a) => a.id === q.id)) { this.holding = null; if (row) row.lastChild.style.width = 0; return; }
    q.t += dt; if (row) row.lastChild.style.width = `${Math.min(100, (q.t / q.need) * 100)}%`;
    if (q.t >= q.need) { this.holding = null; this.app.act(q.id); }
  }

  placeLabels(view, s, you) {
    const now = performance.now(), used = [];
    for (const [id, b] of this.bubbles) if (b.until < now) this.bubbles.delete(id);
    const near = inSight(this.app.game).map((p) => ({ p, n: s.npcs[p.id], d: dist(s.npcs[p.id], you) })).filter((q) => q.d < 13 || this.bubbles.has(q.p.id)).sort((a, b) => (this.bubbles.has(b.p.id) - this.bubbles.has(a.p.id)) || a.d - b.d).slice(0, LABELS);
    near.forEach(({ p, d }, i) => {
      const l = view.people.last[CAST.indexOf(p)], at = view.toScreen(l.x, 2.45, l.z), e = this.labels[i], b = this.bubbles.get(p.id), met = s.met.includes(p.id);
      if (at.behind) { e.hidden = true; return; }
      const text = b ? b.text : met ? first(p.id) : p.role, cls = `label ${b ? `talk ${b.mood}` : met ? (JURORS.includes(p.id) ? (blame(s, p.id).clears ? 'juror y' : 'juror n') : '') : 'new'}`;
      if (e.className !== cls) e.className = cls; if (e.textContent !== text) e.textContent = text;
      e.hidden = false;
      const w = e.offsetWidth / 2 + 4, tall = e.offsetHeight + 4; let y = at.y;
      for (let k = 0, hit; k < 8 && (hit = used.find((u) => Math.abs(u.x - at.x) < u.w + w && y > u.y - u.tall && y - tall < u.y)); k++) y = hit.y - hit.tall;
      used.push({ x: at.x, y, w, tall }); e.style.transform = `translate(-50%,-100%) translate(${at.x.toFixed(1)}px,${y.toFixed(1)}px)`; e.style.opacity = b ? 1 : Math.max(0.25, 1.3 - d / 13);
    });
    for (let i = near.length; i < LABELS; i++) this.labels[i].hidden = true;
    const goal = this.app.goal(), there = goal && dist(goal, you) < 2.5; this.marker.hidden = !goal || there; if (!goal || there) return;
    const q = view.toScreen(goal.x, 3.4, goal.z), m = 46; let { x, y } = q;
    if (q.behind) { x = innerWidth - x; y = innerHeight; }
    x = Math.max(m, Math.min(innerWidth - m, x)); y = Math.max(90, Math.min(innerHeight - 150, y));
    this.marker.style.transform = `translate(-50%,-100%) translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; this.marker.lastChild.textContent = `${Math.round(dist(goal, you))} m`;
  }
}
