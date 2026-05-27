// Lazy-init regex that matches "is this title even about Pokemon?".
// Ported from old repo scrape_sold_with_images.js:170 — covers cases like
// "PSA 10 Charizard 151 Scarlet and Violet" with no literal "pokemon" word.
let pattern = /pok[eé]?mon/i;
let initialized = false;

export function initPokemonPattern(cards, sets) {
  const terms = new Set(['pokemon', 'pokémon']);
  for (const card of cards) {
    const word = String(card.name || '').split(/[\s\-]/)[0].toLowerCase();
    if (word.length >= 3) terms.add(word);
  }
  for (const set of sets) {
    for (const word of String(set.name || '').split(/\s+/)) {
      if (word.length >= 4 && !/^(the|and|of|in|at|to)$/i.test(word)) {
        terms.add(word.toLowerCase());
      }
    }
  }
  const escaped = [...terms].map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  pattern = new RegExp(`\\b(${escaped.join('|')})\\b`, 'i');
  initialized = true;
}

export function isPokemonTitle(title) {
  return pattern.test(title);
}

export function isInitialized() {
  return initialized;
}
