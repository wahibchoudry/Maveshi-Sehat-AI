const { randomUUID } = require('node:crypto');

// An animal ID stands for one animal of one farmer. Two farmers may use the same ID.

const MAX_TAG_LENGTH = 40;

/** The ID as it is saved: "cow  101 " and "COW 101" are the same. */
const cleanTag = (tag) => String(tag || '').trim().replace(/\s+/g, ' ').toUpperCase().slice(0, MAX_TAG_LENGTH);

/** What the farmer saved last under this ID, or undefined when it is new. */
const findAnimal = async (pool, ownerId, tag) => {
  const { rows } = await pool.query(
    `SELECT animal_type AS type, breed, disease, created_at AS "scannedAt" FROM detections
     WHERE owner_id = $1 AND UPPER(REGEXP_REPLACE(TRIM(COALESCE(animal_tag, id)), '\\s+', ' ', 'g')) = $2
     ORDER BY created_at DESC LIMIT 1`,
    [ownerId, tag]
  );
  return rows[0];
};

const speciesOf = (type) => ['buffalo', 'goat', 'sheep'].find((name) => String(type).toLowerCase().includes(name)) || 'cow';

const isSameSpecies = (first, second) => speciesOf(first) === speciesOf(second);

/** The key of one scan. An animal has many scans, so this is not the animal's ID. */
const newScanId = () => `SCAN-${randomUUID().replaceAll('-', '').slice(0, 14).toUpperCase()}`;

module.exports = { cleanTag, findAnimal, isSameSpecies, newScanId };
