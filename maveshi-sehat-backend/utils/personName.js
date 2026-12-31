/** Names are kept in English letters, so they read the same in the English and the Urdu app. */
const isEnglishName = (name) => /^(?=.*[A-Za-z])[\x20-\x7E’]+$/.test(name);

const ENGLISH_NAME_ERROR = 'Please write your name in English letters (e.g. Muhammad Ali).';

/** "Dr. Sara Khan", whether or not the saved name already starts with the title. */
const doctorName = (name) => `Dr. ${String(name || 'Veterinarian').replace(/^(Dr\.?|ڈاکٹر)\s+/i, '')}`;

module.exports = { isEnglishName, ENGLISH_NAME_ERROR, doctorName };
