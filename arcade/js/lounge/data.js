// Each station has its own cabinet silhouette and game rule set.
export const STATIONS = [
  { id:'fruit', title:'ORCHARD THREE', kind:'slot', reels:3, a:'#f44b59', b:'#ffd36e', symbols:['CHERRY','LEMON','PLUM','BELL','SEVEN'], bonus:'fruit-pick', bet:10 },
  { id:'egypt', title:'PHARAOH VAULT', kind:'slot', reels:5, a:'#e9bd54', b:'#45ddc7', symbols:['SCARAB','ANKH','SUN','CROWN','GEM','WILD'], bonus:'scarab', bet:20 },
  { id:'ocean', title:'DEEP BLUE', kind:'slot', reels:5, a:'#2bceec', b:'#668eff', symbols:['PEARL','CORAL','TURTLE','WHALE','SHELL','WILD'], bonus:'pearl-dive', bet:20 },
  { id:'neon', title:'NEON 777', kind:'slot', reels:3, a:'#ff4de8', b:'#70f9ff', symbols:['SEVEN','BAR','STAR','BOLT','DIAMOND'], bonus:'sevens', bet:25 },
  { id:'haunt', title:'MIDNIGHT MANOR', kind:'slot', reels:5, a:'#b66aff', b:'#ff8b45', symbols:['GHOST','BAT','MOON','PUMPKIN','CANDLE','WILD'], bonus:'haunted', bet:20 },
  { id:'poker', title:'VIDEO POKER', kind:'poker', a:'#54c9ff', b:'#f2d588' },
  { id:'blackjack', title:'BLACKJACK', kind:'blackjack', a:'#48d697', b:'#f2d588' },
  { id:'roulette', title:'ROULETTE', kind:'roulette', a:'#ff626d', b:'#f2d588' },
];
