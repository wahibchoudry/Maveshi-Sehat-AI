const express = require('express');
const router = express.Router();
const multer = require('multer');
const { randomInt } = require('crypto');
const path = require('path');
const fs = require('fs');
const { persistUploadedFile, MAX_UPLOAD_BYTES } = require('../utils/fileStore');
const { isAdminRole } = require('../middleware/auth');
const { IS_VET } = require('../utils/accountSides');

const uploadDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + randomInt(1e9);
    cb(null, 'forum-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: MAX_UPLOAD_BYTES },
  fileFilter: (req, file, cb) => {
    const filetypes = /jpeg|jpg|png|webp|gif/;
    const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = filetypes.test(file.mimetype);
    if (mimetype && extname) {
      return cb(null, true);
    }
    cb(new Error('Only JPEG, JPG, PNG, WEBP, and GIF images are allowed!'));
  }
});

// Vets keep their badge when they write from their farmer side
const AUTHOR_ROLE = `CASE WHEN ${IS_VET('u')} THEN 'vet' ELSE u.role END AS author_role`;

module.exports = (pool) => {
  // Saves the image attached to a post or comment and returns its URL, or the URL sent by the client
  const storeForumImage = async (req, directImageUrl) => {
    if (!req.file) return directImageUrl || null;
    const host = req.get('host');
    const isHttps = host?.includes('onrender.com') || req.protocol === 'https' || req.headers['x-forwarded-proto'] === 'https';
    await persistUploadedFile(pool, req.file.filename, req.file.path, req.file.mimetype);
    return `${isHttps ? 'https' : 'http'}://${host}/uploads/${req.file.filename}`;
  };

  // Standalone upload endpoint
  router.post('/api/forum/upload', upload.single('image'), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No image file uploaded' });
      }
      const host = req.get('host');
      const protocol = (host && host.includes('onrender.com')) || req.protocol === 'https' || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
      const baseUrl = `${protocol}://${host}`;
      const imageUrl = `${baseUrl}/uploads/${req.file.filename}`;

      await persistUploadedFile(pool, req.file.filename, req.file.path, req.file.mimetype);

      res.status(200).json({ imageUrl });
    } catch (err) {
      res.status(500).json({ error: err.message || 'Image upload failed' });
    }
  });

  // Get Forum Posts (with category filtering)
  router.get('/api/forum/posts', async (req, res) => {
    try {
      const { category } = req.query;
      let query = `
        SELECT fp.*, u.full_name as author_name, ${AUTHOR_ROLE},
               (SELECT COUNT(*) FROM forum_comments fc WHERE fc.post_id = fp.id) as comments_count
        FROM forum_posts fp
        JOIN users u ON fp.user_id = u.id
      `;
      const params = [];
      if (category && category !== 'All' && category !== 'All Posts') {
        if (category === 'Trending') {
          query += ` WHERE fp.category = $1 OR fp.likes_count >= 20`;
        } else {
          query += ` WHERE fp.category = $1`;
        }
        params.push(category);
      }
      query += ` ORDER BY fp.created_at DESC`;
      const result = await pool.query(query, params);
      res.status(200).json(result.rows);
    } catch (err) {
      console.error('Error fetching forum posts:', err.message);
      res.status(500).json({ error: 'Server error fetching forum posts' });
    }
  });

  // Create Forum Post (supports multipart image attachment or JSON)
  router.post('/api/forum/posts', upload.single('image'), async (req, res) => {
    try {
      const { title, description, category, imageUrl: directImageUrl } = req.body;
      if (!title || !description || !category) {
        return res.status(400).json({ error: 'Title, description, and category are required' });
      }
      if (title.trim().length < 5) {
        return res.status(400).json({ error: 'Post title must be at least 5 characters long.' });
      }
      if (description.trim().length < 10) {
        return res.status(400).json({ error: 'Post description must provide clear details (minimum 10 characters).' });
      }

      const finalImageUrl = await storeForumImage(req, directImageUrl);

      const result = await pool.query(
        'INSERT INTO forum_posts (user_id, title, description, category, image_url) VALUES ($1, $2, $3, $4, $5) RETURNING *',
        [req.user.id, title.trim(), description.trim(), category, finalImageUrl]
      );
      res.status(201).json(result.rows[0]);
    } catch (err) {
      console.error('Error creating forum post:', err.message);
      res.status(500).json({ error: 'Server error creating forum post' });
    }
  });

  // Get Forum Post Details with Comments
  router.get('/api/forum/posts/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const postRes = await pool.query(`
        SELECT fp.*, u.full_name as author_name, ${AUTHOR_ROLE}
        FROM forum_posts fp
        JOIN users u ON fp.user_id = u.id
        WHERE fp.id = $1
      `, [id]);
      if (postRes.rows.length === 0) {
        return res.status(404).json({ error: 'Post not found' });
      }
      const commentsRes = await pool.query(`
        SELECT fc.*, u.full_name as author_name, ${AUTHOR_ROLE}
        FROM forum_comments fc
        JOIN users u ON fc.user_id = u.id
        WHERE fc.post_id = $1
        ORDER BY fc.created_at ASC
      `, [id]);
      res.status(200).json({
        post: postRes.rows[0],
        comments: commentsRes.rows
      });
    } catch (err) {
      console.error('Error fetching forum post details:', err.message);
      res.status(500).json({ error: 'Server error fetching post details' });
    }
  });

  // Post Comment on Forum Post
  router.post('/api/forum/posts/:id/comments', upload.single('image'), async (req, res) => {
    try {
      const { id } = req.params;
      const { comment, parentCommentId, imageUrl: directImageUrl } = req.body;
      if (!comment || !comment.trim() || comment.trim().length < 2) {
        return res.status(400).json({ error: 'Comment must be at least 2 characters long' });
      }

      const parentId = parentCommentId ? Number.parseInt(parentCommentId) : null;

      const finalImageUrl = await storeForumImage(req, directImageUrl);

      const result = await pool.query(
        'INSERT INTO forum_comments (post_id, user_id, comment, parent_comment_id, image_url) VALUES ($1, $2, $3, $4, $5) RETURNING *',
        [id, req.user.id, comment.trim(), parentId, finalImageUrl]
      );
      res.status(201).json(result.rows[0]);
    } catch (err) {
      console.error('Error posting comment:', err.message);
      res.status(500).json({ error: 'Server error posting comment' });
    }
  });

  // Adds one like to a row of `table`, which is one of the two fixed names below
  const likeHandler = (table, label) => async (req, res) => {
    try {
      const result = await pool.query(
        `UPDATE ${table} SET likes_count = likes_count + 1 WHERE id = $1 RETURNING likes_count`,
        [req.params.id]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: `${label} not found` });
      }
      res.status(200).json({ likesCount: result.rows[0].likes_count });
    } catch (err) {
      console.error(`Error liking ${label.toLowerCase()}:`, err.message);
      res.status(500).json({ error: `Server error liking ${label.toLowerCase()}` });
    }
  };
  router.post('/api/forum/comments/:id/like', likeHandler('forum_comments', 'Comment'));
  router.post('/api/forum/posts/:id/like', likeHandler('forum_posts', 'Post'));

  // Deletes a post or comment with the comments attached to it. Only its author or an admin may do so.
  const deleteHandler = ({ table, childColumn, label, plural, success }) => async (req, res) => {
    try {
      const { id } = req.params;
      const existing = await pool.query(`SELECT user_id FROM ${table} WHERE id = $1`, [id]);
      if (existing.rows.length === 0) {
        return res.status(404).json({ error: `${label} not found` });
      }
      if (existing.rows[0].user_id !== req.user.id && !isAdminRole(req.user.role)) {
        return res.status(403).json({ error: `You can only delete your own ${plural}.` });
      }
      await pool.query(`DELETE FROM forum_comments WHERE ${childColumn} = $1`, [id]);
      await pool.query(`DELETE FROM ${table} WHERE id = $1`, [id]);
      res.status(200).json({ success: true, message: success });
    } catch (err) {
      console.error(`Error deleting forum ${label.toLowerCase()}:`, err.message);
      res.status(500).json({ error: `Server error deleting ${label.toLowerCase()}` });
    }
  };
  router.delete('/api/forum/posts/:id', deleteHandler({
    table: 'forum_posts', childColumn: 'post_id', label: 'Post', plural: 'posts', success: 'Forum post deleted successfully'
  }));
  router.delete('/api/forum/comments/:id', deleteHandler({
    table: 'forum_comments', childColumn: 'parent_comment_id', label: 'Comment', plural: 'comments', success: 'Comment deleted successfully'
  }));

  return router;
};
