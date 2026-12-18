import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, money } from '../api.js';
import { useAuth } from '../App.jsx';
import { Enquiry, Err, HotelArt, Stars } from '../ui.jsx';

export default function Hotel() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const go = useNavigate();
  const [hotel, setHotel] = useState(null);
  const [rooms, setRooms] = useState(null);
  const [error, setError] = useState('');
  const [dates, setDates] = useState({ check_in: params.get('check_in') || '', check_out: params.get('check_out') || '' });
  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => { api(`/properties/${id}`).then(setHotel).catch((e) => setError(e.message)); }, [id]);
  useEffect(() => {
    setRooms(null);
    const { check_in, check_out } = Object.fromEntries(params);
    if (!check_in || !check_out) return;
    api(`/search?check_in=${check_in}&check_out=${check_out}&property_id=${id}&limit=50`).then((d) => setRooms(d.items)).catch((e) => setError(e.message));
  }, [params, id]);

  function check(e) {
    e.preventDefault();
    if (dates.check_out <= dates.check_in) return setError('Check-out must be after check-in.');
    setError(''); setParams(dates);
  }
  async function book(room) {
    if (!user) return go('/login', { state: { from: `/hotel/${id}?${params}` } });
    try {
      await api('/bookings', { method: 'POST', body: { room_id: room.room_id, check_in: params.get('check_in'), check_out: params.get('check_out') } });
      go('/bookings');
    } catch (e) { setError(e.message); setParams(params); }
  }

  if (!hotel) return error ? <Err text={error} /> : <p className="center">Loading…</p>;
  return (
    <div className="wrap">
      <div className="gallery">
        {hotel.images.length ? hotel.images.map((i) => <HotelArt key={i.id} id={hotel.id} name={hotel.name} image={i.url} />) : <HotelArt id={hotel.id} name={hotel.area} />}
      </div>
      <h1>{hotel.name}</h1>
      <p>{hotel.area}, Mumbai</p>
      <Stars value={hotel.reviews.length ? hotel.reviews.reduce((s, r) => s + r.rating, 0) / hotel.reviews.length : 0} />

      <h2>Book a room</h2>
      <form className="search inline" onSubmit={check}>
        <label>Check-in<input type="date" required min={today} value={dates.check_in} onChange={(e) => setDates({ ...dates, check_in: e.target.value })} /></label>
        <label>Check-out<input type="date" required min={dates.check_in || today} value={dates.check_out} onChange={(e) => setDates({ ...dates, check_out: e.target.value })} /></label>
        <button className="btn">Show free rooms</button>
      </form>
      <Err text={error} />
      {rooms?.length === 0 && <p>No rooms are free for those dates. Try other dates.</p>}
      {rooms?.length > 0 && (
        <table>
          <thead><tr><th>Room</th><th>Type</th><th>Per night</th><th>Total</th><th /></tr></thead>
          <tbody>{rooms.map((r) => (
            <tr key={r.room_id}><td>{r.number}</td><td>{r.type}</td><td>{money(r.rate_per_night)}</td><td>{money(r.total)}</td>
              <td><button className="btn small" onClick={() => book(r)}>{user ? 'Book this room' : 'Log in to book'}</button></td></tr>))}
          </tbody>
        </table>
      )}

      <h2>Rooms at this hotel</h2>
      <ul className="plain">{hotel.room_types.map((t) => <li key={t.type}>{t.type}: {t.rooms} rooms, from {money(t.from_price)} a night</li>)}</ul>
      <h2>Guest reviews</h2>
      {hotel.reviews.length === 0 && <p>No reviews yet.</p>}
      {hotel.reviews.map((r, i) => <blockquote key={i}>{r.comment}<footer>{r.guest_name}, {r.rating} out of 5</footer></blockquote>)}
      <h2>Ask about this hotel</h2>
      <div className="narrow"><Enquiry propertyId={id} /></div>
    </div>
  );
}
