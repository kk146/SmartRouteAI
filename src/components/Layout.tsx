import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { Menu, Navigation, X } from 'lucide-react';
import type { Param2Status } from '../types';

interface LayoutProps {
  param2Status: Param2Status | null;
}

const NAV_ITEMS = [
  { to: '/', label: 'Home' },
  { to: '/route-planner', label: 'Route Planner' },
  { to: '/traffic-updates', label: 'Traffic Updates' },
  { to: '/about', label: 'About' },
];

export function Layout({ param2Status }: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0B1220] flex flex-col">
      {/* Clean Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-[#0B1220] flex items-center justify-center shadow-sm">
              <Navigation className="w-4 h-4 text-[#06B6D4]" />
            </div>
            <span className="font-bold text-lg tracking-tight text-[#0B1220]">
              SmartRoute <span className="text-[#2563EB]">AI</span>
            </span>
          </Link>

          {/* Desktop 4-item Nav */}
          <nav className="hidden md:flex items-center gap-1">
            {NAV_ITEMS.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `px-4 py-2 rounded-xl text-sm font-medium transition ${
                    isActive
                      ? 'bg-blue-50 text-[#2563EB]'
                      : 'text-slate-600 hover:text-[#0B1220] hover:bg-slate-100/80'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>

          {/* Right Prominent CTA */}
          <div className="flex items-center gap-3">
            {param2Status?.configured && (
              <span className="hidden lg:inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Param 2 Active
              </span>
            )}
            <Link to="/route-planner" className="btn-primary !py-2 !px-4 !text-xs sm:!text-sm">
              Plan Route
            </Link>
            <button
              onClick={() => setMobileOpen((v) => !v)}
              className="md:hidden p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
              aria-label="Toggle navigation"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        {mobileOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
            {NAV_ITEMS.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `block px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                    isActive ? 'bg-blue-50 text-[#2563EB]' : 'text-slate-700 hover:bg-slate-50'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full">
        <Outlet />
      </main>

      {/* Minimal Footer */}
      <footer className="border-t border-slate-200/80 bg-white py-6 px-4">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="font-medium text-slate-700">
            SmartRoute AI — Mumbai Traffic Intelligence &amp; Route Assistance
          </div>
          <div className="flex items-center gap-4">
            <span>BharatGen Embeddathon, IIT Bombay</span>
            <Link to="/report" className="text-[#2563EB] hover:underline">
              Report Incident
            </Link>
            <Link to="/about" className="hover:text-[#0B1220]">
              About
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
