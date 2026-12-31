const fs = require('fs');

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

const FILE_TYPES = [
  { ext: '.jpg', mime: 'image/jpeg', signature: [0xff, 0xd8, 0xff] },
  { ext: '.png', mime: 'image/png', signature: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { ext: '.pdf', mime: 'application/pdf', signature: [0x25, 0x50, 0x44, 0x46, 0x2d] }
];

/** The JPEG, PNG or PDF type of a file, read from its content rather than its name. Null for anything else. */
function detectFileType(filePath) {
  const start = Buffer.alloc(8);
  const fd = fs.openSync(filePath, 'r');
  try {
    fs.readSync(fd, start, 0, start.length, 0);
  } finally {
    fs.closeSync(fd);
  }
  return FILE_TYPES.find(({ signature }) => signature.every((byte, i) => start[i] === byte)) || null;
}

async function persistUploadedFile(pool, filename, filePath, mimeType) {
  if (!pool || !filename || !filePath) return;
  try {
    if (!fs.existsSync(filePath)) return;
    const data = fs.readFileSync(filePath);
    await pool.query(
      `INSERT INTO uploaded_files (filename, mime_type, data)
       VALUES ($1, $2, $3)
       ON CONFLICT (filename) DO UPDATE 
       SET mime_type = EXCLUDED.mime_type, data = EXCLUDED.data, created_at = CURRENT_TIMESTAMP`,
      [filename, mimeType || 'image/jpeg', data]
    );
    console.log(`[FileStore] Persisted ${filename} (${data.length} bytes) to PostgreSQL.`);
  } catch (err) {
    console.error(`[FileStore] Error persisting ${filename} to DB:`, err.message);
  }
}

module.exports = {
  persistUploadedFile,
  detectFileType,
  MAX_UPLOAD_BYTES
};

