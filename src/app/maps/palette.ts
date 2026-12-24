export const utilityPalette = [
  '#3d4f63',
  '#4a5a4e',
  '#5a4d45',
  '#445066',
  '#4f4658',
  '#3f5558',
  '#564c3f',
  '#3e4a58',
  '#4c5348',
  '#534850',
];

export function utilityTone(id: string) {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return utilityPalette[Math.abs(hash) % utilityPalette.length];
}

export function typeBadge(type: string) {
  const value = type.toUpperCase();
  if (value.includes('INVESTOR') || value.includes('IOU')) return 'IOU';
  if (value.includes('COOP') || value.includes('CO-OP') || value.includes('COOPERATIVE')) return 'Co-op';
  if (value.includes('MUNICIPAL') || value.includes('MUNI')) return 'Muni';
  if (value.includes('FEDERAL')) return 'Federal';
  if (value.includes('POLITICAL')) return 'Public';
  return type ? type.slice(0, 8) : 'Utility';
}
