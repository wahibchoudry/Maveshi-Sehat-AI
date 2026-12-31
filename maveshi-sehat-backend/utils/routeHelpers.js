const fs = require('fs');
const path = require('path');
const { randomInt } = require('crypto');
const { persistUploadedFile } = require('./fileStore');

/** Handler that runs a query and returns its rows. `getParams(req)` supplies the query parameters. */
const listHandler = (pool, sql, errorMessage, getParams = () => []) => async (req, res) => {
  try {
    const result = await pool.query(sql, getParams(req));
    res.status(200).json(result.rows);
  } catch (err) {
    console.error(errorMessage, err.message);
    res.status(500).json({ error: errorMessage });
  }
};

/** Adds an entry to the admin portal's notification list. */
const notifyAdmin = (pool, type, messageEn, messageUr) =>
  pool.query(
    'INSERT INTO admin_notifications (type, message_en, message_ur) VALUES ($1, $2, $3)',
    [type, messageEn, messageUr]
  );

/** Saves a base64 image as `<prefix>-<unique>.jpg` in uploads/ and in the database, and returns its public URL and local path. */
const saveBase64Image = async (pool, req, base64, prefix) => {
  const uploadDir = path.join(__dirname, '..', 'uploads');
  fs.mkdirSync(uploadDir, { recursive: true });
  const fileName = `${prefix}-${Date.now()}-${randomInt(1e9)}.jpg`;
  const filePath = path.join(uploadDir, fileName);
  fs.writeFileSync(filePath, Buffer.from(base64.replace(/^data:image\/\w+;base64,/, ''), 'base64'));
  await persistUploadedFile(pool, fileName, filePath, 'image/jpeg');

  const isHttps = req.protocol === 'https' || req.headers['x-forwarded-proto'] === 'https';
  return { url: `${isHttps ? 'https' : 'http'}://${req.get('host')}/uploads/${fileName}`, filePath };
};

module.exports = { listHandler, notifyAdmin, saveBase64Image };
