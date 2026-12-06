const W = 280;
const H = 392;
const images = new Map();
const suits = { '♠': 'spades', '♥': 'hearts', '♦': 'diamonds', '♣': 'clubs' };
const layouts = {
  2: [[0, -1], [0, 1]], 3: [[0, -1], [0, 0], [0, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  7: [[-1, -1], [1, -1], [0, -.5], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  8: [[-1, -1], [1, -1], [0, -.5], [-1, 0], [1, 0], [0, .5], [-1, 1], [1, 1]],
  9: [[-1, -1], [1, -1], [-1, -.33], [1, -.33], [0, 0], [-1, .33], [1, .33], [-1, 1], [1, 1]],
  10: [[-1, -1], [1, -1], [0, -.66], [-1, -.33], [1, -.33], [-1, .33], [1, .33], [0, .66], [-1, 1], [1, 1]],
};

function shape(g, color, points) {
  g.beginPath();
  g.moveTo(...points[0]);
  for (const point of points.slice(1)) g.lineTo(...point);
  g.closePath();
  g.fillStyle = color;
  g.fill();
}

function court(g, rank, suit, ink) {
  const navy = '#213550', fine = '#d6b56d', ivory = '#f0d9ab';
  const robe = rank === 'K' ? '#314a78' : rank === 'Q' ? '#86364d' : '#31675d';
  g.fillStyle = '#dac7a2';
  g.fillRect(56, 55, 168, 282);
  g.strokeStyle = navy;
  g.lineWidth = 3;
  g.strokeRect(56, 55, 168, 282);
  for (let half = 0; half < 2; half++) {
    g.save();
    if (half) { g.translate(W, H); g.rotate(Math.PI); }
    g.beginPath(); g.rect(58, 57, 164, 139); g.clip();
    g.fillStyle = '#d9c39b'; g.fillRect(58, 57, 164, 139);
    for (let x = 61; x < 234; x += 5) {
      g.strokeStyle = x % 2 ? '#8c755f66' : '#eadaa9';
      g.beginPath(); g.moveTo(x, 57); g.lineTo(x - 48, 196); g.stroke();
    }
    shape(g, navy, [[67, 196], [74, 159], [105, 138], [157, 137], [194, 160], [215, 196]]);
    shape(g, robe, [[74, 196], [84, 162], [108, 149], [143, 165], [159, 146], [184, 162], [200, 196]]);
    shape(g, fine, [[106, 146], [120, 147], [173, 196], [153, 196]]);
    shape(g, navy, [[102, 94], [107, 78], [142, 73], [163, 88], [162, 129], [148, 149], [109, 137]]);
    shape(g, ivory, [[112, 93], [145, 88], [154, 102], [159, 112], [151, 116], [150, 130], [137, 141], [121, 134], [115, 123]]);
    shape(g, navy, [[115, 105], [127, 101], [139, 104], [130, 107]]);
    shape(g, '#a25d58', [[134, 124], [147, 122], [144, 128], [135, 128]]);
    if (rank === 'K') shape(g, navy, [[112, 123], [123, 126], [132, 136], [147, 126], [146, 141], [133, 155], [119, 144]]);
    const points = rank === 'J' ? [[102, 83], [116, 66], [151, 63], [172, 78], [158, 88], [116, 91]]
      : [[104, 91], [100, 67], [115, 79], [127, 58], [140, 76], [156, 63], [166, 87]];
    shape(g, navy, points.map(([x, y]) => [x, y + 3]));
    shape(g, fine, points);
    for (const x of [116, 127, 140, 151]) {
      g.fillStyle = robe;
      g.fillRect(x, 80, 5, 5);
    }
    g.strokeStyle = fine;
    g.lineWidth = 3;
    for (const x of [81, 94, 168, 184]) {
      g.beginPath(); g.moveTo(x, 170); g.lineTo(x + 10, 196); g.stroke();
    }
    g.fillStyle = ink;
    g.font = '31px Georgia';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(suit, 203, 109);
    g.restore();
  }
}

export function paintGrandCard(g, rank, suit) {
  const red = suit === '♥' || suit === '♦';
  const ink = red ? '#9b223d' : '#172a45';
  const paper = g.createLinearGradient(0, 0, W, H);
  paper.addColorStop(0, '#fffdf4');
  paper.addColorStop(1, '#e8dfce');
  g.fillStyle = paper;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = '#b8aa8a';
  g.lineWidth = 2;
  g.strokeRect(11, 11, W - 22, H - 22);
  if (!rank) {
    g.fillStyle = '#182d4b';
    g.fillRect(15, 15, W - 30, H - 30);
    g.strokeStyle = '#c1a665';
    for (let x = -60; x < W + 60; x += 22) {
      for (let y = 26; y < H - 20; y += 24) {
        if (x < 27 || x > W - 27) continue;
        g.beginPath();
        g.ellipse(x, y, 11, 15, Math.PI / 4, 0, 2 * Math.PI);
        g.ellipse(x, y, 11, 15, -Math.PI / 4, 0, 2 * Math.PI);
        g.stroke();
      }
    }
    g.fillStyle = '#192e4c';
    g.strokeStyle = '#dcc58d';
    g.lineWidth = 5;
    g.beginPath(); g.ellipse(W / 2, H / 2, 66, 81, 0, 0, 2 * Math.PI); g.fill(); g.stroke();
    g.fillStyle = '#f0dbac';
    g.font = 'bold 43px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('RG', W / 2, H / 2);
    return;
  }
  const mark = (glyph, x, y, size, flip = false) => {
    g.save(); g.translate(x, y);
    if (flip) g.rotate(Math.PI);
    g.font = 'bold ' + size + 'px Georgia';
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(glyph, 0, 0);
    g.restore();
  };
  if ('JQK'.includes(rank)) court(g, rank, suit, ink);
  else if (rank === 'A') {
    g.strokeStyle = '#c5ae79';
    g.lineWidth = 3;
    g.beginPath(); g.ellipse(W / 2, H / 2, 61, 79, 0, 0, 2 * Math.PI); g.stroke();
    mark(suit, W / 2, H / 2, 128);
  } else {
    for (const [x, y] of layouts[rank] || []) mark(suit, W / 2 + x * 51, H / 2 + y * 105, 56, y > 0);
  }
  mark(rank, 36, 41, rank === '10' ? 32 : 41);
  mark(suit, 36, 76, 35);
  mark(rank, W - 36, H - 41, rank === '10' ? 32 : 41, true);
  mark(suit, W - 36, H - 76, 35, true);
}

function image(rank, suit) {
  const key = rank ? rank + suit : 'back';
  if (!images.has(key)) {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    paintGrandCard(canvas.getContext('2d'), rank, suit);
    images.set(key, canvas.toDataURL());
  }
  return images.get(key);
}

export function installGrandCards(container, onVideoHand) {
  let previousBack = new Set();
  const observer = new MutationObserver(() => {
    const backs = new Set();
    const videoHand = [];
    for (const node of container.querySelectorAll('.bj-card,.draw-card,.draw-mini-card,.draw-card-back')) {
      const back = node.matches('.bj-card-back,.draw-card-back,.draw-card-face-down');
      const card = node.querySelector('.bj-corner.top')?.textContent || node.textContent;
      const match = card.trim().match(/^(10|[2-9AJQK])([♠♥♦♣])/u);
      if (!back && !match) continue;
      const [, rank, suit] = match || [];
      const label = back ? 'Face-down card' : rank + ' of ' + suits[suit];
      const held = node.classList.contains('pk-held');
      node.setAttribute('aria-label', label + (held ? ', held' : ''));
      node.style.setProperty('--grand-card-art', 'url(' + image(rank, suit) + ')');
      node.classList.add('grand-art-card');
      if (back && node.dataset.cardId) backs.add(node.dataset.cardId);
      if (!back && previousBack.has(node.dataset.cardId)) node.classList.add('grand-reveal');
      if (node.classList.contains('pk-card')) videoHand.push({ rank, suit, held });
    }
    previousBack = backs;
    onVideoHand?.(videoHand);
  });
  observer.observe(container, { childList: true });
}
