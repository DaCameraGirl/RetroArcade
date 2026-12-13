// Each station has its own cabinet silhouette and game rule set.
export const STATIONS = [
  { id:'fruit', title:'ORCHARD THREE', kind:'slot', reels:3, a:'#f44b59', b:'#ffd36e', symbols:['CHERRY','LEMON','PLUM','BELL','SEVEN'], bonus:'fruit-pick', bet:10 },
  { id:'egypt', title:"PHARAOH'S FORTUNE", kind:'slot', reels:5, a:'#e9bd74', b:'#45ddc7', symbols:['SCARAB','ANKH','SUN','CROWN','GEM','WILD'], scatter:'SCARAB', bonus:'scarab', bet:20 },
  { id:'ocean', title:"OCEAN'S TREASURE", kind:'slot', reels:5, a:'#2bceec', b:'#668eff', symbols:['PEARL','CORAL','SHARK','CHEST','SHELL','WILD'], scatter:'PEARL', bonus:'pearl-dive', bet:20 },
  { id:'wild', title:'WILD KINGDOM', kind:'slot', reels:5, a:'#56d29b', b:'#cafa9f', symbols:['TOTEM','JAGUAR','ORCHID','EMERALD','FERN','WILD'], scatter:'TOTEM', bonus:'jungle-trail', bet:20 },
  { id:'cosmic', title:'COSMIC RICHES', kind:'slot', reels:5, a:'#ae9af4', b:'#72e0ff', symbols:['GALAXY','PLANET','COMET','ROCKET','STAR','WILD'], scatter:'GALAXY', bonus:'orbit-pick', bet:25 },
  { id:'dragon', title:"DRAGON'S VAULT", kind:'slot', reels:5, a:'#f08476', b:'#c3a2f2', symbols:['DRAGON','RUBY','EGG','FLAME','CHEST','WILD'], scatter:'DRAGON', bonus:'vault-keys', bet:25 },
  { id:'diamond', title:'DIAMOND DYNASTY', kind:'slot', reels:5, a:'#b9e9ff', b:'#e8cbe6', symbols:['DIAMOND','RING','SAPPHIRE','PENDANT','CROWN','WILD'], scatter:'DIAMOND', bonus:'jewel-case', bet:25 },
  { id:'neon', title:'NEON 777', kind:'slot', reels:3, a:'#ff4de8', b:'#70f9ff', symbols:['SEVEN','BAR','STAR','BOLT','DIAMOND'], bonus:'sevens', bet:25 },
  { id:'haunt', title:'MIDNIGHT MANOR', kind:'slot', reels:5, a:'#b66aff', b:'#ff8b45', symbols:['GHOST','BAT','MOON','PUMPKIN','CANDLE','WILD'], scatter:'GHOST', bonus:'haunted', bet:20 },
  { id:'garden', title:'EMERALD CONSERVATORY', kind:'slot', reels:5, a:'#2ec486', b:'#d8b86a', symbols:['LOTUS','ORCHID','FIREFLY','KEY','EMERALD','WILD'], scatter:'LOTUS', bonus:'conservatory-bloom', bet:20 },
  { id:'paradise', title:'ISLAND SOLSTICE', kind:'slot', reels:5, a:'#2fd0c8', b:'#f5c978', symbols:['PALM','HIBISCUS','SHELL','PARROT','SUN','WILD'], scatter:'PALM', bonus:'lagoon-chest', bet:20 },
  { id:'sovereign', title:'SOVEREIGN CHRONO', kind:'slot', reels:5, a:'#d8b86a', b:'#6b95e8', symbols:['CHRONO','TOURBILLON','PRISM','ORBIT','DIAMOND','WILD'], scatter:'CHRONO', bonus:'chrono-vault', bet:25 },
  // Grand Salon collection (separate expansion: 5×3 video slots with their own rules engine).
  { id:'aurora', title:'AURORA CASCADE', kind:'grand-slot', a:'#7df2d0', b:'#a48cff', bet:25 },
  { id:'lantern', title:'LANTERN FESTIVAL', kind:'grand-slot', a:'#ff6b5a', b:'#ffd27a', bet:20 },
  { id:'carousel', title:'LUCKY CAROUSEL', kind:'grand-slot', a:'#ff8fc8', b:'#ffe08a', bet:20 },
  { id:'poker', title:'VIDEO POKER', kind:'poker', a:'#54c9ff', b:'#f2d588' },
  { id:'draw', title:'FIVE-CARD DRAW', kind:'draw', a:'#ae9af4', b:'#d5c7ef' },
  { id:'blackjack', title:'BLACKJACK', kind:'blackjack', a:'#48d697', b:'#f2d588' },
  { id:'sicbo', title:'SIC BO', kind:'sicbo', a:'#f389a8', b:'#c1e7f4' },
  { id:'roulette', title:'ROULETTE', kind:'roulette', a:'#ff626d', b:'#f2d588' },
  // The Observatory (east wing): original specialty games with their own rules modules.
  { id:'holdem', title:"GRAND HOLD'EM", kind:'holdem', a:'#7fa8ff', b:'#e6cb87', bet:10 },
  { id:'craps', title:'GRAND CRAPS', kind:'craps', a:'#ff7a7a', b:'#f1dca8', bet:10 },
  { id:'starfall', title:'STARFALL PEG BOARD', kind:'starfall', a:'#ffd36b', b:'#9fb4ff', bet:20 },
];
