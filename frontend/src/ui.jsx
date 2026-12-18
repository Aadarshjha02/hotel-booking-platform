import { useState } from 'react';
import { api } from './api.js';

export const Err = ({ text }) => (text ? <p className="err" role="alert">{text}</p> : null);
export const Stars = ({ value }) => (value ? <p className="stars">{'★'.repeat(Math.round(value))} <small>{value} out of 5</small></p> : <p><small>No reviews yet</small></p>);

// Hotels have no photos until an admin uploads one, so each gets a coloured stepped pattern instead.
export function HotelArt({ id, name, image }) {
  if (image) return <img className="art" src={image} alt={name} />;
  const hue = (id * 47) % 360;
  return <div className="art" style={{ '--h': hue }} role="img" aria-label={name}><span>{name}</span></div>;
}

export function Enquiry({ propertyId }) {
  const [f, setF] = useState({ name: '', email: '', message: '' });
  const [state, setState] = useState({ error: '', done: false });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function send(e) {
    e.preventDefault();
    try {
      await api('/enquiries', { method: 'POST', body: { ...f, ...(propertyId && { property_id: Number(propertyId) }) } });
      setState({ error: '', done: true }); setF({ name: '', email: '', message: '' });
    } catch (err) { setState({ error: err.message, done: false }); }
  }
  return (
    <form className="stack" onSubmit={send}>
      <label>Your name<input required minLength={2} maxLength={80} value={f.name} onChange={set('name')} /></label>
      <label>Email<input required type="email" value={f.email} onChange={set('email')} /></label>
      <label>Message<textarea required minLength={5} maxLength={1000} rows={4} value={f.message} onChange={set('message')} /></label>
      <Err text={state.error} />
      {state.done && <p className="ok">Thanks. We have your message and will reply by email.</p>}
      <button className="btn">Send enquiry</button>
    </form>
  );
}
