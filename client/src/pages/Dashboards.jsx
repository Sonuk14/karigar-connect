import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, CITIES, paymentLabel, rupee, STATUS_LABEL, when } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Alert, Field, Loading, useRefreshEvent } from '../ui.jsx';

export function KarigarDashboard() {
  const { user, refresh } = useAuth();
  const [mine, setMine] = useState([]);
  const [available, setAvailable] = useState([]);
  const [error, setError] = useState('');
  const [profile, setProfile] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api('/api/bookings')
      .then((data) => {
        setMine(data.bookings || []);
        setAvailable(data.available || []);
      })
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (user?.profile) setProfile(user.profile); }, [user]);
  useRefreshEvent('kc-jobs-changed', load);
  useRefreshEvent('kc-booking-updated', load);

  async function toggle() {
    const next = await api('/api/karigar/me', {
      method: 'PATCH',
      body: JSON.stringify({ isAvailable: !profile.isAvailable }),
    });
    await refresh();
    setProfile(next.profile);
    load();
  }

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const next = await api('/api/karigar/me', { method: 'PATCH', body: JSON.stringify(profile) });
      await refresh();
      setProfile(next.profile);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function accept(id) {
    setError('');
    try {
      await api(`/api/bookings/${id}/accept`, { method: 'POST' });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  if (!profile) return <Loading />;

  return (
    <section className="page">
      <div className="section-head">
        <div>
          <p className="eyebrow">{profile.categoryName} · {profile.area}, {profile.city}</p>
          <h1>{user.name}</h1>
          <p>{profile.isVerified ? 'Verified' : 'Verification pending'} · {Number(profile.ratingAvg).toFixed(1)} ★ · {profile.jobsCompleted} jobs</p>
        </div>
        <button className={profile.isAvailable ? 'btn good' : 'btn ghost'} type="button" onClick={toggle}>
          {profile.isAvailable ? 'Available' : 'Unavailable'}
        </button>
      </div>
      {!profile.isVerified && <p className="notice">New requests will appear after an admin verifies your account. Demo: admin@karigar.test</p>}
      <Alert>{error}</Alert>
      <div className="split">
        <div>
          <h2>New requests</h2>
          {available.length === 0 && <p className="muted">No new requests yet.</p>}
          <div className="stack">
            {available.map((job) => (
              <article className="job" key={job.id}>
                <div>
                  <h3>{job.categoryName} · {job.area}</h3>
                  <p>{job.description}</p>
                  <p className="muted">{when(job.scheduledAt)} · {paymentLabel(job)} · {rupee(job.visitFee)}</p>
                </div>
                <div className="row-actions">
                  <button className="btn primary" type="button" onClick={() => accept(job.id)}>Accept</button>
                  <Link to={`/bookings/${job.id}`}>Detail</Link>
                </div>
              </article>
            ))}
          </div>
          <h2>My jobs</h2>
          {mine.length === 0 && <p className="muted">You have no assigned jobs yet.</p>}
          <div className="stack">
            {mine.map((job) => (
              <Link className="job" key={job.id} to={`/bookings/${job.id}`}>
                <div>
                  <h3>{job.area}, {job.city}</h3>
                  <p>{when(job.scheduledAt)}</p>
                </div>
                <span className={`pill ${job.status}`}>{STATUS_LABEL[job.status]}</span>
              </Link>
            ))}
          </div>
        </div>
        <form className="panel" onSubmit={save}>
          <h2>Profile</h2>
          <Field label="City">
            <input list="k-cities" value={profile.city} onChange={(event) => setProfile({ ...profile, city: event.target.value })} />
            <datalist id="k-cities">{CITIES.map((name) => <option key={name} value={name} />)}</datalist>
          </Field>
          <Field label="Area"><input value={profile.area} onChange={(event) => setProfile({ ...profile, area: event.target.value })} /></Field>
          <Field label="Address"><textarea value={profile.address} onChange={(event) => setProfile({ ...profile, address: event.target.value })} /></Field>
          <Field label="Bio"><textarea value={profile.bio || ''} onChange={(event) => setProfile({ ...profile, bio: event.target.value })} /></Field>
          <div className="form-grid">
            <Field label="Experience">
              <input type="number" min="0" value={profile.experienceYears} onChange={(event) => setProfile({ ...profile, experienceYears: Number(event.target.value) })} />
            </Field>
            <Field label="Service radius (km)">
              <input type="number" min="1" max="50" value={profile.serviceRadiusKm} onChange={(event) => setProfile({ ...profile, serviceRadiusKm: Number(event.target.value) })} />
            </Field>
          </div>
          <button className="btn dark" type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save profile'}</button>
        </form>
      </div>
    </section>
  );
}

export function AdminDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', description: '', visitFee: 299 });

  const load = useCallback(() => {
    api('/api/admin/overview').then(setData).catch((err) => setError(err.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function verify(person) {
    await api(`/api/admin/karigars/${person.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isVerified: !person.isVerified }),
    });
    load();
  }

  async function addCategory(event) {
    event.preventDefault();
    setError('');
    try {
      await api('/api/admin/categories', { method: 'POST', body: JSON.stringify(form) });
      setForm({ name: '', description: '', visitFee: 299 });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  if (!data && !error) return <Loading />;

  return (
    <section className="page">
      <h1>Admin</h1>
      <Alert>{error}</Alert>
      {data && (
        <>
          <div className="stats">
            <article><span>Customers</span><strong>{data.stats.customers}</strong></article>
            <article><span>Technicians</span><strong>{data.stats.karigars}</strong></article>
            <article><span>Verification pending</span><strong>{data.stats.pendingVerification}</strong></article>
            <article><span>Bookings</span><strong>{data.stats.bookings}</strong></article>
            <article><span>Collected</span><strong>{rupee(data.stats.collected)}</strong></article>
          </div>
          <h2>Technicians</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Name</th><th>Category</th><th>Area</th><th>Status</th><th></th></tr>
              </thead>
              <tbody>
                {data.karigars.map((person) => (
                  <tr key={person.id}>
                    <td>{person.name}<br /><span className="muted">{person.phone}</span></td>
                    <td>{person.categoryName}</td>
                    <td>{person.area}, {person.city}</td>
                    <td>{person.isVerified ? 'Verified' : 'Pending'} · {person.isAvailable ? 'Available' : 'Unavailable'}</td>
                    <td><button className="btn ghost" type="button" onClick={() => verify(person)}>{person.isVerified ? 'Unverify' : 'Verify'}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <form className="panel category-form" onSubmit={addCategory}>
            <h2>New category</h2>
            <div className="form-grid">
              <Field label="Name"><input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></Field>
              <Field label="Visit fee"><input type="number" min="0" value={form.visitFee} onChange={(event) => setForm({ ...form, visitFee: Number(event.target.value) })} /></Field>
              <Field label="Description"><input value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} required /></Field>
            </div>
            <button className="btn dark" type="submit">Add</button>
          </form>
        </>
      )}
    </section>
  );
}
