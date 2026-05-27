import { isPokemonTitle } from './pokemonFilter.js';

// Titles containing these patterns are raw cards being marketed using grading
// language — reject even if a grader+grade pattern also matches.
const UNGRADED_SIGNALS =
  /\b(worthy|quality|candidate|equivalent|ready|pre[\s-]?grade|would\s+grade|not\s+graded|ungraded|raw\b|no\s+grade|authentic|reprint|fake|proxy|custom|lot\b|bulk\b|binder\b|collection\b|deck\b|sleeve|case\b(?!.*\bPSA))\b/i;

const GRADER_PATTERNS = [
  { re: /\bPSA\s*(\d+(?:\.\d+)?)\b/i, grader: 'PSA' },
  { re: /\bBGS\s*(\d+(?:\.\d+)?)\b/i, grader: 'BGS' },
  { re: /\bBECKETT\s*(\d+(?:\.\d+)?)\b/i, grader: 'BGS' },
  { re: /\bCGC\s*(\d+(?:\.\d+)?)\b/i, grader: 'CGC' },
  { re: /\bSGC\s*(\d+(?:\.\d+)?)\b/i, grader: 'Other' },
  { re: /\bHGA\s*(\d+(?:\.\d+)?)\b/i, grader: 'Other' },
  { re: /\bACE\s*(\d+(?:\.\d+)?)\b/i, grader: 'Other' },
  { re: /\bCSG\s*(\d+(?:\.\d+)?)\b/i, grader: 'Other' },
  { re: /\bGMA\s*(\d+(?:\.\d+)?)\b/i, grader: 'Other' },
];

export function detectGrading(title) {
  if (!isPokemonTitle(title)) return { graded: false, grader: null, grade: null };
  if (UNGRADED_SIGNALS.test(title)) return { graded: false, grader: null, grade: null };

  for (const { re, grader } of GRADER_PATTERNS) {
    const m = re.exec(title);
    if (m) return { graded: true, grader, grade: parseFloat(m[1]) };
  }
  if (/\bGRADED\b/i.test(title)) return { graded: true, grader: 'Other', grade: null };
  return { graded: false, grader: null, grade: null };
}
