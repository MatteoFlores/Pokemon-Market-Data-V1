export function detectEdition(title) {
  const t = String(title || '').toUpperCase();
  if (/1ST\s*ED(ITION)?|FIRST\s*ED(ITION)?/.test(t)) return '1st Edition';
  if (/SHADOWLESS/.test(t)) return 'Shadowless';
  return 'Unlimited';
}
