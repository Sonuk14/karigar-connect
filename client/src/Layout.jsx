import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { api, when } from './api.js';
import { useAuth } from './auth.jsx';

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [notes, setNotes] = useState([]);
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (!user) {
      setNotes([]);
      return undefined;
    }
    api('/api/notifications').then((data) => setNotes(data.notifications)).catch(() => {});
    const socket = io({ auth: { token: localStorage.getItem('kc_token') } });
    socket.on('notification', (note) => {
      setNotes((current) => [note, ...current].slice(0, 30));
      setToast(note);
      window.setTimeout(() => setToast((current) => (current?.id === note.id ? null : current)), 4200);
    });
    socket.on('jobs_changed', () => window.dispatchEvent(new Event('kc-jobs-changed')));
    socket.on('booking_updated', () => window.dispatchEvent(new Event('kc-booking-updated')));
    return () => socket.disconnect();
  }, [user?.id, user?.profile?.city, user?.profile?.categoryId]);

  const unread = notes.filter((note) => !note.isRead).length;

  async function openNote(note) {
    setOpen(false);
    if (!note.isRead) {
      await api(`/api/notifications/${note.id}/read`, { method: 'PATCH' }).catch(() => {});
      setNotes((current) => current.map((item) => (item.id === note.id ? { ...item, isRead: true } : item)));
    }
    if (note.bookingId) navigate(`/bookings/${note.bookingId}`);
  }

  async function readAll() {
    await api('/api/notifications/read-all', { method: 'POST' });
    setNotes((current) => current.map((note) => ({ ...note, isRead: true })));
  }

  return (
    <div className="shell">
      <header className="topbar">
        <Link className="brand" to="/">
          <span>K</span>
          KarigarConnect
        </Link>
        <nav className="nav">
          <NavLink to="/" end>Home</NavLink>
          {user?.role === 'customer' && <NavLink to="/bookings">My bookings</NavLink>}
          {user?.role === 'karigar' && <NavLink to="/karigar">My jobs</NavLink>}
          {user?.role === 'admin' && <NavLink to="/admin">Admin</NavLink>}
        </nav>
        <div className="nav-end">
          {user && (
            <div className="bell-wrap">
              <button className="bell" type="button" aria-label="Notifications" onClick={() => setOpen((value) => !value)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9a6 6 0 1 1 12 0c0 7 3 7 3 9H3c0-2 3-2 3-9zm4 11a2 2 0 0 0 4 0" /></svg>
                {unread > 0 && <em>{unread}</em>}
              </button>
              {open && (
                <div className="dropdown">
                  <div className="dropdown-head">
                    <strong>Notifications</strong>
                    {unread > 0 && <button type="button" onClick={readAll}>Mark all as read</button>}
                  </div>
                  {notes.length === 0 && <p className="muted">No notifications yet.</p>}
                  {notes.map((note) => (
                    <button className={note.isRead ? 'note' : 'note unread'} type="button" key={note.id} onClick={() => openNote(note)}>
                      <strong>{note.title}</strong>
                      <span>{note.body}</span>
                      <small>{when(note.createdAt)}</small>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {user ? (
            <>
              <span className="who">{user.name}</span>
              <button className="btn ghost" type="button" onClick={() => { logout(); navigate('/'); }}>Logout</button>
            </>
          ) : (
            <>
              <Link className="btn ghost" to="/login">Login</Link>
              <Link className="btn primary" to="/register">Register</Link>
            </>
          )}
        </div>
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="footer">
        <div>
          <strong>KarigarConnect</strong>
          <p>Local service professionals at your door. Pay the visit fee online when booking or in cash after the service.</p>
        </div>
        <p>Demo payments do not charge a real card. The mobile app is coming soon.</p>
      </footer>
      {toast && (
        <button className="toast" type="button" onClick={() => openNote(toast)}>
          <strong>{toast.title}</strong>
          <span>{toast.body}</span>
        </button>
      )}
    </div>
  );
}
