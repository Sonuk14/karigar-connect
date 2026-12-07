export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

export function bad(res, error, status = 400) {
  return res.status(status).json({ error });
}

export function camel(row) {
  if (!row || typeof row !== 'object') return row;
  const out = {};
  for (const [key, value] of Object.entries(row)) {
    out[key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase())] = value;
  }
  return out;
}

export const bookingSelect = `
  SELECT
    b.*,
    c.name AS category_name,
    c.slug AS category_slug,
    cu.name AS customer_name,
    cu.phone AS customer_phone,
    ku.name AS karigar_name,
    ku.phone AS karigar_phone,
    rk.name AS requested_karigar_name,
    rv.rating AS review_rating,
    rv.comment AS review_comment
  FROM bookings b
  JOIN categories c ON c.id = b.category_id
  JOIN users cu ON cu.id = b.customer_id
  LEFT JOIN users ku ON ku.id = b.karigar_id
  LEFT JOIN users rk ON rk.id = b.requested_karigar_id
  LEFT JOIN reviews rv ON rv.booking_id = b.id
`;

export function mapBooking(row) {
  if (!row) return null;
  const booking = camel(row);
  return {
    ...booking,
    latitude: booking.latitude == null ? null : Number(booking.latitude),
    longitude: booking.longitude == null ? null : Number(booking.longitude),
    visitFee: Number(booking.visitFee),
    reviewRating: booking.reviewRating == null ? null : Number(booking.reviewRating),
  };
}

export function redactJob(booking, viewer) {
  if (!booking || !viewer || viewer.role !== 'karigar') return booking;
  if (booking.karigarId === viewer.id) return booking;
  if (booking.status !== 'pending') return booking;
  return {
    ...booking,
    address: null,
    landmark: null,
    latitude: null,
    longitude: null,
    customerPhone: null,
  };
}
