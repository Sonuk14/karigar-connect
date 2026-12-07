import jwt from 'jsonwebtoken';
import { pool } from './db.js';
import { camel } from './util.js';

function mapProfile(row) {
  const profile = camel(row);
  return {
    categoryId: profile.categoryId,
    categoryName: profile.categoryName,
    categorySlug: profile.categorySlug,
    city: profile.city,
    area: profile.area,
    address: profile.address,
    latitude: profile.latitude == null ? null : Number(profile.latitude),
    longitude: profile.longitude == null ? null : Number(profile.longitude),
    serviceRadiusKm: profile.serviceRadiusKm,
    experienceYears: profile.experienceYears,
    bio: profile.bio,
    isAvailable: Boolean(profile.isAvailable),
    isVerified: Boolean(profile.isVerified),
    ratingAvg: Number(profile.ratingAvg),
    jobsCompleted: profile.jobsCompleted,
  };
}

export async function getUserById(id) {
  const [users] = await pool.query(
    'SELECT id, name, email, phone, role, created_at FROM users WHERE id = ?',
    [id],
  );
  if (!users[0]) return null;

  const user = {
    id: users[0].id,
    name: users[0].name,
    email: users[0].email,
    phone: users[0].phone,
    role: users[0].role,
    createdAt: users[0].created_at,
    profile: null,
  };

  if (user.role !== 'karigar') return user;

  const [profiles] = await pool.query(
    `SELECT kp.*, c.name AS category_name, c.slug AS category_slug
     FROM karigar_profiles kp
     JOIN categories c ON c.id = kp.category_id
     WHERE kp.user_id = ?`,
    [id],
  );
  if (profiles[0]) user.profile = mapProfile(profiles[0]);
  return user;
}

export function signUser(user) {
  return jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
}
