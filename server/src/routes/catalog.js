import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../middleware.js';
import { getUserById } from '../users.js';
import { areasOverlap } from '../match.js';
import { asyncHandler, bad, camel } from '../util.js';

const router = Router();

router.get('/categories', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query('SELECT * FROM categories ORDER BY name');
  res.json({ categories: rows.map(camel) });
}));

router.get('/karigars', asyncHandler(async (req, res) => {
  const slug = String(req.query.category || '').trim();
  const city = String(req.query.city || '').trim();
  const area = String(req.query.area || '').trim();
  const filters = ['kp.is_verified = 1'];
  const params = [];

  if (slug) {
    filters.push('c.slug = ?');
    params.push(slug);
  }
  if (city) {
    filters.push('LOWER(TRIM(kp.city)) = LOWER(TRIM(?))');
    params.push(city);
  }

  const [rows] = await pool.query(
    `SELECT
       u.id, u.name, u.phone,
       c.id AS category_id, c.name AS category_name, c.slug AS category_slug, c.visit_fee,
       kp.city, kp.area, kp.experience_years, kp.bio, kp.is_available,
       kp.rating_avg, kp.jobs_completed, kp.service_radius_km
     FROM karigar_profiles kp
     JOIN users u ON u.id = kp.user_id
     JOIN categories c ON c.id = kp.category_id
     WHERE ${filters.join(' AND ')}
     ORDER BY kp.rating_avg DESC, kp.jobs_completed DESC`,
    params,
  );

  const karigars = rows.map((row) => {
    const person = camel(row);
    return {
      ...person,
      ratingAvg: Number(person.ratingAvg),
      visitFee: Number(person.visitFee),
      isAvailable: Boolean(person.isAvailable),
      areaMatch: area ? areasOverlap(person.area, area) : false,
    };
  });

  karigars.sort((a, b) => Number(b.areaMatch) - Number(a.areaMatch) || b.ratingAvg - a.ratingAvg);
  res.json({ karigars });
}));

router.get('/karigars/:id', asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT
       u.id, u.name, u.phone,
       c.id AS category_id, c.name AS category_name, c.slug AS category_slug, c.visit_fee,
       kp.city, kp.area, kp.address, kp.experience_years, kp.bio, kp.is_available,
       kp.is_verified, kp.rating_avg, kp.jobs_completed
     FROM karigar_profiles kp
     JOIN users u ON u.id = kp.user_id
     JOIN categories c ON c.id = kp.category_id
     WHERE u.id = ?`,
    [req.params.id],
  );
  if (!rows[0]) return bad(res, 'Technician not found.', 404);
  const person = camel(rows[0]);
  res.json({
    ...person,
    ratingAvg: Number(person.ratingAvg),
    visitFee: Number(person.visitFee),
    isAvailable: Boolean(person.isAvailable),
    isVerified: Boolean(person.isVerified),
  });
}));

router.get('/notifications', requireAuth, asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT id, booking_id, title, body, is_read, created_at
     FROM notifications
     WHERE user_id = ?
     ORDER BY id DESC
     LIMIT 30`,
    [req.user.id],
  );
  res.json({
    notifications: rows.map((row) => {
      const note = camel(row);
      return { ...note, isRead: Boolean(note.isRead) };
    }),
  });
}));

router.patch('/notifications/:id/read', requireAuth, asyncHandler(async (req, res) => {
  await pool.query(
    'UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?',
    [req.params.id, req.user.id],
  );
  res.json({ ok: true });
}));

router.post('/notifications/read-all', requireAuth, asyncHandler(async (req, res) => {
  await pool.query('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.user.id]);
  res.json({ ok: true });
}));

router.get('/karigar/me', requireAuth, asyncHandler(async (req, res) => {
  const user = await getUserById(req.user.id);
  if (!user || user.role !== 'karigar') return bad(res, 'Technician profile not found.', 404);
  res.json(user);
}));

router.patch('/karigar/me', requireAuth, asyncHandler(async (req, res) => {
  const user = await getUserById(req.user.id);
  if (!user || user.role !== 'karigar' || !user.profile) return bad(res, 'Technician profile not found.', 404);

  const city = String(req.body.city ?? user.profile.city).trim();
  const area = String(req.body.area ?? user.profile.area).trim();
  const address = String(req.body.address ?? user.profile.address).trim();
  const bio = String(req.body.bio ?? user.profile.bio ?? '').trim();
  const experienceYears = Number(req.body.experienceYears ?? user.profile.experienceYears);
  const serviceRadiusKm = Number(req.body.serviceRadiusKm ?? user.profile.serviceRadiusKm);
  const isAvailable = req.body.isAvailable == null ? user.profile.isAvailable : Boolean(req.body.isAvailable);
  const latitude = req.body.latitude === '' || req.body.latitude == null ? user.profile.latitude : Number(req.body.latitude);
  const longitude = req.body.longitude === '' || req.body.longitude == null ? user.profile.longitude : Number(req.body.longitude);

  if (!city || !area || !address) return bad(res, 'City, area, and address are required.');

  await pool.query(
    `UPDATE karigar_profiles
     SET city = ?, area = ?, address = ?, bio = ?, experience_years = ?, service_radius_km = ?,
         is_available = ?, latitude = ?, longitude = ?
     WHERE user_id = ?`,
    [
      city,
      area,
      address,
      bio || null,
      Math.min(Math.max(experienceYears, 0), 60),
      Math.min(Math.max(serviceRadiusKm, 1), 50),
      isAvailable ? 1 : 0,
      Number.isFinite(latitude) ? latitude : null,
      Number.isFinite(longitude) ? longitude : null,
      req.user.id,
    ],
  );

  res.json(await getUserById(req.user.id));
}));

export default router;
