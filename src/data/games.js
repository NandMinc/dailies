// The catalogue of daily games shown on the site.
//
// To add a game, append an object to GAMES. Fields:
//   id          unique, url-safe slug (used as the storage key; don't change it once published)
//   name        display name
//   url         link to the game
//   category    one of the keys in CATEGORIES
//   description one short line
//   tags        optional extra search terms
//   embeddable  true only if the game works inside a frame on our site (the in-site player);
//               check with `node tools/check-embeddable.mjs <id>`, then load it in an iframe and
//               play a move: many sites that allow framing still refuse to play in one
//
// To add a category, add it to CATEGORIES; filters are built from this list.

export const CATEGORIES = {
  word: { label: 'Word' },
  logic: { label: 'Logic & Math' },
  geography: { label: 'Geography' },
  music: { label: 'Music' },
  movies: { label: 'Movies & TV' },
  gaming: { label: 'Gaming' },
  trivia: { label: 'Trivia' },
};

export const GAMES = [
  // Word
  {
    id: 'wordle',
    name: 'Wordle',
    url: 'https://www.nytimes.com/games/wordle/index.html',
    embeddable: false,
    category: 'word',
    description: 'Guess the five-letter word in six tries.',
    tags: ['nyt'],
  },
  {
    id: 'connections',
    name: 'Connections',
    url: 'https://www.nytimes.com/games/connections',
    embeddable: false,
    category: 'word',
    description: 'Sort sixteen words into four hidden groups.',
    tags: ['nyt'],
  },
  {
    id: 'strands',
    name: 'Strands',
    url: 'https://www.nytimes.com/games/strands',
    embeddable: false,
    category: 'word',
    description: 'Find the themed words hidden in a letter grid.',
    tags: ['nyt'],
  },
  {
    id: 'mini-crossword',
    name: 'The Mini',
    url: 'https://www.nytimes.com/crosswords/game/mini',
    embeddable: false,
    category: 'word',
    description: 'A small crossword you can finish in a minute or two.',
    tags: ['nyt', 'crossword'],
  },
  {
    id: 'spelling-bee',
    name: 'Spelling Bee',
    url: 'https://www.nytimes.com/puzzles/spelling-bee',
    embeddable: false,
    category: 'word',
    description: 'Make as many words as you can from seven letters.',
    tags: ['nyt'],
  },
  {
    id: 'quordle',
    name: 'Quordle',
    url: 'https://www.merriam-webster.com/games/quordle',
    embeddable: true,
    category: 'word',
    description: 'Solve four Wordles at once in nine guesses.',
  },
  {
    id: 'waffle',
    name: 'Waffle',
    url: 'https://wafflegame.net',
    embeddable: false,
    category: 'word',
    description: 'Swap letters to fix six words in a waffle-shaped grid.',
  },
  {
    id: 'contexto',
    name: 'Contexto',
    url: 'https://contexto.me',
    embeddable: false,
    category: 'word',
    description: 'Find the secret word by how close in meaning your guesses are.',
  },
  {
    id: 'squaredle',
    name: 'Squaredle',
    url: 'https://squaredle.com',
    embeddable: true,
    category: 'word',
    description: 'Find every word hidden in a square of letters.',
  },

  // Logic & Math
  {
    id: 'nerdle',
    name: 'Nerdle',
    url: 'https://nerdlegame.com',
    // Headers allow framing, but the site detects the frame and shows only "Click here to play Nerdle" (Dec 11, 2026).
    embeddable: false,
    category: 'logic',
    description: 'Wordle, but the answer is an equation.',
    tags: ['math'],
  },
  {
    id: 'queens',
    name: 'Queens',
    url: 'https://www.linkedin.com/games/queens',
    embeddable: false,
    category: 'logic',
    description: 'Place one queen in each row, column and colour region.',
    tags: ['linkedin'],
  },

  // Geography
  {
    id: 'worldle',
    name: 'Worldle',
    url: 'https://worldle.teuteuf.fr',
    // Headers allow framing, but the site detects the frame and covers the game with a "stolen website" notice (Dec 11, 2026).
    embeddable: false,
    category: 'geography',
    description: 'Name the country from its outline.',
  },
  {
    id: 'globle',
    name: 'Globle',
    url: 'https://globle-game.com',
    embeddable: true,
    category: 'geography',
    description: 'Find the mystery country using a hot-and-cold globe.',
  },
  {
    id: 'travle',
    name: 'Travle',
    url: 'https://travle.earth',
    // Headers allow framing, but the site detects the frame and covers the game with a "stolen website" notice (Dec 11, 2026).
    embeddable: false,
    category: 'geography',
    description: 'Connect two countries through the fewest neighbours.',
  },
  {
    id: 'tradle',
    name: 'Tradle',
    url: 'https://oec.world/en/games/tradle',
    embeddable: false,
    category: 'geography',
    description: 'Guess the country from what it exports.',
  },
  {
    id: 'timeguessr',
    name: 'TimeGuessr',
    url: 'https://timeguessr.com',
    // Headers allow framing, but the site detects the frame and warns it is "not the official TimeGuessr website" (Dec 11, 2026).
    embeddable: false,
    category: 'geography',
    description: 'Guess where and when each photo was taken.',
    tags: ['history'],
  },

  // Music
  {
    id: 'bandle',
    name: 'Bandle',
    url: 'https://bandle.app',
    embeddable: false,
    category: 'music',
    description: 'Name the song as more instruments join in.',
  },

  // Movies & TV
  {
    id: 'framed',
    name: 'Framed',
    url: 'https://framed.wtf',
    embeddable: true,
    category: 'movies',
    description: 'Name the movie from a series of stills.',
  },

  // Gaming
  {
    id: 'loldle',
    name: 'LoLdle',
    url: 'https://loldle.net',
    // Headers allow framing, but the site detects the frame and refuses to play ("non-official website") (Dec 11, 2026).
    embeddable: false,
    category: 'gaming',
    description: 'Guess the League of Legends champion.',
  },
  {
    id: 'pokedle',
    name: 'Pokédle',
    url: 'https://pokedle.net',
    // Headers allow framing, but the site detects the frame and refuses to play ("non-official website") (Dec 11, 2026).
    embeddable: false,
    category: 'gaming',
    description: 'Guess the Pokémon from its traits.',
    tags: ['pokemon'],
  },

  // Trivia
  {
    id: 'costcodle',
    name: 'Costcodle',
    url: 'https://costcodle.com',
    embeddable: true,
    category: 'trivia',
    description: 'Guess the price of a Costco item.',
  },
];
