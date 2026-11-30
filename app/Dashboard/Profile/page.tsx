'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Building2, Mail, ShieldCheck, UserRound, Pencil, X, Check } from 'lucide-react';
import { useCurrentUser } from '@/hooks/useCurrentUser';

export default function ProfilePage() {
  const { user, loading } = useCurrentUser();
  const [gstNumber, setGstNumber] = useState('');
  const [editingGst, setEditingGst] = useState(false);
  const [savingGst, setSavingGst] = useState(false);
  const [gstError, setGstError] = useState('');
  const [gstSaved, setGstSaved] = useState(false);

  useEffect(() => {
    setGstNumber(user?.gst_number || '');
  }, [user?.gst_number]);

  const saveGstNumber = async () => {
    setSavingGst(true);
    setGstError('');
    setGstSaved(false);
    try {
      const response = await fetch('/api/auth/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ gstNumber }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to save GSTIN');
      setGstNumber(data.user.gstNumber || '');
      setEditingGst(false);
      setGstSaved(true);
    } catch (error) {
      setGstError(error instanceof Error ? error.message : 'Failed to save GSTIN');
    } finally {
      setSavingGst(false);
    }
  };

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
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 text-blue-700"><Building2 className="h-4 w-4" /></span>
            <div className="min-w-0 flex-1">
              <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">GSTIN</dt>
              {editingGst ? (
                <div className="mt-1 space-y-2">
                  <input
                    type="text"
                    value={gstNumber}
                    onChange={(event) => {
                      setGstNumber(event.target.value.toUpperCase());
                      setGstError('');
                      setGstSaved(false);
                    }}
                    maxLength={15}
                    autoComplete="off"
                    aria-label="Company GSTIN"
                    placeholder="Enter 15-character GSTIN"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm uppercase outline-none focus:border-blue-600"
                  />
                  <p className="text-xs text-gray-500">Leave blank to remove the GSTIN.</p>
                  {gstError && <p role="alert" className="text-sm text-red-600">{gstError}</p>}
                  <div className="flex gap-2">
                    <button
                      onClick={saveGstNumber}
                      disabled={savingGst}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
                    >
                      <Check className="h-4 w-4" />
                      {savingGst ? 'Saving…' : 'Save'}
                    </button>
                    <button
                      onClick={() => {
                        setGstNumber(user?.gst_number || '');
                        setGstError('');
                        setEditingGst(false);
                      }}
                      disabled={savingGst}
                      className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 disabled:opacity-50"
                    >
                      <X className="h-4 w-4" />
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <dd className="break-all text-sm font-medium text-gray-900">{user.gst_number || '—'}</dd>
                  <button
                    onClick={() => {
                      setGstError('');
                      setGstSaved(false);
                      setEditingGst(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800"
                  >
                    <Pencil className="h-3 w-3" />
                    {user.gst_number ? 'Edit' : 'Add GSTIN'}
                  </button>
                  {gstSaved && <span className="text-xs text-green-700">Saved</span>}
                </div>
              )}
            </div>
          </div>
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
