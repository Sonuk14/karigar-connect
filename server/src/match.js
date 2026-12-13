import { pool } from './db.js';

export function areasOverlap(left, right) {
  const a = String(left || '').trim().toLowerCase();
  const b = String(right || '').trim().toLowerCase();
  if (!a || !b) return false;
  return a.includes(b) || b.includes(a);
}

export async function listCityPeers(categoryId, city) {
  const [rows] = await pool.query(
    `SELECT u.id, kp.area
     FROM karigar_profiles kp
     JOIN users u ON u.id = kp.user_id
     WHERE kp.category_id = ?
       AND kp.is_verified = 1
       AND kp.is_available = 1
       AND LOWER(TRIM(kp.city)) = LOWER(TRIM(?))`,
    [categoryId, city],
  );
  return rows.map((row) => ({ id: row.id, area: row.area }));
}

// Area matches take priority when at least one technician serves that locality.
// Otherwise, any verified technician in the city can accept the job.
export function visibleToKarigar(peers, karigarId, booking) {
  const requestedId = Number(booking.requestedKarigarId || 0);
  if (requestedId && requestedId !== Number(karigarId)) return false;
  if (requestedId && requestedId === Number(karigarId)) return true;
  const hits = peers.filter((peer) => areasOverlap(peer.area, booking.area));
  if (!hits.length) return true;
  return hits.some((peer) => peer.id === Number(karigarId));
}

export async function findMatchingKarigars(booking) {
  const peers = await listCityPeers(booking.categoryId, booking.city);
  return peers.filter((peer) => visibleToKarigar(peers, peer.id, booking));
}
