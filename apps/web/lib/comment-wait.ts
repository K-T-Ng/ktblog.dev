const unit = (count: number, name: string) =>
  count === 0 ? [] : [`${count} ${name}${count === 1 ? "" : "s"}`];

/** A wait as a reader says it, rounded up to whole minutes. */
export function waitText(seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return [
    ...unit(Math.floor(minutes / 60), "hour"),
    ...unit(minutes % 60, "minute"),
  ].join(" and ");
}
