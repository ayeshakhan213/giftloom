import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import { AuthProvider } from './auth/AuthContext';
import RequireRole from './auth/RequireRole';
import AuthPage from './pages/AuthPage';
import { CustomerPortal, VendorPortal, AdminPortal, SecurityPage } from './pages/PortalPages';
import './auth.css';

function PageShell({ badge, title, description }) {
  return (
    <div className="max-w-5xl mx-auto py-12 px-6">
      <div className="bg-white border border-gray-200 rounded-2xl p-8 shadow-sm">
        <span className="text-xs font-bold uppercase tracking-wider text-plum bg-blush px-3 py-1 rounded-full">
          {badge}
        </span>
        <h1 className="text-2xl font-bold mt-4 text-ink">{title}</h1>
        <p className="text-gray-600 mt-2">{description}</p>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
      <div className="min-h-screen flex flex-col bg-[#FAFAFA]">
        <Navbar />
        <main className="flex-1">
          <Routes>
            <Route path="/" element={<Navigate to="/ai-assistant" replace />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/customer" element={<RequireRole role="customer"><CustomerPortal /></RequireRole>} />
            <Route path="/vendor" element={<RequireRole role="vendor"><VendorPortal /></RequireRole>} />
            <Route path="/admin" element={<RequireRole role="admin"><AdminPortal /></RequireRole>} />
            <Route path="/account/security" element={<SecurityPage />} />
            <Route path="/recipients" element={<RequireRole role="customer"><PageShell badge="Module 1" title="Saved Recipient Profiles" description="Store friend and family interests and occasion dates." /></RequireRole>} />
            <Route path="/ai-assistant" element={<PageShell badge="Module 2" title="AI Gift Recommendation Assistant" description="4-step budget-locked gift basket builder." />} />
            <Route path="/catalog" element={<PageShell badge="Module 2 Fallback" title="Lahore Gift Catalog" description="Manual browsing fallback for Candles, Cards, Polaroids, Frames & Flowers." />} />
            <Route path="/checkout" element={<RequireRole role="customer"><PageShell badge="Module 4" title="Checkout & Quote Approval" description="Versioned quote lock and Lahore delivery details." /></RequireRole>} />
            <Route path="/orders" element={<RequireRole role="customer"><PageShell badge="Module 5" title="My Orders & Pre-Dispatch Preview" description="Track order status and approve basket photos before dispatch." /></RequireRole>} />
            <Route path="*" element={<PageShell badge="404" title="Page not found" description="Use the navigation to return to Giftloom." />} />
          </Routes>
        </main>
      </div>
      </AuthProvider>
    </BrowserRouter>
  );
}
