const LABEL_MAP = {
  'NEAR MINT OR BETTER': 'NM',
  'NEAR MINT': 'NM',
  MINT: 'NM',
  'LIGHTLY PLAYED': 'LP',
  'MODERATELY PLAYED': 'MP',
  'HEAVILY PLAYED': 'HP',
  DAMAGED: 'Damaged',
  POOR: 'Damaged',
};

export function detectCondition(title, ebayConditionLabel) {
  const t = String(title || '').toUpperCase();
  const el = String(ebayConditionLabel || '').toUpperCase();

  for (const [key, val] of Object.entries(LABEL_MAP)) {
    if (el.includes(key)) return val;
  }

  if (/NEAR\s*MINT|[\s(]NM[\s)\-/]|NM\/MINT/.test(t)) return 'NM';
  if (/\bMINT\b/.test(t) && !/NEAR/.test(t)) return 'NM';
  if (/LIGHTLY\s*PLAYED|[\s(]LP[\s)\-/]/.test(t)) return 'LP';
  if (/MODERATELY\s*PLAYED|[\s(]MP[\s)\-/]/.test(t)) return 'MP';
  if (/HEAVILY\s*PLAYED|[\s(]HP[\s)\-/]/.test(t)) return 'HP';
  if (/\bDAMAGED\b|\bDMG\b/.test(t)) return 'Damaged';
  return 'Unspecified';
}
