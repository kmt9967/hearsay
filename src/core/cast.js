// The people of Saltmarrow. Traits run from 0 to 1.
//   sharp   how well they see and remember     talk   how readily they pass things on
//   civic   how likely they are to tell a warden   warm   how quickly they come to like someone
// `ties` are the people they trust more than a stranger. Trust is mutual unless stated twice.
const P = (id, name, role, home, work, haunt, t, ties, look, extra = {}) =>
  ({ id, name, role, home, work, haunt, sharp: t[0], talk: t[1], civic: t[2], warm: t[3], ties, look, ...extra });

export const CAST = [
  P('odile', 'Odile Marchetti', 'café owner', 'cafe', 'cafe', 'cafe', [.6, .9, .3, .9], ['bram', 'wick', 'juno', 'tansy'], ['#c8553d', '#8a5a3c', '#2b1b17'], { juror: true }),
  P('bram', 'Bram Okafor', 'mechanic', 'garage', 'garage', 'bar', [.5, .4, .2, .7], ['odile', 'rook', 'pell'], ['#3d6b8a', '#5b3a26', '#15110f'], { juror: true }),
  P('wick', 'Wick Tolliver', 'lamplighter', 'chapel', 'lantern', 'cafe', [.9, .5, .4, .6], ['odile', 'mercy', 'hesper'], ['#d9a441', '#d9a98a', '#8d8d8d'], { juror: true }),
  P('mercy', 'Mercy Adeyemi', 'chaplain', 'chapel', 'chapel', 'market', [.7, .5, .6, .8], ['wick', 'osei', 'nell', 'ivo'], ['#4a4a5e', '#4b2e20', '#0f0d0c'], { juror: true }),
  P('osei', 'Dr. Kofi Osei', 'doctor', 'clinic', 'clinic', 'cafe', [.8, .3, .6, .6], ['mercy', 'vane', 'lark'], ['#e8e4da', '#4d3022', '#1a1512'], { juror: true }),
  P('vane', 'Cordelia Vane', 'shipping heir', 'manor', 'council', 'council', [.7, .4, .7, .2], ['osei', 'crane', 'sable'], ['#5b2a4a', '#e3c0a8', '#c9a15a'], { juror: true, suspect: true }),
  P('pell', 'Pell Hanrahan', 'fishmonger', 'bar', 'market', 'bar', [.4, 1, .3, .6], ['bram', 'nell', 'tansy', 'dov'], ['#5f8f6b', '#dba58a', '#a5532a'], { juror: true }),
  P('crane', 'Ansel Crane', 'harbourmaster', 'customs', 'customs', 'bar', [.6, .5, .5, .3], ['vane', 'dov', 'sable'], ['#24405c', '#c98f70', '#5a5a5a'], { suspect: true }),
  P('dov', 'Dov Lazar', 'cable-works foreman', 'works', 'works', 'bar', [.5, .5, .3, .4], ['crane', 'pell', 'rook'], ['#8a6a2f', '#c99a78', '#1d1a18'], { suspect: true }),
  P('sable', 'Sable Finch', 'insurance agent', 'council', 'press', 'cafe', [.8, .6, .4, .3], ['vane', 'crane', 'juno'], ['#2f2f36', '#b07a58', '#101010'], { suspect: true }),
  P('juno', 'Juno Reyes', 'reporter', 'press', 'press', 'market', [.9, .9, .4, .5], ['odile', 'sable', 'lark'], ['#b8433a', '#a8704c', '#231815'], {}),
  P('nell', 'Nell Quill', 'flower seller', 'home', 'market', 'lantern', [.5, .8, .5, .9], ['mercy', 'pell', 'tansy'], ['#b76fa0', '#e8bfa4', '#d8c08a'], {}),
  P('tansy', 'Tansy Brook', 'baker', 'cafe', 'market', 'cafe', [.5, .8, .4, .8], ['odile', 'nell', 'pell'], ['#e0c27a', '#8f5d40', '#33211a'], {}),
  P('rook', 'Rook', 'odd-job man', 'bar', 'wreck', 'bar', [.7, .3, .05, .4], ['bram', 'dov', 'ivo'], ['#3a3f36', '#caa083', '#4a3a2a'], {}),
  P('lark', 'Lark Osei', 'student', 'clinic', 'lantern', 'market', [.7, .7, .3, .7], ['osei', 'juno', 'hesper'], ['#4fa0a0', '#4d3022', '#1a1512'], {}),
  P('hesper', 'Hesper Dunne', 'widow', 'lantern', 'chapel', 'market', [.4, .9, .8, .5], ['wick', 'mercy', 'lark'], ['#77627c', '#e6cbb5', '#cfcfcf'], {}),
  P('ivo', 'Ivo Salt', 'ferry deckhand', 'ferry', 'ferry', 'bar', [.8, .2, .2, .5], ['rook', 'mercy'], ['#335a73', '#b98362', '#6b4a2f'], {}),
  P('marlo', 'Marlo Stitch', 'tailor', 'tailor', 'tailor', 'cafe', [.9, .6, .3, .6], ['odile', 'vane'], ['#7a3e6d', '#d3a17f', '#2a2a2a'], {}),
  P('w1', 'Warden Ilse Korr', 'warden', 'warden', 'warden', 'market', [.8, .4, 1, .3], ['w2', 'w3', 'crane'], ['#1f3550', '#d9ab8c', '#b5651d'], { warden: true, beat: ['warden', 'market', 'cafe', 'council'] }),
  P('w2', 'Warden Tobias Penn', 'warden', 'warden', 'warden', 'bar', [.5, .6, 1, .5], ['w1', 'w3', 'odile'], ['#1f3550', '#6a4530', '#14110f'], { warden: true, beat: ['bar', 'garage', 'tailor', 'market'] }),
  P('w3', 'Warden Asha Bell', 'warden', 'warden', 'warden', 'cafe', [.7, .5, 1, .6], ['w1', 'w2', 'mercy'], ['#1f3550', '#8d5a3b', '#1a1311'], { warden: true, beat: ['customs', 'works', 'clinic', 'warden'] }),
  P('w4', 'Warden Gil Strand', 'warden', 'warden', 'warden', 'lantern', [.6, .3, 1, .4], ['w1', 'hesper'], ['#1f3550', '#e0b898', '#7a5a3a'], { warden: true, beat: ['lantern', 'manor', 'chapel', 'home'] }),
];
export const BY_ID = Object.fromEntries(CAST.map((p) => [p.id, p]));
export const SUSPECTS = CAST.filter((p) => p.suspect).map((p) => p.id);
export const JURORS = CAST.filter((p) => p.juror).map((p) => p.id);
export function trust(a, b) {
  if (a === b) return 1;
  return BY_ID[a].ties.includes(b) || BY_ID[b].ties.includes(a) ? 0.85 : 0.4;
}
