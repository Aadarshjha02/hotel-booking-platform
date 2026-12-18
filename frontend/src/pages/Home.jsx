import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, money } from '../api.js';
import { Err, HotelArt, Stars, Enquiry } from '../ui.jsx';

const iso = (d) => d.toISOString().slice(0, 10);
const plusDays = (n) => iso(new Date(Date.now() + n * 864e5));

export default function Home() {
  const [params, setParams] = useSearchParams();
  const [hotels, setHotels] = useState([]);
  const [rooms, setRooms] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ check_in: params.get('check_in') || plusDays(7), check_out: params.get('check_out') || plusDays(9),
    area: params.get('area') || '', type: params.get('type') || '', max_price: params.get('max_price') || '' });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const areas = [...new Set(hotels.map((h) => h.area))].sort();

  useEffect(() => { api('/properties?limit=50').then((d) => setHotels(d.items)).catch((e) => setError(e.message)); }, []);
  useEffect(() => {
    setRooms(null); setError('');
    if (!params.get('check_in')) return;
    api('/search?' + params + '&limit=24').then((d) => setRooms(d.items)).catch((e) => setError(e.message));
  }, [params]);

  function search(e) {
    e.preventDefault();
    if (form.check_out <= form.check_in) return setError('Check-out must be after check-in.');
    setParams(Object.fromEntries(Object.entries(form).filter(([, v]) => v)));
  }
  const shown = hotels.filter((h) => !form.area || h.area === form.area);

  return (
    <>
      <section className="hero">
        <h1>Fourteen small hotels along Mumbai's coast</h1>
        <p>From Colaba to Borivali. Pick your dates and see what is free tonight or next month.</p>
        <form className="search" onSubmit={search}>
          <label>Check-in<input type="date" required min={plusDays(0)} value={form.check_in} onChange={set('check_in')} /></label>
          <label>Check-out<input type="date" required min={form.check_in} value={form.check_out} onChange={set('check_out')} /></label>
          <label>Area<select value={form.area} onChange={set('area')}><option value="">Anywhere</option>{areas.map((a) => <option key={a}>{a}</option>)}</select></label>
          <label>Room<select value={form.type} onChange={set('type')}><option value="">Any room</option><option>Standard</option><option>Deluxe</option><option>Suite</option></select></label>
          <label>Max price per night<input type="number" min="1000" step="500" placeholder="No limit" value={form.max_price} onChange={set('max_price')} /></label>
          <button className="btn">Search rooms</button>
        </form>
        <Err text={error} />
      </section>

      {params.get('check_in') && (
        <section className="wrap">
          <h2>Available rooms</h2>
          {rooms === null && !error && <p>Searching…</p>}
          {rooms?.length === 0 && <p>No rooms are free for those dates. Try different dates, a higher price or another area.</p>}
          <div className="grid">
            {rooms?.map((r) => (
              <article className="card" key={r.room_id}>
                <HotelArt id={r.property_id} name={r.area} />
                <div className="body">
                  <h3>{r.property}</h3>
                  <p>{r.type} room {r.number}</p>
                  <p className="price">{money(r.rate_per_night)} <small>per night, {money(r.total)} for {r.nights} {r.nights === 1 ? 'night' : 'nights'}</small></p>
                  <Link className="btn small" to={`/hotel/${r.property_id}?check_in=${params.get('check_in')}&check_out=${params.get('check_out')}`}>View and book</Link>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="wrap">
        <h2>Our hotels{form.area && ` in ${form.area}`}</h2>
        <div className="grid">
          {shown.map((h) => (
            <Link className="card" key={h.id} to={`/hotel/${h.id}`}>
              <HotelArt id={h.id} name={h.area} image={h.image} />
              <div className="body">
                <h3>{h.name.replace('Harbour Stays ', '')}</h3>
                <p>From {money(h.from_price)} a night</p>
                <Stars value={h.rating} />
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="wrap narrow">
        <h2>Ask us a question</h2>
        <Enquiry />
      </section>
    </>
  );
}
