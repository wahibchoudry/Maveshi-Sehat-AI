import { fromDay, today } from './days';
import { t } from './translate';

export const VACCINES = [
  'Foot & Mouth Disease (FMD)',
  'Hemorrhagic Septicemia (HS)',
  'Black Quarter (BQ)',
  'Anthrax Vaccine',
  'Lumpy Skin Disease (LSD)',
  'Enterotoxemia'
];

export const SPECIES = ['Cow', 'Buffalo'];

/** The animal of the scan attached to a case, if the scan has an animal ID. */
export const caseAnimal = (record) => (record?.animalId
  ? { tag: record.animalId, type: /buffalo/i.test(record.animalType || record.animal_type || '') ? 'Buffalo' : 'Cow' }
  : null);

export const isDone = (item) => item.status === 'Completed';

export const animalLabel = (type, tag) => [t(type || 'Cattle'), tag].filter(Boolean).join(' · ');

/** Text and tone of the label on a vaccination: done, how many days are left, or how late it is. */
export const describeDue = (item) => {
  if (isDone(item)) return { label: t('Given'), tone: 'green' };
  if (!item.next_due_date) return { label: t('Upcoming'), tone: 'amber' };
  const days = Math.round((fromDay(item.next_due_date) - fromDay(today())) / (24 * 60 * 60 * 1000));
  if (days === 0) return { label: t('Due today'), tone: 'amber' };
  if (days === 1) return { label: t('Due tomorrow'), tone: 'amber' };
  if (days === -1) return { label: t('1 day late'), tone: 'red' };
  if (days < 0) return { label: `${-days} ${t('days late')}`, tone: 'red' };
  return { label: `${days} ${t('days left')}`, tone: days <= 7 ? 'amber' : 'grey' };
};
