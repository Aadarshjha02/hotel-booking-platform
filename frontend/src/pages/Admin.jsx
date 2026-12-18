import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { api, money } from '../api.js';
import { useAuth } from '../App.jsx';
import { Err } from '../ui.jsx';

const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

export default function Admin() {
  const { user } = useAuth();
  const [range, setRange] = useState({ check_in: day(-30), check_out: day(0) });
  const [stats, setStats] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [enquiries, setEnquiries] = useState([]);
  const [error, setError] = useState('');
  const isAdmin = user?.role === 'admin';

  const loadStats = () => api(`/admin/dashboard?${new URLSearchParams(range)}`).then(setStats).catch((e) => setError(e.message));
  const loadBookings = () => api('/bookings?limit=20').then((d) => setBookings(d.items)).catch((e) => setError(e.message));
  useEffect(() => { if (isAdmin) { loadStats(); loadBookings(); api('/enquiries').then(setEnquiries).catch((e) => setError(e.message)); } }, [isAdmin]);
  if (!isAdmin) return <Navigate to="/" replace />;

  const o = stats?.overall;
  async function setStatus(id, status) {
    try { await api(`/bookings/${id}`, { method: 'PATCH', body: { status } }); loadBookings(); loadStats(); } catch (e) { setError(e.message); }
  }
  return (
    <div className="wrap">
      <h1>Admin dashboard</h1>
      <form className="search inline" onSubmit={(e) => { e.preventDefault(); loadStats(); }}>
        <label>From<input type="date" required value={range.check_in} onChange={(e) => setRange({ ...range, check_in: e.target.value })} /></label>
        <label>To<input type="date" required min={range.check_in} value={range.check_out} onChange={(e) => setRange({ ...range, check_out: e.target.value })} /></label>
        <button className="btn">Update figures</button>
      </form>
      <Err text={error} />
      {o && (
        <>
          <div className="kpis">
            <div><b>{(o.occupancy_rate * 100).toFixed(1)}%</b><span>Occupancy: nights sold out of nights available</span></div>
            <div><b>{money(o.adr)}</b><span>ADR: average revenue per night sold</span></div>
            <div><b>{money(o.revpar)}</b><span>RevPAR: revenue per available night</span></div>
            <div><b>{money(o.revenue_inr)}</b><span>Room revenue in this period</span></div>
          </div>
          <h2>By hotel</h2>
          <table>
            <thead><tr><th>Hotel</th><th>Occupancy</th><th>ADR</th><th>RevPAR</th></tr></thead>
            <tbody>{stats.properties.map((p) => <tr key={p.id}><td>{p.name}</td><td>{(p.occupancy_rate * 100).toFixed(1)}%</td><td>{money(p.adr)}</td><td>{money(p.revpar)}</td></tr>)}</tbody>
          </table>
        </>
      )}
      <h2>Latest bookings</h2>
      <table>
        <thead><tr><th>Guest</th><th>Hotel</th><th>Room</th><th>Dates</th><th>Status</th></tr></thead>
        <tbody>{bookings.map((b) => (
          <tr key={b.id}><td>{b.guest_name}</td><td>{b.property}</td><td>{b.room}</td><td>{b.check_in} to {b.check_out}</td>
            <td><select aria-label="Booking status" value={b.status} onChange={(e) => setStatus(b.id, e.target.value)}>
              <option value="confirmed">confirmed</option><option value="checked_out">checked out</option><option value="cancelled">cancelled</option></select></td></tr>))}
        </tbody>
      </table>
      <h2>Enquiries</h2>
      {enquiries.length === 0 && <p>No enquiries yet.</p>}
      {enquiries.slice(0, 10).map((q) => <blockquote key={q.id}>{q.message}<footer>{q.name}, {q.email}</footer></blockquote>)}
    </div>
  );
}
