// Deterministic screenshot scenes. Opening the game with ?shot=cover (or
// start, deep, win) and a seed builds that exact moment — same maze, same
// keeper position, same clock — so the cover image is a real render of the
// game's own code that anyone can reproduce from shots.json.
export function parseShot(search) {
  const params = new URLSearchParams(search);
  const shot = params.get('shot');
  if (!shot) return null;
  const seed = Number.parseInt(params.get('seed') || '7', 10);
  return { shot, seed: Number.isFinite(seed) ? seed : 7 };
}

// Which hall each scene shows, and how the run is staged inside it.
export const SHOT_SCENES = {
  cover: { level: 2, stage: 'midway' },   // The Mossdark, mid-quest, hint lit
  start: { level: 0, stage: 'title' },    // title card over the Ember Gate
  deep: { level: 5, stage: 'midway' },    // Abyssal Galleries, sentries near
  win: { level: 2, stage: 'victory' },    // three-star victory card
};
