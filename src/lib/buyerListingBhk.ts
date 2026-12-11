// URLSearchParams decodes a legacy literal "+" as a space. Repair it only
// for the BHK token, before trimming away that distinction.
export function parseBuyerBhkQuery(value: string | null): string[] {
  const selections = (value ?? '').split(',').map((token) => {
    if (/^4 +$/.test(token.trimStart())) return '4+';
    const trimmed = token.trim();
    return trimmed === '5+' ? '5' : trimmed;
  });

  return [...new Set(selections.filter((value) => value === '4+' || /^(?:\d|1\d|20)$/.test(value)))];
}

export function setBuyerBhkQuery(params: URLSearchParams, selections: readonly string[]) {
  if (selections.length) params.set('bhk', selections.join(','));
  else params.delete('bhk');
}

function minimumBedrooms(selection: string): number | undefined {
  if (selection === '4+') return 4;
  if (selection === '5') return 5;
}

export function getBuyerBhkRequest(selections: readonly string[]): { bedrooms?: number; bedrooms_min?: number } {
  if (selections.length === 0) return {};
  if (selections.length > 1) {
    return { bedrooms_min: Math.min(...selections.map((value) => parseInt(value, 10))) };
  }

  const selection = selections[0];
  const minimum = minimumBedrooms(selection);
  return minimum === undefined ? { bedrooms: Number(selection) } : { bedrooms_min: minimum };
}

export function matchesBuyerBhk(selection: string, bedrooms: number): boolean {
  const minimum = minimumBedrooms(selection);
  return minimum === undefined ? bedrooms === Number(selection) : bedrooms >= minimum;
}
