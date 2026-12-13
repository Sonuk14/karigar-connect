import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth, requireRole } from '../middleware.js';
import { getUserById } from '../users.js';
import { findMatchingKarigars, listCityPeers, visibleToKarigar } from '../match.js';
import { emitBookingUpdated, notifyUser } from '../notify.js';
import { asyncHandler, bad, bookingSelect, mapBooking, redactJob } from '../util.js';

const router = Router();

async function loadBooking(id) {
  const [rows] = await pool.query(`${bookingSelect} WHERE b.id = ?`, [id]);
  return mapBooking(rows[0]);
}

async function notifyMatches(booking) {
  const matches = await findMatchingKarigars(booking);
  const who = booking.requestedKarigarName
    ? booking.requestedKarigarName
    : `${booking.area}, ${booking.city}`;
  for (const person of matches) {
    await notifyUser(person.id, {
      bookingId: booking.id,
      title: 'New service request',
      body: `${booking.categoryName} · ${who}. Visit fee ₹${booking.visitFee}.`,
    });
  }
  emitBookingUpdated(booking);
  return matches.length;
}

router.post('/bookings', requireAuth, requireRole('customer'), asyncHandler(async (req, res) => {
  const categoryId = Number(req.body.categoryId || 0);
  const requestedKarigarId = req.body.requestedKarigarId ? Number(req.body.requestedKarigarId) : null;
  const city = String(req.body.city || '').trim();
  const area = String(req.body.area || '').trim();
  const address = String(req.body.address || '').trim();
  const landmark = String(req.body.landmark || '').trim();
  const description = String(req.body.description || '').trim();
  const paymentMethod = req.body.paymentMethod;
  const latitude = req.body.latitude === '' || req.body.latitude == null ? null : Number(req.body.latitude);
  const longitude = req.body.longitude === '' || req.body.longitude == null ? null : Number(req.body.longitude);
  let scheduledAt = String(req.body.scheduledAt || '').trim().replace('T', ' ');
  if (scheduledAt.length === 16) scheduledAt = `${scheduledAt}:00`;

  if (!categoryId || !city || !area || address.length < 5) {
    return bad(res, 'Category, city, area, and a complete address are required.');
  }
  if (description.length < 10) return bad(res, 'The description must be at least 10 characters long.');
  if (!['online', 'cash'].includes(paymentMethod)) return bad(res, 'Payment method must be online or cash.');
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(scheduledAt)) return bad(res, 'Please select a valid date and time.');
  if (new Date(scheduledAt.replace(' ', 'T')).getTime() < Date.now() - 60_000) {
    return bad(res, 'The scheduled time must be in the future.');
  }

  const [categories] = await pool.query('SELECT id, name, visit_fee FROM categories WHERE id = ?', [categoryId]);
  if (!categories[0]) return bad(res, 'Category not found.');

  const draft = { categoryId, city, area, requestedKarigarId };
  const matches = await findMatchingKarigars(draft);
  if (!matches.length) {
    return bad(res, 'No verified technician for this category is available in this area. Try another city or area.');
  }

  const paymentStatus = paymentMethod === 'cash' ? 'pay_on_service' : 'unpaid';
  const [result] = await pool.query(
    `INSERT INTO bookings (
      customer_id, category_id, requested_karigar_id, city, area, address, landmark,
      latitude, longitude, description, scheduled_at, visit_fee, payment_method, payment_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      req.user.id,
      categoryId,
      requestedKarigarId,
      city,
      area,
      address,
      landmark || null,
      Number.isFinite(latitude) ? latitude : null,
      Number.isFinite(longitude) ? longitude : null,
      description,
      scheduledAt,
      categories[0].visit_fee,
      paymentMethod,
      paymentStatus,
    ],
  );

  const booking = await loadBooking(result.insertId);
  if (paymentMethod === 'online') {
    return res.status(201).json({ booking, notifiedCount: 0, paymentRequired: true });
  }

  const notifiedCount = await notifyMatches(booking);
  return res.status(201).json({ booking, notifiedCount, paymentRequired: false });
}));

router.get('/bookings', requireAuth, asyncHandler(async (req, res) => {
  if (req.user.role === 'customer') {
    const [rows] = await pool.query(`${bookingSelect} WHERE b.customer_id = ? ORDER BY b.id DESC`, [req.user.id]);
    return res.json({ bookings: rows.map(mapBooking) });
  }

  if (req.user.role === 'admin') {
    const [rows] = await pool.query(`${bookingSelect} ORDER BY b.id DESC LIMIT 100`);
    return res.json({ bookings: rows.map(mapBooking) });
  }

  const user = await getUserById(req.user.id);
  const profile = user?.profile;
  if (!profile) return res.json({ bookings: [] });

  const [mineRows] = await pool.query(
    `${bookingSelect} WHERE b.karigar_id = ? ORDER BY b.id DESC`,
    [req.user.id],
  );
  if (!profile.isVerified || !profile.isAvailable) {
    return res.json({ bookings: mineRows.map(mapBooking), available: [] });
  }

  const [openRows] = await pool.query(
    `${bookingSelect}
     WHERE b.status = 'pending'
       AND b.karigar_id IS NULL
       AND b.category_id = ?
       AND LOWER(TRIM(b.city)) = LOWER(TRIM(?))
       AND (b.payment_method = 'cash' OR b.payment_status = 'paid')
     ORDER BY b.id DESC`,
    [profile.categoryId, profile.city],
  );

  const peers = await listCityPeers(profile.categoryId, profile.city);
  const open = openRows
    .map(mapBooking)
    .filter((booking) => visibleToKarigar(peers, req.user.id, booking))
    .map((booking) => redactJob(booking, req.user));

  res.json({
    bookings: mineRows.map(mapBooking),
    available: open,
  });
}));

router.get('/bookings/:id', requireAuth, asyncHandler(async (req, res) => {
  const booking = await loadBooking(req.params.id);
  if (!booking) return bad(res, 'Booking not found.', 404);

  if (req.user.role === 'admin' || booking.customerId === req.user.id || booking.karigarId === req.user.id) {
    return res.json({ booking });
  }

  if (req.user.role === 'karigar' && booking.status === 'pending') {
    const user = await getUserById(req.user.id);
    const profile = user?.profile;
    if (profile?.isVerified && profile.isAvailable && profile.categoryId === booking.categoryId && profile.city.trim().toLowerCase() === booking.city.trim().toLowerCase()) {
      const peers = await listCityPeers(profile.categoryId, profile.city);
      if (visibleToKarigar(peers, req.user.id, booking)) {
        return res.json({ booking: redactJob(booking, req.user) });
      }
    }
  }

  if (booking.status === 'cancelled') return bad(res, 'The customer cancelled this request.', 410);
  if (booking.karigarId) return bad(res, 'Another technician has already accepted this request.', 409);
  return bad(res, 'You cannot view this booking.', 403);
}));

router.post('/bookings/:id/accept', requireAuth, requireRole('karigar'), asyncHandler(async (req, res) => {
  const booking = await loadBooking(req.params.id);
  if (!booking) return bad(res, 'Booking not found.', 404);
  if (booking.status !== 'pending' || booking.karigarId) return bad(res, 'This request has already been accepted.', 409);
  if (booking.paymentMethod === 'online' && booking.paymentStatus !== 'paid') {
    return bad(res, "The customer's online payment is still pending.");
  }

  const user = await getUserById(req.user.id);
  const profile = user?.profile;
  if (!profile?.isVerified) return bad(res, 'You can accept jobs after an admin verifies your account.', 403);
  if (!profile.isAvailable) return bad(res, 'You are currently unavailable.', 403);
  if (profile.categoryId !== booking.categoryId) return bad(res, 'This request is not in your service category.', 403);
  if (profile.city.trim().toLowerCase() !== booking.city.trim().toLowerCase()) {
    return bad(res, 'This request is not in your city.', 403);
  }

  const peers = await listCityPeers(profile.categoryId, profile.city);
  if (!peers.some((peer) => peer.id === req.user.id) || !visibleToKarigar(peers, req.user.id, booking)) {
    return bad(res, 'This request is outside your service area.', 403);
  }

  const [updated] = await pool.query(
    `UPDATE bookings SET karigar_id = ?, status = 'accepted'
     WHERE id = ? AND status = 'pending' AND karigar_id IS NULL`,
    [req.user.id, booking.id],
  );
  if (!updated.affectedRows) return bad(res, 'This request has already been accepted.', 409);

  const next = await loadBooking(booking.id);
  await notifyUser(next.customerId, {
    bookingId: next.id,
    title: 'A technician accepted your request',
    body: `${user.name} will visit your address.`,
  });
  emitBookingUpdated(next);
  res.json({ booking: next });
}));

router.patch('/bookings/:id/status', requireAuth, requireRole('karigar'), asyncHandler(async (req, res) => {
  const booking = await loadBooking(req.params.id);
  if (!booking) return bad(res, 'Booking not found.', 404);
  if (booking.karigarId !== req.user.id) return bad(res, 'This booking is not assigned to you.', 403);

  const allowed = { accepted: 'on_the_way', on_the_way: 'in_progress', in_progress: 'completed' };
  if (allowed[booking.status] !== req.body.status) return bad(res, 'This status cannot be set now.');

  await pool.query('UPDATE bookings SET status = ? WHERE id = ?', [req.body.status, booking.id]);
  if (req.body.status === 'completed') {
    await pool.query('UPDATE karigar_profiles SET jobs_completed = jobs_completed + 1 WHERE user_id = ?', [req.user.id]);
  }

  const user = await getUserById(req.user.id);
  const copy = {
    on_the_way: ['Technician is on the way', `${user.name} is on the way to your location.`],
    in_progress: ['Work started', `${user.name} has started the job.`],
    completed: ['Work completed', `${user.name} marked the service as complete.`],
  };
  const [title, body] = copy[req.body.status];
  await notifyUser(booking.customerId, { bookingId: booking.id, title, body });
  const next = await loadBooking(booking.id);
  emitBookingUpdated(next);
  res.json({ booking: next });
}));

router.post('/bookings/:id/cancel', requireAuth, requireRole('customer'), asyncHandler(async (req, res) => {
  const booking = await loadBooking(req.params.id);
  if (!booking) return bad(res, 'Booking not found.', 404);
  if (booking.customerId !== req.user.id) return bad(res, 'This booking does not belong to you.', 403);
  if (!['pending', 'accepted'].includes(booking.status)) return bad(res, 'This booking can no longer be cancelled.');

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.query(`UPDATE bookings SET status = 'cancelled' WHERE id = ?`, [booking.id]);
    if (booking.paymentStatus === 'paid') {
      await connection.query(`UPDATE bookings SET payment_status = 'refunded' WHERE id = ?`, [booking.id]);
      await connection.query(
        `UPDATE payments SET status = 'refunded' WHERE booking_id = ? AND status = 'success'`,
        [booking.id],
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  const [noted] = await pool.query(
    'SELECT DISTINCT user_id FROM notifications WHERE booking_id = ? AND user_id <> ?',
    [booking.id, req.user.id],
  );
  for (const row of noted) {
    await notifyUser(row.user_id, {
      bookingId: booking.id,
      title: 'Request cancelled',
      body: 'The customer cancelled this service request.',
    });
  }
  const next = await loadBooking(booking.id);
  emitBookingUpdated(next);
  res.json({ booking: next });
}));

router.post('/bookings/:id/collect-cash', requireAuth, requireRole('karigar'), asyncHandler(async (req, res) => {
  const booking = await loadBooking(req.params.id);
  if (!booking) return bad(res, 'Booking not found.', 404);
  if (booking.karigarId !== req.user.id) return bad(res, 'This booking is not assigned to you.', 403);
  if (booking.paymentMethod !== 'cash') return bad(res, 'This booking uses online payment.');
  if (booking.status !== 'completed') return bad(res, 'Mark the job as complete first.');
  if (booking.paymentStatus === 'paid') return res.json({ booking });

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.query(`UPDATE bookings SET payment_status = 'paid' WHERE id = ?`, [booking.id]);
    await connection.query(
      `INSERT INTO payments (booking_id, amount, method, status, transaction_ref) VALUES (?, ?, 'cash', 'success', ?)`,
      [booking.id, booking.visitFee, `CASH-${booking.id}`],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  await notifyUser(booking.customerId, {
    bookingId: booking.id,
    title: 'Cash payment collected',
    body: `The cash payment of ₹${booking.visitFee} has been marked as collected.`,
  });
  const next = await loadBooking(booking.id);
  emitBookingUpdated(next);
  res.json({ booking: next });
}));

router.post('/bookings/:id/review', requireAuth, requireRole('customer'), asyncHandler(async (req, res) => {
  const booking = await loadBooking(req.params.id);
  if (!booking) return bad(res, 'Booking not found.', 404);
  if (booking.customerId !== req.user.id) return bad(res, 'This booking does not belong to you.', 403);
  if (booking.status !== 'completed' || !booking.karigarId) return bad(res, 'You can review a job only after it is complete.');
  const rating = Number(req.body.rating);
  const comment = String(req.body.comment || '').trim();
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return bad(res, 'Rating must be between 1 and 5.');

  try {
    await pool.query(
      `INSERT INTO reviews (booking_id, customer_id, karigar_id, rating, comment) VALUES (?, ?, ?, ?, ?)`,
      [booking.id, req.user.id, booking.karigarId, rating, comment || null],
    );
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return bad(res, 'A review has already been submitted.', 409);
    throw error;
  }

  await pool.query(
    `UPDATE karigar_profiles
     SET rating_avg = (SELECT ROUND(AVG(rating), 2) FROM reviews WHERE karigar_id = ?)
     WHERE user_id = ?`,
    [booking.karigarId, booking.karigarId],
  );
  res.json({ booking: await loadBooking(booking.id) });
}));

router.post('/payments/demo', requireAuth, requireRole('customer'), asyncHandler(async (req, res) => {
  const booking = await loadBooking(req.body.bookingId);
  if (!booking) return bad(res, 'Booking not found.', 404);
  if (booking.customerId !== req.user.id) return bad(res, 'This booking does not belong to you.', 403);
  if (booking.paymentMethod !== 'online') return bad(res, 'This is a cash booking.');
  if (booking.paymentStatus === 'paid') {
    return res.json({ booking, notifiedCount: 0, alreadyPaid: true });
  }
  if (booking.status === 'cancelled') return bad(res, 'Payment cannot be made for a cancelled booking.');

  const reference = `DEMO-${Date.now()}`;
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [updated] = await connection.query(
      `UPDATE bookings SET payment_status = 'paid'
       WHERE id = ? AND customer_id = ? AND payment_method = 'online' AND payment_status = 'unpaid'`,
      [booking.id, req.user.id],
    );
    if (!updated.affectedRows) {
      await connection.rollback();
      return bad(res, 'Payment could not be completed.', 409);
    }
    await connection.query(
      `INSERT INTO payments (booking_id, amount, method, status, transaction_ref) VALUES (?, ?, 'online', 'success', ?)`,
      [booking.id, booking.visitFee, reference],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  const paid = await loadBooking(booking.id);
  const notifiedCount = await notifyMatches(paid);
  res.json({ booking: paid, notifiedCount, transactionRef: reference });
}));

export default router;
