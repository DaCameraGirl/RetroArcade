export function reelFrame(station, state, reel, now = performance.now()) {
  const symbols = station.symbols;
  const count = symbols.length;
  const target = Math.max(0, symbols.indexOf(state.reels[reel]));
  const start = Math.max(0, symbols.indexOf(state.from?.[reel]));
  const stop = state.stopAt?.[reel] || 1;
  const progress = state.spinning ? Math.max(0, Math.min(1, (now - state.started) / stop)) : 1;
  const wraps = 3 + reel;
  const travel = wraps * count + (target - start + count) % count;
  const position = start + travel * (1 - (1 - progress) ** 2.6);
  const frame = Math.floor(position);
  return {
    before2: symbols[(frame - 2 + count * 2) % count],
    before: symbols[(frame - 1 + count) % count],
    current: symbols[frame % count],
    after: symbols[(frame + 1) % count],
    after2: symbols[(frame + 2) % count],
    movement: position - frame,
    stopped: progress >= 1,
  };
}
