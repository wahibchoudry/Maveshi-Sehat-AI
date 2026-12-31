import { t } from './translate';

const RISKS = {
  High: { label: 'High Risk', tone: 'red' },
  Medium: { label: 'Medium Risk', tone: 'amber' },
  Low: { label: 'Low Risk', tone: 'green' }
};

const VET_URGENCY = {
  Now: { label: 'Call a vet now', tone: 'red' },
  'Within 24 hours': { label: 'See a vet within 24 hours', tone: 'amber' },
  'This week': { label: 'See a vet this week', tone: 'grey' }
};

const BREED_KINDS = {
  Pakistani: 'Pakistani breed',
  International: 'International breed, not Pakistani',
  Mixed: 'Mixed breed'
};

/** The risk the AI gave, as a label and a tone. A new scan has `riskLevel` ("High"), a saved one `risk` ("High Risk"). */
export const scanRisk = ({ riskLevel, risk } = {}) => RISKS[riskLevel || String(risk || '').replace(' Risk', '')] || null;

/** How soon a vet should see the animal, or null when it is healthy or the scan is older than this advice. */
export const vetUrgency = (record) => VET_URGENCY[record?.details?.vetUrgency] || null;

/** The AI's own words in the language of the app. Texts without clean Urdu are translated. */
export const scanTexts = (record = {}, isUrdu = false) => {
  const details = record.details || {};
  const line = (english, urdu) => (isUrdu && urdu ? urdu : t(english || ''));
  const lines = (english, urdu) => (isUrdu && urdu?.length ? urdu : [english || []].flat().map((item) => t(item)));

  const name = record.name || record.disease || '';
  const urduName = record.urdu || record.diseaseUrdu;
  const origin = line(details.breedOrigin, details.breedOriginUrdu);
  const kind = BREED_KINDS[details.breedKind];
  const country = details.breedKind === 'Pakistani' ? '' : origin;
  return {
    breed: record.breed || '',
    breedKind: record.breed && kind ? [t(kind), country].filter(Boolean).join(' · ') : '',
    name: line(name, urduName === name ? null : urduName),
    description: line(record.description, record.descriptionUrdu),
    firstAid: lines(record.firstAid, record.firstAidUrdu),
    signs: lines(details.signs, details.signsUrdu),
    avoid: lines(details.avoid, details.avoidUrdu),
    spread: line(details.spread, details.spreadUrdu)
  };
};
