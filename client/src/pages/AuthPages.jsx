import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, CITIES, homeFor } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Alert, Field } from '../ui.jsx';

function nextPath(user, params) {
  const next = params.get('next');
  if (user.role === 'customer' && next && next.startsWith('/') && !next.startsWith('//')) return next;
  return homeFor(user);
}

export function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('ravi@karigar.test');
  const [password, setPassword] = useState('Demo@123');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) navigate(nextPath(user, params), { replace: true });
  }, [user]);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const account = await login(email, password);
      navigate(nextPath(account, params), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-layout">
      <form className="panel" onSubmit={submit}>
        <h1>Login</h1>
        <p className="muted">One login for customers, technicians, and admins.</p>
        <Alert>{error}</Alert>
        <Field label="Email">
          <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </Field>
        <Field label="Password">
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        </Field>
        <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Logging in...' : 'Login'}</button>
        <p>New here? <Link to="/register">Create an account</Link></p>
      </form>
      <aside className="demo-box">
        <h2>Demo accounts</h2>
        <p><strong>Customer</strong><br />ravi@karigar.test<br />Demo@123</p>
        <p><strong>Electrician, Dwarka</strong><br />suresh@karigar.test<br />Demo@123</p>
        <p><strong>Admin</strong><br />admin@karigar.test<br />Admin@123</p>
        <p className="muted">Neha (neha@karigar.test) is not verified yet. An admin can verify this account.</p>
      </aside>
    </section>
  );
}

export function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    role: 'customer',
    name: '',
    email: '',
    phone: '',
    password: '',
    categoryId: '',
    city: 'Delhi',
    area: '',
    address: '',
    experienceYears: 1,
  });

  useEffect(() => {
    if (user) navigate(homeFor(user), { replace: true });
  }, [user]);

  useEffect(() => {
    api('/api/categories').then((data) => {
      setCategories(data.categories);
      if (data.categories[0]) setForm((current) => ({ ...current, categoryId: data.categories[0].id }));
    }).catch((err) => setError(err.message));
  }, []);

  function set(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const account = await register(form);
      navigate(homeFor(account), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="page narrow">
      <form className="panel" onSubmit={submit}>
        <h1>Create an account</h1>
        <div className="pay-options">
          <button className={form.role === 'customer' ? 'pay-option on' : 'pay-option'} type="button" onClick={() => set('role', 'customer')}>
            <strong>Customer</strong>
            <span>I need a technician</span>
          </button>
          <button className={form.role === 'karigar' ? 'pay-option on' : 'pay-option'} type="button" onClick={() => set('role', 'karigar')}>
            <strong>Technician</strong>
            <span>I provide services</span>
          </button>
        </div>
        <Alert>{error}</Alert>
        <div className="form-grid">
          <Field label="Name"><input value={form.name} onChange={(event) => set('name', event.target.value)} required /></Field>
          <Field label="Mobile"><input value={form.phone} onChange={(event) => set('phone', event.target.value)} inputMode="numeric" placeholder="98xxxxxxxx" required /></Field>
          <Field label="Email"><input type="email" value={form.email} onChange={(event) => set('email', event.target.value)} required /></Field>
          <Field label="Password"><input type="password" value={form.password} onChange={(event) => set('password', event.target.value)} required /></Field>
        </div>
        {form.role === 'karigar' && (
          <div className="form-grid">
            <Field label="Category">
              <select value={form.categoryId} onChange={(event) => set('categoryId', Number(event.target.value))}>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </Field>
            <Field label="Experience (years)">
              <input type="number" min="0" max="60" value={form.experienceYears} onChange={(event) => set('experienceYears', Number(event.target.value))} />
            </Field>
            <Field label="City">
              <input list="reg-cities" value={form.city} onChange={(event) => set('city', event.target.value)} required />
              <datalist id="reg-cities">{CITIES.map((name) => <option key={name} value={name} />)}</datalist>
            </Field>
            <Field label="Area"><input value={form.area} onChange={(event) => set('area', event.target.value)} placeholder="Dwarka" required /></Field>
            <Field label="Address">
              <input value={form.address} onChange={(event) => set('address', event.target.value)} required />
            </Field>
          </div>
        )}
        {form.role === 'karigar' && <p className="notice">New technicians can view jobs after an admin verifies their account.</p>}
        <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Creating account...' : 'Create account'}</button>
        <p>Already have an account? <Link to="/login">Log in</Link></p>
      </form>
    </section>
  );
}
