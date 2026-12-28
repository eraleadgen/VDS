import { Navigate } from 'react-router-dom';

// VDS prices every service inside the quote flow, so the standalone pricing route
// sends visitors straight to the quote & book page.
export default function Pricing() {
  return <Navigate to="/book" replace />;
}