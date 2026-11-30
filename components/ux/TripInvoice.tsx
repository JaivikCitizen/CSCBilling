'use client';
import React from 'react';
import Image from 'next/image';
import {
  GST_EXEMPT_ADDITIONAL_SERVICE_IDS,
  getTripAmountDue,
  getTripGstTaxableAmount,
} from '@/lib/tripPricing';

interface AdditionalService {
  id: string;
  name: string;
  price: number;
  quantity?: number;
  rate?: number;
}

interface CompanyInfo {
  name: string;
  gstin: string;
  address: string;
  city: string;
  state: string;
  phone: string;
  email: string;
}

interface InvoiceData {
  invoiceNo: string;
  date: string;
  endDate?: string;
  customerName: string;
  customerPhone: string;
  tripType?: 'One Way' | 'Round Trip' | 'Local' | 'Hourly';
  pickup: string;
  dropoff: string;
  startOdometer?: number;
  endOdometer?: number;
  startTime?: string;
  endTime?: string;
  distanceKm: number;
  ratePerKm: number;
  distanceCost?: number;
  standbyMinutes?: number;
  waitingCost?: number;
  discount?: number;
  discountRate?: number;
  subtotal?: number;
  taxAmount?: number;
  clientPaidToDriver?: number;
  totalFare?: number;
  gstRate?: number;
  vehicle?: { model: string; number: string };
  driverName?: string;
  additionalServices?: AdditionalService[];
  tripStatus?: string;
  paymentMethod?: string;
  paymentStatus?: string;
  onlineMethod?: string | null;
  cashAmount?: number;
  onlineAmount?: number;
  company?: CompanyInfo | null;
  upiPaid?: number;
  notes?: string[];
}

export function TripInvoice({ data }: { data: InvoiceData }) {
  /* ---- Calculations (Unchanged) ---- */
  const servicesCost = (data.additionalServices || []).reduce((s, a) => s + (a.price || 0), 0);
  const standbyCharges = data.waitingCost ?? (data.standbyMinutes || 0) * 2;
  const clientPaidToDriver = Number(data.clientPaidToDriver) || 0;
  const hasStoredFare = typeof data.totalFare === 'number'
    && Number.isFinite(data.totalFare)
    && (data.totalFare > 0 || clientPaidToDriver > 0);
  const hasItemizedCosts = (data.distanceCost ?? 0) > 0 || standbyCharges > 0 || servicesCost > 0;
  const flatFare = hasStoredFare && !hasItemizedCosts;
  const discountAmount = Number(data.discount) || 0;
  const subtotal = data.subtotal ?? (flatFare
    ? data.totalFare! + clientPaidToDriver + discountAmount - (data.taxAmount || 0)
    : (data.distanceCost ?? data.distanceKm * data.ratePerKm) + standbyCharges + servicesCost);
  const distanceAmount = flatFare
    ? subtotal
    : data.distanceCost ?? (hasStoredFare ? Math.max(0, subtotal - standbyCharges - servicesCost) : data.distanceKm * data.ratePerKm);
  const afterDiscount = subtotal - discountAmount;
  const taxableValue = getTripGstTaxableAmount(
    subtotal,
    discountAmount,
    data.additionalServices || [],
  );

  const gstRate = data.gstRate || 0;
  const totalGst = data.taxAmount ?? (taxableValue * gstRate) / 100;
  const allServices = data.additionalServices || [];
  const taxableServices = allServices.filter((svc) => !GST_EXEMPT_ADDITIONAL_SERVICE_IDS.has(svc.id));
  const gstExemptServices = allServices.filter((svc) => GST_EXEMPT_ADDITIONAL_SERVICE_IDS.has(svc.id));
  const splitExemptServices = gstExemptServices.length > 0 && (gstRate > 0 || discountAmount > 0);
  const gstExemptTotal = gstExemptServices.reduce(
    (sum, svc) => sum + (Number(svc.price) || (Number(svc.rate ?? svc.price) || 0) * (Number(svc.quantity) || 1)),
    0,
  );
  const displayedSubtotal = splitExemptServices
    ? Math.max(0, subtotal - gstExemptTotal)
    : subtotal;
  const mainServices = splitExemptServices ? taxableServices : allServices;
  const grandTotal = hasStoredFare
    ? data.totalFare!
    : getTripAmountDue(afterDiscount + totalGst, clientPaidToDriver);
  const totalBeforeClientPayment = grandTotal + clientPaidToDriver;
  const balanceDue = data.paymentStatus?.toLowerCase() === 'paid' ? 0 : grandTotal;

  const fmt = (n: number) =>
    '₹' + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const paymentMethodLabel = data.paymentMethod === 'mixed'
    ? `CASH + ONLINE (${(data.onlineMethod || 'UPI').toUpperCase()})`
    : ['upi', 'card', 'wallet'].includes(data.paymentMethod || '')
      ? `ONLINE (${(data.paymentMethod || '').toUpperCase()})`
      : (data.paymentMethod || '').toUpperCase();

  const dateStr = data.date
    ? new Date(data.date).toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' })
    : '';
  const endDateStr = data.endDate
    ? new Date(data.endDate).toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' })
    : dateStr;
  const tripStatus = data.tripStatus?.trim();
  const tripStatusKey = tripStatus?.toLowerCase();

  const statusBadgeStyle = tripStatusKey === 'completed'
    ? { bg: '#ECFDF5', text: '#059669', border: '#A7F3D0' }
    : tripStatusKey === 'cancelled'
      ? { bg: '#FEF2F2', text: '#DC2626', border: '#FECACA' }
      : { bg: '#FFFBEB', text: '#D97706', border: '#FDE68A' };

  const paymentBadgeStyle = data.paymentStatus?.toLowerCase() === 'paid'
    ? { bg: '#ECFDF5', text: '#059669', border: '#A7F3D0' }
    : { bg: '#FEF2F2', text: '#DC2626', border: '#FECACA' };

  const numericDistanceKm = Number(data.distanceKm);
  const distanceKmLabel = Number.isFinite(numericDistanceKm)
    ? numericDistanceKm.toFixed(2)
    : '0.00';

  const parseTimeMinutes = (value?: string) => {
    const match = value?.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?$/i);
    if (!match) return null;
    let hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (minutes > 59 || hours > 23) return null;
    if (match[3]?.toLowerCase() === 'pm' && hours < 12) hours += 12;
    if (match[3]?.toLowerCase() === 'am' && hours === 12) hours = 0;
    return hours * 60 + minutes;
  };

  const formatTime = (value?: string) => {
    const minutes = parseTimeMinutes(value);
    if (minutes == null) return value || '—';
    const hours = Math.floor(minutes / 60);
    const hour12 = hours % 12 || 12;
    return `${hour12}:${String(minutes % 60).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`;
  };

  const formatExtraHours = (hours: number) => {
    const totalMinutes = Math.round(hours * 60);
    const wholeHours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return minutes === 0
      ? `${wholeHours} hr${wholeHours === 1 ? '' : 's'}`
      : `${wholeHours} hr ${minutes} min`;
  };

  const dateTimeMinutes = (dateValue: string | undefined, timeValue: string | undefined) => {
    const timeMinutes = parseTimeMinutes(timeValue);
    const date = dateValue ? new Date(dateValue) : null;
    if (timeMinutes == null || !date || Number.isNaN(date.getTime())) return null;
    date.setHours(Math.floor(timeMinutes / 60), timeMinutes % 60, 0, 0);
    return Math.floor(date.getTime() / 60000);
  };

  const startDateTime = dateTimeMinutes(data.date, data.startTime);
  const endDateTime = dateTimeMinutes(data.endDate, data.endTime);
  const durationMinutes = startDateTime != null && endDateTime != null && endDateTime >= startDateTime
    ? endDateTime - startDateTime
    : null;

  /* ---- Row counter ---- */
  let rowNo = 0;
  const nextRow = () => ++rowNo;

  const renderServiceRow = (svc: AdditionalService, idx: number, isExemptSection = false) => {
    const quantity = Number(svc.quantity) || (svc.id === 'fuel-charge' ? 0 : 1);
    const rate = Number(svc.rate ?? svc.price) || 0;
    const isHourlyCharge = svc.id === 'extra-hours';
    const isFuelCharge = svc.id === 'fuel-charge';
    const amount = Number(svc.price) || rate * quantity;
    return (
      <tr
        key={svc.id}
        style={{
          background: isExemptSection ? '#FFFBEB' : idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF',
          borderBottom: '1px solid #F1F5F9',
        }}
      >
        <td style={{ padding: '10px 12px', fontSize: '12px', color: '#64748B', fontWeight: '600' }}>{nextRow()}</td>
        <td style={{ padding: '10px 12px', fontSize: '12.5px', fontWeight: '600', color: '#0F172A' }}>
          {svc.name}
          {isExemptSection && (
            <span style={{ marginLeft: '6px', fontSize: '10px', fontWeight: '600', color: '#92400E', background: '#FEF3C7', padding: '1px 6px', borderRadius: '4px' }}>
              No GST / No Discount
            </span>
          )}
        </td>
        <td style={{ padding: '10px 12px', fontSize: '11.5px', color: '#64748B' }}>996421</td>
        <td style={{ padding: '10px 12px', textAlign: 'center', fontSize: '12px', color: '#334155' }}>
          {isHourlyCharge
            ? formatExtraHours(quantity)
            : isFuelCharge ? `${quantity.toFixed(2)} L` : quantity}
        </td>
        <td style={{ padding: '10px 12px', textAlign: 'center', fontSize: '12px', color: '#334155' }}>
          {fmt(rate)}{isHourlyCharge ? '/hr' : isFuelCharge ? '/L' : ''}
        </td>
        <td style={{ padding: '10px 12px', textAlign: 'right', fontSize: '12.5px', fontWeight: '700', color: '#0F172A' }}>
          {isExemptSection ? `+${fmt(amount)}` : fmt(amount)}
        </td>
      </tr>
    );
  };

  return (
    <div
      id="invoice-content"
      className="max-w-3xl mx-auto bg-white overflow-hidden"
      style={{
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        fontSize: '13px',
        color: '#0F172A',
        borderRadius: '14px',
        border: '1px solid #E2E8F0',
        boxShadow: '0 10px 30px -5px rgba(15, 23, 42, 0.08)',
      }}
    >
      {/* Top Accent Bar */}
      <div style={{ height: '6px', background: 'linear-gradient(90deg, #0F172A 0%, #1E40AF 60%, #2563EB 100%)' }} />

      {/* ===== HEADER ===== */}
      <div
        className="invoice-header"
        style={{
          background: '#FFFFFF',
          borderBottom: '1px solid #E2E8F0',
          padding: '24px 32px 20px',
        }}
      >
        <div
          className="invoice-header-row"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '24px',
          }}
        >
          {/* Brand Info */}
          <div className="invoice-header-brand" style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', flex: '1 1 auto', minWidth: 0 }}>
            <div
              style={{
                width: '68px',
                height: '68px',
                borderRadius: '12px',
                border: '1px solid #E2E8F0',
                background: '#F8FAFC',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '6px',
                flexShrink: 0,
              }}
            >
              <Image
                src="/logo2.png"
                alt="CSC Travels logo"
                width={64}
                height={64}
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            </div>

            <div style={{ minWidth: 0 }}>
              <h1 style={{ color: '#0F172A', fontSize: '18px', fontWeight: '800', letterSpacing: '-0.02em', margin: 0, lineHeight: 1.25 }}>
                CSC TRAVELS SERVICES PRIVATE LIMITED
              </h1>
              <p style={{ color: '#475569', fontSize: '10.5px', lineHeight: 1.55, margin: '6px 0 0' }}>
                Floor No.: G, Building No./Flat No.: A, A P Villa, Road Number 8
                <br />Nearby Landmark: Near SBI ATM, District: Patna, State: Bihar — 800026
              </p>
              {data.company?.gstin && (
                <div
                  style={{
                    display: 'inline-block',
                    marginTop: '6px',
                    background: '#F1F5F9',
                    border: '1px solid #CBD5E1',
                    color: '#0F172A',
                    fontSize: '10px',
                    fontWeight: '700',
                    padding: '2px 8px',
                    borderRadius: '4px',
                    letterSpacing: '0.03em',
                  }}
                >
                  GSTIN: {data.company.gstin}
                </div>
              )}
            </div>
          </div>

          {/* Invoice Meta */}
          <div className="invoice-header-meta" style={{ textAlign: 'right', flex: '0 0 auto' }}>
            <div
              style={{
                display: 'inline-block',
                background: '#EFF6FF',
                color: '#1D4ED8',
                border: '1px solid #BFDBFE',
                fontSize: '12px',
                fontWeight: '800',
                letterSpacing: '0.08em',
                padding: '4px 12px',
                borderRadius: '6px',
              }}
            >
              {gstRate > 0 ? 'TAX INVOICE' : 'TRIP INVOICE'}
            </div>

            <div style={{ marginTop: '10px', fontSize: '11.5px', color: '#475569', lineHeight: 1.6 }}>
              <div>
                <span style={{ color: '#64748B' }}>Invoice No: </span>
                <span style={{ fontWeight: '700', color: '#0F172A' }}>{data.invoiceNo}</span>
              </div>
              <div>
                <span style={{ color: '#64748B' }}>Invoice Date: </span>
                <span style={{ fontWeight: '600', color: '#0F172A' }}>{dateStr}</span>
              </div>
            </div>

            {tripStatus && (
              <div style={{ marginTop: '8px' }}>
                <span
                  className="invoice-status"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    background: statusBadgeStyle.bg,
                    color: statusBadgeStyle.text,
                    border: `1px solid ${statusBadgeStyle.border}`,
                    fontSize: '10px',
                    fontWeight: '700',
                    padding: '2px 9px',
                    borderRadius: '999px',
                    letterSpacing: '0.04em',
                  }}
                >
                  <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: statusBadgeStyle.text }} />
                  {tripStatus.toUpperCase()}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ===== BODY ===== */}
      <div className="invoice-body" style={{ padding: '24px 32px 28px' }}>
        {/* ===== BILLED TO + TRIP DETAILS ===== */}
        <div
          className="invoice-cards"
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1.15fr',
            gap: '16px',
            marginBottom: '18px',
          }}
        >
          {/* Billed To Card */}
          <div
            style={{
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: '10px',
              padding: '14px 16px',
            }}
          >
            <div style={{ fontWeight: '700', fontSize: '10px', color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '8px' }}>
              Billed To
            </div>
            <div style={{ fontWeight: '700', fontSize: '15px', color: '#0F172A' }}>{data.customerName}</div>
            {data.customerPhone && (
              <div style={{ color: '#475569', marginTop: '4px', fontSize: '12px', fontWeight: '500' }}>
                Phone: <span style={{ color: '#0F172A' }}>{data.customerPhone}</span>
              </div>
            )}
          </div>

          {/* Trip & Payment Details Card */}
          <div
            style={{
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: '10px',
              padding: '14px 16px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontWeight: '700', fontSize: '10px', color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                Trip & Payment Info
              </span>
              {data.paymentStatus && (
                <span
                  style={{
                    background: paymentBadgeStyle.bg,
                    color: paymentBadgeStyle.text,
                    border: `1px solid ${paymentBadgeStyle.border}`,
                    fontSize: '9.5px',
                    fontWeight: '700',
                    padding: '1px 8px',
                    borderRadius: '999px',
                    letterSpacing: '0.04em',
                  }}
                >
                  {data.paymentStatus.toUpperCase()}
                </span>
              )}
            </div>

            <div style={{ fontSize: '12px', lineHeight: '1.65', color: '#334155' }}>
              {data.tripType && (
                <div><span style={{ color: '#64748B' }}>Trip Type:</span> <strong style={{ color: '#0F172A' }}>{data.tripType}</strong></div>
              )}
              {data.vehicle && (
                <div><span style={{ color: '#64748B' }}>Vehicle:</span> <strong style={{ color: '#0F172A' }}>{data.vehicle.model}</strong> ({data.vehicle.number})</div>
              )}
              {data.driverName && (
                <div><span style={{ color: '#64748B' }}>Driver:</span> <strong style={{ color: '#0F172A' }}>{data.driverName}</strong></div>
              )}
              {data.paymentMethod && (
                <div><span style={{ color: '#64748B' }}>Payment Mode:</span> <strong style={{ color: '#0F172A' }}>{paymentMethodLabel}</strong></div>
              )}
              {data.paymentMethod === 'mixed' && (
                <div style={{ fontSize: '11px', color: '#475569' }}>
                  Split: Cash <strong>{fmt(data.cashAmount || 0)}</strong> + Online <strong>{fmt(data.onlineAmount || 0)}</strong>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ===== ROUTE BANNER ===== */}
        <div
          className="invoice-route"
          style={{
            background: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: '10px',
            padding: '14px 18px',
            marginBottom: '16px',
            display: 'flex',
            alignItems: 'center',
            gap: '20px',
          }}
        >
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '10px', fontWeight: '700', color: '#059669', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#10B981' }} />
              Pickup Location
            </div>
            <div style={{ fontWeight: '600', fontSize: '12.5px', color: '#0F172A', marginTop: '4px' }}>{data.pickup}</div>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0 8px',
            }}
          >
            <span style={{ color: '#94A3B8', fontSize: '18px', lineHeight: 1 }}>→</span>
            {data.distanceKm > 0 && (
              <span
                className="invoice-distance"
                style={{
                  marginTop: '4px',
                  fontSize: '10px',
                  fontWeight: '700',
                  color: '#1E40AF',
                  background: '#EFF6FF',
                  padding: '2px 8px',
                  borderRadius: '999px',
                  whiteSpace: 'nowrap',
                }}
              >
                {distanceKmLabel} km
              </span>
            )}
          </div>

          <div style={{ flex: 1, textAlign: 'right' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '10px', fontWeight: '700', color: '#DC2626', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Drop Location
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#EF4444' }} />
            </div>
            <div style={{ fontWeight: '600', fontSize: '12.5px', color: '#0F172A', marginTop: '4px' }}>{data.dropoff}</div>
          </div>
        </div>

        {/* ===== TRIP METRICS GRID ===== */}
        <div
          className="invoice-metrics"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: '10px',
            marginBottom: '22px',
            padding: '12px 14px',
            background: '#F8FAFC',
            border: '1px solid #E2E8F0',
            borderRadius: '10px',
          }}
        >
          {[
            ['Start Date', dateStr],
            ['End Date', endDateStr],
            ['Start Time', formatTime(data.startTime)],
            ['End Time', formatTime(data.endTime)],
            ['KM Start', data.startOdometer != null ? `${data.startOdometer} km` : '—'],
            ['KM End', data.endOdometer != null ? `${data.endOdometer} km` : '—'],
            ['Total Distance', `${distanceKmLabel} km`],
            ['Total Duration', durationMinutes == null ? '—' : `${Math.floor(durationMinutes / 60)}h ${durationMinutes % 60}m`],
          ].map(([label, value]) => (
            <div
              key={label}
              style={{
                background: '#FFFFFF',
                border: '1px solid #E2E8F0',
                borderRadius: '7px',
                padding: '8px 10px',
              }}
            >
              <div style={{ fontSize: '9.5px', color: '#64748B', textTransform: 'uppercase', fontWeight: '700', letterSpacing: '0.04em' }}>
                {label}
              </div>
              <div style={{ fontSize: '12px', fontWeight: '700', color: '#0F172A', marginTop: '2px' }}>
                {value}
              </div>
            </div>
          ))}
        </div>

        {/* ===== CHARGES TABLE ===== */}
        <div
          className="invoice-table-scroll invoice-charges"
          style={{
            width: '100%',
            minWidth: 0,
            border: '1px solid #E2E8F0',
            borderRadius: '10px',
            overflow: 'hidden',
            marginBottom: '20px',
          }}
        >
          <table style={{ width: '100%', minWidth: '100%', tableLayout: 'fixed', borderCollapse: 'collapse' }}>
            <colgroup>
              <col style={{ width: '6%' }} />
              <col style={{ width: '34%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: '17%' }} />
              <col style={{ width: '15%' }} />
              <col style={{ width: '16%' }} />
            </colgroup>
            <thead>
              <tr style={{ background: '#0F172A', color: '#FFFFFF' }}>
                <th style={{ padding: '11px 12px', textAlign: 'left', fontSize: '10.5px', fontWeight: '700', letterSpacing: '0.04em' }}>#</th>
                <th style={{ padding: '11px 12px', textAlign: 'left', fontSize: '10.5px', fontWeight: '700', letterSpacing: '0.04em' }}>PARTICULARS</th>
                <th style={{ padding: '11px 12px', textAlign: 'left', fontSize: '10.5px', fontWeight: '700', letterSpacing: '0.04em' }}>SAC</th>
                <th style={{ padding: '11px 12px', textAlign: 'center', fontSize: '10.5px', fontWeight: '700', letterSpacing: '0.04em' }}>QTY / UNIT</th>
                <th style={{ padding: '11px 12px', textAlign: 'center', fontSize: '10.5px', fontWeight: '700', letterSpacing: '0.04em' }}>RATE</th>
                <th style={{ padding: '11px 12px', textAlign: 'right', fontSize: '10.5px', fontWeight: '700', letterSpacing: '0.04em' }}>AMOUNT</th>
              </tr>
            </thead>
            <tbody>
              {/* Distance */}
              <tr style={{ background: '#FFFFFF', borderBottom: '1px solid #F1F5F9' }}>
                <td style={{ padding: '11px 12px', fontSize: '12px', color: '#64748B', fontWeight: '600' }}>{nextRow()}</td>
                <td style={{ padding: '11px 12px', fontSize: '12.5px', fontWeight: '600', color: '#0F172A' }}>{flatFare ? 'Trip Fare' : 'Distance Travel'}</td>
                <td style={{ padding: '11px 12px', fontSize: '11.5px', color: '#64748B' }}>996421</td>
                <td style={{ padding: '11px 12px', textAlign: 'center', fontSize: '12px', color: '#334155' }}>{flatFare ? '1 trip' : `${distanceKmLabel} km`}</td>
                <td style={{ padding: '11px 12px', textAlign: 'center', fontSize: '12px', color: '#334155' }}>{flatFare ? fmt(subtotal) : `₹${data.ratePerKm}/km`}</td>
                <td style={{ padding: '11px 12px', textAlign: 'right', fontSize: '12.5px', fontWeight: '700', color: '#0F172A' }}>{fmt(distanceAmount)}</td>
              </tr>

              {/* Standby */}
              {(data.standbyMinutes || 0) > 0 && (
                <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #F1F5F9' }}>
                  <td style={{ padding: '11px 12px', fontSize: '12px', color: '#64748B', fontWeight: '600' }}>{nextRow()}</td>
                  <td style={{ padding: '11px 12px', fontSize: '12.5px', fontWeight: '600', color: '#0F172A' }}>Stand-by / Waiting Charges</td>
                  <td style={{ padding: '11px 12px', fontSize: '11.5px', color: '#64748B' }}>996421</td>
                  <td style={{ padding: '11px 12px', textAlign: 'center', fontSize: '12px', color: '#334155' }}>{data.standbyMinutes} min</td>
                  <td style={{ padding: '11px 12px', textAlign: 'center', fontSize: '12px', color: '#334155' }}>₹2/min</td>
                  <td style={{ padding: '11px 12px', textAlign: 'right', fontSize: '12.5px', fontWeight: '700', color: '#0F172A' }}>{fmt(standbyCharges)}</td>
                </tr>
              )}

              {/* Additional services */}
              {mainServices.map((svc, idx) => renderServiceRow(svc, idx, false))}

              {/* Subtotal */}
              <tr style={{ background: '#F8FAFC', borderTop: '1.5px solid #CBD5E1' }}>
                <td colSpan={5} style={{ padding: '9px 12px', textAlign: 'right', fontWeight: '600', fontSize: '12px', color: '#475569' }}>
                  {splitExemptServices ? 'Fare Subtotal' : 'Subtotal'}
                </td>
                <td style={{ padding: '9px 12px', textAlign: 'right', fontWeight: '700', fontSize: '12.5px', color: '#0F172A' }}>
                  {fmt(displayedSubtotal)}
                </td>
              </tr>

              {/* Discount */}
              {(data.discount || 0) > 0 && (
                <tr style={{ background: '#FFFFFF' }}>
                  <td colSpan={5} style={{ padding: '8px 12px', textAlign: 'right', fontSize: '12px', color: '#DC2626', fontWeight: '500' }}>
                    Discount received{data.discountRate ? ` @ ${data.discountRate}%` : ''}
                  </td>
                  <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: '600', fontSize: '12px', color: '#DC2626' }}>
                    -{fmt(data.discount || 0)}
                  </td>
                </tr>
              )}

              {/* Taxable Value */}
              {(data.discount || 0) > 0 && gstRate > 0 && (
                <tr style={{ background: '#F8FAFC' }}>
                  <td colSpan={5} style={{ padding: '8px 12px', textAlign: 'right', fontWeight: '600', fontSize: '12px', color: '#475569' }}>
                    Taxable Value
                  </td>
                  <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: '700', fontSize: '12px', color: '#0F172A' }}>
                    {fmt(taxableValue)}
                  </td>
                </tr>
              )}

              {/* GST */}
              {gstRate > 0 && (
                <tr style={{ background: '#EFF6FF' }}>
                  <td colSpan={5} style={{ padding: '8px 12px', textAlign: 'right', fontWeight: '600', fontSize: '12px', color: '#1E40AF' }}>
                    GST ({gstRate}%)
                  </td>
                  <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: '700', fontSize: '12px', color: '#1E40AF' }}>
                    +{fmt(totalGst)}
                  </td>
                </tr>
              )}

              {/* Non-Discountable / GST-Exempt Charges (shown directly without add/minus) */}
              {splitExemptServices && gstExemptServices.map((svc, idx) => renderServiceRow(svc, idx, true))}

              {/* Grand Total (Total Trip Fare) */}
              <tr style={{ background: '#F8FAFC', borderTop: '1px solid #CBD5E1' }}>
                <td colSpan={5} style={{ padding: '9px 12px', textAlign: 'right', fontWeight: '700', fontSize: '12px', color: '#334155' }}>
                  Grand Total (Total Trip Fare)
                </td>
                <td style={{ padding: '9px 12px', textAlign: 'right', fontWeight: '700', fontSize: '12.5px', color: '#0F172A' }}>
                  {fmt(totalBeforeClientPayment)}
                </td>
              </tr>

              {/* Paid to driver */}
              {clientPaidToDriver > 0 && (
                <tr style={{ background: '#FFFFFF' }}>
                  <td colSpan={5} style={{ padding: '8px 12px', textAlign: 'right', fontSize: '12px', color: '#64748B' }}>
                    Less: Paid to driver
                  </td>
                  <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: '600', fontSize: '12px', color: '#DC2626' }}>
                    -{fmt(clientPaidToDriver)}
                  </td>
                </tr>
              )}

              {/* Net Payable */}
              <tr style={{ background: balanceDue === 0 ? '#ECFDF5' : '#EFF6FF', borderTop: '1.5px solid #94A3B8' }}>
                <td colSpan={5} style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '800', fontSize: '12.5px', color: balanceDue === 0 ? '#166534' : '#1E3A8A' }}>
                  {balanceDue === 0 ? 'NET PAYABLE (PAID)' : 'NET PAYABLE (AMOUNT TO PAY)'}
                </td>
                <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '800', fontSize: '14px', color: balanceDue === 0 ? '#15803D' : '#1E40AF' }}>
                  {fmt(balanceDue)}
                </td>
              </tr>

              {/* Amount to Pay & QR Summary Box */}
              <tr
                style={{
                  background: balanceDue === 0
                    ? 'linear-gradient(135deg, #ECFDF5 0%, #F8FAFC 100%)'
                    : 'linear-gradient(135deg, #DBEAFE 0%, #EFF6FF 55%, #F8FAFC 100%)',
                  borderTop: `2.5px solid ${balanceDue === 0 ? '#16A34A' : '#1E40AF'}`,
                }}
              >
                <td colSpan={3} style={{ padding: '16px 20px', textAlign: 'left', verticalAlign: 'middle' }}>
                  <div
                    style={{
                      display: 'inline-block',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      background: '#FFFFFF',
                      border: `1.5px solid ${balanceDue === 0 ? '#86EFAC' : '#93C5FD'}`,
                      boxShadow: '0 2px 8px rgba(15, 23, 42, 0.06)',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '10.5px',
                        fontWeight: '800',
                        color: balanceDue === 0 ? '#15803D' : '#1E40AF',
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                      }}
                    >
                      {balanceDue === 0 ? 'Payment Settled (Balance Due)' : 'Amount to Pay (Net Payable)'}
                    </div>
                    <div
                      style={{
                        fontSize: '26px',
                        fontWeight: '900',
                        color: balanceDue === 0 ? '#166534' : '#0F172A',
                        marginTop: '2px',
                        letterSpacing: '-0.02em',
                        lineHeight: 1.15,
                      }}
                    >
                      {fmt(balanceDue)}
                    </div>
                    <div
                      style={{
                        marginTop: '8px',
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '6px',
                        fontSize: '11px',
                        fontWeight: '600',
                        color: '#475569',
                      }}
                    >
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: '5px',
                          background: '#F1F5F9',
                          color: '#334155',
                        }}
                      >
                        Grand Total: {fmt(totalBeforeClientPayment)}
                      </span>
                      {clientPaidToDriver > 0 && (
                        <span
                          style={{
                            padding: '2px 8px',
                            borderRadius: '5px',
                            background: '#FEF2F2',
                            color: '#DC2626',
                          }}
                        >
                          Paid to Driver: -{fmt(clientPaidToDriver)}
                        </span>
                      )}
                    </div>
                  </div>
                </td>

                <td colSpan={3} style={{ padding: '12px 18px', textAlign: 'right', verticalAlign: 'middle' }}>
                  <div
                    className="invoice-qr"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '12px',
                      background: '#FFFFFF',
                      padding: '8px 12px',
                      borderRadius: '10px',
                      border: '1px solid #CBD5E1',
                    }}
                  >
                    <Image
                      src="/scanner.jpeg"
                      alt="Scan to pay"
                      width={1410}
                      height={1392}
                      unoptimized
                      style={{ width: '96px', height: '96px', objectFit: 'contain', borderRadius: '6px' }}
                    />
                    <div style={{ textAlign: 'left' }}>
                      <div style={{ color: '#15803D', fontWeight: '800', fontSize: '12px', letterSpacing: '0.04em' }}>
                        SCAN TO PAY
                      </div>
                      <div style={{ color: '#64748B', fontSize: '10px', marginTop: '2px', lineHeight: 1.4 }}>
                        UPI / QR Instant
                        <br />Payment Supported
                      </div>
                    </div>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* ===== NOTES ===== */}
        <div
          className="invoice-notes"
          style={{
            background: '#F8FAFC',
            border: '1px solid #E2E8F0',
            borderRadius: '8px',
            padding: '12px 16px',
            marginBottom: '20px',
            fontSize: '11px',
            color: '#475569',
            lineHeight: '1.65',
          }}
        >
          <div style={{ fontWeight: '700', color: '#0F172A', marginBottom: '4px', fontSize: '11.5px' }}>
            Terms & Notes
          </div>
          <div>• Stand-by charges of ₹2 per minute apply after 15 minutes of waiting.</div>
          <div>• Extra-hour charges apply after 8 hours when selected.</div>
          <div>• This is a computer-generated tax invoice. No physical signature required.</div>
          {(data.notes || []).map((note, i) => <div key={i}>• {note}</div>)}
        </div>

        {/* ===== FOOTER / SIGNATURE ===== */}
        <div
          className="invoice-footer"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            paddingTop: '14px',
            borderTop: '1px solid #E2E8F0',
          }}
        >
          <div>
            {data.upiPaid && (
              <div
                style={{
                  display: 'inline-block',
                  background: '#ECFDF5',
                  border: '1px solid #A7F3D0',
                  color: '#059669',
                  fontWeight: '700',
                  fontSize: '12.5px',
                  padding: '4px 10px',
                  borderRadius: '6px',
                  marginBottom: '6px',
                }}
              >
                UPI Paid: {fmt(data.upiPaid)}
              </div>
            )}
            <div style={{ fontSize: '11px', color: '#64748B' }}>
              Subject to <strong>{data.company?.city || 'jurisdiction'}</strong> Jurisdiction
            </div>
          </div>

          <div style={{ textAlign: 'right', minWidth: '210px' }}>
            <div style={{ height: '42px' }} />
            <div style={{ borderTop: '1.5px solid #0F172A', paddingTop: '6px' }}>
              <div style={{ fontWeight: '700', fontSize: '11.5px', color: '#0F172A' }}>
                For CSC TRAVELS SERVICES PRIVATE LIMITED
              </div>
              <div style={{ fontSize: '10.5px', color: '#64748B', marginTop: '2px' }}>
                Authorised Signatory
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}