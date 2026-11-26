'use client';
import React, { useEffect, useState, use } from 'react';
import { TripInvoice } from '@/components/ux/TripInvoice';
import { Printer, Download, Loader, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import Sidebar from '@/components/ui/Sidebar';
import Topbar from '@/components/ui/Topbar';

export default function InvoicePage({ params }: { params: Promise<{ tripId: string }> }) {
  const resolvedParams = use(params);
  const [invoiceData, setInvoiceData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 768px)');
    const syncSidebarToViewport = () => setSidebarOpen(desktop.matches);
    syncSidebarToViewport();
    desktop.addEventListener('change', syncSidebarToViewport);
    return () => desktop.removeEventListener('change', syncSidebarToViewport);
  }, []);

  useEffect(() => {
    const fetchInvoice = async () => {
      try {
        const response = await fetch(`/api/invoice/${resolvedParams.tripId}`);
        if (response.ok) {
          const data = await response.json();
          setInvoiceData(data);
        } else {
          setError('Invoice not found');
        }
      } catch {
        setError('Failed to load invoice');
      } finally {
        setLoading(false);
      }
    };
    fetchInvoice();
  }, [resolvedParams.tripId]);

  const handlePrint = () => window.print();

  const invoiceContent = loading ? (
    <div className="min-h-[calc(100vh-5rem)] flex items-center justify-center">
      <Loader className="w-8 h-8 animate-spin" style={{ color: '#2563EB' }} />
    </div>
  ) : error || !invoiceData ? (
    <div className="min-h-[calc(100vh-5rem)] flex flex-col items-center justify-center gap-4">
      <p className="text-gray-500">{error || 'Invoice not found'}</p>
      <Link href="/Dashboard/Trip" className="text-blue-600 hover:underline text-sm">
        ← Back to Trips
      </Link>
    </div>
  ) : (
    <>
      {/* Action bar - hidden on print */}
      <div className="no-print max-w-3xl mx-auto mb-5 px-4 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/Dashboard/Trip"
          className="flex items-center gap-2 text-sm font-medium hover:underline"
          style={{ color: '#5A6C7D' }}
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Trips
        </Link>

        <div className="flex flex-wrap gap-3">
          <button
            onClick={handlePrint}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-white font-medium shadow-sm hover:shadow-md transition-all text-sm"
            style={{ background: 'linear-gradient(135deg, #2563EB 0%, #1E40AF 100%)' }}
          >
            <Printer className="w-4 h-4" />
            Print
          </button>
          <button
            onClick={handlePrint}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg font-medium shadow-sm hover:shadow-md transition-all text-sm"
            style={{ border: '1px solid #2563EB', color: '#2563EB' }}
            title="Use browser's Print → Save as PDF"
          >
            <Download className="w-4 h-4" />
            Download PDF
          </button>
        </div>
      </div>

      <TripInvoice data={invoiceData} />

      {/* PDF hint */}
      <p className="no-print text-center text-xs mt-4" style={{ color: '#9CA3AF' }}>
        To save as PDF: Click Print → choose "Save as PDF" as destination
      </p>
    </>
  );

  return (
    <>
      {/* Print-specific styles */}
      <style>{`
        @media print {
          .no-print { display: none !important; }
          body { margin: 0; }
          #invoice-content { box-shadow: none !important; }
          .invoice-shell-main { margin: 0 !important; padding: 0 !important; }
        }
      `}</style>

      <div className="min-h-screen min-w-0 bg-[#F8F9FA]">
        <div className="no-print">
          <Topbar sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} user={null} />
          {sidebarOpen && (
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setSidebarOpen(false)}
              className="fixed inset-0 top-16 z-30 bg-black/30 md:hidden"
            />
          )}
          <Sidebar sidebarOpen={sidebarOpen} onNavigate={() => {
            if (window.innerWidth < 768) setSidebarOpen(false);
          }} />
        </div>
        <main
          className={`invoice-shell-main dashboard-content min-w-0 max-w-full px-4 pt-20 transition-all duration-300 md:px-8 ${
            sidebarOpen ? 'md:ml-52' : 'md:ml-16'
          }`}
        >
          <div className="py-8">{invoiceContent}</div>
        </main>
      </div>
    </>
  );
}
