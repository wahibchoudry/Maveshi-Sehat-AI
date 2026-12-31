import { describeType, isActive, isPending } from './consultations';
import { addDays, toDay, today } from './days';

const isClosed = ({ status }) => status === 'completed' || status === 'resolved';

const average = (numbers) => (numbers.length
  ? (numbers.reduce((sum, number) => sum + number, 0) / numbers.length).toFixed(1)
  : '–');

/** What the vet's home page shows, worked out from the vet's cases. */
export const summariseCases = (cases) => {
  const from = today();
  const until = addDays(from, 7);
  const active = cases.filter(isActive);
  const closed = cases.filter(isClosed);
  const visitDay = (item) => String(item.appointment_at || '').slice(0, 10);
  const continued = new Set(cases.map((item) => item.follow_up_of));

  const visits = active
    .filter((item) => describeType(item.type).label === 'Farm visit' && visitDay(item) >= from)
    .sort((a, b) => a.appointment_at.localeCompare(b.appointment_at));
  const followUps = closed.filter((item) => {
    if (!item.follow_up_date || continued.has(item.id)) return false;
    const day = toDay(new Date(item.follow_up_date));
    return day >= from && day <= until;
  });

  return {
    requests: cases.filter(isPending),
    active,
    visits,
    otherActive: active.filter((item) => !visits.includes(item)), // Visits have their own list
    closedCount: closed.length,
    farmerCount: new Set([...active, ...closed].map((item) => item.farmer_id)).size,
    rating: average(cases.map(({ rating }) => Number(rating)).filter((rating) => rating > 0)),
    unreadCount: active.reduce((sum, item) => sum + (item.unread_count || 0), 0),
    visitsToday: visits.filter((item) => visitDay(item) === from).length,
    followUpCount: followUps.length
  };
};
