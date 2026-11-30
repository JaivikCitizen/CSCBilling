'use client';
import Link from 'next/link';
import NotificationBell from '@/components/ui/NotificationBell';
import { Car, Users, TrendingUp, DollarSign, AlertCircle, Menu, Bell, Search, Settings, LogOut, LayoutDashboard, MapPin, FileText, Calendar } from 'lucide-react';

export default function Topbar({ sidebarOpen, setSidebarOpen, user }: { sidebarOpen: boolean; setSidebarOpen: any; user: any }) {
  return (
    <div className="no-print fixed top-0 left-0 right-0 h-16 bg-white flex items-center px-4 md:px-6 z-50 shadow-sm" style={{ borderBottom: '1px solid #E5E7EB' }}>
        <button
          type="button"
          aria-label={sidebarOpen ? 'Close navigation' : 'Open navigation'}
          aria-expanded={sidebarOpen}
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="mr-2 md:mr-4 shrink-0"
        >
          <Menu className="w-6 h-6" style={{ color: '#5A6C7D' }} />
        </button>
        <div className="flex items-center gap-2 shrink-0">
          <img src="/logo2.png" alt="csctravels" className="w-8 h-8 md:w-10 md:h-10 rounded-lg object-contain" />
          <span className="hidden text-xl font-bold sm:inline" style={{ color: '#1A2332' }}>csctravels</span>
        </div>
        <div className="hidden flex-1 max-w-xl mx-8 lg:block">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5" style={{ color: '#9CA3AF' }} />
            <input
              type="text"
              placeholder="Search trips, drivers, customers..."
              className="w-full pl-10 pr-4 py-2 rounded-lg text-sm"
              style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
            />
          </div>
        </div>
        <div className="ml-auto flex items-center gap-1 sm:gap-3 md:gap-4">
          {/* Was a static icon with a permanently red dot. Now real alerts. */}
          <NotificationBell />
          <button className="p-2 hover:bg-gray-50 rounded-lg">
            <Settings className="w-5 h-5" style={{ color: '#5A6C7D' }} />
          </button>
          <Link
            href="/Dashboard/Profile"
            aria-label="Open profile"
            className="w-9 h-9 rounded-full flex items-center justify-center text-white font-medium text-sm"
            style={{ background: 'linear-gradient(135deg, #2563EB 0%, #1E40AF 100%)' }}
            title={user?.admin_email}
          >
            {(user?.admin_full_name ?? '')
              .split(' ').filter(Boolean).map((n: string) => n[0]).join('').slice(0, 2).toUpperCase() || 'CS'}
          </Link>
        </div>
    </div>
  );
}
