import React from 'react';
import { I18nManager, Platform } from 'react-native';

const URDU = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFC]/;
const URDU_LETTERS = /[\u0620-\u065F\u066E-\u06D3\u06FA-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFC]/g;
const LATIN_LETTERS = /[A-Za-z]/g;

// Page titles are in Nastaliq, everything smaller in the plainer Naskh, which stays readable on buttons and labels
const HEADING_SIZE = 20;
const BODY = { family: 'NotoNaskhUrdu', lineHeight: 1.5 };
const NASTALIQ = { family: 'NotoNastaliqUrdu', lineHeight: 1.9 }; // Its letters hang in steps
// Old Android versions put the dots of Nastaliq in the wrong places (seen on Android 7; 29 is Android 10)
const HEADING = Platform.Version >= 29 ? NASTALIQ : BODY;
// Nastaliq takes more room than English of the same size. Every page title gets one size, the large ones on the sign-in pages another.
const headingSize = (fontSize) => (fontSize >= 28 ? 22 : 19);

// In the English layout only passages move to the right: a name stays beside its picture
const PASSAGE_LENGTH = 40;
const START_FROM_RIGHT = '\u200F';
// Android may round a label's width down and reserve a second line. A thin space at the end is counted in the width but never wraps.
const SPARE_WIDTH = '\u200A';
// Prices, phone numbers, dates and times: their parts would change places inside Urdu
const NUMBER_GROUPS = /Rs\.?\s*\d[\d,]*|\+?\d+(?:[-/:.\s]+\d+)+(?:\s?[AP]M)?|\d+[°%]/g;
// Between two facts on a line: the second must not join an English word before it
const SEPARATOR = / [·•] /g;

const count = (text, letters) => (text.match(letters) || []).length;

// In the Urdu app a short sentence often has more English letters than Urdu ones, because names stay in English
const URDU_SHARE = I18nManager.isRTL ? 0.4 : 1.5;

/** True if a text should be read from the right, even when it starts with an English word. */
export const isMostlyUrdu = (text) => URDU.test(text) && count(text, URDU_LETTERS) >= count(text, LATIN_LETTERS) * URDU_SHARE;

/** The words inside a Text's children, including those of the texts inside it. */
export const plainText = (children) => {
  if (typeof children === 'string' || typeof children === 'number') return String(children);
  if (Array.isArray(children)) return children.map(plainText).join('');
  return children?.props ? plainText(children.props.children) : '';
};

const isBold = (weight) => weight === 'bold' || Number(weight) >= 600;

/** What to add to a text's own style when it holds Urdu, otherwise null. `parentSize` is the font size of the text around it,
 * `heading` marks a page title whose English is smaller than the other titles. */
export const urduTextStyle = (content, style, parentSize = null, heading = false) => {
  if (!URDU.test(content)) return null;
  const { fontSize = parentSize ?? 14, lineHeight = 0, fontWeight, textAlign } = style || {};
  // One or two letters stand for a name, beside it
  const isHeading = (heading || fontSize >= HEADING_SIZE) && content.trim().length > 2;
  const font = isHeading ? HEADING : BODY;
  // Spaces between letters would break the joined script
  const result = { letterSpacing: 0, fontStyle: 'normal' };
  if (parentSize === null || fontWeight || style?.fontSize) {
    result.fontFamily = `${font.family}-${isBold(fontWeight) ? 'Bold' : 'Regular'}`;
    result.fontWeight = 'normal'; // The bold font is already bold
  }
  if (isHeading) result.fontSize = headingSize(fontSize);
  if (parentSize !== null) return result;
  result.lineHeight = isHeading
    ? Math.round(result.fontSize * font.lineHeight)
    : Math.max(lineHeight, Math.round(fontSize * font.lineHeight));
  if (!textAlign && !I18nManager.isRTL && content.length > PASSAGE_LENGTH && isMostlyUrdu(content)) result.textAlign = 'right';
  return result;
};

/** Keeps numbers in order, and starts the line from the right even if its first word is English. */
export const arrangeUrdu = (children, content) => {
  const start = isMostlyUrdu(content) ? START_FROM_RIGHT : '';
  const parts = Array.isArray(children) ? children.flat() : [children];
  const keepNumbers = (text) => text.replace(NUMBER_GROUPS, '\u2066$&\u2069').replace(SEPARATOR, `${start}$&${start}`);
  if (parts.every((part) => part == null || typeof part !== 'object')) return start + keepNumbers(content) + SPARE_WIDTH;
  return [start, ...React.Children.toArray(children).map((part) => (typeof part === 'string' ? keepNumbers(part) : part)), SPARE_WIDTH];
};
