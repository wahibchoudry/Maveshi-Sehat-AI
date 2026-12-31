/**
 * Loaded into the tested server before its own code. Nothing leaves this computer: email, Firebase, the AI models
 * and Safepay are replaced, and any other request to the internet fails. The tests set the answers with `set`.
 */
const { EventEmitter } = require('node:events');
const http = require('node:http');
const https = require('node:https');
const Module = require('node:module');

const answers = {
  findings: [], // What Roboflow sees, or null when it is down
  report: {}, // Changes to Gemini's report, or null when it is down
  weather: null, // What Open-Meteo answers, or null when it is down
  payment: { state: 'TRACKER_STARTED', amount: 300, currency: 'PKR' } // What Safepay says about every payment
};
process.on('message', ({ set, id }) => {
  Object.assign(answers, set);
  process.send({ done: id });
});
process.on('disconnect', () => process.exit()); // The test ended without stopping the server

const REPORT = {
  is_livestock: true,
  can_assess: true,
  shown: 'a cow',
  species: 'Cow',
  breed: 'Sahiwal',
  breed_kind: 'Pakistani',
  breed_origin: 'Pakistan',
  breed_origin_urdu: 'پاکستان',
  observations: 'nodules',
  is_healthy: false,
  condition: 'Lumpy Skin Disease (LSD)',
  condition_urdu: 'لمپی سکن',
  matching_finding: null,
  confidence: 70,
  risk_level: 'High',
  vet_urgency: 'Now',
  description: 'Lumps on the skin.',
  description_urdu: 'جلد پر گلٹیاں ہیں۔',
  signs: ['Lumps on the neck'],
  signs_urdu: ['گردن پر گلٹیاں'],
  first_aid: ['Keep the animal apart.'],
  first_aid_urdu: ['جانور کو الگ رکھیں۔'],
  avoid: ['Do not cut the lumps.'],
  avoid_urdu: ['گلٹیوں کو نہ کاٹیں۔'],
  spread: 'Flies spread it.',
  spread_urdu: 'یہ مکھیوں سے پھیلتی ہے۔'
};

let trackers = 0;
const answerSafepay = ({ method, url }) => {
  if (url.endsWith('/passport/v1/token')) return 'token';
  if (url.endsWith('/status')) {
    const { state, amount, currency } = answers.payment;
    return { tracker: { state, purchase_totals: { quote_amount: { amount: amount * 100, currency } } } };
  }
  if (method === 'POST' && url.endsWith('/payments/v3/')) return { tracker: { token: `track_${process.pid}_${++trackers}` }, capabilities: {} };
  return { tracker: {} };
};

const axios = async (request) => {
  if (!request.url.includes('.getsafepay.com/')) throw new Error(`Unexpected request to ${request.url}`);
  return { data: { data: answerSafepay(request) } };
};
axios.post = async (url) => {
  if (url.includes('roboflow.com')) {
    if (!answers.findings) throw new Error('Roboflow is down');
    return { data: { predictions: answers.findings } };
  }
  if (!url.includes('generativelanguage')) throw new Error(`Unexpected request to ${url}`);
  if (!answers.report) throw new Error('Gemini is down');
  return { data: { candidates: [{ content: { parts: [{ text: JSON.stringify({ ...REPORT, ...answers.report }) }] } }] } };
};

const firebase = {
  'firebase-admin/app': { cert: (account) => account, initializeApp: () => ({}) },
  'firebase-admin/messaging': {
    getMessaging: () => ({
      sendEach: async (messages) => {
        messages.forEach((push) => process.send({ push }));
        return { responses: messages.map(() => ({})), successCount: messages.length };
      }
    })
  }
};
const replaced = { axios, ...firebase };
const load = Module._load;
Module._load = function loadModule(name, ...rest) {
  return Object.hasOwn(replaced, name) ? replaced[name] : load.call(this, name, ...rest);
};

/** Brevo, the only service reached through `https`. */
https.request = (url, options, onResponse) => {
  const request = new EventEmitter();
  let body = '';
  request.write = (text) => { body += text; };
  request.destroy = () => {};
  request.end = () => {
    if (!String(url).startsWith('https://api.brevo.com/')) {
      setImmediate(() => request.emit('error', new Error('No internet in the tests')));
      return;
    }
    const { to, subject, textContent } = JSON.parse(body);
    process.send({ email: { to: to[0].email, subject, text: textContent } });
    const response = Object.assign(new EventEmitter(), { statusCode: 201 });
    onResponse(response);
    response.emit('data', '{"messageId":"test"}');
    response.emit('end');
  };
  return request;
};
globalThis.fetch = async (url) => {
  if (answers.weather && String(url).startsWith('https://api.open-meteo.com/')) return Response.json(answers.weather);
  throw new Error('No internet in the tests');
};

// An unanswered call is given up after 40 seconds; the tests wait two
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = (work, delay, ...rest) => realTimeout(work, delay === 40000 ? 2000 : delay, ...rest);

// The server is started on any free port
const { listen } = http.Server.prototype;
http.Server.prototype.listen = function listenAndTell(...args) {
  this.once('listening', () => process.send({ port: this.address().port }));
  return listen.apply(this, args);
};
