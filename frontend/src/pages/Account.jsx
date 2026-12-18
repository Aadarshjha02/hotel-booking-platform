import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api, money, startSession } from '../api.js';
import { useAuth } from '../App.jsx';
import { Err } from '../ui.jsx';

export function Login() {
  const { user, setUser } = useAuth();
  const go = useNavigate();
  const from = useLocation().state?.from || '/';
  const [signup, setSignup] = useState(false);
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  if (user) return <Navigate to={from} replace />;

  async function submit(e) {
    e.preventDefault();
    try {
      setUser(await startSession(signup ? 'signup' : 'login', signup ? f : { email: f.email, password: f.password }));
      go(from, { replace: true });
    } catch (err) { setError(err.message); }
  }
  return (
    <form className="wrap narrow stack" onSubmit={submit}>
      <h1>{signup ? 'Create your account' : 'Log in'}</h1>
      {signup && <label>Your name<input required minLength={2} value={f.name} onChange={set('name')} /></label>}
      <label>Email<input required type="email" autoComplete="email" value={f.email} onChange={set('email')} /></label>
      <label>Password{signup && <small> (at least 8 characters)</small>}
        <input required type="password" minLength={signup ? 8 : 1} autoComplete={signup ? 'new-password' : 'current-password'} value={f.password} onChange={set('password')} /></label>
      <Err text={error} />
      <button className="btn">{signup ? 'Create account' : 'Log in'}</button>
      <button type="button" className="link" onClick={() => { setSignup(!signup); setError(''); }}>
        {signup ? 'I already have an account' : 'I am new here. Create an account'}</button>
    </form>
  );
}

export function MyBookings() {
  const { user } = useAuth();
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const load = () => api('/bookings?limit=50').then((d) => setItems(d.items)).catch((e) => setError(e.message));
  useEffect(() => { if (user) load(); }, [user]);
  if (!user) return <Navigate to="/login" state={{ from: '/bookings' }} replace />;

  async function cancel(id) {
    if (!window.confirm('Cancel this booking?')) return;
    try { await api(`/bookings/${id}`, { method: 'PATCH', body: { status: 'cancelled' } }); load(); } catch (e) { setError(e.message); }
  }
  return (
    <div className="wrap">
      <h1>My bookings</h1>
      <Err text={error} />
      {items?.length === 0 && <p>You have no bookings yet. Search for a room on the home page.</p>}
      {items?.length > 0 && (
        <table>
          <thead><tr><th>Hotel</th><th>Room</th><th>Dates</th><th>Total</th><th>Status</th><th /></tr></thead>
          <tbody>{items.map((b) => (
            <tr key={b.id}><td>{b.property}</td><td>{b.room}</td><td>{b.check_in} to {b.check_out}</td><td>{money(b.total_inr)}</td><td>{b.status.replace('_', ' ')}</td>
              <td>{b.status === 'confirmed' && <button className="link" onClick={() => cancel(b.id)}>Cancel</button>}</td></tr>))}
          </tbody>
        </table>
      )}
    </div>
  );
}
