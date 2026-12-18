import { createContext, useContext, useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { endSession, refresh } from './api.js';
import Home from './pages/Home.jsx';
import Hotel from './pages/Hotel.jsx';
import { Login, MyBookings } from './pages/Account.jsx';
import Admin from './pages/Admin.jsx';

const Auth = createContext(null);
export const useAuth = () => useContext(Auth);

export default function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const go = useNavigate();
  useEffect(() => { refresh().then((u) => { setUser(u); setReady(true); }); }, []);
  if (!ready) return <p className="center">Loading…</p>;

  return (
    <Auth.Provider value={{ user, setUser }}>
      <header className="bar">
        <Link to="/" className="logo">Harbour Stays</Link>
        <nav>
          {user && <NavLink to="/bookings">My bookings</NavLink>}
          {user?.role === 'admin' && <NavLink to="/admin">Admin</NavLink>}
          {user
            ? <button className="link" onClick={async () => { await endSession(); setUser(null); go('/'); }}>Log out</button>
            : <NavLink to="/login">Log in</NavLink>}
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/hotel/:id" element={<Hotel />} />
          <Route path="/login" element={<Login />} />
          <Route path="/bookings" element={<MyBookings />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="*" element={<p className="center">Page not found. <Link to="/">Go to the home page</Link></p>} />
        </Routes>
      </main>
      <footer>Harbour Stays is a fictional hotel group created for a portfolio project.</footer>
    </Auth.Provider>
  );
}
