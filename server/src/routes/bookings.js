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
      title: 'Nayi service request',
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
    return bad(res, 'Category, city, area aur pura address zaroori hai');
  }
  if (description.length < 10) return bad(res, 'Kaam kam se kam 10 akshar mein likhein');
  if (!['online', 'cash'].includes(paymentMethod)) return bad(res, 'Payment online ya cash honi chahiye');
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(scheduledAt)) return bad(res, 'Sahi date aur time chunein');
  if (new Date(scheduledAt.replace(' ', 'T')).getTime() < Date.now() - 60_000) {
    return bad(res, 'Time future mein honi chahiye');
  }

  const [categories] = await pool.query('SELECT id, name, visit_fee FROM categories WHERE id = ?', [categoryId]);
  if (!categories[0]) return bad(res, 'Category nahi mili');

  const draft = { categoryId, city, area, requestedKarigarId };
  const matches = await findMatchingKarigars(draft);
  if (!matches.length) {
    return bad(res, 'Is area mein is category ka verified karigar available nahi mila. City ya area badal kar dekhein.');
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
  if (!booking) return bad(res, 'Booking nahi mili', 404);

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

  if (booking.status === 'cancelled') return bad(res, 'Customer ne request cancel kar di', 410);
  if (booking.karigarId) return bad(res, 'Yeh request kisi aur karigar ne le li hai', 409);
  return bad(res, 'Yeh booking aap nahi dekh sakte', 403);
}));

router.post('/bookings/:id/accept', requireAuth, requireRole('karigar'), asyncHandler(async (req, res) => {
  const booking = await loadBooking(req.params.id);
  if (!booking) return bad(res, 'Booking nahi mili', 404);
  if (booking.status !== 'pending' || booking.karigarId) return bad(res, 'Yeh request pehle hi le li gayi hai', 409);
  if (booking.paymentMethod === 'online' && booking.paymentStatus !== 'paid') {
    return bad(res, 'Customer ka online payment abhi pending hai');
  }

  const user = await getUserById(req.user.id);
  const profile = user?.profile;
  if (!profile?.isVerified) return bad(res, 'Admin verification ke baad aap kaam le sakte hain', 403);
  if (!profile.isAvailable) return bad(res, 'Aap abhi available nahi hain', 403);
  if (profile.categoryId !== booking.categoryId) return bad(res, 'Yeh aapki category nahi hai', 403);
  if (profile.city.trim().toLowerCase() !== booking.city.trim().toLowerCase()) {
    return bad(res, 'Yeh aapke city ki request nahi hai', 403);
  }

  const peers = await listCityPeers(profile.categoryId, profile.city);
  if (!peers.some((peer) => peer.id === req.user.id) || !visibleToKarigar(peers, req.user.id, booking)) {
    return bad(res, 'Yeh request aapke area ke liye nahi hai', 403);
  }

  const [updated] = await pool.query(
    `UPDATE bookings SET karigar_id = ?, status = 'accepted'
     WHERE id = ? AND status = 'pending' AND karigar_id IS NULL`,
    [req.user.id, booking.id],
  );
  if (!updated.affectedRows) return bad(res, 'Yeh request pehle hi le li gayi hai', 409);

  const next = await loadBooking(booking.id);
  await notifyUser(next.customerId, {
    bookingId: next.id,
    title: 'Karigar ne accept kar liya',
    body: `${user.name} aapke address par aayenge.`,
  });
  emitBookingUpdated(next);
  res.json({ booking: next });
}));

router.patch('/bookings/:id/status', requireAuth, requireRole('karigar'), asyncHandler(async (req, res) => {
  const booking = await loadBooking(req.params.id);
  if (!booking) return bad(res, 'Booking nahi mili', 404);
  if (booking.karigarId !== req.user.id) return bad(res, 'Yeh aapka kaam nahi hai', 403);

  const allowed = { accepted: 'on_the_way', on_the_way: 'in_progress', in_progress: 'completed' };
  if (allowed[booking.status] !== req.body.status) return bad(res, 'Yeh status ab set nahi ho sakta');

  await pool.query('UPDATE bookings SET status = ? WHERE id = ?', [req.body.status, booking.id]);
  if (req.body.status === 'completed') {
    await pool.query('UPDATE karigar_profiles SET jobs_completed = jobs_completed + 1 WHERE user_id = ?', [req.user.id]);
  }

  const user = await getUserById(req.user.id);
  const copy = {
    on_the_way: ['Karigar nikal gaye', `${user.name} aapke location ki taraf aa rahe hain.`],
    in_progress: ['Kaam shuru', `${user.name} ne kaam shuru kar diya hai.`],
    completed: ['Kaam complete', `${user.name} ne service complete mark ki hai.`],
  };
  const [title, body] = copy[req.body.status];
  await notifyUser(booking.customerId, { bookingId: booking.id, title, body });
  const next = await loadBooking(booking.id);
  emitBookingUpdated(next);
  res.json({ booking: next });
}));

router.post('/bookings/:id/cancel', requireAuth, requireRole('customer'), asyncHandler(async (req, res) => {
  const booking = await loadBooking(req.params.id);
  if (!booking) return bad(res, 'Booking nahi mili', 404);
  if (booking.customerId !== req.user.id) return bad(res, 'Yeh aapki booking nahi hai', 403);
  if (!['pending', 'accepted'].includes(booking.status)) return bad(res, 'Ab yeh booking cancel nahi ho sakti');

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
      title: 'Request cancel ho gayi',
      body: 'Customer ne yeh service request cancel kar di.',
    });
  }
  const next = await loadBooking(booking.id);
  emitBookingUpdated(next);
  res.json({ booking: next });
}));

router.post('/bookings/:id/collect-cash', requireAuth, requireRole('karigar'), asyncHandler(async (req, res) => {
  const booking = await loadBooking(req.params.id);
  if (!booking) return bad(res, 'Booking nahi mili', 404);
  if (booking.karigarId !== req.user.id) return bad(res, 'Yeh aapka kaam nahi hai', 403);
  if (booking.paymentMethod !== 'cash') return bad(res, 'Yeh online payment booking hai');
  if (booking.status !== 'completed') return bad(res, 'Pehle kaam complete mark karein');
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
    title: 'Cash collect ho gaya',
    body: `₹${booking.visitFee} cash payment mark ho gayi hai.`,
  });
  const next = await loadBooking(booking.id);
  emitBookingUpdated(next);
  res.json({ booking: next });
}));

router.post('/bookings/:id/review', requireAuth, requireRole('customer'), asyncHandler(async (req, res) => {
  const booking = await loadBooking(req.params.id);
  if (!booking) return bad(res, 'Booking nahi mili', 404);
  if (booking.customerId !== req.user.id) return bad(res, 'Yeh aapki booking nahi hai', 403);
  if (booking.status !== 'completed' || !booking.karigarId) return bad(res, 'Review complete kaam par diya ja sakta hai');
  const rating = Number(req.body.rating);
  const comment = String(req.body.comment || '').trim();
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return bad(res, 'Rating 1 se 5 ke beech honi chahiye');

  try {
    await pool.query(
      `INSERT INTO reviews (booking_id, customer_id, karigar_id, rating, comment) VALUES (?, ?, ?, ?, ?)`,
      [booking.id, req.user.id, booking.karigarId, rating, comment || null],
    );
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return bad(res, 'Review pehle se diya ja chuka hai', 409);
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
  if (!booking) return bad(res, 'Booking nahi mili', 404);
  if (booking.customerId !== req.user.id) return bad(res, 'Yeh aapki booking nahi hai', 403);
  if (booking.paymentMethod !== 'online') return bad(res, 'Yeh cash booking hai');
  if (booking.paymentStatus === 'paid') {
    return res.json({ booking, notifiedCount: 0, alreadyPaid: true });
  }
  if (booking.status === 'cancelled') return bad(res, 'Cancel booking par payment nahi ho sakta');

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
      return bad(res, 'Payment complete nahi ho sakta', 409);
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
