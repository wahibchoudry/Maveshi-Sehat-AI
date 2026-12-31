/** Turns +92 / 0092 / 92 numbers into the local 03XXXXXXXXX form used in the database. */
function normalizePhoneNumber(phone) {
  if (!phone) return '';
  let cleaned = String(phone).trim().replace(/[\s\-()]/g, '');
  if (cleaned.startsWith('+92')) {
    cleaned = '0' + cleaned.slice(3);
  } else if (cleaned.startsWith('0092')) {
    cleaned = '0' + cleaned.slice(4);
  } else if (cleaned.startsWith('92') && cleaned.length === 12) {
    cleaned = '0' + cleaned.slice(2);
  }
  return cleaned;
}

module.exports = { normalizePhoneNumber };
