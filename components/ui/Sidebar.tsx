'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  MapPin,
  Users,
  Car,
  FileText,
  Calendar,
  LogOut,
  DollarSign,
  UserCheck,
  BarChart2,
  Wallet,
  BookOpen,
  Fuel,
  Wrench,
  Lightbulb,
  BookText,
  GraduationCap,
} from 'lucide-react';

interface SidebarProps {
  sidebarOpen: boolean;
  user?: { admin_full_name: string; role: string; admin_email: string };
  onNavigate?: () => void;
}

const menuItems = [
  { label: 'Dashboard', href: '/Dashboard', icon: LayoutDashboard },
  { label: 'Trips', href: '/Dashboard/Trip', icon: Calendar },
  { label: 'Trip Invoice', href: '/Dashboard/Trip-Invoice', icon: FileText },
  { label: 'Rides (App)', href: '/Dashboard/Rides', icon: MapPin },
  { label: 'Daily Book', href: '/Dashboard/DailyBook', icon: BookOpen },
  { label: 'Drivers', href: '/Dashboard/Driver', icon: Users },
  { label: 'Vehicles', href: '/Dashboard/Car', icon: Car },
  { label: 'Fuel & CNG', href: '/Dashboard/Fuel', icon: Fuel },
  { label: 'Repairs', href: '/Dashboard/Repairs', icon: Wrench },
  { label: 'Customers', href: '/Dashboard/Customers', icon: UserCheck },
  { label: 'School', href: '/Dashboard/School', icon: GraduationCap },
  { label: 'Members & Employees', href: '/Dashboard/Members', icon: Users },
  { label: 'Cash Book', href: '/Dashboard/CashBook', icon: BookText },
  { label: 'Finance', href: '/Dashboard/Finance', icon: DollarSign },
  { label: 'Salary', href: '/Dashboard/Salary', icon: Wallet },
  { label: 'Payments', href: '/Dashboard/Payments', icon: MapPin },
  { label: 'Suggestions', href: '/Dashboard/Suggestions', icon: Lightbulb },
  { label: 'Reports', href: '/Dashboard/Trip/Report', icon: BarChart2 },
];

export default function Sidebar({ sidebarOpen, onNavigate }: SidebarProps) {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (pathname.startsWith('/invoice/')) return href === '/Dashboard/Trip';
    if (href === '/Dashboard') return pathname === '/Dashboard';
    if (href === '/Dashboard/Trip') {
      return pathname === href || pathname.startsWith('/Dashboard/Trip/Booking');
    }
    return pathname.startsWith(href);
  };

  return (
    <aside
      className={`no-print fixed left-0 top-16 bottom-0 h-[calc(100dvh-4rem)] bg-white transition-all duration-300 z-40 shadow-xl md:top-0 md:h-screen md:shadow-none
        ${sidebarOpen ? 'w-60 translate-x-0' : 'w-52 -translate-x-full md:w-16 md:translate-x-0'}
      `}
      style={{ borderRight: '1px solid #b1b7bd' }}
    >
      {/*
        The menu outgrew the viewport once Daily Book, Fuel, Repairs, Cash Book
        and Suggestions joined it — items past the fold were simply unreachable,
        because the aside is fixed and had no overflow. h-full minus the topbar
        offset keeps the scroll area inside the viewport, and the bottom padding
        stops the last item hiding under the edge.
      */}
      <div className="pt-4 md:pt-20 px-2 pb-8 space-y-0.5 h-full overflow-y-auto">
        {menuItems.map((item) => {
          const active = isActive(item.href);
          const Icon = item.icon;

          return (
            <Link key={item.href} href={item.href} onClick={onNavigate}>
              <div
                className={`flex items-center py-2.5 rounded-lg transition-all duration-200
                  ${sidebarOpen ? 'px-3 gap-3 justify-start' : 'px-2 justify-center'}
                  ${active ? 'text-white' : 'hover:bg-gray-50'}
                `}
                style={
                  active
                    ? { background: 'linear-gradient(135deg, #2563EB, #1E40AF)' }
                    : { color: '#5A6C7D' }
                }
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span
                  className={`font-medium text-sm whitespace-nowrap transition-all duration-300
                    ${sidebarOpen ? 'opacity-100 ml-1' : 'opacity-0 w-0 overflow-hidden'}
                  `}
                >
                  {item.label}
                </span>
              </div>
            </Link>
          );
        })}

        {/* Logout */}
        <div className="pt-4 mt-4 border-t border-gray-200">
          <button
            type="button"
            onClick={async () => {
              try {
                await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
              } catch (e) {
                console.error('Logout failed', e);
              }
              localStorage.removeItem('user');
              window.location.href = '/Auth/login';
            }}
            className={`w-full flex items-center py-2.5 rounded-lg transition-all duration-200 text-red-500
              ${sidebarOpen ? 'px-3 gap-3 justify-start' : 'px-2 justify-center'}
              hover:bg-red-50
            `}
          >
            <LogOut className="w-5 h-5 shrink-0" />
            <span
              className={`font-medium text-sm whitespace-nowrap transition-all duration-300
                ${sidebarOpen ? 'opacity-100 ml-1' : 'opacity-0 w-0 overflow-hidden'}
              `}
            >
              Logout
            </span>
          </button>
        </div>
      </div>
    </aside>
  );
}
