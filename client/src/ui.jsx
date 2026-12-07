import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { STATUS_LABEL } from './api.js';
import { useAuth } from './auth.jsx';

const ICONS = {
  bolt: 'M13 2 4 14h7l-1 8 9-12h-7l1-8z',
  drop: 'M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z',
  hammer: 'm14 4 6 6-2 2-2-2-6 6-3-1 5-5-2-2 4-4z',
  brush: 'M14 3h5v6h-5zM15 9l-8 8-2 4 4-2 8-8',
  snow: 'M12 2v20M4 7l16 10M4 17 20 7',
  appliance: 'M6 3h12v18H6zM6 8h12M9 12h.01M9 16h.01',
  mason: 'M4 8h7v6H4zM13 8h7v6h-7zM8 14h8v6H8z',
  spark: 'M12 3l1.6 5.2L19 10l-5.4 1.8L12 17l-1.6-5.2L5 10l5.4-1.8z',
};

export function CategoryIcon({ name }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={ICONS[name] || ICONS.spark} />
    </svg>
  );
}

export function Field({ label, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function Alert({ children }) {
  if (!children) return null;
  return <div className="alert" role="alert">{children}</div>;
}

export function Loading({ label = 'Load ho raha hai...' }) {
  return <p className="muted">{label}</p>;
}

const STEPS = ['pending', 'accepted', 'on_the_way', 'in_progress', 'completed'];

export function Timeline({ status }) {
  if (status === 'cancelled') return <p className="pill bad">Booking cancel ho gayi</p>;
  const current = STEPS.indexOf(status);
  return (
    <ol className="timeline">
      {STEPS.map((step, index) => (
        <li key={step} className={index <= current ? 'done' : ''}>{STATUS_LABEL[step]}</li>
      ))}
    </ol>
  );
}

export function RequireAuth({ roles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Loading />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

export function useCity() {
  const [city, setCityState] = useState(() => localStorage.getItem('kc_city') || 'Delhi');
  useEffect(() => {
    const onStorage = () => setCityState(localStorage.getItem('kc_city') || 'Delhi');
    window.addEventListener('kc-city', onStorage);
    return () => window.removeEventListener('kc-city', onStorage);
  }, []);
  const setCity = (value) => {
    const next = value.trim() || 'Delhi';
    localStorage.setItem('kc_city', next);
    setCityState(next);
    window.dispatchEvent(new Event('kc-city'));
  };
  return [city, setCity];
}

export function useRefreshEvent(name, callback) {
  useEffect(() => {
    window.addEventListener(name, callback);
    return () => window.removeEventListener(name, callback);
  }, [name, callback]);
}
