import { Navigate, Route, Routes } from 'react-router';
import AppLayout from './components/AppLayout';
import { GuestOnly, RequireAuth } from './components/RouteGuards';
import EndpointDetailsPage from './pages/EndpointDetailsPage';
import EndpointsPage from './pages/EndpointsPage';
import EventDetailsPage from './pages/EventDetailsPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';

export default function App() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <GuestOnly>
            <LoginPage />
          </GuestOnly>
        }
      />
      <Route
        path="/register"
        element={
          <GuestOnly>
            <RegisterPage />
          </GuestOnly>
        }
      />
      <Route
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route path="/" element={<EndpointsPage />} />
        <Route path="/endpoints/:id" element={<EndpointDetailsPage />} />
        <Route path="/events/:id" element={<EventDetailsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
