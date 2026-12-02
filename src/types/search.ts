export function matchesSearch(query: string, ...values: Array<string | null | undefined>) {
  const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const available = normalize(values.filter(Boolean).join(' '));
  return normalize(query).trim().split(/\s+/).every((word) => available.includes(word));
}
