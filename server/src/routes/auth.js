import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pool } from '../db.js';
import { requireAuth } from '../middleware.js';
import { getUserById, signUser } from '../users.js';
import { asyncHandler, bad } from '../util.js';

const router = Router();

function cleanEmail(email) {
  return String(email || '').trim().toLowerCase();
}

router.post('/register', asyncHandler(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = cleanEmail(req.body.email);
  const phone = String(req.body.phone || '').trim();
  const password = String(req.body.password || '');
  const role = req.body.role;
  const categoryId = Number(req.body.categoryId || 0);
  const city = String(req.body.city || '').trim();
  const area = String(req.body.area || '').trim();
  const address = String(req.body.address || '').trim();
  const experienceYears = Number(req.body.experienceYears || 1);

  if (name.length < 2) return bad(res, 'Naam kam se kam 2 akshar ka hona chahiye');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad(res, 'Sahi email dalen');
  if (!/^[6-9]\d{9}$/.test(phone)) return bad(res, '10 digit mobile number dalen');
  if (password.length < 6) return bad(res, 'Password kam se kam 6 akshar ka hona chahiye');
  if (!['customer', 'karigar'].includes(role)) return bad(res, 'Role customer ya karigar honi chahiye');

  if (role === 'karigar') {
    if (!categoryId || !city || !area || !address) {
      return bad(res, 'Karigar ke liye category, city, area aur address zaroori hai');
    }
    const [categories] = await pool.query('SELECT id FROM categories WHERE id = ?', [categoryId]);
    if (!categories.length) return bad(res, 'Category nahi mili');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.query(
      'INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)',
      [name, email, phone, passwordHash, role],
    );
    if (role === 'karigar') {
      await connection.query(
        `INSERT INTO karigar_profiles
          (user_id, category_id, city, area, address, experience_years, is_available, is_verified)
         VALUES (?, ?, ?, ?, ?, ?, 1, 0)`,
        [result.insertId, categoryId, city, area, address, Math.min(Math.max(experienceYears, 0), 60)],
      );
    }
    await connection.commit();
    const user = await getUserById(result.insertId);
    return res.status(201).json({ token: signUser(user), user });
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') return bad(res, 'Email ya phone pehle se registered hai', 409);
    throw error;
  } finally {
    connection.release();
  }
}));

router.post('/login', asyncHandler(async (req, res) => {
  const email = cleanEmail(req.body.email);
  const password = String(req.body.password || '');
  const [rows] = await pool.query('SELECT id, password_hash FROM users WHERE email = ?', [email]);
  if (!rows[0]) return bad(res, 'Email ya password galat hai', 401);
  const matches = await bcrypt.compare(password, rows[0].password_hash);
  if (!matches) return bad(res, 'Email ya password galat hai', 401);
  const user = await getUserById(rows[0].id);
  return res.json({ token: signUser(user), user });
}));

router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const user = await getUserById(req.user.id);
  if (!user) return bad(res, 'Account nahi mila', 404);
  return res.json(user);
}));

export default router;
