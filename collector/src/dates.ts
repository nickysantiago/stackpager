export function daysAgo(days: number, from = new Date()) {
  return new Date(from.getTime() - days * 86_400_000).toISOString().slice(0, 10);
}
