
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Analytics } from '@vercel/analytics/react';
import Navbar from './components/Navbar';
import Waitlist from './components/Waitlist';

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
      <Analytics />
      <div className="min-h-screen flex flex-col bg-[#FAFAFA]">
        <Navbar />
        <main className="flex-1">
          <Routes>
            <Route path="/" element={<Navigate to="/ai-assistant" replace />} />
            <Route path="/waitlist" element={<Waitlist />} />
            <Route path="/auth" element={<PageShell badge="Module 1" title="Buyer Sign-Up & Login" description="Customer authentication shell." />} />
            <Route path="/recipients" element={<PageShell badge="Module 1" title="Saved Recipient Profiles" description="Store friend and family interests and occasion dates." />} />
            <Route path="/ai-assistant" element={<PageShell badge="Module 2" title="AI Gift Recommendation Assistant" description="4-step budget-locked gift basket builder." />} />
            <Route path="/catalog" element={<PageShell badge="Module 2 Fallback" title="Lahore Gift Catalog" description="Manual browsing fallback for Candles, Cards, Polaroids, Frames & Flowers." />} />
            <Route path="/checkout" element={<PageShell badge="Module 4" title="Checkout & Quote Approval" description="Versioned quote lock and Lahore delivery details." />} />
            <Route path="/orders" element={<PageShell badge="Module 5" title="My Orders & Pre-Dispatch Preview" description="Track order status and approve basket photos before dispatch." />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
