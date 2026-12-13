import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, CITIES, paymentLabel, rupee, STATUS_LABEL, when } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Alert, CategoryIcon, Field, Loading, Timeline, useCity, useRefreshEvent } from '../ui.jsx';

export function CategoryPage() {
  const { slug } = useParams();
  const { user } = useAuth();
  const [city, setCity] = useCity();
  const [area, setArea] = useState('');
  const [category, setCategory] = useState(null);
  const [people, setPeople] = useState([]);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    const query = new URLSearchParams({ category: slug, city });
    if (area.trim()) query.set('area', area.trim());
    api(`/api/karigars?${query}`)
      .then((data) => setPeople(data.karigars))
      .catch((err) => setError(err.message));
  }, [slug, city, area]);

  useEffect(() => {
    api('/api/categories')
      .then((data) => setCategory(data.categories.find((item) => item.slug === slug) || null))
      .catch((err) => setError(err.message));
  }, [slug]);

  useEffect(() => { load(); }, [load]);

  function bookPath(karigarId) {
    const query = new URLSearchParams({ category: slug });
    if (karigarId) query.set('karigar', String(karigarId));
    const path = `/book?${query}`;
    if (!user) return `/login?next=${encodeURIComponent(path)}`;
    return path;
  }

  return (
    <section className="page">
      <div className="section-head">
        <div>
          <p className="eyebrow">{city}</p>
          <h1>{category?.name || 'Technician'}</h1>
          <p className="muted">{category?.description}</p>
        </div>
        {user?.role === 'customer' || !user ? (
          <Link className="btn primary" to={bookPath()}>Send a request to all technicians in this city</Link>
        ) : (
          <p className="notice">Bookings must be made from a customer account.</p>
        )}
      </div>
      <div className="filters">
        <Field label="City">
          <input list="cities" value={city} onChange={(event) => setCity(event.target.value)} />
          <datalist id="cities">{CITIES.map((name) => <option key={name} value={name} />)}</datalist>
        </Field>
        <Field label="Area (optional)">
          <input value={area} placeholder="Dwarka" onChange={(event) => setArea(event.target.value)} />
        </Field>
      </div>
      <Alert>{error}</Alert>
      {people.length === 0 && <p className="muted">No verified technician found in this city. Try another city, such as Delhi.</p>}
      <div className="people">
        {people.map((person) => (
          <article className="person" key={person.id}>
            <div className={`avatar tint-${category?.icon || 'spark'}`}>
              <CategoryIcon name={category?.icon || 'spark'} />
            </div>
            <div>
              <h2>{person.name}</h2>
              <p>{person.area}, {person.city} · {person.experienceYears} years of experience</p>
              <p className="muted">{person.bio}</p>
              <p><strong>{Number(person.ratingAvg).toFixed(1)} ★</strong> · {person.jobsCompleted} jobs · {person.isAvailable ? 'Available' : 'Busy'}</p>
            </div>
            <div className="person-side">
              <strong>{rupee(person.visitFee)}</strong>
              <span>visit fee</span>
              {(user?.role === 'customer' || !user) && (
                <Link className="btn dark" to={bookPath(person.id)}>Book this technician</Link>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function Book() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [city, setCity] = useCity();
  const [categories, setCategories] = useState([]);
  const [karigar, setKarigar] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    categoryId: '',
    area: '',
    address: '',
    landmark: '',
    description: '',
    scheduledAt: '',
    paymentMethod: 'online',
    latitude: '',
    longitude: '',
  });

  useEffect(() => {
    api('/api/categories').then((data) => {
      setCategories(data.categories);
      const match = data.categories.find((item) => item.slug === params.get('category'));
      setForm((current) => ({ ...current, categoryId: match?.id || data.categories[0]?.id || '' }));
    }).catch((err) => setError(err.message));
  }, [params]);

  useEffect(() => {
    const id = params.get('karigar');
    if (!id) {
      setKarigar(null);
      return;
    }
    api(`/api/karigars/${id}`).then(setKarigar).catch((err) => setError(err.message));
  }, [params]);

  const selected = categories.find((item) => item.id === Number(form.categoryId));

  function locate() {
    if (!navigator.geolocation) {
      setError('Location services are not supported by this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => setForm((current) => ({
        ...current,
        latitude: position.coords.latitude.toFixed(6),
        longitude: position.coords.longitude.toFixed(6),
      })),
      () => setError('Could not get your location. You can enter your address manually.'),
    );
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          city,
          requestedKarigarId: karigar?.id || null,
        }),
      });
      if (data.paymentRequired) navigate(`/checkout/${data.booking.id}`);
      else navigate(`/bookings/${data.booking.id}?sent=${data.notifiedCount}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="page narrow">
      <h1>Book a service</h1>
      <p className="muted">
        {karigar
          ? `Your request will go directly to ${karigar.name} (${karigar.area}).`
          : 'We will notify technicians in your area, or all verified technicians in this category in your city if none match.'}
      </p>
      <form className="panel" onSubmit={submit}>
        <Alert>{error}</Alert>
        <div className="form-grid">
          <Field label="Category">
            <select value={form.categoryId} onChange={(event) => setForm({ ...form, categoryId: Number(event.target.value) })}>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </Field>
          <Field label="City">
            <input list="book-cities" value={city} onChange={(event) => setCity(event.target.value)} required />
            <datalist id="book-cities">{CITIES.map((name) => <option key={name} value={name} />)}</datalist>
          </Field>
          <Field label="Area">
            <input value={form.area} placeholder="Dwarka" onChange={(event) => setForm({ ...form, area: event.target.value })} required />
          </Field>
          <Field label="Preferred arrival time">
            <input type="datetime-local" value={form.scheduledAt} onChange={(event) => setForm({ ...form, scheduledAt: event.target.value })} required />
          </Field>
        </div>
        <Field label="Full address">
          <textarea value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} required />
        </Field>
        <Field label="Landmark (optional)">
          <input value={form.landmark} onChange={(event) => setForm({ ...form, landmark: event.target.value })} />
        </Field>
        <Field label="Describe the work needed">
          <textarea value={form.description} placeholder="The ceiling fan in the living room is not working" onChange={(event) => setForm({ ...form, description: event.target.value })} required />
        </Field>
        <div className="row-actions">
          <button className="btn ghost" type="button" onClick={locate}>Use my location</button>
          {form.latitude && <span className="muted">Location saved</span>}
        </div>
        <p className="eyebrow">Payment</p>
        <div className="pay-options">
          <button className={form.paymentMethod === 'online' ? 'pay-option on' : 'pay-option'} type="button" onClick={() => setForm({ ...form, paymentMethod: 'online' })}>
            <strong>Pay online now</strong>
            <span>Demo checkout. Technicians will be notified after payment.</span>
          </button>
          <button className={form.paymentMethod === 'cash' ? 'pay-option on' : 'pay-option'} type="button" onClick={() => setForm({ ...form, paymentMethod: 'cash' })}>
            <strong>Cash on service</strong>
            <span>The technician will collect the visit fee after completing the work.</span>
          </button>
        </div>
        <div className="total">
          <span>Visit fee</span>
          <strong>{rupee(selected?.visitFee || 0)}</strong>
        </div>
        <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Sending request...' : 'Send request'}</button>
      </form>
    </section>
  );
}

export function Checkout() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [booking, setBooking] = useState(null);
  const [card, setCard] = useState({ number: '', expiry: '', cvv: '', name: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api(`/api/bookings/${id}`).then((data) => setBooking(data.booking)).catch((err) => setError(err.message));
  }, [id]);

  async function pay(event) {
    event.preventDefault();
    const digits = card.number.replace(/\s/g, '');
    if (!/^\d{16}$/.test(digits) || !/^\d{2}\/\d{2}$/.test(card.expiry) || !/^\d{3}$/.test(card.cvv) || card.name.trim().length < 2) {
      setError('For the demo, enter a 16-digit card number, MM/YY expiry, and 3-digit CVV. These details are not saved on the server.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const data = await api('/api/payments/demo', {
        method: 'POST',
        body: JSON.stringify({ bookingId: Number(id) }),
      });
      navigate(`/bookings/${id}?sent=${data.notifiedCount || 0}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!booking && !error) return <Loading />;

  return (
    <section className="page narrow">
      <h1>Online payment</h1>
      <p className="notice">This is a demo checkout. No real payment is made, and your card number is not sent to the server.</p>
      {booking && (
        <form className="panel" onSubmit={pay}>
          <Alert>{error}</Alert>
          <p>{booking.categoryName} · {booking.area}, {booking.city}</p>
          <div className="total"><span>Visit fee</span><strong>{rupee(booking.visitFee)}</strong></div>
          <Field label="Name on card"><input value={card.name} onChange={(event) => setCard({ ...card, name: event.target.value })} /></Field>
          <Field label="Card number"><input inputMode="numeric" placeholder="4242 4242 4242 4242" value={card.number} onChange={(event) => setCard({ ...card, number: event.target.value })} /></Field>
          <div className="form-grid">
            <Field label="Expiry"><input placeholder="12/28" value={card.expiry} onChange={(event) => setCard({ ...card, expiry: event.target.value })} /></Field>
            <Field label="CVV"><input inputMode="numeric" placeholder="123" value={card.cvv} onChange={(event) => setCard({ ...card, cvv: event.target.value })} /></Field>
          </div>
          <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Processing payment...' : `Pay ${rupee(booking.visitFee)}`}</button>
        </form>
      )}
      {error && !booking && <Alert>{error}</Alert>}
    </section>
  );
}

export function MyBookings() {
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    api('/api/bookings').then((data) => setBookings(data.bookings)).catch((err) => setError(err.message));
  }, []);
  useEffect(() => { load(); }, [load]);
  useRefreshEvent('kc-booking-updated', load);

  return (
    <section className="page">
      <h1>My bookings</h1>
      <Alert>{error}</Alert>
      {bookings.length === 0 && <p className="muted">You have no bookings yet.</p>}
      <div className="stack">
        {bookings.map((booking) => (
          <Link className="job" key={booking.id} to={`/bookings/${booking.id}`}>
            <div>
              <h2>{booking.categoryName}</h2>
              <p>{booking.area}, {booking.city} · {when(booking.scheduledAt)}</p>
            </div>
            <div>
              <span className={`pill ${booking.status}`}>{STATUS_LABEL[booking.status]}</span>
              <p>{paymentLabel(booking)}</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function BookingDetail() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { user } = useAuth();
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api(`/api/bookings/${id}`).then((data) => setBooking(data.booking)).catch((err) => setError(err.message));
  }, [id]);

  useEffect(() => { load(); }, [load]);
  useRefreshEvent('kc-booking-updated', load);
  useEffect(() => {
    const sent = params.get('sent');
    if (sent != null) setInfo(`Notifications sent to ${sent} technicians.`);
  }, [params]);

  async function run(path, options) {
    setBusy(true);
    setError('');
    try {
      const data = await api(path, options);
      setBooking(data.booking);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!booking && !error) return <Loading />;
  if (!booking) return <section className="page"><Alert>{error}</Alert></section>;

  const mapQuery = booking.latitude != null
    ? `${booking.latitude},${booking.longitude}`
    : booking.address
      ? encodeURIComponent(`${booking.address}, ${booking.area}, ${booking.city}`)
      : '';

  return (
    <section className="page detail">
      <div>
        <p className="eyebrow">Booking #{booking.id}</p>
        <h1>{booking.categoryName}</h1>
        <Timeline status={booking.status} />
        <Alert>{error}</Alert>
        {info && <p className="notice">{info}</p>}
        <div className="panel">
          <p>{booking.description}</p>
          <p><strong>Scheduled for:</strong> {when(booking.scheduledAt)}</p>
          <p><strong>Area:</strong> {booking.area}, {booking.city}</p>
          {booking.address && <p><strong>Address:</strong> {booking.address}{booking.landmark ? `, ${booking.landmark}` : ''}</p>}
          {mapQuery && <p><a href={`https://www.google.com/maps/search/?api=1&query=${mapQuery}`} target="_blank" rel="noreferrer">Open in Maps</a></p>}
          <p><strong>Payment:</strong> {paymentLabel(booking)} · {rupee(booking.visitFee)}</p>
          {booking.karigarName && <p><strong>Technician:</strong> {booking.karigarName}{booking.karigarPhone ? ` · ${booking.karigarPhone}` : ''}</p>}
          {booking.customerName && user?.role !== 'customer' && (
            <p><strong>Customer:</strong> {booking.customerName}{booking.customerPhone ? ` · ${booking.customerPhone}` : ''}</p>
          )}
          {!booking.address && user?.role === 'karigar' && <p className="muted">The full address will be shown after you accept the request.</p>}
        </div>
      </div>
      <aside className="panel">
        <h2>Agla step</h2>
        {user?.role === 'customer' && booking.paymentMethod === 'online' && booking.paymentStatus === 'unpaid' && booking.status === 'pending' && (
          <Link className="btn primary" to={`/checkout/${booking.id}`}>Pay online</Link>
        )}
        {user?.role === 'customer' && ['pending', 'accepted'].includes(booking.status) && (
          <button className="btn ghost" type="button" disabled={busy} onClick={() => run(`/api/bookings/${booking.id}/cancel`, { method: 'POST' })}>Cancel</button>
        )}
        {user?.role === 'karigar' && booking.status === 'pending' && (
          <button className="btn primary" type="button" disabled={busy} onClick={() => run(`/api/bookings/${booking.id}/accept`, { method: 'POST' })}>Accept request</button>
        )}
        {user?.role === 'karigar' && booking.status === 'accepted' && (
          <button className="btn primary" type="button" disabled={busy} onClick={() => run(`/api/bookings/${booking.id}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'on_the_way' }) })}>On my way</button>
        )}
        {user?.role === 'karigar' && booking.status === 'on_the_way' && (
          <button className="btn primary" type="button" disabled={busy} onClick={() => run(`/api/bookings/${booking.id}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'in_progress' }) })}>Start work</button>
        )}
        {user?.role === 'karigar' && booking.status === 'in_progress' && (
          <button className="btn primary" type="button" disabled={busy} onClick={() => run(`/api/bookings/${booking.id}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'completed' }) })}>Complete</button>
        )}
        {user?.role === 'karigar' && booking.status === 'completed' && booking.paymentMethod === 'cash' && booking.paymentStatus !== 'paid' && (
          <button className="btn good" type="button" disabled={busy} onClick={() => run(`/api/bookings/${booking.id}/collect-cash`, { method: 'POST' })}>Mark cash as collected</button>
        )}
        {user?.role === 'customer' && booking.status === 'completed' && !booking.reviewRating && (
          <form onSubmit={(event) => { event.preventDefault(); run(`/api/bookings/${booking.id}/review`, { method: 'POST', body: JSON.stringify({ rating, comment }) }); }}>
            <Field label="Rating">
              <select value={rating} onChange={(event) => setRating(Number(event.target.value))}>
                {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} star</option>)}
              </select>
            </Field>
            <Field label="Comment">
              <textarea value={comment} onChange={(event) => setComment(event.target.value)} />
            </Field>
            <button className="btn dark" type="submit" disabled={busy}>Submit review</button>
          </form>
        )}
        {booking.reviewRating && <p>{booking.reviewRating} ★ {booking.reviewComment}</p>}
      </aside>
    </section>
  );
}
