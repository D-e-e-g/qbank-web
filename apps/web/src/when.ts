/** "today" or a short month-and-day, in the device's locale. */
export function when(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return "today";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** "Aug 24 to Dec 11, 2026", from two calendar days. They are days and not moments, so they are read and written in UTC. The device's locale unless one is given. */
export function dateSpan(startsOn: string | null, endsOn: string | null, locale?: string): string {
  const day = (iso: string, year: boolean) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, { month: "short", day: "numeric", year: year ? "numeric" : undefined, timeZone: "UTC" });
  if (startsOn !== null && endsOn !== null) return `${day(startsOn, startsOn.slice(0, 4) !== endsOn.slice(0, 4))} to ${day(endsOn, true)}`;
  if (startsOn !== null) return `Starts ${day(startsOn, true)}`;
  if (endsOn !== null) return `Ends ${day(endsOn, true)}`;
  return "No dates yet";
}
