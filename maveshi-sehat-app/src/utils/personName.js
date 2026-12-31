/** Names are kept in English letters, so they read the same in the English and the Urdu app. */
export const isEnglishName = (name) => /^(?=.*[A-Za-z])[\x20-\x7E’]+$/.test(name);

export const ENGLISH_NAME_ERROR = 'Please write your name in English letters (e.g. Muhammad Ali).';
