import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth, requireRole } from '../middleware.js';
import { asyncHandler, bad, camel } from '../util.js';

const router = Router();
router.use(requireAuth, requireRole('admin'));

function slugify(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

router.get('/overview', asyncHandler(async (_req, res) => {
  const [[stats]] = await pool.query(`
    SELECT
      (SELECT COUNT(*) FROM users WHERE role = 'customer') AS customers,
      (SELECT COUNT(*) FROM users WHERE role = 'karigar') AS karigars,
      (SELECT COUNT(*) FROM karigar_profiles WHERE is_verified = 0) AS pending_verification,
      (SELECT COUNT(*) FROM bookings) AS bookings,
      (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE status = 'success') AS collected
  `);
  const [karigars] = await pool.query(`
    SELECT u.id, u.name, u.email, u.phone, c.name AS category_name, kp.city, kp.area,
           kp.is_verified, kp.is_available, kp.jobs_completed, kp.rating_avg
    FROM karigar_profiles kp
    JOIN users u ON u.id = kp.user_id
    JOIN categories c ON c.id = kp.category_id
    ORDER BY kp.is_verified, u.name
  `);
  const [categories] = await pool.query('SELECT * FROM categories ORDER BY name');
  res.json({
    stats: {
      customers: Number(stats.customers),
      karigars: Number(stats.karigars),
      pendingVerification: Number(stats.pending_verification),
      bookings: Number(stats.bookings),
      collected: Number(stats.collected),
    },
    karigars: karigars.map((row) => {
      const person = camel(row);
      return {
        ...person,
        isVerified: Boolean(person.isVerified),
        isAvailable: Boolean(person.isAvailable),
        ratingAvg: Number(person.ratingAvg),
      };
    }),
    categories: categories.map(camel),
  });
}));

router.patch('/karigars/:userId', asyncHandler(async (req, res) => {
  const isVerified = Boolean(req.body.isVerified);
  const [result] = await pool.query(
    'UPDATE karigar_profiles SET is_verified = ? WHERE user_id = ?',
    [isVerified ? 1 : 0, req.params.userId],
  );
  if (!result.affectedRows) return bad(res, 'Technician not found.', 404);
  res.json({ ok: true });
}));

router.post('/categories', asyncHandler(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const description = String(req.body.description || '').trim();
  const visitFee = Number(req.body.visitFee);
  const slug = slugify(req.body.slug || name);
  if (name.length < 2 || !slug || description.length < 4) return bad(res, 'Name, slug, and description are required.');
  if (!Number.isFinite(visitFee) || visitFee < 0) return bad(res, 'Enter a valid visit fee.');

  try {
    const [result] = await pool.query(
      'INSERT INTO categories (name, slug, description, visit_fee, icon) VALUES (?, ?, ?, ?, ?)',
      [name, slug, description, Math.round(visitFee), 'spark'],
    );
    res.status(201).json({ id: result.insertId, name, slug, description, visitFee: Math.round(visitFee), icon: 'spark' });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return bad(res, 'A category with this name already exists.', 409);
    throw error;
  }
}));

export default router;
