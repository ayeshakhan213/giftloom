import { Link, useLocation } from 'react-router-dom';
import { Gift, Sparkles, Users, ShoppingBag, User } from 'lucide-react';

export default function Navbar() {
  const { pathname } = useLocation();
  const navClass = (path) =>
    pathname === path
      ? 'text-plum font-semibold flex items-center gap-1.5'
      : 'text-gray-600 hover:text-plum flex items-center gap-1.5 transition-colors';

  return (
    <header className="bg-white border-b border-gray-200 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 text-plum font-extrabold text-xl">
          <Gift className="w-6 h-6" />
          <span>Giftloom</span>
        </Link>
        <nav className="hidden md:flex items-center gap-8 text-sm">
          <Link to="/ai-assistant" className={navClass('/ai-assistant')}>
            <Sparkles className="w-4 h-4" /> AI Gift Assistant
          </Link>
          <Link to="/catalog" className={navClass('/catalog')}>Browse Catalog</Link>
          <Link to="/recipients" className={navClass('/recipients')}>
            <Users className="w-4 h-4" /> Saved Recipients
          </Link>
          <Link to="/orders" className={navClass('/orders')}>My Orders</Link>
        </nav>
        <div className="flex items-center gap-3">
          <Link to="/checkout" className="p-2 rounded-lg hover:bg-blush text-plum">
            <ShoppingBag className="w-5 h-5" />
          </Link>
          <Link to="/auth" className="flex items-center gap-1.5 bg-plum text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-plum-hover">
            <User className="w-4 h-4" /> Sign In
          </Link>
        </div>
      </div>
    </header>
  );
}