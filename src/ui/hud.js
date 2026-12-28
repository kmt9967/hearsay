// What you see while walking about: time, money, how exposed you are, prompts, labels and speech.
import { HANDS, counterLine } from '../core/counter.js';
import { ROOMS, roomSpot } from '../core/rooms.js';
import { districtAt } from '../core/city.js';
const SHUT_TEXT = {
  tailor: 'Nobody behind the counter just now.',
  cafe: 'Odile is out. The kitchen is cold.',
  press: 'The office is empty.',
  garage: 'Nobody in the workshop.',
  clinic: 'The doctor is out on a call.',
  bar: 'The bar is shut.',
  chemist: 'The chemist is shut.',
  electric: 'Brightwave is shut.',
  kiosk: 'Nobody at the till just now.',
  flat: 'A quiet flat on Linden Court. Nobody lives here yet.',
};
import { CAST, JURORS } from '../core/cast.js';
import { KINDS } from '../core/mind.js';
import { HEARING, HOUR } from '../core/game.js';
import { DOORS } from '../core/city.js';
import { BED, MOVE_ON } from '../core/doorsteps.js';
import { exchange, ride } from '../core/street.js';
import { FIXED, manner, MINE, overJob, paperCry, SAY, yours } from '../core/speech.js';
import { WATER } from '../core/bay.js';
import { CAUGHT, CHASE, CROWD, HELPED, HURT, LOST, OWN, HOUSE, JACKED, PASSER, STRANGERS, DAY } from '../core/words.js';
import { RANK } from '../audio/voices.js';
import { dist } from '../core/rng.js';
import { codeOf, keyName } from '../input.js';
import { $, blame, clock, deed, fill, first, h, list } from './dom.js';
import { drawMini, inSight } from './map.js';
import { PEDAL, isTwo } from '../core/ride.js';
import { LOW, level } from '../core/fuel.js';
import { kindOf } from '../core/fleet.js';

const LABELS = 9;
const AREA = {
  hill: 'Council Hill',
  terraces: 'The Terraces',
  market: 'The Market',
  works: 'The Works',
  docks: 'The Docks',
  heights: 'The Heights',
  avenue: 'The Avenue',
  strip: 'The Strip',
  yards: 'The Yards',
  beach: 'The Beach',
};
export class Hud {
  constructor(app) {
    this.app = app;
    this.bubbles = new Map();
    this.holding = null;
    this.sel = 0;
    this.ids = '';
    this.labels = Array.from({ length: LABELS }, () => {
      const e = h('div', { class: 'label' });
      $('#labels').append(e);
      return e;
    });
    this.marker = h('div', { class: 'marker' }, h('b'), h('span'));
    $('#labels').append(this.marker);
    $('#speed').addEventListener('pointerdown', (e) => {
      const n = e.target.dataset?.sig;
      if (n && this.app.now === 'play') {
        e.preventDefault();
        this.app.indicate(n);
      }
    }); // on a phone, tap an arrow
  }
  toast(text, mood = '') {
    const e = h('p', { class: `toast ${mood}` }, text),
      box = $('#toasts');
    box.append(e);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(
      () => {
        e.classList.add('gone');
        setTimeout(() => e.remove(), 400);
      },
      (2600 + text.length * 48) * this.app.options.stay,
    );
  }
  /** Somebody without a name speaks (one of the passers-by). */
  stranger(w, text, mood = '') {
    const { sound, options } = this.app,
      speech = sound.voices.say(w.voice, text, { at: () => ({ x: w.x, y: 1.6, z: w.z }), rank: RANK.CHAT });
    if (!speech) return null;
    if (options.subtitles || speech.mime)
      this.bubbles.set(w.id, {
        text,
        mood,
        w,
        until: performance.now() + Math.max(1.6, sound.voices.length(w.voice, text) + .5) * 1000 * options.stay,
      });
    return speech;
  }
  /** Somebody in the street speaks. The bubble stays as long as the voice, and `then` follows when they are done. */
  /** What whoever serves in a room says as you come in. */
  greet(id, room) {
    const game = this.app.game,
      v = game.state.visits?.[room] ?? 1;
    if (id && game.state.shops?.owe?.[room] && counterLine(id, 'thief'))
      this.say(id, counterLine(id, 'thief', v), 'bad', 4, RANK.CALL);
    else if (id && counterLine(id, 'first'))
      this.say(
        id,
        HANDS[id] && id !== 'keep' && game.talk() > .6 && v % 2 === 0
          ? counterLine(id, 'wary', v >> 1)
          : (game.state.custom?.[id] ?? 0) >= 3 && v % 2
            ? (counterLine(id, 'regular', v >> 1) ?? counterLine(id, 'back', v))
            : counterLine(id, v > 1 ? 'back' : 'first', v),
        'good',
        3.4,
        RANK.CALL,
      );
  }
  say(id, text, mood = '', sec = 3.6, rank = RANK.NOTICE, then = null) {
    const { sound, view, options } = this.app,
      at = () => {
        const hand = HANDS[id] && view.people.servers[id]?.at,
          sp = HANDS[id] ? (hand && !hand.off ? hand : ROOMS[HANDS[id].room].staff) : roomSpot(this.app.game.state, id),
          l = sp ?? view.people.last[CAST.findIndex((p) => p.id === id)];
        return { x: l.x, y: sp?.sit ? 1.1 : 1.6, z: l.z };
      },
      speech = sound.voices.say(id, text, { at, rank }),
      long = speech ? Math.max(sec, sound.voices.length(id, text) + .6) : sec;
    if (!speech && rank === RANK.CHAT && this.bubbles.size > 1) return null; // in a crowd you follow a conversation or two, not a dozen
    if (HANDS[id]) {
      const who = HANDS[id].name;
      if (options.subtitles || !speech) this.toast(`${who[0].toUpperCase()}${who.slice(1)}: “${text}”`);
      return speech;
    }
    if (options.subtitles || !speech || speech.mime)
      this.bubbles.set(id, { text: manner(id, text), mood, until: performance.now() + long * 1000 * options.stay });
    if (then)
      (speech ? speech.done : new Promise((r) => setTimeout(r, sec * 1000))).then(() => {
        if (this.app.now === 'play') then();
      });
    return speech;
  }
  /** One tells, the other answers. */
  exchange(a, text, mood, b, reply, how = '') {
    const s = this.app.game.state;
    this.say(a, text, mood, 2.8, RANK.CHAT, () => {
      if (s.npcs[b] && !s.npcs[b].inside && !(s.npcs[b].chase > 0) && dist(s.npcs[a], s.npcs[b]) < 6)
        this.say(b, reply, how, 2.2, RANK.CHAT);
    });
  }
  /** What people say over a job, if they are there. A voice may come from just inside the door. */
  /** What happens at the pool table, in a line. */
  pool(e, sound, cap) {
    const who = e.name && cap(e.name),
      paid = e.stake ? ` ${e.stake} coins.` : '';
    if (e.what === 'start')
      this.toast(
        e.who
          ? `You break. ${who} plays you${e.stake ? ` for ${e.stake}` : ' for nothing'}. Look along the shot.`
          : 'Look along the shot.',
      );
    else if (e.what === 'turn') {
      const mine = e.who === 'you',
        why = { 'in off': 'The white went down.', 'nothing hit': 'Nothing hit.', 'wrong ball first': 'Wrong ball first.' }[
          e.foul
        ];
      if (e.note === 'colours') this.toast(`${mine ? 'You are' : `${who} is`} on the ${e.k}s.`);
      else if (why) this.toast(`${why} ${mine ? 'Your shot.' : `${who} to play.`}`);
    } else if (e.what === 'won') {
      this.toast(
        `${e.why === 'early' ? `${who} put the black down too soon. The frame is yours.` : 'You win the frame.'}${paid && ` You take${paid}`}`,
        'good',
      );
      sound.play('good');
    } else if (e.what === 'lost') {
      this.toast(
        `${e.why === 'early' ? 'You put the black down too soon.' : `${who} wins the frame.`}${paid && ` You pay${paid}`}`,
        'bad',
      );
      sound.play('bad');
    } else if (e.what === 'drew') this.toast('Time is called on the frame. Nobody wins.');
    else if (e.what === 'cleared') {
      this.toast(`Table cleared in ${e.shots} shots.${e.best ? ' Your best yet.' : ''}`, 'good');
      sound.play('good');
    } else if (e.what === 'gone') this.toast(`${who} has to go. No money changes hands.`);
    else if (e.what === 'asked') this.toast('They let you have the table.');
    else if (e.what === 'left' || e.what === 'quit') {
      if (e.stake) this.toast(`You leave the frame, and${paid.replace(' coins.', '')} coins with it.`, 'bad');
    }
  }
  over(id, what) {
    const text = overJob(id, what),
      { game } = this.app;
    if (text && this.app.now === 'play' && dist(game.state.npcs[id], game.state.player) < 16)
      this.say(id, text, 'good', 2.6, RANK.CALL);
  }
  /** People talk in cars. The voice sits beside you, and stops when they get out. */
  async ride(id) {
    const { app } = this,
      { game, sound } = app,
      here = () => ({ ...game.state.player, y: 1.4 }),
      rest = (sec) => new Promise((r) => setTimeout(r, sec * 1000)),
      still = () => app.game === game && app.now === 'play' && game.state.npcs[id].riding;
    await rest(7);
    for (const text of ride(game, id)) {
      for (let k = 0; k < 20 && still() && sound.voices.live.length; k++) await rest(.5);
      if (!still()) return;
      if (text === null) {
        await this.mine(yours('ask'))?.done;
        await rest(.35);
        continue;
      }
      const speech = sound.voices.say(id, text, { at: here, rank: RANK.CALL });
      if (app.options.subtitles || !speech || speech.mime) this.toast(`${first(id)}: “${manner(id, text)}”`);
      await (speech?.done ?? rest(4));
      await rest(3.2);
    }
  }
  /** You, aloud, if you want a voice. */
  mine(text, after = null) {
    return this.app.options.myVoice ? this.app.sound.voices.say('you', text, { rank: RANK.CALL, after }) : null;
  }

  /** Turns what happened in the simulation into words, speech and sound. */
  hear(e) {
    const { game, sound } = this.app,
      s = game.state,
      you = s.player;
    const close = (id) => dist(s.npcs[id], you),
      name = (id) => (s.met.includes(id) ? first(id) : 'a stranger'),
      cap = (t) => t[0].toUpperCase() + t.slice(1);
    if (e.type === 'act') {
      const n = e.seenBy.length,
        who = [...new Set(e.seenBy.map(name))];
      if (e.good) {
        if (n) this.toast(`${list(who)} saw you do a good turn.`, 'good');
        else if (e.kind === 'delivery') this.toast('Nobody saw you do it. Good deeds only count when they are seen.');
        return;
      }
      if (e.kind === 'splash') {
        this.toast(
          n
            ? `You ${deed(e.kind)}. ${cap(list(who))} saw it. A word of apology goes a long way.`
            : 'You drove through a puddle and soaked somebody. They will tell whoever they meet.',
          'bad',
        );
        return;
      }
      if (n) {
        this.toast(`You ${deed(e.kind)}. ${cap(list(who))} saw it.`, 'bad');
        sound.play('seen');
        for (const id of e.seenBy.slice(0, 3))
          this.say(
            id,
            e.kind === 'knock' ? HURT[e.seenBy.indexOf(id)] : OWN[id].saw[(e.seenBy.indexOf(id) + Math.floor(s.t)) % 2],
            'bad',
            3.6,
            e.seenBy[0] === id ? RANK.CALL : RANK.NOTICE,
          );
      } else if (e.kind !== 'fled') {
        this.toast(`You ${deed(e.kind)}. Nobody saw.`, 'good');
        this.mine(MINE.nobody);
      }
    } else if (e.type === 'ball') sound.town.knock(e.what, e.x, e.z, e.v);
    else if (e.type === 'tune') {
      if (e.room === 'bar') sound.play('coin');
      if (e.by !== 'you' && you.room === e.room)
        this.toast(e.room === 'bar' ? `Somebody puts “${e.name}” on the jukebox.` : `Leo plays “${e.name}”.`);
    } else if (e.type === 'leo') this.say('leo', counterLine('leo', e.what, e.n), 'good', 3.4, RANK.CALL);
    else if (e.type === 'played') {
      if (e.n) sound.town.claps(e.n);
      if (e.by === 'you')
        this.toast(
          !e.n
            ? 'You play it through to an empty room.'
            : e.tip
              ? `The lobby claps. There are ${e.tip} coins on the lid.`
              : 'The lobby claps.',
          e.n ? 'good' : '',
        );
    } else if (e.type === 'pool') this.pool(e, sound, cap);
    else if (e.type === 'gossip') {
      const d = close(e.a);
      if (d > 30) return;
      const near = d < 13;
      if (!near) return this.say(e.a, '...', '', 2.4);
      const [said, reply, how, back] = exchange(game, e);
      this.exchange(e.a, said, how, e.b, reply, back);
    } else if (e.type === 'report' && close(e.id) < 34) {
      this.say(
        e.id,
        FIXED.report,
        'bad',
        2.6,
        RANK.NOTICE,
        () => e.to && OWN[e.to] && this.say(e.to, OWN[e.to].told[0], 'bad', 2.6, RANK.NOTICE),
      );
      this.toast(`${name(e.id)} is talking to a warden.`, 'bad');
      sound.play('seen');
    } else if (e.type === 'approach') {
      this.say(e.id, e.text, { warn: 'good', tip: 'good' }[e.kind] ?? 'bad', 6.5, RANK.CALL);
      if (e.kind !== 'warn' && e.kind !== 'tip') sound.play('seen');
      this.toast(
        {
          demand: `${name(e.id)} wants money for silence. Talk to them soon, or they go to the wardens.`,
          warn: `${name(e.id)} came to warn you: "${e.text}"`,
          tip: `${name(e.id)} has a tip: "${e.text}"`,
          accuse: `${name(e.id)} is turning the street against you.`,
        }[e.kind],
        e.kind === 'warn' || e.kind === 'tip' ? 'good' : 'bad',
      );
    } else if (e.type === 'spurned') this.toast(`${name(e.id)} is done waiting, and goes to look for a warden.`, 'bad');
    else if (e.type === 'word') {
      if (close(e.a) < 30)
        this.say(e.a, FIXED.forYou, 'good', 3, RANK.NOTICE, () =>
          this.say(e.b, OWN[e.b].told[e.shift < -.02 ? 2 : 1], '', 2.4, RANK.NOTICE),
        );
      this.toast(
        `${first(e.a)} has spoken to ${first(e.b)} for you${e.shift < -0.02 ? `. ${Math.round(-e.shift * 100)} points less sure it was you` : ', but it changed little'}.`,
        'good',
      );
      sound.play('good');
    } else if (e.type === 'wordlost') this.toast(`${first(e.id)} could not find ${first(e.to)} today.`);
    else if (e.type === 'smear') {
      if (close(e.a) < 30) this.say(e.a, FIXED.smear, 'bad', 5, RANK.CALL);
    } else if (e.type === 'overheard') {
      this.toast(
        e.how === 'ear'
          ? `You overheard ${first(e.id)} telling a juror it was you. Tell people. Why would they care?`
          : `${first(e.id)} has been working on the jury. You can tell others about it.`,
        'good',
      );
      sound.play('clue');
    } else if (e.type === 'stop') {
      sound.play('coin');
      this.toast(`${e.left} to go.`);
    } else if (e.type === 'chase') {
      this.say(e.id, CHASE[e.id][0], 'bad', 2.6, RANK.CALL);
      this.app.chatter.yell = 5;
      sound.play('whistle');
      this.toast('A warden fits you to a story. Get out of sight, then change how you look.', 'bad');
    } else if (e.type === 'lost') {
      if (!game.exposure().chased) {
        this.toast('You lost them.', 'good');
        sound.play('good');
        if (close(e.id) < 28) this.say(e.id, LOST[e.id][Math.floor(s.t) % 2], '', 2.6, RANK.NOTICE);
        setTimeout(() => this.app.now === 'play' && this.mine(MINE.lost), 1600);
      }
    } else if (e.type === 'caught') {
      this.toast(`Held for two hours. Fine paid: ${e.fine}. The wardens call it settled. The neighbours do not.`, 'bad');
      sound.play('bad');
      this.mine(MINE.caught, this.say(e.id, CAUGHT[e.id], 'bad', 3, RANK.CALL));
    } else if (e.type === 'job') {
      sound.play('click');
      this.toast(e.job.text);
    } else if (e.type === 'jobstage') {
      sound.play('coin');
      this.toast(`Got it. You have ${Math.round(e.job.left)} seconds.`);
      if (e.job.side) return;
      if (e.job.kind === 'fare') {
        this.over(e.job.giver, 'board');
        this.ride(e.job.giver);
      } else if (e.job.kind !== 'lost') this.over(e.job.giver, 'collect');
    } else if (e.type === 'jobdone' && e.job.side) {
      const who = HANDS[e.job.hand].name;
      sound.play('good');
      this.toast(
        `Paid ${e.job.pay}${e.job.tipped ? `, and a tip of ${e.job.tipped}` : ''}. ${who[0].toUpperCase()}${who.slice(1)} will think of you next time.`,
        'good',
      );
    } else if (e.type === 'card') {
      sound.play('coin');
      this.toast(`Postcard ${e.found} of ${e.of}: ${e.title}. “${e.text}”`, 'good');
      if (e.all) this.toast('That is every postcard in Saltmarrow. A collector pays you 100 crowns for the set.', 'good');
    } else if (e.type === 'trial') {
      if (e.what === 'go') {
        sound.play('bell');
        this.toast(`${e.name}: go! Pass the ${e.gates} gates in order. The lights still count, and people are still watching.`);
      } else if (e.what === 'gate') sound.play('click');
      else if (e.what === 'stop') {
        sound.play('bad');
        this.toast(e.why, 'bad');
      } else {
        sound.play(e.medal ? 'good' : 'click');
        this.toast(
          `${e.name}: ${e.time.toFixed(1)} seconds. ${e.medal ? `${e.medal[0].toUpperCase()}${e.medal.slice(1)}!` : 'No medal this time.'}${e.best ? ' Your best yet.' : ''}${e.pay ? ` ${e.pay} crowns.` : ''}`,
          e.medal ? 'good' : '',
        );
      }
    } else if (e.type === 'jobdone') {
      sound.play('good');
      this.toast(`Paid ${e.job.pay}. ${first(e.job.giver)} will remember that.`, 'good');
      this.over(e.job.kind === 'letter' ? e.job.who : e.job.giver, { fare: 'arrive', letter: 'letter' }[e.job.kind] ?? 'paid');
    } else if (e.type === 'jobfail') {
      sound.play('bad');
      this.toast(e.why, 'bad');
    } else if (e.type === 'crash') {
      if (e.mine || e.loose) {
        sound.play('crash', e.v / 14);
        if (e.v > 6.5) sound.play('glass', Math.min(1, e.v / 15));
      }
      if (e.mine && e.damage >= 60 && !this.warned) {
        this.warned = true;
        this.toast('The engine is smoking. Bram at the garage can mend it.');
      }
    } else if (e.type === 'overturned') {
      if (e.mine)
        this.toast(
          e.roof
            ? 'You are on your roof. Get out, then heave the car back onto its wheels.'
            : 'You are on your side. Get out, then heave the car back onto its wheels.',
          'bad',
        );
    } else if (e.type === 'righted') {
      sound.play('thud');
      sound.play('bumper', .5);
    } else if (e.type === 'landed') {
      if (e.mine) sound.play(e.v > 5 ? 'crash' : 'thud', e.v / 16);
    } else if (e.type === 'clatter' || e.type === 'broke') {
      const d = Math.hypot(e.x - game.state.player.x, e.z - game.state.player.z),
        near = Math.max(0, 1 - d / 35) * Math.min(1, .3 + e.v / 10);
      if (near > .05) sound.play(e.type === 'broke' ? 'splinter' : e.kind === 'bin' ? 'bin' : 'knockbox', near);
    } else if (e.type === 'tuned') {
      sound.play('coin');
      this.toast(
        e.what === 'engine'
          ? 'Bram has been at the engine. It pulls harder and runs faster.'
          : 'New tyres. It will hold the road a little better.',
        'good',
      );
    } else if (e.type === 'scrape') {
      if (e.mine) sound.play('scrape', e.v / 4);
    } else if (e.type === 'bumper') sound.play('bumper', 1);
    else if (e.type === 'honk') sound.town?.horn(e.x, e.z);
    else if (e.type === 'redlight') {
      if (!(this.redT > performance.now())) {
        this.redT = performance.now() + 60000;
        this.toast('Straight through a red light. Anyone who saw it will talk.', 'bad');
      }
    } else if (e.type === 'skid') sound.play('skid', e.v / 4);
    else if (e.type === 'door') sound.play(e.open ? 'carOpen' : 'carShut');
    else if (e.type === 'lowfuel') {
      if (e.id === game.state.player.car) {
        sound.play('low');
        this.toast('Petrol is low. There are pumps by the garage and on the Strip: look for Petrol on the map.', 'bad');
      }
    } else if (e.type === 'barrier') {
      if (Math.hypot(e.x - game.state.player.x, e.z - game.state.player.z) < 25) sound.play('clunk');
    } else if (e.type === 'ticket') {
      sound.play('page');
      this.toast(
        e.season
          ? 'Your week’s parking is good here. In you go.'
          : 'A ticket for the car park. The first hour is free, then a crown for every three, six at most.',
      );
    } else if (e.type === 'paidpark') {
      if (e.pay || e.cleared) sound.play('coin');
      this.toast(
        e.cleared
          ? 'Paid. The car park has nothing against you.'
          : e.owes
            ? `Parking: ${e.due} crowns, and you have not got it. ${e.owes} are on the slate.`
            : e.pay
              ? `${e.lost ? 'No ticket for this car. ' : ''}Parking: ${e.pay} crown${e.pay > 1 ? 's' : ''}.`
              : 'Nothing to pay. Mind how you go.',
        e.owes ? 'bad' : '',
      );
    } else if (e.type === 'sent') {
      sound.play('coin');
      this.toast(`Bram is sending the lad for your ${e.name}. It will be at ${e.to} before long.`);
    } else if (e.type === 'brought') {
      sound.play('good');
      this.toast(`Your ${e.name} is at the kerb by ${e.to}.`, 'good');
    } else if (e.type === 'smashed')
      this.toast(`There has been a smash. Your ${e.name} got as far as it could; look for it on the map.`, 'bad');
    else if (e.type === 'noroom')
      this.toast('There is nowhere at the kerb to leave it just now. Move something and ask again.', 'bad');
    else if (e.type === 'soldcar') {
      sound.play('coin');
      this.toast(`Sold, for ${e.pay} crowns.`, 'good');
    } else if (e.type === 'season') {
      sound.play('coin');
      this.toast('A week’s parking. Come and go as you like.', 'good');
    } else if (e.type === 'tootall') this.toast('The bar says 2.4 metres. This lorry will not go in.', 'bad');
    else if (e.type === 'snapped') {
      sound.play('thud');
      if (e.mine) this.toast('You drove through the barrier. The car park has your number, and will want paying.', 'bad');
    } else if (e.type === 'dry') {
      if (e.id === game.state.player.car) {
        sound.play('cough');
        this.toast('Out of petrol. Fetch a can from a petrol station, or send for Bram.', 'bad');
      }
    } else if (e.type === 'can') {
      sound.play('coin');
      this.toast('A can of petrol. Stand by a car that needs it and pour it in.', 'good');
    } else if (e.type === 'rescued') {
      sound.play('good');
      this.toast(
        e.cost
          ? `Half an hour later Bram turns up with a can. ${e.cost} crowns.`
          : 'Half an hour later Bram turns up with a can. "Pay me when you can."',
      );
    } else if (e.type === 'nozzle') sound.play(e.up ? 'nozzle' : 'clunk');
    else if (e.type === 'busdoors') {
      const d = Math.hypot(e.x - game.state.player.x, e.z - game.state.player.z);
      if (d < 32) sound.play('busdoor', 1 - d / 34);
    } else if (e.type === 'waited') this.toast(e.came ? 'Here is the bus.' : 'No bus came.', e.came ? 'good' : 'bad');
    else if (e.type === 'fare') {
      sound.play('coin');
      this.toast(`${e.n} crown, as far as you like.`, '');
    } else if (e.type === 'busbell') {
      sound.play('busbell');
      this.toast(`Stopping at ${e.stop}.`, 'good');
    } else if (e.type === 'pouring') sound.play('pour', e.can ? .6 : 1);
    else if (e.type === 'filled') {
      const l = Math.round(e.litres);
      if (e.cost > 0) sound.play('till');
      if (e.why === 'blocked') this.toast('Something is in the way.', 'bad');
      else if (l >= 1)
        this.toast(
          e.can ? `${l} litres from the can.` : `${l} litres of petrol, ${e.cost} crowns.${e.full ? '' : ' You stopped early.'}`,
          'good',
        );
    } else if (e.type === 'mended') {
      sound.play('coin');
      this.toast('Bram knocks the dents out and sees to the engine. Good as new.', 'good');
    } else if (e.type === 'wrecked') {
      this.warned = false;
      if (e.id === this.app.game?.state.player.car) this.toast('This car is done for. Get out and find another.', 'bad');
    } else if (e.type === 'land') sound.play(e.hard >= 2 ? 'thud' : 'land');
    else if (e.type === 'thud' || e.type === 'bail') sound.play('thud');
    else if (e.type === 'vault' || e.type === 'climb') sound.play('land');
    else if (e.type === 'jump') sound.play('jump');
    else if (e.type === 'soaked') {
      sound.play('soaked');
      this.say(e.id, e.say, 'bad', 2.8, RANK.CALL);
    } else if (e.type === 'youSoaked') {
      sound.play('soaked');
      this.mine(MINE.soaked);
      if (!this.wetOnce) {
        this.wetOnce = true;
        this.toast('A car went through a puddle and soaked you. Keep back from the kerb when it is wet.');
      }
    } else if (e.type === 'plunge') {
      sound.play('plunge', Math.min(1, .35 + e.v / 9));
      this.app.view.wet?.crown(e.x, WATER, e.z, Math.min(1, e.v / 8));
    } else if (e.type === 'swim') {
      if (!this.swamOnce) {
        this.swamOnce = true;
        this.toast(
          'You are out of your depth and swimming. Hold run to strike out; it tires you. The buoys mark how far you can go, and there is a raft.',
        );
      }
    } else if (e.type === 'armsFull') this.toast('You cannot swim with your arms full.');
    else if (e.type === 'ashore') sound.play('soaked', .5);
    else if (e.type === 'swimSeen' || e.type === 'dripping') this.say(e.id, e.say, '', 3.2, RANK.CALL);
    else if (e.type === 'waiting') this.say(e.id, e.say, 'bad', 2.8, RANK.CALL);
    else if (e.type === 'bumped') {
      if (e.level !== 'brush' || e.again || game.state.t % 3 < 1)
        this.say(e.id, e.say, e.level === 'fall' || e.again ? 'bad' : '', 2.2, e.level === 'brush' ? RANK.CHAT : RANK.CALL);
      if (e.level === 'fall') sound.play('thud');
    } else if (e.type === 'knocked') sound.play('thud');
    else if (e.type === 'blocked')
      this.toast(
        game.state.player.car
          ? 'No room to get out here. Move the vehicle first.'
          : 'No way to a door you could open. Something is against it.',
      );
    else if (e.type === 'halted') {
      if (e.why === 'blocked') this.toast('Something is in the way of the door.');
      else if (e.why === 'gone') this.toast('It drove off.');
    } else if (e.type === 'scuff') sound.play('thud', .3);
    else if (e.type === 'blackout')
      this.toast(
        `You blacked out. You come round in Dr. Osei's clinic two hours later${e.fee ? `, ${e.fee} crowns poorer for the care` : ''}.`,
        'bad',
      );
    else if (e.type === 'look') {
      if (e.cost) sound.play('till');
      else sound.play('door');
      const by = game.server?.(game.state.player.room);
      if (e.what === 'coat') this.toast(`A ${e.to} coat. Stories about your old one no longer fit you.`, 'good');
      else if (e.what === 'hat')
        this.toast(e.to === 'none' ? 'Hat off.' : `A new hat. Anyone who remembers you bareheaded will look twice.`, 'good');
      else if (e.what === 'paint') this.toast(`The van is ${e.to} now.`, 'good');
      else if (e.what === 'hair') {
        sound.play('snip');
        if (by) this.say(by, counterLine(by, 'cut', game.state.t | 0), 'good', 3, RANK.CALL);
      }
      if (e.cost && by && e.what !== 'hair') this.say(by, counterLine(by, 'sold', game.state.t | 0), 'good', 3, RANK.CALL);
    } else if (e.type === 'inroom') {
      sound.play('chime');
      if (e.staff) this.greet(e.staff, e.id);
      else if (SHUT_TEXT[e.id] && !e.coming && !(e.id === 'flat' && game.state.flat)) this.toast(SHUT_TEXT[e.id]);
    } else if (e.type === 'greet') this.greet(e.id, e.room);
    else if (e.type === 'closing') {
      const who = HANDS[e.id].name,
        l = counterLine(e.id, 'closing', e.n - 1);
      if (e.n < 3) {
        if (l) this.say(e.id, l, '', 3.6, RANK.CALL);
      } else this.toast(`${who[0].toUpperCase()}${who.slice(1)} has gone home. The door still opens from the inside.`);
    } else if (e.type === 'helped') {
      const list = HELPED[e.voice],
        text = list[((game.state.t * 3) | 0) % list.length],
        speech = sound.voices.say(e.voice, text, { at: () => ({ x: e.x, y: 1.5, z: e.z }), rank: RANK.CALL });
      if (this.app.options.subtitles || !speech) this.toast(`The driver: “${text}”`, 'good');
    } else if (e.type === 'hauled' || e.type === 'motorist' || e.type === 'motoristReport') {
      // a driver you pulled from their car, in their own voice
      const m = game.state.motorists?.find((q) => q.id === e.id),
        set = JACKED[e.voice];
      if (!set) return;
      const kind = e.type === 'hauled' ? 'hauled' : e.type === 'motoristReport' ? 'told' : e.mood,
        list = set[kind],
        text = list[((game.state.t * 3) | 0) % list.length];
      const at = () => (m ? { x: m.x, y: 1.5, z: m.z } : { x: game.state.player.x, y: 1.5, z: game.state.player.z });
      const speech = sound.voices.say(e.voice, text, { at, rank: RANK.CALL });
      if (this.app.options.subtitles || !speech)
        this.toast(`${e.type === 'motoristReport' ? 'The driver, to the warden' : 'The driver'}: “${text}”`);
      if (e.type === 'motoristReport') this.toast('A driver has described you to the wardens.');
    } else if (
      e.type === 'walkerBumped' ||
      e.type === 'walkerHit' ||
      e.type === 'dodge' ||
      e.type === 'startled' ||
      e.type === 'walkerSoaked' ||
      e.type === 'walkerSwim'
    ) {
      // passers-by, in the street voices
      const s = game.state,
        w = s.walkers?.find((q) => q.id === (e.id ?? e.seen?.[0]));
      if (!w || Math.hypot(w.x - s.player.x, w.z - s.player.z) > 30) return;
      const n = (s.t * 3) | 0,
        list =
          e.type === 'walkerHit'
            ? PASSER.hit
            : e.type === 'startled'
              ? PASSER.saw
              : e.type === 'walkerSoaked'
                ? PASSER.soak
                : e.type === 'walkerSwim'
                  ? PASSER[e.rough ? 'rough' : 'swim']
                  : e.type === 'dodge'
                    ? n % 3
                      ? null
                      : STRANGERS[w.voice]
                    : e.again
                      ? PASSER.again
                      : PASSER[['brush', 'bump', 'shove', 'fall'][e.level]];
      if (e.type === 'walkerHit') sound.play('thud');
      if (e.type === 'walkerSoaked')
        sound.play('soaked', Math.max(.15, 1 - Math.hypot(w.x - s.player.x, w.z - s.player.z) / 30));
      if (!list) return;
      const text = list[n % list.length];
      const speech = sound.voices.say(w.voice, text, {
        at: () => ({ x: w.x, y: 1.5, z: w.z }),
        rank: e.type === 'startled' || e.type === 'dodge' ? RANK.CHAT : RANK.CALL,
      });
      if (this.app.options.subtitles && speech && e.type !== 'startled') this.toast(`A passer-by: “${text}”`);
    } else if (e.type === 'desk') {
      // the Warden Post's front desk
      const n = e.causes.length,
        coats = [...new Set(e.causes.filter((c) => c.coat).map((c) => `${c.coat} coat${c.hat ? ` and ${c.hat}` : ''}`))];
      if (e.what === 'ask')
        this.toast(
          n
            ? `The wardens hold ${n} report${n > 1 ? 's' : ''} that fit you as you look now: that you ${list(e.causes.map((c) => (KINDS[c.kind] ? deed(c.kind) : 'trouble').replace(/^you /, '')))}${coats.length ? `. They describe someone in a ${list(coats)}` : ''}. Owning up costs ${e.fine} crowns.`
            : 'Nothing on their books fits you as you look now.',
          n ? 'bad' : 'good',
        );
      else {
        if (e.id) this.say(e.id, counterLine(e.id, 'sold', game.state.t | 0), 'good', 3, RANK.CALL);
        sound.play('coin');
        this.toast(
          `You owned up to ${n} report${n > 1 ? 's' : ''} and paid ${e.fine} crowns. The wardens will not give chase for ${n > 1 ? 'them' : 'it'}; the town still remembers.`,
          'good',
        );
      }
    } else if (e.type === 'bought') {
      sound.play('coin');
      this.toast(
        'Bought. It is yours for good: it stays where you leave it, and Bram will have it brought to your door if you ask there.',
        'good',
      );
    } else if (e.type === 'worktalk') {
      // something seen on the way in, told at work: only if you are near enough to hear it
      const s = game.state,
        w = s.walkers.find((q) => q.id === e.from),
        mate = s.walkers.find((q) => q.id === e.mate);
      if (
        !w ||
        Math.hypot(w.x - s.player.x, w.z - s.player.z) > 14 ||
        (w.inside && (e.house ? s.player.home !== e.house : s.player.room !== e.place))
      )
        return;
      const n = (s.t * 3) | 0,
        speak = (q, text, then) => {
          const speech = sound.voices.say(q.voice, text, { at: () => ({ x: q.x, y: 1.5, z: q.z }), rank: RANK.NOTICE });
          if (this.app.options.subtitles || !speech)
            this.toast(
              `${q === w ? (e.house ? 'At the table' : 'You overhear') : 'The answer'}: “${text}”`,
              q === w ? 'bad' : '',
            );
          if (then) speech?.done?.then(then);
        };
      speak(w, (DAY[e.kind] ?? DAY.other)[0], () =>
        mate ? speak(mate, DAY.reply[n % 3]) : e.to && this.say(e.to, OWN[e.to].told[0], 'bad', 2.6, RANK.NOTICE),
      );
    } else if (e.type === 'cargone') {
      const s = game.state,
        w = s.walkers.find((q) => q.id === e.id);
      if (!w || Math.hypot(w.x - s.player.x, w.z - s.player.z) > 30) return;
      const text = DAY.gone[/bike|scooter|bicycle/.test(e.kind) ? 0 : 1],
        speech = sound.voices.say(w.voice, text, { at: () => ({ x: w.x, y: 1.5, z: w.z }), rank: RANK.CALL });
      if (this.app.options.subtitles || !speech) this.toast(`A passer-by: “${text}”`);
    } else if (e.type === 'passed') {
      const s = game.state,
        n = s.npcs[e.to];
      if (n && Math.hypot(n.x - s.player.x, n.z - s.player.z) < 25)
        this.toast(`A passer-by is telling ${first(e.to)} what they saw.`, 'bad');
    } else if (e.type === 'short' && e.id) this.say(e.id, counterLine(e.id, 'short', game.state.t | 0), 'bad', 3, RANK.CALL);
    else if (e.type === 'ate' || e.type === 'healed') {
      sound.play('coin');
      if (e.id) this.say(e.id, counterLine(e.id, 'sold', game.state.t | 0), 'good', 3, RANK.CALL);
      this.toast(
        e.type === 'healed' ? 'Patched up. You feel yourself again.' : `You have ${e.what}. You feel better for it.`,
        'good',
      );
    } else if (e.type === 'shop' && e.kind === 'hair' && e.room) {
      const by = game.server(e.room);
      if (by) this.say(by, counterLine(by, 'chair', e.visits), '', 3.4, RANK.CALL);
    } else if (e.type === 'home') {
      // somebody in their own house
      const w = s.walkers.find((q) => q.id === e.id),
        lines = HOUSE[e.say],
        text = lines[((s.t * 3) | 0) % lines.length],
        speech = sound.voices.say(e.voice, text, { at: () => ({ x: w.x, y: (w.lv ?? 0) + 1.5, z: w.z }), rank: RANK.CALL });
      if (e.say === 'out') sound.play('seen');
      if (this.app.options.subtitles || !speech)
        this.toast(
          `“${text}”`,
          { in: 'good', call: 'good', gift: 'good', leave: 'good', out: 'bad', wardens: 'bad', no: 'bad', night: 'bad' }[e.say],
        );
    } else if (e.type === 'inhome') {
      sound.play('door');
      if (e.sale && !e.yours) this.toast(`Number ${e.id}: two floors, furnished, with a place for your cars. Have a look round.`);
      else if (e.who && !e.guest) this.toast("This is somebody's home, and nobody asked you in.", 'bad');
    } else if (e.type === 'outhome') sound.play('door');
    else if (e.type === 'latch') {
      sound.play('click');
      this.toast('The door was not locked. Nobody locks up in this town.');
    } else if (e.type === 'doorknock') {
      sound.play('thud', .5);
      setTimeout(() => sound.play('thud', .5), 260);
    } else if (e.type === 'callknock') {
      if (Math.hypot(e.x - s.player.x, e.z - s.player.z) < 24)
        for (const [n, v] of [
          [300, .4],
          [580, .4],
          [860, .45],
        ])
          setTimeout(() => sound.play('thud', v), n);
      if (e.you && s.player.home === e.house) this.toast('Somebody is at your front door.');
    } else if (e.type === 'gift') this.toast('They brought you a pork pie. It is in your bag.', 'good');
    else if (e.type === 'fond')
      this.toast('You have a friend on the street now. If they see you slip, they will keep it to themselves, once.', 'good');
    else if (e.type === 'kept') this.toast('Your neighbour saw that, and looked away. They will not tell this time.', 'good');
    else if (e.type === 'warned') {
      if (s.player.home === e.house) this.toast('You hear your name at the table. That is another door shut to you.', 'bad');
    } else if (e.type === 'nobody') this.toast('Nobody answers.');
    else if (e.type === 'answered') {
      sound.play('door');
      this.say(e.id, e.say, '', 3.2, RANK.CALL);
    } else if (e.type === 'goodnight') this.say(e.id, e.say, '', 2.4, RANK.CALL);
    else if (e.type === 'doorshut') {
      if (Math.hypot(e.x - s.player.x, e.z - s.player.z) < 20) sound.play('door');
    } else if (e.type === 'sentaway') {
      const d = BED[e.id],
        heard = sound.voices.say(e.id, e.say, { at: () => ({ x: d.x, y: 1.6, z: d.z }), rank: RANK.CALL });
      if (this.app.options.subtitles || !heard) this.toast(`${first(e.id)}, through the door: “${manner(e.id, e.say)}”`, 'bad');
    } else if (e.type === 'moveon') this.say(e.id, MOVE_ON, 'bad', 3, RANK.CALL);
    else if (e.type === 'noise') this.toast(`${first(e.id)} has sent for the wardens. Best be gone.`, 'bad');
    else if (e.type === 'housetalk')
      this.toast(
        `They say somebody ${KINDS[e.kind].text}. ${e.n} ${e.n === 1 ? 'person has' : 'people have'} heard it, and ${e.you ? `${e.you} ${e.you === 1 ? 'says' : 'say'} it was you` : 'none of them says it was you'}.`,
        e.good ? 'good' : e.you ? 'bad' : '',
      );
    else if (e.type === 'telly') {
      sound.play('click');
      const g = e.news;
      this.toast(
        !g
          ? 'On the television: the weather, the ferry times, and nothing about you.'
          : `On the television: “Somebody ${KINDS[g.kind].text}, neighbours say.”`,
        g && !g.good ? 'bad' : '',
      );
    } else if (e.type === 'gothome') {
      sound.play('till');
      this.toast(
        e.what === 'buy'
          ? `Number ${e.id} is yours. Bed, wardrobe, strongbox and kitchen are all inside.`
          : `Number ${e.id} is yours for ${e.cost} crowns a day, taken each midnight.`,
        'good',
      );
    } else if (e.type === 'rent')
      this.toast(`${e.cost} crowns went on the rent for number ${e.id}${e.safe ? ', out of the strongbox' : ''}.`);
    else if (e.type === 'evicted') {
      sound.play('door');
      this.toast(
        `${e.mine ? `You gave up number ${e.id}` : `You could not pay the rent, so number ${e.id} is to let again`}.${e.back ? ` The ${e.back} crowns from the strongbox are in your pocket.` : ''}`,
        e.mine ? '' : 'bad',
      );
    } else if (e.type === 'plate') {
      sound.play('coin');
      if (e.id) this.say(e.id, counterLine(e.id, 'sold', game.state.t | 0), 'good', 3, RANK.CALL);
      this.toast(`You have ${e.what}. Take it to a free table and sit down.`);
    } else if (e.type === 'plateleft') this.toast('You left your plate at the door.');
    else if (e.type === 'eaten') this.toast(`That was good. Health ${e.hp}.`, 'good');
    else if (e.type === 'picked') {
      sound.play('click');
      if (e.first) this.toast('In your basket. Pay at the till before you leave.');
    } else if (e.type === 'vended') {
      sound.play('till');
      sound.play('knockbox', 1);
      this.toast(
        `${e.what[0].toUpperCase()}${e.what.slice(1)} drops into the tray. It is in your pockets: ${keyName(codeOf(this.app.options, 'bag'))} uses the best of it.`,
      );
    } else if (e.type === 'bell') this.app.mode('book', 'bell');
    else if (e.type === 'coins') {
      sound.play('till');
      this.toast(`${e.n} in coins from the broken meter.`, 'good');
    } else if (e.type === 'felled') {
      const d = Math.hypot(e.x - game.state.player.x, e.z - game.state.player.z),
        near = Math.max(0, 1 - d / 45);
      if (near > .05) {
        sound.play('bin', near);
        sound.play('knockbox', near);
      }
      if (e.mine && e.kind === 'hydrant') this.toast('You have broken a hydrant. The street is getting wet.', 'bad');
    } else if (e.type === 'curtain') sound.play('curtain');
    else if (e.type === 'behind')
      this.toast(
        e.seen ? 'They saw you go in. The curtain will not help.' : 'Keep still behind the curtain until they give up.',
        e.seen ? 'bad' : '',
      );
    else if (e.type === 'putback') this.toast('You put it all back.');
    else if (e.type === 'unpaid') {
      if (e.id) this.say(e.id, counterLine(e.id, 'unpaid', game.state.t | 0), 'bad', 3, RANK.CALL);
      this.toast(`You have not paid for what is in your basket (${e.cost}). Walk out now and it is theft.`, 'bad');
    } else if (e.type === 'paid') {
      sound.play('till');
      if (e.id) this.say(e.id, counterLine(e.id, 'sold', game.state.t | 0), 'good', 3, RANK.CALL);
      const s = game.state.player,
        key = (n) => keyName(codeOf(this.app.options, n));
      this.toast(
        s.keeps?.umbrella && !this.told
          ? ((this.told = true), `Paid. Your umbrella opens by itself when it rains. ${key('brolly')} keeps it closed.`)
          : s.keeps?.torch && s.light === undefined
            ? `Paid. ${key('torch')} turns the torch on and off.`
            : `Paid ${e.cost}. It is in your pockets: ${key('bag')} uses the best of it, and the notebook lists it all.`,
        'good',
      );
      if (s.keeps?.torch) s.light ??= false;
    } else if (e.type === 'stole') {
      sound.play('bad');
      this.toast(
        `You walked out without paying. ${e.seen.length ? `${e.seen.length === 1 ? 'A customer' : `${e.seen.length} customers`} saw you` : 'Only the shopkeeper saw'}${e.told ? ', and the wardens have been sent for' : ''}. They will not serve you until you settle it.`,
        'bad',
      );
    } else if (e.type === 'squared') {
      sound.play('till');
      if (e.id) this.say(e.id, counterLine(e.id, 'squared', 0), 'good', 3, RANK.CALL);
      this.toast(`You paid the ${e.cost} you owed. The wardens let it go; whoever saw it may still talk.`, 'good');
    } else if (e.type === 'used')
      this.toast(
        e.what.includes('bandage') || e.what.includes('painkillers')
          ? `Better. Health ${e.hp}.`
          : `You had ${e.what}. Health ${e.hp}.`,
        'good',
      );
    else if (e.type === 'till') {
      const q = game.state.player;
      if (q.room === e.room) sound.play('till');
    } else if (e.type === 'safe') {
      sound.play(e.can ? 'clunk' : 'coin');
      this.toast(
        e.put
          ? `${e.put} crowns are in the strongbox. The wardens cannot fine you for what you do not carry.`
          : e.take
            ? `You took ${e.take} crowns out of the strongbox.`
            : e.can === 'put'
              ? 'The petrol can stays here.'
              : 'You have the petrol can.',
        e.can ? '' : 'good',
      );
    } else if (e.type === 'cooked') this.toast(`A hot meal at your own table. Health ${e.hp}.`, 'good');
    else if (e.type === 'sentfor') this.toast('The wardens are being told where you are. Get out of there.', 'bad');
    else if (e.type === 'atdoor') {
      sound.play('thud', .8);
      setTimeout(() => sound.play('thud', .8), 220);
      this.toast('A warden is at the door!', 'bad');
    } else if (e.type === 'leased') {
      sound.play('till');
      this.toast('The flat on Linden Court is yours. Rest, save and change your clothes here whenever you like.', 'good');
    } else if (e.type === 'slept') {
      if (e.by) this.say(e.by, counterLine(e.by, 'sold', game.state.t | 0), 'good', 3, RANK.CALL);
      this.toast(`You slept ${e.hours} hours. The town kept talking. Your game is saved.`);
    } else if (e.type === 'noticed') {
      this.say(e.id, FIXED.noticed, 'bad', 3, RANK.CALL);
      this.toast('They noticed you. Stay further back, and out of their eyes.', 'bad');
      sound.play('bad');
    } else if (e.type === 'salvage') {
      sound.play('click');
      if (e.n < 3) this.toast('Ash, rope, broken glass. Keep looking.');
    } else if (e.type === 'paper') {
      const p = e.issue;
      this.toast(`The Bell: "${p.head}." ${p.sky}`.replace('?.', '?'), p.top === 'player' ? 'bad' : p.top ? 'good' : '');
      sound.voices.say('crier', paperCry(p.top), { rank: RANK.NOTICE, gain: .5 });
    } else if (e.type === 'gather') {
      this.toast('Lantern Night. The town is gathering in Lantern Gardens, and anyone may take the step and speak.', 'good');
      sound.play('bell');
    } else if (e.type === 'speech') {
      const near = e.by === 'player' || close(e.by) < 24,
        moved = Math.round(Math.abs(e.shift) * 100),
        how = e.shift < -0.005 ? 'good' : e.shift > 0.005 ? 'bad' : '';
      const speech = near ? (e.by === 'player' ? this.mine(e.text) : this.say(e.by, e.text, how, 8, RANK.CALL)) : null;
      if (near) {
        const told = new Set();
        (speech?.done ?? new Promise((ok) => setTimeout(ok, 2200))).then(async () => {
          for (const q of e.loudest) {
            const text = CROWD[q.shift < -0.01 ? 0 : q.shift > 0.01 ? 1 : 2],
              mine = manner(q.id, text);
            if (q.id === e.by || told.has(mine)) continue;
            told.add(mine);
            if (this.app.now !== 'play') return;
            this.say(q.id, text, q.shift < 0 ? 'good' : 'bad', 4, RANK.NOTICE);
            await new Promise((ok) => setTimeout(ok, 750));
          } // not all at once, and no two alike
        });
      }
      this.toast(
        `${e.by === 'player' ? `You: "${e.text}"` : near ? `${name(e.by)} takes the step.` : `${name(e.by)} spoke at Lantern Night while you were away.`} ${e.heard} heard it. ${how ? `On average they are ${moved} points ${e.shift < 0 ? 'less' : 'more'} sure it was you.` : 'It changed little.'}`,
        how,
      );
      if (how) sound.play(how);
    } else if (e.type === 'press') {
      const g = s.minds.juno.guilt.player;
      this.toast(
        `Juno Reyes is writing tomorrow's Bell. ${g >= 0.5 ? 'She means to print your name.' : g < 0.34 ? 'She does not think it was you.' : 'She has not made up her mind.'} The town reads it at eight.`,
        g >= 0.5 ? 'bad' : '',
      );
    } else if (e.type === 'morning') {
      sound.play('bell');
      const d = Math.ceil((HEARING - s.t) / HOUR / 24);
      if (d > 0)
        this.toast(d > 1 ? `Morning of day ${e.day}. The hearing is on day 4 at noon.` : 'The hearing is today, at noon.');
      if (e.day === 2) this.toast('Tonight is Lantern Night. From half past seven the whole town will be in Lantern Gardens.');
    }
  }

  update(yaw) {
    const { game, view } = this.app,
      s = game.state,
      you = s.player,
      ex = game.exposure(),
      left = Math.max(0, HEARING - s.t) / HOUR;
    const sky = game.weather();
    $('#time').textContent = `Day ${game.day()}, ${clock(game.hour())}`;
    $('#sky').hidden = sky.kind === 'clear';
    $('#sky').textContent =
      sky.kind === 'fog'
        ? sky.bank > .68
          ? 'Thick fog: people see a third as far'
          : sky.bank < .3
            ? 'Thin fog: people see less far'
            : 'Fog: people see half as far'
        : 'Rain: people see less far';
    $('#left').textContent =
      left >= 24
        ? `${Math.floor(left / 24)}d ${Math.floor(left % 24)}h to the hearing`
        : `${Math.floor(left)} hours to the hearing`;
    $('#money').textContent = s.money;
    const hp = Math.round(you.hp ?? 100),
      bar = $('#hp');
    bar.hidden = hp >= 100;
    if (hp < 100) {
      bar.querySelector('i').style.setProperty('--hp', `${hp}%`);
      bar.querySelector('em').textContent = hp < 30 ? 'Badly hurt: rest, or see Dr. Osei' : 'Hurt';
    }
    const word = ex.chased
      ? 'Wanted on sight'
      : ex.warden > 0.75
        ? 'Wardens have heard about you'
        : ex.people > 5
          ? 'The whole street knows'
          : ex.people > 0
            ? `${ex.people} could point at you`
            : 'Nobody fits you to anything';
    const el = $('#word');
    if (el.textContent !== word) el.textContent = word;
    $('#heat').style.transform = `scaleX(${ex.chased ? 1 : Math.max(ex.warden, Math.min(0.6, ex.people * 0.07))})`;
    document.body.classList.toggle('chased', ex.chased);
    const key = JURORS.map((id) => (s.met.includes(id) ? (blame(s, id).clears ? 'y' : 'n') : 'q')).join('');
    if (key !== this.jury) {
      this.jury = key;
      const MARK = { y: ['✓', 'would clear you'], n: ['✕', 'would convict you'], q: ['?', 'you have not spoken'] };
      fill(
        $('#jury'),
        JURORS.map((id, i) => h('i', { class: key[i], title: `${first(id)}: ${MARK[key[i]][1]}` }, MARK[key[i]][0])),
      );
      $('#juryText').textContent = `${[...key].filter((k) => k === 'y').length} of 4 jurors needed`;
    }
    this.task();
    this.prompts();
    this.follow();
    this.wheel(game, you);
    this.tick = (this.tick ?? 0) + 1;
    if (this.tick % 2) drawMini($('#mini'), game, yaw, this.app.goal());
    this.placeLabels(view, s, you);
  }
  task() {
    const t = this.app.task(),
      key = JSON.stringify(t);
    if (key === this.taskKey) return;
    this.taskKey = key;
    fill(
      $('#task'),
      h('b', {}, t.title),
      h('span', {}, t.text),
      t.left !== undefined && t.left !== null && h('em', { class: t.left < 15 && !t.up ? 'short' : '' }, `${t.left}s`),
    );
  }
  /** How fast, what state the car is in, and the name of each district as you come into it. */
  wheel(game, you) {
    const c = you.car && game.car(you.car),
      e = $('#speed');
    e.hidden = !c;
    if (c) {
      const v = Math.round(Math.hypot(c.v, c.u ?? 0) * 3.6),
        w = Math.max(0, 100 - Math.round(c.damage ?? 0)),
        key = `${v}|${w}|${c.flat}|${c.over}`;
      if (key !== this.speedKey) {
        this.speedKey = key;
        e.querySelector('b').textContent = v;
        $('#state').textContent = c.over
          ? 'Overturned'
          : w > 92
            ? ''
            : w > 60
              ? 'Dented'
              : w > 25
                ? 'Badly damaged'
                : 'Nearly wrecked';
        $('#state').className = w > 60 && !c.over ? '' : 'bad';
      }
    }
    if (c) this.dials(c, e);
    const now = you.z < -4 ? 'The Hills' : (AREA[districtAt(you.z, you.x)] ?? '');
    if (now && now !== this.where) {
      const first = !this.where;
      this.where = now;
      if (first) return;
      const el = $('#where');
      el.textContent = now;
      el.classList.remove('on');
      void el.offsetWidth;
      el.classList.add('on');
    }
  }
  /** The rev counter, the gear, and the indicator arrows, which flash with the lamps on the car. */
  dials(c, e) {
    const box = this.app.gearbox,
      k = this.app.signal,
      two = isTwo(c),
      pedal = PEDAL.has(kindOf(c)),
      blink = this.app.view.cars?.blinking,
      r = box.red ? Math.min(1, box.rpm / box.red) : 0;
    const fuel = pedal ? 0 : Math.ceil(level(c) * 100),
      key = `${fuel}|${two}|${pedal}|${Math.round(r * 60)}|${box.gear}|${blink && (k.side || k.hazard) ? k.side + 9 * k.hazard : 0}`;
    if (key === this.dialKey) return;
    this.dialKey = key;
    e.classList.toggle('two', two);
    e.classList.toggle('pedal', pedal);
    $('#revs s').style.transform = `scaleX(${r.toFixed(3)})`;
    $('#revs').classList.toggle('hot', r > .86);
    if (!pedal) {
      $('#fuel s').style.transform = `scaleX(${fuel / 100})`;
      $('#fuel').classList.toggle('low', fuel <= LOW * 100);
    }
    $('#gear').textContent = box.gear < 0 ? 'R' : box.gear === 0 ? 'N' : String(box.gear);
    e.querySelectorAll('.sig').forEach((a, j) => a.classList.toggle('on', !!blink && (k.hazard || k.side === (j ? -1 : 1))));
  }
  follow() {
    const s = this.app.game.state,
      id = s.tailing,
      e = $('#tail');
    e.hidden = !id;
    if (!id) return;
    const d = dist(s.npcs[id], s.player);
    $('#tailName').textContent =
      s.notice > 0.35
        ? `${first(id)} is getting suspicious`
        : d > 22
          ? `Following ${first(id)}: do not lose them`
          : `Following ${first(id)}`;
    $('#tailBar').style.transform = `scaleX(${(s.tail[id] ?? 0) / 22})`;
    e.classList.toggle('warn', s.notice > 0.35);
  }
  prompts() {
    const list = (this.list = this.app.game.actions().slice(0, 9)),
      ids = list.map((a) => a.id + a.label + (a.off ? 1 : 0)).join('|') + this.sel;
    if (this.sel >= list.length) this.sel = 0;
    if (ids !== this.ids) {
      this.ids = ids;
      fill(
        $('#prompts'),
        list.map((a, i) =>
          h(
            'li',
            { class: `${i === this.sel ? 'on ' : ''}${a.off || !a.id ? 'off ' : ''}${a.crime || a.hold === 3 ? 'crime' : ''}` },
            h('kbd', {}, i === this.sel ? keyName(codeOf(this.app.options, 'act')) : String(i + 1)),
            h('span', {}, a.label + (a.hold ? (this.app.options.tap ? ' (takes a moment)' : ' (hold)') : '')),
            h('i'),
          ),
        ),
      );
    }
  }
  /** E, a digit, or a button press on one of the prompts. */
  use(index = this.sel) {
    const a = this.list?.[index];
    if (!a || a.off || !a.id) {
      if (a) this.app.sound.play('close');
      return;
    }
    if (a.hold && this.app.options.tap && this.holding?.id === a.id) return this.hold(0, false);
    if (a.hold) {
      this.holding = { id: a.id, need: a.hold, t: 0, index };
      return;
    }
    this.app.act(a.id);
  }
  hold(dt, down) {
    this.app.view.people.work = this.holding && { to: this.holding.id === 'salvage' ? { x: DOORS.wreck.x, z: 290 } : null };
    const q = this.holding;
    if (!q) return;
    const row = $('#prompts').children[q.index];
    if (!down || !this.list.some((a) => a.id === q.id)) {
      this.holding = null;
      if (row) row.lastChild.style.width = 0;
      return;
    }
    q.t += dt;
    if (row)
      row.lastChild.style.width = `${q.id === 'cue:draw' ? (this.app.game.state.pool?.draw ?? 0) * 100 : Math.min(100, (q.t / q.need) * 100)}%`;
    if (q.id === 'cue:draw') return; /* how hard you will strike */
    if (q.t >= q.need) {
      this.holding = null;
      this.app.act(q.id);
    }
  }

  placeLabels(view, s, you) {
    const now = performance.now(),
      used = [];
    if (!this.box || this.tick % 30 === 0) {
      const a = $('#task').getBoundingClientRect(),
        c = $('#stand').getBoundingClientRect();
      this.box = { left: a.right + 8, low: a.bottom + 4, right: c.left - 8, high: c.bottom + 4 };
    }
    const box = this.box;
    for (const [id, b] of this.bubbles) if (b.until < now) this.bubbles.delete(id);
    const others = [...this.bubbles.values()]
        .filter((b) => b.w && !b.w.inside && dist(b.w, you) < 20)
        .map((b) => ({ w: b.w, b, d: dist(b.w, you) })),
      near = [
        ...others,
        ...inSight(this.app.game)
          .map((p) => ({ p, n: s.npcs[p.id], d: dist(s.npcs[p.id], you) }))
          .filter((q) => q.d < 13 || this.bubbles.has(q.p.id))
          .sort((a, b) => this.bubbles.has(b.p.id) - this.bubbles.has(a.p.id) || a.d - b.d),
      ].slice(0, LABELS);
    near.forEach(({ p, w: o, b: word, d }, i) => {
      const l = o ?? view.people.last[CAST.indexOf(p)],
        at = view.toScreen(l.x, 2.45, l.z),
        e = this.labels[i],
        b = word ?? this.bubbles.get(p.id),
        met = !o && s.met.includes(p.id);
      if (at.behind) {
        e.hidden = true;
        return;
      }
      const text = b ? b.text : met ? first(p.id) : p.role,
        cls = `label ${b ? `talk ${b.mood}` : met ? (JURORS.includes(p.id) ? (blame(s, p.id).clears ? 'juror y' : 'juror n') : '') : 'new'}`;
      if (e.className !== cls) e.className = cls;
      if (e.textContent !== text) e.textContent = text;
      e.hidden = false;
      const w = e.offsetWidth / 2 + 4,
        tall = e.offsetHeight + 4;
      let { x, y } = at;
      if (b) {
        const top = y - tall;
        if (x > -w && top < box.low && x - w < box.left) x = box.left + w;
        if (x < innerWidth + w && top < box.high && x + w > box.right)
          x = Math.max(x - w < box.left && top < box.low ? x : 0, box.right - w);
      } // words keep clear of the panels in the corners
      for (
        let k = 0, hit;
        k < 8 && (hit = used.find((u) => Math.abs(u.x - x) < u.w + w && y > u.y - u.tall && y - tall < u.y));
        k++
      )
        y = hit.y - hit.tall;
      used.push({ x, y, w, tall });
      e.style.transform = `translate(-50%,-100%) translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      e.style.opacity = b ? 1 : Math.max(0.25, 1.3 - d / 13);
    });
    for (let i = near.length; i < LABELS; i++) this.labels[i].hidden = true;
    const goal = this.app.goal(),
      there = goal && dist(goal, you) < 2.5;
    this.marker.hidden = !goal || there;
    if (!goal || there) return;
    const q = view.toScreen(goal.x, 3.4, goal.z),
      m = 46;
    let { x, y } = q;
    if (q.behind) {
      x = innerWidth - x;
      y = innerHeight;
    }
    x = Math.max(m, Math.min(innerWidth - m, x));
    y = Math.max(90, Math.min(innerHeight - 150, y));
    const key = innerWidth + innerHeight * 1e5 + this.app.options.text;
    if (this.miniKey !== key) {
      this.miniKey = key;
      this.miniAt = $('#mini').getBoundingClientRect();
    }
    const r = this.miniAt;
    if (x < r.right + m && y > r.top - 12) x = r.right + m;
    const c = this.box;
    if (c) {
      if (y - 40 < c.low && x < c.left + m) x = c.left + m;
      else if (y - 40 < c.high && x > c.right - m) x = c.right - m;
    } // never behind the little map
    this.marker.style.transform = `translate(-50%,-100%) translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    this.marker.lastChild.textContent = `${Math.round(dist(goal, you))} m`;
  }
}
