'use client';

import Link from 'next/link';
import { ArrowLeft, Building2, Mail, ShieldCheck, UserRound } from 'lucide-react';
import { useCurrentUser } from '@/hooks/useCurrentUser';

export default function ProfilePage() {
  const { user, loading } = useCurrentUser();

  if (loading) {
    return (
      <div className="py-16 text-center text-sm text-gray-500">Loading profile…</div>
    );
  }

  if (!user) return null;

  const fullName = user.admin_full_name || 'Admin';
  const initials = fullName
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-12">
      <Link
        href="/Dashboard"
        className="inline-flex items-center gap-2 text-sm font-medium text-blue-700 hover:text-blue-800"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to dashboard
      </Link>

      <div>
        <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">Profile</h1>
        <p className="mt-1 text-sm text-gray-500">Your signed-in account details.</p>
      </div>

      <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-center gap-4 border-b border-gray-100 pb-6">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-blue-700 text-lg font-semibold text-white">
            {initials || 'CS'}
          </div>
          <div className="min-w-0">
            <h2 className="break-words text-lg font-semibold text-gray-900">{fullName}</h2>
            <p className="break-all text-sm text-gray-500">{user.admin_email}</p>
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-5 pt-6 sm:grid-cols-2">
          <ProfileField
            icon={<UserRound className="h-4 w-4" />}
            label="Name"
            value={fullName}
          />
          <ProfileField
            icon={<Mail className="h-4 w-4" />}
            label="Email"
            value={user.admin_email}
          />
          <ProfileField
            icon={<Building2 className="h-4 w-4" />}
            label="Company"
            value={user.company_name || '—'}
          />
          <ProfileField
            icon={<ShieldCheck className="h-4 w-4" />}
            label="Role"
            value={user.role || '—'}
          />
        </dl>
      </section>
    </div>
  );
}

function ProfileField({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span className="mt-0.5 text-blue-700">{icon}</span>
      <div className="min-w-0">
        <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</dt>
        <dd className="mt-1 break-words text-sm font-medium text-gray-900">{value}</dd>
      </div>
    </div>
  );
}
