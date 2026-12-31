/** Accepts YYYY-MM-DD (optionally followed by a time) and rejects dates that do not exist, such as 2026-02-31. */
const isValidCalendarDate = (value) => {
  const match = typeof value === 'string' && /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/.exec(value.trim());
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day && !Number.isNaN(new Date(value.trim()).getTime());
};

/** Today in Pakistan as YYYY-MM-DD, wherever the server runs. */
const pakistanToday = () => new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString().slice(0, 10);

/** Whole days from one YYYY-MM-DD date to another. */
const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / (24 * 60 * 60 * 1000));

const addDays = (date, days) => new Date(Date.parse(date) + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

module.exports = { isValidCalendarDate, pakistanToday, daysBetween, addDays };
