// Build the 9 search-variant queries for a card. Mirrors old repo
// scrape_sold_with_images.js:362 — proven coverage of NM/LP/MP/HP/Damaged
// variants plus dedicated PSA/BGS/CGC queries plus the base query.
export function buildQueries(card, setName) {
  const base = `${card.name} ${card.number}/${card.setTotal} ${setName} pokemon`;
  return [
    `${base} near mint`,
    `${base} lightly played`,
    `${base} moderately played`,
    `${base} heavily played`,
    `${base} damaged`,
    `${base} PSA`,
    `${base} BGS`,
    `${base} CGC`,
    base,
  ];
}

export function buildSoldSearchUrl({ query, page, params }) {
  const search = new URLSearchParams({
    _nkw: query,
    _pgn: String(page),
    _sacat: '2536',
    ...params,
  });
  return `https://www.ebay.com/sch/i.html?${search.toString()}`;
}

export function buildActivePsaSearchUrl({ setName, page }) {
  const search = new URLSearchParams({
    _nkw: `PSA ${setName} pokemon card`,
    _pgn: String(page),
    _sacat: '2536',
    _ipg: '240',
    _sop: '10',
  });
  return `https://www.ebay.com/sch/i.html?${search.toString()}`;
}
