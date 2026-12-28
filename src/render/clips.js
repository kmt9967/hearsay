// Which recorded movement is played when. Shared with tools/people.mjs, which packs only these.
export const CLIPS = {
  idle: 'idle_neutral_02',
  idle2: 'idle_neutral_01',
  wait: 'idle_waiting_01',
  look: 'idle_look_around_01',
  walk: 'walk_neutral',
  run: 'run_neutral',
  sit: 'sit_chair_idle_neutral_01',
  hold: 'hold_bag_idle',
  paper: 'newspaper_hand_idle',
  drink: 'drink_idle',
  scratch: 'idle_scratch_head_01',
  stretch: 'idle_stretch_arms_01',
  face: 'idle_touch_face_01',
  talk: 'talk_neutral_01',
  talk2: 'talk_neutral_02',
  chat: 'talk_relaxed_01',
  chat2: 'talk_relaxed_02',
  angry: 'talk_angry_01',
  excited: 'talk_excited_01',
  sad: 'talk_sad_01',
  nervous: 'talk_nervous_01',
  cool: 'talk_cool',
  shrug: 'shrug_01',
  laugh: 'laugh_low',
  listen: 'listen_neutral_02',
  listen2: 'listen_relaxed_01',
  heavy: 'listen_sad_01',
  nod: 'listen_accept_03',
  nod2: 'listen_accept_04',
  no: 'listen_deny_03',
  think: 'thoughtful_01',
  wave: 'wave_01',
  crouch: 'crouch_idle',
  crouchIn: 'crouch_in',
  crouchOut: 'crouch_out',
  // Gaits from slowest to fastest (people.js picks the two either side of the speed), turns on the spot, a chair, and moving when hurt.
  slow: 'walk_slow_01',
  stroll: 'walk_stroll_01',
  fast: 'walk_fast_01',
  jog: 'run_slow_01',
  sprint: 'run_fast_01',
  limp: 'walk_bruised',
  hobble: 'run_injured',
  turnL: 'turn_left_90',
  turnR: 'turn_right_90',
  sitDown: 'sit_down_chair_01',
  standUp: 'sit_stand_up_chair_01',
};
/** Played once from the start whenever it comes up. */
export const ONCE = new Set(['shrug', 'laugh', 'nod', 'nod2', 'no', 'think', 'wave', 'scratch', 'stretch', 'face']);
// What the hands and body do while somebody speaks with this feeling.
const SPOKEN = {
  plain: ['talk', 'talk2'],
  warm: ['chat', 'chat2'],
  cold: ['talk2', 'cool'],
  angry: ['angry'],
  afraid: ['nervous'],
  sly: ['cool'],
  glad: ['excited', 'chat2'],
  sad: ['sad'],
  shock: ['excited'],
  warn: ['talk', 'nervous'],
  accuse: ['angry'],
  thanks: ['chat2', 'chat'],
  hush: ['cool', 'nervous'],
  shout: ['angry'],
  ask: ['chat', 'talk2'],
  doubt: ['talk2', 'shrug'],
};
export const speaking = (feel, n, officer) => {
  const l = SPOKEN[feel] ?? SPOKEN.plain;
  return officer && feel === 'warm' ? 'talk' : l[n % l.length];
};
const AGREE = { glad: 1, warm: 1, thanks: 1 },
  REFUSE = { cold: 1, angry: 1, accuse: 1 };
/** How somebody listens: mostly still, now and then a nod, a shake of the head or a thought, each at their own moment. */
export function listening(mood, i, now) {
  const t = now / 6.5 + i * .37,
    beat = Math.floor(t),
    part = (t - beat) * 6.5,
    pick = (beat * 7 + i * 3) % 5;
  if (part > 4 && part < 6.2) {
    if (REFUSE[mood]) {
      if (pick < 3) return 'no';
    } else if (pick < (AGREE[mood] ? 4 : 2)) return pick % 2 ? 'nod' : 'nod2';
    else if (pick === 4) return 'think';
  }
  return mood === 'sad' || mood === 'afraid' ? 'heavy' : (beat + i) % 3 ? 'listen' : 'listen2';
}
/** Small things people do while they stand about. */
export const idling = (i, now) => {
  const t = now / 8 + i * .61,
    beat = Math.floor(t),
    part = (t - beat) * 8,
    k = (beat * 5 + i * 3) % 9;
  return part < [3.5, 6.6, 5][k] && k < 3
    ? ['scratch', 'stretch', 'face'][k]
    : k === 4
      ? 'look'
      : ['idle', 'idle2', 'wait'][(beat + i) % 3];
};
