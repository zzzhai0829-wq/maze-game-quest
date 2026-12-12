// The eight halls of the Lantern Labyrinth. Each hall is a fresh maze with
// its own palette: stone, floor, lantern glow and accent colours all shift
// as the keeper descends from the Ember Gate to the Heart of the Dark.
export const LEVELS = [
  {
    name: 'The Ember Gate', cols: 13, rows: 11, keys: 1, sentries: 1, gems: 6, oil: 2, shrines: 1,
    braid: 0.10, par: 55, sentrySpeed: 0.55,
    palette: { bg: '#171019', floorA: '#2b2033', floorB: '#241a2c', wall: '#4a3554', wallTop: '#6b4d78', wallEdge: '#2a1c33', glow: '#ffb347', accent: '#ffcf87', fog: 'rgba(10,6,16,' },
  },
  {
    name: 'Cinder Vaults', cols: 15, rows: 11, keys: 2, sentries: 1, gems: 8, oil: 2, shrines: 1,
    braid: 0.12, par: 75, sentrySpeed: 0.60,
    palette: { bg: '#160f0d', floorA: '#33241d', floorB: '#2a1d17', wall: '#5a3b2c', wallTop: '#7d543c', wallEdge: '#332016', glow: '#ff9a3c', accent: '#ffc46b', fog: 'rgba(12,7,5,' },
  },
  {
    name: 'The Mossdark', cols: 17, rows: 13, keys: 2, sentries: 2, gems: 9, oil: 3, shrines: 1,
    braid: 0.14, par: 95, sentrySpeed: 0.62,
    palette: { bg: '#0c1712', floorA: '#1d2f26', floorB: '#17261e', wall: '#33503f', wallTop: '#4a7057', wallEdge: '#16241b', glow: '#ffd166', accent: '#a7e8bd', fog: 'rgba(5,12,8,' },
  },
  {
    name: 'Frostbound Halls', cols: 17, rows: 13, keys: 2, sentries: 2, gems: 10, oil: 3, shrines: 2,
    braid: 0.13, par: 105, sentrySpeed: 0.66,
    palette: { bg: '#0b1420', floorA: '#1c2c3f', floorB: '#162433', wall: '#36536e', wallTop: '#4f7699', wallEdge: '#14222f', glow: '#ffc46b', accent: '#a8dcff', fog: 'rgba(4,9,16,' },
  },
  {
    name: 'The Gilded Deep', cols: 19, rows: 15, keys: 3, sentries: 2, gems: 11, oil: 3, shrines: 2,
    braid: 0.15, par: 130, sentrySpeed: 0.68,
    palette: { bg: '#181207', floorA: '#33270f', floorB: '#2a200c', wall: '#5c4718', wallTop: '#82662a', wallEdge: '#2e230c', glow: '#ffcf5c', accent: '#ffe29a', fog: 'rgba(14,10,3,' },
  },
  {
    name: 'Abyssal Galleries', cols: 19, rows: 15, keys: 3, sentries: 3, gems: 12, oil: 4, shrines: 2,
    braid: 0.16, par: 145, sentrySpeed: 0.70,
    palette: { bg: '#07131c', floorA: '#12303f', floorB: '#0e2733', wall: '#1f4d63', wallTop: '#2f6d8a', wallEdge: '#0a1f2a', glow: '#ffb347', accent: '#7fe7dc', fog: 'rgba(3,10,16,' },
  },
  {
    name: 'The Crimson Warrens', cols: 21, rows: 17, keys: 3, sentries: 3, gems: 13, oil: 4, shrines: 2,
    braid: 0.17, par: 170, sentrySpeed: 0.73,
    palette: { bg: '#1a0b10', floorA: '#361824', floorB: '#2c131d', wall: '#5e2a3a', wallTop: '#823d52', wallEdge: '#2b121b', glow: '#ffc46b', accent: '#ff9eb5', fog: 'rgba(16,5,9,' },
  },
  {
    name: 'Heart of the Dark', cols: 23, rows: 19, keys: 4, sentries: 4, gems: 15, oil: 5, shrines: 3,
    braid: 0.18, par: 210, sentrySpeed: 0.76,
    palette: { bg: '#0d0a1a', floorA: '#221b3d', floorB: '#1b1631', wall: '#3d3170', wallTop: '#57479c', wallEdge: '#171231', glow: '#ffd166', accent: '#c4b5fd', fog: 'rgba(6,4,16,' },
  },
];

export const TUNING = {
  playerCellsPerSecond: 5.2,
  dashCells: 2,
  dashCooldownSeconds: 3,
  dashInvulnerableSeconds: 0.7,
  hintCost: 50,
  hintSeconds: 6,
  keyScore: 250,
  gemScore: 60,
  oilScore: 40,
  shrineScore: 150,
  sentryHitTimePenalty: 10,
  startHearts: 3,
  maxHearts: 5,
  portalScore: 25,
};
