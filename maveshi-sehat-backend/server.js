require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { Server } = require('socket.io');

// Database Configuration & Migrations
const pool = require('./config/db');

// Express App & HTTP Server
const app = express();
app.set('trust proxy', 1);

// Browsers may call the API only from our portals; the mobile app is not subject to CORS.
const ALLOWED_ORIGINS = [
  'https://maveshi-sehat-admin.vercel.app',
  'https://maveshi-sehat-pharmacy.vercel.app',
  /^http:\/\/localhost:\d+$/,
  ...(process.env.CORS_ORIGINS || '').split(',').map((origin) => origin.trim()).filter(Boolean)
];
app.use(cors({ origin: ALLOWED_ORIGINS }));

// Large bodies (base64 photos) are only accepted once the caller is known: see below
const { authenticate, isPublicRoute, requireAdmin, requireVet } = require('./middleware/auth');
// The exact bytes are kept because payment messages are signed
const parsePublicBody = [express.json({ limit: '1mb', verify: (req, res, body) => { req.rawBody = body; } }), express.urlencoded({ limit: '1mb', extended: true })];
app.use((req, res, next) => {
  if (!isPublicRoute(req)) return next();
  parsePublicBody[0](req, res, (err) => (err ? next(err) : parsePublicBody[1](req, res, next)));
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: ALLOWED_ORIGINS,
    methods: ['GET', 'POST']
  }
});

// Uploads: served from local disk if available, otherwise from the database
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.get('/uploads/:filename', async (req, res, next) => {
  const filename = path.basename(req.params.filename);
  const filePath = path.join(__dirname, 'uploads', filename);

  try {
    const fileRes = await pool.query('SELECT mime_type, data FROM uploaded_files WHERE filename = $1', [filename]);
    if (fileRes.rows.length > 0) {
      const { mime_type, data } = fileRes.rows[0];
      if (mime_type) res.setHeader('Content-Type', mime_type);
      res.setHeader('Cache-Control', 'public, max-age=31536000');
      try {
        if (!fs.existsSync(path.join(__dirname, 'uploads'))) {
          fs.mkdirSync(path.join(__dirname, 'uploads'), { recursive: true });
        }
        fs.writeFileSync(filePath, data);
      } catch (_) {}
      return res.send(data);
    }
  } catch (err) {
    console.error('Error fetching file from PostgreSQL:', err.message);
  }

  next();
});

// Health Check
app.get('/', (req, res) => {
  res.send('Maveshi Sehat AI API is running!');
});

// Socket.io Realtime Handler
require('./services/socketHandler')(io, pool);

// Authentication: every route below needs a token unless listed as public in middleware/auth.js
app.use(authenticate(pool));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use('/api/admin', requireAdmin);
app.use('/api/vet', requireVet);

// Modular Routes
const authRoutes = require('./routes/auth.routes')(pool);
const farmerRoutes = require('./routes/farmer.routes')(pool, io);
const vetRoutes = require('./routes/vet.routes')(pool, io);
const adminRoutes = require('./routes/admin.routes')(pool, io);
const pharmacyRoutes = require('./routes/pharmacy.routes')(pool);
const chatRoutes = require('./routes/chat.routes')(pool, io);
const forumRoutes = require('./routes/forum.routes')(pool);
const translateRoutes = require('./routes/translate.routes')();
const chatbotRoutes = require('./routes/chatbot')(pool);
const notificationRoutes = require('./routes/notification.routes')(pool, io);
const weatherRoutes = require('./routes/weather.routes')(pool, io);
const callRoutes = require('./routes/call.routes')(pool, io);
const subscriptionRoutes = require('./routes/subscription.routes')(pool, io);
const paymentRoutes = require('./routes/payment.routes')(pool, io);
const { initHeatStressCron } = require('./services/heatStressService');
const { startFollowUpReminders } = require('./services/consultationService');
const { startVaccinationReminders } = require('./services/vaccinationService');
const vaccinationRoutes = require('./routes/vaccination.routes')(pool);
const accountRoutes = require('./routes/account.routes')(pool);

// Mount All Routers
app.use('/', authRoutes);
app.use('/', farmerRoutes);
app.use('/', vetRoutes);
app.use('/', adminRoutes);
app.use('/', pharmacyRoutes);
app.use('/', chatRoutes);
app.use('/', forumRoutes);
app.use('/', translateRoutes);
app.use('/', notificationRoutes);
app.use('/', weatherRoutes);
app.use('/', subscriptionRoutes);
app.use('/', callRoutes);
app.use('/', paymentRoutes);
app.use('/', vaccinationRoutes);
app.use('/', accountRoutes);
app.use('/api/chatbot', chatbotRoutes);
app.use('/api/chat', chatbotRoutes);

// Rejected uploads: answer in JSON like every other error
app.use((err, req, res, next) => {
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'File is too large. The maximum size is 8 MB.' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'The request is too large.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'The request is not valid JSON.' });
  if (err.isUnsupportedFile) return res.status(400).json({ error: err.message });
  next(err);
});

// Initialize Automated Heat Stress Monitoring Daemon
initHeatStressCron(pool, io);
startFollowUpReminders(pool, io);
startVaccinationReminders(pool, io);

// Server Listen
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`🚀 Maveshi Sehat AI Server running on port ${PORT}`);
});
