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
        @page { size: A4; margin: 6mm; }
        @media print {
          .no-print { display: none !important; }
          html, body {
            width: 100% !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #fff !important;
          }
          .invoice-shell-main {
            width: 100% !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .invoice-shell-main > div { padding: 0 !important; }
          #invoice-content {
            width: 100% !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
            box-sizing: border-box !important;
            font-size: 9.5px !important;
            line-height: 1.25 !important;
            break-inside: avoid;
            page-break-inside: avoid;
          }
          #invoice-content .invoice-header { padding: 8px 14px !important; }
          #invoice-content .invoice-body { padding: 10px 14px !important; }
          #invoice-content .invoice-cards,
          #invoice-content .invoice-route,
          #invoice-content .invoice-distance,
          #invoice-content .invoice-metrics,
          #invoice-content .invoice-charges,
          #invoice-content .invoice-notes { margin-bottom: 6px !important; }
          #invoice-content .invoice-qr { margin-bottom: 0 !important; }
          #invoice-content .invoice-cards { gap: 8px !important; }
          #invoice-content .invoice-cards > div,
          #invoice-content .invoice-route,
          #invoice-content .invoice-metrics,
          #invoice-content .invoice-qr { padding: 6px 8px !important; }
          #invoice-content .invoice-cards > div { padding: 7px 9px !important; }
          #invoice-content .invoice-route { gap: 10px !important; }
          #invoice-content .invoice-metrics { gap: 5px !important; }
          #invoice-content .invoice-charges { width: 100% !important; }
          #invoice-content .invoice-charges table {
            display: table !important;
            width: 100% !important;
            min-width: 100% !important;
            table-layout: fixed !important;
            margin-bottom: 0 !important;
          }
          #invoice-content .invoice-charges th,
          #invoice-content .invoice-charges td { padding: 4px 7px !important; }
          #invoice-content .invoice-header img { width: 52px !important; height: 52px !important; }
          #invoice-content .invoice-qr img { width: 74px !important; height: 74px !important; }
          #invoice-content .invoice-notes { padding: 7px 10px !important; font-size: 9.5px !important; line-height: 1.3 !important; }
          #invoice-content .invoice-footer { padding-top: 6px !important; }
          #invoice-content .invoice-footer > div:last-child > div:first-child { height: 18px !important; }
          #invoice-content .invoice-footer > div:last-child { min-width: 140px !important; }
          #invoice-content tr { break-inside: avoid; page-break-inside: avoid; }
          .invoice-table-scroll { overflow: visible !important; }
        }
        @media screen and (max-width: 640px) {
          #invoice-content .invoice-header-row { flex-direction: column !important; }
          #invoice-content .invoice-header-brand { justify-content: center; }
          #invoice-content .invoice-header-meta { text-align: center !important; }
          #invoice-content .invoice-status { margin-top: 6px !important; }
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
