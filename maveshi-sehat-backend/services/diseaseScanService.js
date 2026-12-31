const fs = require('node:fs/promises');
const path = require('node:path');
const axios = require('axios');

// Roboflow finds the signs of disease it was trained on. Gemini then looks at the photo together with
// those findings and writes the result. Nothing about a disease is stored here.

const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest']; // The fastest first
const GEMINI_TIMEOUT_MS = 20 * 1000;
const ROBOFLOW_TIMEOUT_MS = 10 * 1000;
const MIN_FINDING_CONFIDENCE = 25; // Percent. Roboflow leaves out what it is less sure of.

const MIME_TYPES = { '.png': 'image/png', '.webp': 'image/webp' };

// Only how a risk level is shown. Read by older versions of the app.
const RISK_LOOKS = {
  High: { severity: 'High Severity', severityColor: '#FF4D4D', severityBg: '#FFEBEB' },
  Medium: { severity: 'Medium Risk', severityColor: '#FFB020', severityBg: '#FFF8EA' },
  Low: { severity: 'Low Risk', severityColor: '#4CB85C', severityBg: '#E8F8EA' }
};

/** The photo could not be checked at all. It is no result, and must not use up a scan. */
class ScanUnavailableError extends Error {}

const BREED_KINDS = ['Pakistani', 'International', 'Mixed', 'Unknown'];
const VET_URGENCY = ['Now', 'Within 24 hours', 'This week', 'Not needed'];

const text = { type: 'STRING' };
const textList = { type: 'ARRAY', items: text };
const RESULT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    is_livestock: { type: 'BOOLEAN' },
    can_assess: { type: 'BOOLEAN' },
    shown: text,
    species: text,
    breed: text,
    breed_kind: { type: 'STRING', enum: BREED_KINDS },
    breed_origin: text,
    breed_origin_urdu: text,
    observations: text,
    is_healthy: { type: 'BOOLEAN' },
    condition: text,
    condition_urdu: text,
    matching_finding: { ...text, nullable: true },
    confidence: { type: 'INTEGER' },
    risk_level: { type: 'STRING', enum: Object.keys(RISK_LOOKS) },
    description: text,
    description_urdu: text,
    vet_urgency: { type: 'STRING', enum: VET_URGENCY },
    signs: textList,
    signs_urdu: textList,
    first_aid: textList,
    first_aid_urdu: textList,
    avoid: textList,
    avoid_urdu: textList,
    spread: text,
    spread_urdu: text
  },
  required: [
    'is_livestock', 'can_assess', 'shown', 'species', 'breed', 'breed_kind', 'breed_origin',
    'breed_origin_urdu', 'observations', 'is_healthy', 'condition', 'condition_urdu',
    'confidence', 'risk_level', 'vet_urgency', 'description', 'description_urdu', 'signs', 'signs_urdu', 'first_aid',
    'first_aid_urdu', 'avoid', 'avoid_urdu', 'spread', 'spread_urdu'
  ]
};
// Gemini writes the fields in this order, so it notes what it sees before it decides
RESULT_SCHEMA.propertyOrdering = Object.keys(RESULT_SCHEMA.properties);

const describeFindings = (findings) => {
  if (!findings) return 'The detection model was not available for this photo. Rely on the photo alone.';
  if (findings.length === 0) return 'A detection model trained on some cattle diseases found nothing in this photo. It does not know every disease.';
  const list = findings.map(({ name, confidence }) => `"${name}" (${confidence}%)`).join(', ');
  return `A detection model trained on some cattle diseases found: ${list}. It can be wrong: check each finding against the photo.`;
};

const buildPrompt = (findings) => `You are a veterinarian in Pakistan examining one photo a farmer took of an animal. Report only what this photo shows.

${describeFindings(findings)}

- is_livestock: true only for a real photo of a cow, buffalo, goat, sheep or a part of one. A drawing, poster, screen, person, pet or object is false.
- can_assess: false when the photo is too dark, blurred, far away or cropped to judge the animal's health. Never call an animal healthy only because the photo is unclear.
- shown: what the photo shows, in a few words.
- species: "Cow", "Buffalo", "Goat" or "Sheep".
- breed: the most likely breed, judged only from marks you can see: colour, head, horns, hump, dewlap, ears and build. The breeds of Pakistan are cattle such as Sahiwal, Cholistani, Red Sindhi, Tharparkar, Dhanni, Bhagnari, Dajal, Lohani and Rojhan, buffaloes Nili-Ravi, Kundi and Azi Kheli, and the local goats and sheep. Use one of these only when its typical marks are visible (Sahiwal, Cholistani and Sindhi cattle have a clear hump and a loose dewlap), never just because the farmer is in Pakistan. If it looks like a foreign breed, name it, for example "Holstein Friesian" or "Jersey". If no pure breed fits, answer "Crossbred", with the breed it resembles if there is one: "Crossbred (Hereford type)". If too little of the animal is visible: "".
- breed_kind: "Pakistani" for a breed of Pakistan, "International" for a pure foreign breed, "Mixed" for a crossbred, "Unknown" if breed is "".
- breed_origin: the country or countries where the breed, or the breed a crossbred resembles, originally comes from, for example "Pakistan" or "United Kingdom". Otherwise "". breed_origin_urdu: the same in Urdu letters.
- observations: the visible signs, before you decide on a condition.
- is_healthy: true if there is no visible sign of disease or injury.
- condition: "Healthy", or the most likely condition by its usual English veterinary name, with the common abbreviation if there is one, for example "Foot and Mouth Disease (FMD)". It can be any disease, parasite or injury. Spell common ones like this, so that cases can be counted: "Lumpy Skin Disease (LSD)", "Hemorrhagic Septicemia (HS)", "Mastitis", "Ringworm", "Pinkeye (IBK)", "Bloat", "Mange", "Tick Infestation". Do not force a common disease on signs that do not fit it.
- condition_urdu: the name farmers in Pakistan use, in Urdu script.
- matching_finding: the exact name of the detection model's finding that supports your condition, or null.
- confidence: 0 to 100, how sure you are of the condition from this photo alone. Be strict: go above 85 only when the signs are typical and clearly visible, and below 60 when other conditions are just as likely.
- risk_level: the danger to this animal and the herd. "Low" if healthy.
- description: 2 or 3 short sentences for the farmer about the signs in this photo and what they suggest.
- vet_urgency: how soon a vet should see this animal. "Not needed" only if healthy.
- signs: 2 to 4 short phrases, each one visible sign in this photo with its place on the body. For a healthy animal, what looks good.
- first_aid: 4 to 6 short, practical steps for this condition that a farmer can safely do before the vet comes, the most urgent first. For a healthy animal, care tips that fit it. No prescription medicines and no doses.
- avoid: 2 or 3 short, common mistakes the farmer must not make with this condition. Empty if healthy.
- spread: one or two short sentences: whether and how it spreads to other animals or people, and whether the milk is safe to drink. Empty if healthy.
- description_urdu, signs_urdu, first_aid_urdu, avoid_urdu, spread_urdu: the same content in simple, correct Urdu, as spoken in Pakistan. Write every word in Urdu letters (گائے, never गाय). Do not use Hindi or Bengali letters anywhere.

If is_livestock or can_assess is false, leave the texts about the condition empty.`;

/** What Roboflow recognises in the photo, most certain first. Null when it could not be asked. */
const findWithRoboflow = async (image) => {
  const apiKey = (process.env.ROBOFLOW_API_KEY || '').trim();
  if (!apiKey) {
    console.error('❌ Scan without Roboflow: ROBOFLOW_API_KEY is not set.');
    return null;
  }
  const model = process.env.ROBOFLOW_MODEL_ID || 'bovine-disease-detection-combined';
  const version = process.env.ROBOFLOW_MODEL_VERSION || '1';
  try {
    const { data } = await axios.post(`https://detect.roboflow.com/${model}/${version}`, image, {
      params: { api_key: apiKey, confidence: MIN_FINDING_CONFIDENCE },
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      timeout: ROBOFLOW_TIMEOUT_MS
    });
    const best = new Map(); // One disease is often found in several places
    (data.predictions || []).forEach(({ class: name, confidence }) => {
      const percent = Math.round(confidence * 1000) / 10;
      if (percent > (best.get(name) || 0)) best.set(name, percent);
    });
    return [...best].map(([name, confidence]) => ({ name, confidence })).sort((a, b) => b.confidence - a.confidence);
  } catch (err) {
    const status = err.response?.status;
    const reason = status === 401 || status === 403 ? 'the key is not allowed to use the model' : err.message;
    console.error(`❌ Scan without Roboflow (${status || 'no answer'}): ${reason}.`);
    return null;
  }
};

// Gemini sometimes writes single words with Hindi or Bengali letters
const FOREIGN_LETTERS = /[\u0900-\u0DFF]/;

/** The Urdu text, or null when it is not clean Urdu. The app then translates the English one. */
const cleanUrdu = (value) => {
  const isClean = [value || []].flat().every((line) => !FOREIGN_LETTERS.test(line));
  return isClean && value?.length ? value : null;
};

const isUsable = (report) => {
  if (typeof report?.is_livestock !== 'boolean') return false;
  if (!report.is_livestock || !report.can_assess) return true;
  return [report.condition, report.description].every((value) => value?.trim())
    && report.first_aid?.length > 0
    && Number.isFinite(report.confidence)
    && report.risk_level in RISK_LOOKS;
};

const examineWithGemini = async (image, mimeType, findings) => {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) throw new ScanUnavailableError('GEMINI_API_KEY is not set');

  const body = {
    contents: [{ parts: [{ text: buildPrompt(findings) }, { inline_data: { mime_type: mimeType, data: image } }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: RESULT_SCHEMA,
      temperature: 0,
      thinkingConfig: { thinkingLevel: 'low' } // More thinking takes up to a minute
    }
  };
  for (const model of GEMINI_MODELS) {
    try {
      const { data } = await axios.post(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        body,
        { headers: { 'x-goog-api-key': apiKey }, timeout: GEMINI_TIMEOUT_MS }
      );
      const report = JSON.parse(data.candidates[0].content.parts.map((part) => part.text || '').join(''));
      if (isUsable(report)) return report;
      console.warn(`Scan: ${model} gave an incomplete result.`);
    } catch (err) {
      console.warn(`Scan: ${model} failed (${err.response?.status || err.message}).`);
    }
  }
  throw new ScanUnavailableError('No Gemini model answered');
};

const percent = (value) => `${Math.min(100, Math.max(0, value))}%`;

/** For a photo without an animal, or too unclear to judge. */
const notAssessed = ({ is_livestock: isLivestock, shown }) => {
  const name = isLivestock ? 'Unclear Photo' : 'Non-Livestock Image';
  return {
    isCattle: false,
    detected: false,
    status: name,
    name,
    urdu: isLivestock ? 'تصویر واضح نہیں ہے' : 'یہ تصویر مویشی کی نہیں ہے',
    confidence: '0%',
    riskLevel: 'Low',
    ...RISK_LOOKS.Low,
    severity: 'Invalid Image',
    animalType: 'N/A',
    breed: null,
    description: shown ? `The photo shows: ${shown}` : '',
    firstAid: [],
    firstAidUrdu: []
  };
};

/**
 * Checks a photo for disease. The confidence is Roboflow's own when it found the same disease, otherwise
 * Gemini's estimate. `isDisputed` means that Roboflow found something the result does not agree with.
 */
const scanPhoto = async (imagePath) => {
  const image = await fs.readFile(imagePath, 'base64');
  const mimeType = MIME_TYPES[path.extname(imagePath).toLowerCase()] || 'image/jpeg';

  const findings = await findWithRoboflow(image);
  const report = await examineWithGemini(image, mimeType, findings);
  if (!report.is_livestock || !report.can_assess) return notAssessed(report);

  const match = findings?.find(({ name }) => name === report.matching_finding);
  const name = report.is_healthy ? 'Healthy' : report.condition.trim().slice(0, 100);
  const hasOrigin = !!report.breed_origin && !/unknown/i.test(report.breed_origin);
  const riskLevel = report.is_healthy ? 'Low' : report.risk_level;
  return {
    isCattle: true,
    detected: !report.is_healthy,
    status: name,
    name,
    urdu: report.is_healthy ? 'صحت مند' : cleanUrdu(report.condition_urdu)?.trim().slice(0, 100),
    confidence: percent(match ? match.confidence : report.confidence),
    isDisputed: !match && (findings || []).some((finding) => !/healthy|normal/i.test(finding.name)),
    riskLevel,
    ...RISK_LOOKS[riskLevel],
    animalType: report.species,
    breed: report.breed || null,
    description: report.description,
    descriptionUrdu: cleanUrdu(report.description_urdu),
    firstAid: report.first_aid,
    firstAidUrdu: cleanUrdu(report.first_aid_urdu) || [],
    details: {
      breedKind: report.breed_kind,
      breedOrigin: hasOrigin ? report.breed_origin : '',
      breedOriginUrdu: hasOrigin ? cleanUrdu(report.breed_origin_urdu) : null,
      vetUrgency: report.is_healthy ? 'Not needed' : report.vet_urgency,
      signs: report.signs || [],
      signsUrdu: cleanUrdu(report.signs_urdu),
      avoid: report.avoid || [],
      avoidUrdu: cleanUrdu(report.avoid_urdu),
      spread: report.spread || '',
      spreadUrdu: cleanUrdu(report.spread_urdu)
    },
    predictions: findings || [],
    checkedBy: findings ? ['Roboflow', 'Gemini'] : ['Gemini']
  };
};

module.exports = { ScanUnavailableError, scanPhoto };
