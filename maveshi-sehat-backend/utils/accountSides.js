// SQL conditions for a row of `users` with the given alias. See services/vetAccess.js for the columns.
const ACTIVE = "('verified', 'approved', 'active')";

/** May work as a vet now. */
const IS_VET = (u) => `(${u}.status IN ${ACTIVE} AND (${u}.role IN ('vet', 'veterinarian') OR ${u}.vet_status IS NOT DISTINCT FROM 'verified'))`;

/** Uses the farmer side. */
const IS_FARMER = (u) => `(${u}.role IN ('farmer', 'user') OR ${u}.farmer_since IS NOT NULL)`;

module.exports = { IS_VET, IS_FARMER };
