const pad = (number) => String(number).padStart(2, '0');

/** A Date as YYYY-MM-DD on the phone's calendar. */
export const toDay = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** YYYY-MM-DD as a Date at midnight on the phone, so that the day never shifts. */
export const fromDay = (day) => {
  const [year, month, date] = String(day).slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, date);
};

export const today = () => toDay(new Date());

export const addDays = (day, count) => {
  const date = fromDay(day);
  date.setDate(date.getDate() + count);
  return toDay(date);
};

/** The same day some months later, or the last day of that month if it is shorter. */
export const addMonths = (day, count) => {
  const start = fromDay(day);
  const lastDay = new Date(start.getFullYear(), start.getMonth() + count + 1, 0).getDate();
  return toDay(new Date(start.getFullYear(), start.getMonth() + count, Math.min(start.getDate(), lastDay)));
};

export const formatDay = (day) => (day
  ? fromDay(day).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
  : '');
