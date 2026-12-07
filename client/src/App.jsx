import { Route, Routes } from 'react-router-dom';
import Layout from './Layout.jsx';
import { RequireAuth } from './ui.jsx';
import Home from './pages/Home.jsx';
import { Login, Register } from './pages/AuthPages.jsx';
import { Book, BookingDetail, CategoryPage, Checkout, MyBookings } from './pages/Customer.jsx';
import { AdminDashboard, KarigarDashboard } from './pages/Dashboards.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/category/:slug" element={<CategoryPage />} />
        <Route path="/book" element={<RequireAuth roles={['customer']}><Book /></RequireAuth>} />
        <Route path="/checkout/:id" element={<RequireAuth roles={['customer']}><Checkout /></RequireAuth>} />
        <Route path="/bookings" element={<RequireAuth roles={['customer']}><MyBookings /></RequireAuth>} />
        <Route path="/bookings/:id" element={<RequireAuth><BookingDetail /></RequireAuth>} />
        <Route path="/karigar" element={<RequireAuth roles={['karigar']}><KarigarDashboard /></RequireAuth>} />
        <Route path="/admin" element={<RequireAuth roles={['admin']}><AdminDashboard /></RequireAuth>} />
      </Route>
    </Routes>
  );
}
