'use client';
import React, { useState } from 'react';
import { ArrowLeft, MapPin, User, Phone, Car, Calendar, Clock, DollarSign, FileText, Printer, Edit, Trash2, CheckCircle, XCircle, AlertCircle, Navigation } from 'lucide-react';
import { useParams, useRouter } from "next/navigation";
import Link from 'next/link';

function formatTripDate(value: unknown, options: Intl.DateTimeFormatOptions) {
  if (typeof value !== 'string' && typeof value !== 'number' && !(value instanceof Date)) {
    return '—';
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('en-US', { ...options, timeZone: 'Asia/Kolkata' });
}

function formatTripTime(dateValue: unknown, fallbackValue: unknown) {
  const hasTimestamp = dateValue instanceof Date
    || (typeof dateValue === 'string' && /T\d{2}:\d{2}/.test(dateValue))
    || typeof dateValue === 'number';
  if (hasTimestamp) {
    const date = new Date(dateValue as string | number | Date);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Kolkata',
      });
    }
  }
  return typeof fallbackValue === 'string' && fallbackValue ? fallbackValue : '—';
}

export default function TripDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.slug;

  // In a real app, you'd fetch this data based on the slug/ID from params

  const [trip, setTrip] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  React.useEffect(() => {
    // console.log("Trip ID:", id);
    if (!id) return;

    const fetchTrip = async () => {
      try {
        const res = await fetch(`/api/trip/report/${id}`, { cache: "no-store" });
        if (!res.ok) {
          const errorData = await res.json();
          throw new Error(errorData?.error || "Trip not found");
        }
        const data = await res.json();
        setTrip(data);
      } catch (err: any) {
        setError(err.message || "Failed to load trip");
      } finally {
        setLoading(false);
      }
    };

    fetchTrip();
  }, [id]);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const getStatusConfig = (status: string) => {
    switch (status) {
      case 'completed':
        return {
          bg: 'bg-green-50',
          text: 'text-green-700',
          border: 'border-green-200',
          icon: <CheckCircle className="w-5 h-5" />,
          label: 'Completed'
        };
      case 'ongoing':
        return {
          bg: 'bg-blue-50',
          text: 'text-blue-700',
          border: 'border-blue-200',
          icon: <Navigation className="w-5 h-5" />,
          label: 'Ongoing'
        };
      case 'pending':
        return {
          bg: 'bg-yellow-50',
          text: 'text-yellow-700',
          border: 'border-yellow-200',
          icon: <AlertCircle className="w-5 h-5" />,
          label: 'Pending'
        };
      case 'cancelled':
        return {
          bg: 'bg-red-50',
          text: 'text-red-700',
          border: 'border-red-200',
          icon: <XCircle className="w-5 h-5" />,
          label: 'Cancelled'
        };
      default:
        return {
          bg: 'bg-gray-50',
          text: 'text-gray-700',
          border: 'border-gray-200',
          icon: <AlertCircle className="w-5 h-5" />,
          label: 'Unknown'
        };
    }
  };

  // const handlePrint = () => {
  //   window.print();
  // };

  const handleEdit = () => {
    router.push(`/Dashboard/Trip?edit=${encodeURIComponent(String(id))}`);
  };

  const handleDelete = () => {
    setShowDeleteConfirm(true);
  };

  const confirmDelete = () => {
    // Delete logic
    alert('Trip deleted successfully');
    setShowDeleteConfirm(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-lg">Loading trip details...</p>
      </div>
    );
  }

  if (error || !trip) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-red-600">{error || "Trip not found"}</p>
      </div>
    );
  }
  const tripId = typeof trip.tripNumber === 'string' && trip.tripNumber !== String(trip._id)
    ? trip.tripNumber
    : '';
  const invoiceTripRef = trip.tripNumber ?? trip._id;
  const customer = trip.customer ?? {};
  const driver = trip.driver ?? {};
  const vehicle = trip.vehicle ?? {};
  const route = trip.route ?? {};
  const fare = Number(trip.fare ?? trip.charges?.totalFare ?? trip.pricing?.estimatedFare ?? 0) || 0;
  const tripDate = trip.tripDate ?? trip.timing?.tripDate ?? trip.createdAt;
  const tripTime = formatTripTime(tripDate, trip.tripTime ?? trip.timing?.startTime);
  const distance = trip.distance ?? trip.odometer?.totalKm ?? trip.route?.estimatedKm;
  const numericDistance = Number(distance);
  const distanceLabel = distance == null || distance === ''
    ? '—'
    : Number.isFinite(numericDistance) ? `${numericDistance.toFixed(2)} km` : `${distance} km`;
  const paymentMethod = trip.paymentMethod ?? trip.payment?.method ?? '—';
  const statusConfig = getStatusConfig(trip.status);

  return (

    <div className="min-h-screen" style={{ backgroundColor: '#F8F9FA' }}>
      <div className="max-w-7xl mx-auto px-4 py-8 sm:px-6">
        {/* Header */}
        <div className="mb-6">
          <button
            onClick={() => window.history.back()}
            className="flex items-center gap-2 mb-4 px-4 py-2 rounded-lg hover:bg-white transition-colors "
            style={{ color: '#5A6C7D' }}
          >
            <ArrowLeft className="w-5 h-5 hover:bg-blue-600" />
            Back to Trips
          </button>

          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3 mb-2">
                <h1 className="text-3xl font-bold" style={{ color: '#1A2332' }}>
                  {tripId || 'Trip Details'}
                </h1>
                <span className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium border ${statusConfig.bg} ${statusConfig.text} ${statusConfig.border}`}>
                  {statusConfig.icon}
                  {statusConfig.label}
                </span>
              </div>
              <p style={{ color: '#5A6C7D' }}>
                Created on {formatTripDate(trip.createdAt, {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit'
                })}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">

              {trip.status === 'completed' && (
                <Link href={`/invoice/${invoiceTripRef}`}>
                  <button className="flex items-center gap-2 px-4 py-2 rounded-lg text-white transition-all hover:shadow-md"
                    style={{ background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)' }}>
                    <FileText className="w-4 h-4" />
                    Generate Invoice
                  </button>
                </Link>
              )}
              <button
                onClick={handleEdit}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-white transition-all hover:shadow-md"
                style={{ background: 'linear-gradient(135deg, #2563EB 0%, #1E40AF 100%)' }}
              >
                <Edit className="w-4 h-4" />
                Edit Trip
              </button>
              <button
                onClick={handleDelete}
                className="p-2 rounded-lg hover:bg-red-50 transition-colors"
                style={{ border: '1px solid #EF4444', color: '#EF4444' }}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column - Main Details */}
          <div className="lg:col-span-2 space-y-6">
            {/* Route Information */}
            <div className="bg-white rounded-xl shadow-sm p-6" style={{ border: '1px solid #E5E7EB' }}>
              <h2 className="text-xl font-bold mb-4 flex items-center gap-2" style={{ color: '#1A2332' }}>
                <MapPin className="w-5 h-5" style={{ color: '#2563EB' }} />
                Route Information
              </h2>
              <div className="space-y-4">
                <div className="flex gap-4">
                  <div className="flex flex-col items-center">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: '#10B981' }}></div>
                    <div className="w-0.5 flex-1 my-2" style={{ backgroundColor: '#E5E7EB', minHeight: '40px' }}></div>
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: '#EF4444' }}></div>
                  </div>
                  <div className="flex-1 space-y-6">
                    <div>
                      <div className="text-sm font-medium mb-1" style={{ color: '#5A6C7D' }}>Pickup Location</div>
                      <div className="font-medium" style={{ color: '#1A2332' }}>{route.pickup ?? '—'}</div>
                    </div>
                    <div>
                      <div className="text-sm font-medium mb-1" style={{ color: '#5A6C7D' }}>Drop-off Location</div>
                      <div className="font-medium" style={{ color: '#1A2332' }}>{route.dropoff ?? '—'}</div>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 pt-4 border-t" style={{ borderColor: '#E5E7EB' }}>
                  <div>
                    <div className="text-sm mb-1" style={{ color: '#5A6C7D' }}>Distance</div>
                    <div className="font-semibold" style={{ color: '#1A2332' }}>{distanceLabel}</div>
                  </div>
                  <div>
                    <div className="text-sm mb-1" style={{ color: '#5A6C7D' }}>Duration</div>
                    <div className="font-semibold" style={{ color: '#1A2332' }}>{trip.duration ?? '—'}</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Customer & Driver Info */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Customer Info */}
              <div className="bg-white rounded-xl shadow-sm p-6" style={{ border: '1px solid #E5E7EB' }}>
                <h3 className="text-lg font-bold mb-4 flex items-center gap-2" style={{ color: '#1A2332' }}>
                  <User className="w-5 h-5" style={{ color: '#2563EB' }} />
                  Customer Details
                </h3>
                <div className="space-y-3">
                  <div>
                    <div className="text-sm mb-1" style={{ color: '#5A6C7D' }}>Name</div>
                    <div className="font-medium" style={{ color: '#1A2332' }}>{customer.name ?? '—'}</div>
                  </div>
                  <div>
                    <div className="text-sm mb-1" style={{ color: '#5A6C7D' }}>Phone</div>
                    <div className="flex items-center gap-2">
                      <Phone className="w-4 h-4" style={{ color: '#9CA3AF' }} />
                      <a href={customer.phone ? `tel:${customer.phone}` : undefined} className="font-medium hover:underline" style={{ color: '#2563EB' }}>
                        {customer.phone ?? '—'}
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              {/* Driver Info */}
              <div className="bg-white rounded-xl shadow-sm p-6" style={{ border: '1px solid #E5E7EB' }}>
                <h3 className="text-lg font-bold mb-4 flex items-center gap-2" style={{ color: '#1A2332' }}>
                  <User className="w-5 h-5" style={{ color: '#2563EB' }} />
                  Driver Details
                </h3>
                <div className="space-y-3">
                  <div>
                    <div className="text-sm mb-1" style={{ color: '#5A6C7D' }}>Name</div>
                    <div className="font-medium" style={{ color: '#1A2332' }}>{driver.name ?? '—'}</div>
                    <div>
                      <div className="text-sm mb-1" style={{ color: '#5A6C7D' }}>Phone</div>
                      <div className="flex items-center gap-2">
                        <Phone className="w-4 h-4" style={{ color: '#9CA3AF' }} />
                        <a href={driver.phone ? `tel:${driver.phone}` : undefined} className="font-medium hover:underline" style={{ color: '#2563EB' }}>
                          {driver.phone ?? '—'}
                        </a>
                      </div>
                    </div>
                    {/* <div className="text-sm mb-1" style={{ color: '#5A6C7D' }}>Phone</div>
                      <div className="font-medium" style={{ color: '#1A2332' }}>{driver.phone ?? '—'}</div> */}
                  </div>
                </div>
              </div>
            </div>

            {/* Additional Notes */}
            {trip.notes && (
              <div className="bg-white rounded-xl shadow-sm p-6" style={{ border: '1px solid #E5E7EB' }}>
                <h3 className="text-lg font-bold mb-3 flex items-center gap-2" style={{ color: '#1A2332' }}>
                  <FileText className="w-5 h-5" style={{ color: '#2563EB' }} />
                  Trip Notes
                </h3>
                <p style={{ color: '#5A6C7D' }}>{trip.notes}</p>
              </div>
            )}
          </div>

          {/* Right Column - Summary */}
          <div className="space-y-6">
            {/* Vehicle Info */}
            <div className="bg-white rounded-xl shadow-sm p-6" style={{ border: '1px solid #E5E7EB' }}>
              <h3 className="text-lg font-bold mb-4 flex items-center gap-2" style={{ color: '#1A2332' }}>
                <Car className="w-5 h-5" style={{ color: '#2563EB' }} />
                Vehicle Details
              </h3>
              <div className="space-y-3">
                <div>
                  <div className="text-sm mb-1" style={{ color: '#5A6C7D' }}>Model</div>
                  <div className="font-medium" style={{ color: '#1A2332' }}>{vehicle.model ?? '—'}</div>
                </div>
                <div>
                  <div className="text-sm mb-1" style={{ color: '#5A6C7D' }}>License Plate</div>
                  <div className="font-mono font-bold text-lg py-2 rounded-lg inline-block" style={{ backgroundColor: '#F8F9FA', color: '#1A2332' }}>
                    {vehicle.number ?? vehicle.plate ?? '—'}
                  </div>
                </div>
              </div>
            </div>

            {/* Trip Schedule */}
            <div className="bg-white rounded-xl shadow-sm p-6" style={{ border: '1px solid #E5E7EB' }}>
              <h3 className="text-lg font-bold mb-4" style={{ color: '#1A2332' }}>Schedule</h3>
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <Calendar className="w-5 h-5" style={{ color: '#2563EB' }} />
                  <div>
                    <div className="text-sm" style={{ color: '#5A6C7D' }}>Date</div>
                    <div className="font-medium" style={{ color: '#1A2332' }}>
                      {formatTripDate(tripDate, {
                        weekday: 'long',
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric'
                      })}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Clock className="w-5 h-5" style={{ color: '#2563EB' }} />
                  <div>
                    <div className="text-sm" style={{ color: '#5A6C7D' }}>Time</div>
                    <div className="font-medium" style={{ color: '#1A2332' }}>{tripTime}</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Payment Summary */}
            <div className="rounded-xl shadow-sm p-6" style={{ border: '2px solid #2563EB', background: 'linear-gradient(135deg, #EFF6FF 0%, #DBEAFE 100%)' }}>
              <h3 className="text-lg font-bold mb-4 flex items-center gap-2" style={{ color: '#1A2332' }}>
                <DollarSign className="w-5 h-5" style={{ color: '#2563EB' }} />
                Payment Summary
              </h3>
              <div className="space-y-3">
                <div className="flex justify-between">
                  <span style={{ color: '#5A6C7D' }}>Trip Fare</span>
                  <span className="font-semibold" style={{ color: '#1A2332' }}>₹{fare.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: '#5A6C7D' }}>Payment Method</span>
                  <span className="font-medium" style={{ color: '#1A2332' }}>{paymentMethod}</span>
                </div>
                <div className="pt-3 border-t flex justify-between items-center" style={{ borderColor: '#2563EB' }}>
                  <span className="font-bold text-lg" style={{ color: '#1A2332' }}>Total Amount</span>
                  <span className="font-bold text-2xl" style={{ color: '#2563EB' }}>₹{fare.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>

            {/* Metadata */}
            <div className="bg-white rounded-xl shadow-sm p-6" style={{ border: '1px solid #E5E7EB' }}>
              <h3 className="text-lg font-bold mb-4" style={{ color: '#1A2332' }}>Trip Metadata</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span style={{ color: '#5A6C7D' }}>Last Updated</span>
                  <span style={{ color: '#1A2332' }}>
                    {formatTripDate(trip.updatedAt, {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{ backgroundColor: '#FEE2E2' }}>
                <Trash2 className="w-6 h-6" style={{ color: '#EF4444' }} />
              </div>
              <h3 className="text-xl font-bold" style={{ color: '#1A2332' }}>Delete Trip</h3>
            </div>
            <p className="mb-6" style={{ color: '#5A6C7D' }}>
              Are you sure you want to delete trip <span className="font-semibold">{tripId || 'this trip'}</span>? This action cannot be undone.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="flex-1 px-4 py-2 rounded-lg font-medium transition-colors"
                style={{ border: '1px solid #E5E7EB', color: '#5A6C7D' }}
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                className="flex-1 px-4 py-2 rounded-lg font-medium text-white transition-all"
                style={{ backgroundColor: '#EF4444' }}
              >
                Delete Trip
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}