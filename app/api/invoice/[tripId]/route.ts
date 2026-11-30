import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Trip from '@/models/Trip';
import CompanyAdmin from '@/models/CompanyAdmin';
import { verifyToken } from '@/lib/jwt';

export async function GET(
  req: Request,
  context: { params: Promise<{ tripId: string }> }
) {
  try {
    await connectDB();

    const { tripId } = await context.params;

    // Find by _id (24-char hex) or tripNumber
    let trip: any = null;
    if (/^[0-9a-fA-F]{24}$/.test(tripId)) {
      trip = await Trip.findById(tripId).lean();
    }
    if (!trip) {
      trip = await Trip.findOne({ tripNumber: tripId }).lean();
    }

    if (!trip) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    // Get company info from JWT
    let company: any = null;
    try {
      const cookieHeader = req.headers.get('cookie') || '';
      const tokenMatch = cookieHeader.match(/token=([^;]+)/);
      const token = tokenMatch?.[1];
      if (token) {
        const decoded = verifyToken(token) as any;
        if (decoded?.userId) {
          company = await CompanyAdmin.findById(decoded.userId).lean();
        }
      }
    } catch {}

    // Format data for the invoice component
    const storedFare = Number(trip.charges?.totalFare);
    const storedSubtotal = Number(trip.charges?.subtotal);
    const storedTax = Number(trip.charges?.tax);
    const storedDiscount = Number(trip.charges?.discount) || 0;
    const savedClientPaidToDriver = Number(trip.charges?.clientPaidToDriver) || 0;
    const computedGrossFare = Math.max(0, storedSubtotal - storedDiscount) + storedTax;
    const inferredClientPaidToDriver = Number.isFinite(storedFare)
      && Number.isFinite(storedSubtotal)
      && Number.isFinite(storedTax)
      ? Math.max(0, Math.round((computedGrossFare - storedFare) * 100) / 100)
      : 0;
    const clientPaidToDriver = savedClientPaidToDriver || (
      inferredClientPaidToDriver > 0.01 ? inferredClientPaidToDriver : 0
    );
    const hasStoredFare = Number.isFinite(storedFare)
      && (storedFare > 0 || clientPaidToDriver > 0);
    const invoiceData = {
      invoiceNo: trip.tripNumber && String(trip.tripNumber) !== String(trip._id)
        ? trip.tripNumber
        : '—',
      date: trip.timing?.tripDate || trip.createdAt,
      customerName: trip.customer?.name || '',
      customerPhone: trip.customer?.phone || '',
      tripType: trip.tripType || 'One Way',
      endDate: trip.timing?.endDate || trip.timing?.tripDate || trip.createdAt,
      pickup: trip.route?.pickup || '',
      dropoff: trip.route?.dropoff || '',
      startOdometer: Number(trip.odometer?.start) || 0,
      endOdometer: Number(trip.odometer?.end) || 0,
      startTime: trip.timing?.startTime || '',
      endTime: trip.timing?.endTime || '',
      distanceKm: Number(trip.odometer?.totalKm) > 0
        ? Number(trip.odometer.totalKm)
        : Number(trip.route?.estimatedKm) || 0,
      ratePerKm: trip.charges?.costPerKm || 20,
      distanceCost: Number(trip.charges?.distanceCost) > 0
        ? Number(trip.charges.distanceCost)
        : undefined,
      standbyMinutes: trip.charges?.waitingMinutes || 0,
      waitingCost: Number(trip.charges?.waitingCost) > 0
        ? Number(trip.charges.waitingCost)
        : undefined,
      discount: storedDiscount,
      discountRate: Number(trip.charges?.discountRate) || 0,
      subtotal: hasStoredFare && Number.isFinite(storedSubtotal) && storedSubtotal > 0
        ? storedSubtotal
        : undefined,
      taxAmount: hasStoredFare && Number.isFinite(storedTax) && storedTax > 0
        ? storedTax
        : undefined,
      clientPaidToDriver,
      totalFare: hasStoredFare ? storedFare : undefined,
      gstRate: Number(trip.charges?.gstRate) > 0
        ? Number(trip.charges.gstRate)
        : storedTax > 0
          ? (storedTax / Math.max(0.01, storedSubtotal - storedDiscount)) * 100
          : 0,
      vehicle: trip.vehicle
        ? { model: trip.vehicle.model, number: trip.vehicle.plate }
        : undefined,
      driverName: trip.driver?.name || '',
      additionalServices: trip.charges?.additionalServices || [],
      paymentMethod: trip.payment?.method || 'cash',
      tripStatus: trip.status,
      paymentStatus: trip.payment?.status,
      onlineMethod: trip.payment?.onlineMethod || null,
      cashAmount: Number(trip.payment?.cashAmount) || 0,
      onlineAmount: Number(trip.payment?.onlineAmount) || 0,
      company: company
        ? {
            name: 'CSC TRAVELS SERVICES PRIVATE LIMITED',
            gstin: company.gstNumber || '10AAHCC0614L1Z5',
            address: 'Floor No.: G, Building No./Flat No.: A, Name Of Premises/Building: A P Villa, Road/Street: Road Number 8, Nearby Landmark: Near SBI ATM, Locality/Sub Locality: Sanjay Gandhi Nagar, City/Town/Village: Patna, District: Patna, State: Bihar, PIN Code: 800026',
            city: 'Patna',
            state: 'Bihar',
            phone: company.officialPhone || '',
            email: company.officialEmail || '',
          }
        : {
            name: 'CSC TRAVELS SERVICES PRIVATE LIMITED',
            gstin: '10AAHCC0614L1Z5',
            address: 'Floor No.: G, Building No./Flat No.: A, Name Of Premises/Building: A P Villa, Road/Street: Road Number 8, Nearby Landmark: Near SBI ATM, Locality/Sub Locality: Sanjay Gandhi Nagar, City/Town/Village: Patna, District: Patna, State: Bihar, PIN Code: 800026',
            city: 'Patna',
            state: 'Bihar',
            phone: '',
            email: '',
          },
    };

    return NextResponse.json(invoiceData);
  } catch (error) {
    console.error('Invoice generation error:', error);
    return NextResponse.json({ error: 'Failed to generate invoice' }, { status: 500 });
  }
}
