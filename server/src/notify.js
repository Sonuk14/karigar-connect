import { pool } from './db.js';

let io = null;

export function setIo(serverIo) {
  io = serverIo;
}

export async function notifyUser(userId, { bookingId = null, title, body }) {
  const [result] = await pool.query(
    'INSERT INTO notifications (user_id, booking_id, title, body) VALUES (?, ?, ?, ?)',
    [userId, bookingId, title, body],
  );
  const payload = {
    id: result.insertId,
    bookingId,
    title,
    body,
    isRead: false,
    createdAt: new Date().toISOString(),
  };
  io?.to(`user:${userId}`).emit('notification', payload);
  return payload;
}

export function emitJobsChanged(booking) {
  const categoryId = booking.categoryId ?? booking.category_id;
  const city = String(booking.city || '').trim().toLowerCase();
  io?.to(`jobs:${categoryId}:${city}`).emit('jobs_changed', { bookingId: booking.id });
}

export function emitBookingUpdated(booking) {
  const ids = [booking.customerId, booking.karigarId, booking.requestedKarigarId].filter(Boolean);
  for (const id of ids) {
    io?.to(`user:${id}`).emit('booking_updated', { bookingId: booking.id });
  }
  emitJobsChanged(booking);
}
