// Who wears which Rocketbox body (Microsoft, MIT licence), and how their clothes, skin and hair are coloured to match the story.
export const ROCKETBOX = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets';
export const BODY = {
  you: 'Adults/Male_Adult_07',
  odile: 'Adults/Female_Adult_11',
  bram: 'Adults/Male_Adult_12',
  wick: 'Adults/Male_Adult_03',
  mercy: 'Professions/Business_Female_01',
  osei: 'Professions/Business_Male_05',
  vane: 'Professions/Business_Female_02',
  pell: 'Professions/Gardener_Male_01',
  crane: 'Professions/Pilot_Male_02',
  dov: 'Professions/Business_Male_04',
  sable: 'Professions/Business_Female_04',
  juno: 'Adults/Female_Adult_07',
  nell: 'Adults/Female_Adult_13',
  tansy: 'Professions/Chef_Female_01',
  rook: 'Professions/Wood_Male_01',
  lark: 'Adults/Male_Adult_04',
  hesper: 'Professions/Business_Female_03',
  ivo: 'Professions/Delivery_Male_01',
  marlo: 'Adults/Male_Adult_13',
  w1: 'Professions/Security_Female_01',
  w2: 'Professions/Police_Male_01',
  w3: 'Professions/Pilot_Female_02',
  w4: 'Professions/Security_Male_01',
  // People in the street with no part in the story: passers-by, shoppers, people on their way to work and home.
  x1: 'Adults/Male_Adult_01',
  x2: 'Adults/Male_Adult_02',
  x3: 'Adults/Male_Adult_05',
  x4: 'Adults/Male_Adult_08',
  x5: 'Adults/Male_Adult_15',
  x6: 'Adults/Female_Adult_01',
  x7: 'Adults/Female_Adult_03',
  x8: 'Adults/Female_Adult_05',
  x9: 'Adults/Female_Adult_09',
  x10: 'Adults/Female_Adult_12',
};
// Which cloth takes the coat colour: the garment's own colours, how far from them still counts, and which bones wear it (the upper body if not said).
const TOP = 'Spine|Clavicle|UpperArm|Forearm|Neck|Pelvis';
// Trousers lie in these corners of the pictures and stay as they are.
const MEN = [
    [0, 0, 292, 440],
    [732, 0, 292, 440],
  ],
  LADIES = [
    [0, 520, 330, 504],
    [694, 520, 330, 504],
  ];
export const CLOTH = {
  you: { like: ['#454744', '#33352f'], within: 30, on: TOP + '|Thigh', skip: MEN },
  odile: { like: ['#3a261d'], within: 40 },
  wick: { like: ['#6b6256', '#4c453b'], within: 34, on: TOP + '|Thigh', skip: MEN },
  mercy: { like: ['#17171a'], within: 30, on: TOP, skip: LADIES },
  osei: { like: ['#262626', '#1a1a1a'], within: 34, on: TOP, skip: MEN },
  vane: { like: ['#4a2320', '#5c2c28'], within: 44 },
  pell: { like: ['#3d2f20', '#2c2217'], within: 34, on: TOP + '|Thigh|Calf' },
  crane: { like: ['#1a1a1a'], within: 30, on: TOP, skip: MEN },
  dov: { like: ['#55574f', '#33332f'], within: 36, on: TOP, skip: MEN },
  juno: { like: ['#33211a', '#43291e'], within: 34, on: TOP, skip: LADIES },
  nell: { like: ['#55544f', '#6c6b66'], within: 32, on: 'Spine|Clavicle|UpperArm|Neck' },
  rook: { like: ['#a3b4bb', '#7f9199'], within: 44, on: TOP, skip: MEN },
  lark: { like: ['#2b2b27', '#1c1c19'], within: 30, on: TOP, skip: MEN },
  hesper: { like: ['#6f5c50', '#54453b'], within: 34 },
  ivo: { like: ['#8f2420', '#b02a26', '#2c1414'], within: 70, on: TOP, depth: 70, skip: MEN },
  marlo: { like: ['#6a6a6c', '#2a2a2e', '#b8b8ba'], within: 40, on: TOP, depth: 70, skip: MEN },
  // The passers-by share ten bodies: their tops take other colours, so the same body is not the same person twice.
  x1: { like: ['#d8d4cc'], within: 34, on: TOP, depth: 90, skip: MEN },
  x2: { like: ['#a8957a', '#8d7a62'], within: 34, on: TOP, depth: 60, skip: MEN },
  x3: { like: ['#c0a474', '#a88c5c'], within: 44, on: TOP, depth: 60, skip: MEN },
  x4: { like: ['#8fb0cf', '#6d8fb0'], within: 40, on: TOP, depth: 60, skip: MEN },
  x5: { like: ['#d0cabb', '#a8a294'], within: 34, on: TOP + '|Thigh|Calf', depth: 70 },
  x6: { like: ['#b04860', '#8c3048'], within: 60, on: TOP, depth: 60, skip: LADIES },
  x7: { like: ['#6a1f80', '#4a1060'], within: 70, on: TOP + '|Thigh', depth: 70, skip: LADIES },
  x8: { like: ['#d09090', '#b87878'], within: 44, on: TOP, depth: 70, skip: LADIES },
  x9: { like: ['#5c5042', '#463c30'], within: 34, on: TOP + '|Thigh', depth: 40, skip: LADIES },
  x10: { like: ['#1c1c1a', '#2c2c28'], within: 30, on: TOP, skip: LADIES },
  w1: { like: ['#1a1a1c', '#2c2c30'], within: 34, on: TOP, skip: LADIES },
  w2: { like: ['#4c6f93', '#3a5878'], within: 44 },
  w3: { like: ['#d8d8da', '#b4b4b8'], within: 40, on: TOP, depth: 70, skip: LADIES },
  w4: { like: ['#4c4d55', '#3a3b42'], within: 34, on: TOP, skip: MEN },
};
// Lettering and badges to paint over: [x, y, width, height] in the finished picture.
export const SMUDGE = {
  w1: [
    [1455, 954, 218, 34],
    [436, 232, 154, 54],
    [382, 476, 66, 42],
  ],
  w2: [
    [110, 506, 84, 64],
    [838, 502, 78, 80],
  ],
  w4: [
    [124, 496, 76, 80],
    [840, 496, 78, 80],
    [540, 454, 66, 36],
  ],
  crane: [[396, 982, 128, 40]],
};
// Parts worn in other colours than the originals, so nobody looks out of their time: [x, y, width, height, colour, only colours near this one].
export const DYE = {
  bram: [
    [240, 600, 544, 424, '#4a3322', '#b8b8b8'],
    [380, 0, 290, 100, '#b9ae98', '#b8b8b8'],
    [0, 0, 256, 440, '#39465a'],
    [768, 0, 256, 440, '#39465a'],
  ],
  lark: [
    [230, 700, 600, 324, '#3c2c20', '#c8c8c4'],
    [0, 0, 1024, 1024, '#8d8468', '#1786a0'],
    [440, 360, 150, 260, '#8d8468', '#c03aa0'],
  ],
  ivo: [
    [0, 0, 300, 430, '#34404c'],
    [724, 0, 300, 430, '#34404c'],
  ],
  rook: [
    [0, 0, 290, 430, '#4a4436'],
    [734, 0, 290, 430, '#4a4436'],
  ],
  w1: [[1024, 768, 768, 256, '#26364c']],
  w2: [[1130, 400, 662, 368, '#24364e', '#5f86ad']],
  nell: [
    [0, 560, 310, 464, '#39423c'],
    [714, 560, 310, 464, '#39423c'],
  ],
  juno: [
    [0, 560, 300, 330, '#3d3a36'],
    [724, 560, 300, 330, '#3d3a36'],
    [440, 450, 150, 130, '#b9b09a', '#8a1844'],
  ],
  osei: [[300, 380, 420, 260, '#cfd2cf', '#7a3f8a']],
};
