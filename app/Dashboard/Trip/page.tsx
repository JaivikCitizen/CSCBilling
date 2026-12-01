'use client';
import React, { useEffect, useRef, useState } from 'react';
import { Car, Menu, Bell, Settings, Plus, Edit, Trash2, MapPin, Calendar, X, User, Navigation, Clock, DollarSign, Package, Check, AlertCircle, FileText, Download, Search } from 'lucide-react';
import Link from 'next/link';
import { exportToExcel } from '@/lib/exportToExcel';
import {
  getTripAmountDue,
  getTripDiscountableAmount,
  getTripGstTaxableAmount,
} from '@/lib/tripPricing';

interface Customer {
  _id: string;
  name: string;
  phone?: string;
  email?: string;
  memberId?: string;
  employeeId?: string;
  status?: 'active' | 'inactive' | 'banned';
  registryType?: 'member' | 'employee';
}

interface MembershipRegistryRow {
  name: string;
  memberId?: string;
  employeeCode?: string;
  mobileNo?: string;
}

interface Vehicle {
  _id: string;
  plate: string;
  name?: string;
  model: string;
  fuelType?: string;
  mileage?: string;
  fuelEfficiency?: number | null;
  avgMileage?: number | null;
  status: 'available' | 'in-use' | 'maintenance';
  assignedDriverId?: string | null;
  assignedDriverName?: string | null;
}

interface Driver {
  _id: string;
  name: string;
  phone: string;
  status: 'available' | 'on-trip' | 'offline';
  vehicleId?: string | null;
}

interface AdditionalService {
  id: string;
  name: string;
  price: number;
  quantity?: number;
  rate?: number;
  mileage?: number;
}

type PaymentStatus = 'pending' | 'paid';
type StoredPaymentMethod = 'cash' | 'upi' | 'card' | 'wallet' | 'mixed';
type PaymentMode = 'cash' | 'online' | 'both';
type OnlinePaymentMethod = 'upi' | 'card' | 'wallet';

interface PaymentForm {
  status: PaymentStatus;
  mode: PaymentMode;
  onlineMethod: OnlinePaymentMethod;
  cashAmount: string;
}

type MembershipLookup = {
  identity: string;
  type: 'member' | 'employee';
  valid: boolean;
  name?: string;
  mobileNo?: string;
  baseStation?: string;
  designation?: string;
  discountPct?: number;
  lookupMs?: number;
  error?: string;
};

interface Trip {
  _id: string;
  tripNumber: string;
  customer: {
    id?: string;
    name: string;
    phone: string;
  };
  memberId?: string;
  employeeId?: string;
  driver: {
    name: string;
    driverId?: string;
  };
  vehicle: {
    model: string;
    number: string;
    vehicleId?: string;
  };
  route: {
    pickup: string;
    dropoff: string;
  };
  charges: {
    totalFare: number;
    costPerKm?: number;
    subtotal?: number;
    discount?: number;
    discountRate?: number;
    clientPaidToDriver?: number;
    tax?: number;
    gstRate?: number;
    distanceCost?: number;
    waitingCost?: number;
    waitingMinutes?: number;
    additionalServices?: AdditionalService[];
  };
  payment: {
    method: StoredPaymentMethod;
    status: PaymentStatus;
    onlineMethod?: OnlinePaymentMethod;
    cashAmount: number;
    onlineAmount: number;
  };
  tripDetails?: {
    startOdometer?: number;
    endOdometer?: number;
    totalKm?: number;
    waitingTime?: number;
    additionalServices?: AdditionalService[];
  };
  status: 'ongoing' | 'completed' | 'pending' | 'accepted' | 'cancelled';
  tripDate: string;
  tripEndDate?: string;
  tripTime?: string;
  tripEndTime?: string;
  tripType?: 'One Way' | 'Round Trip' | 'Local';
  createdAt: string;
}

interface ApiTrip {
  _id?: string;
  tripNumber?: string;
  customer?: { id?: string; name?: string; phone?: string } | null;
  memberId?: string;
  employeeId?: string;
  driver?: { name?: string; driverId?: string } | null;
  vehicle?: { model?: string; plate?: string; number?: string; vehicleId?: string } | null;
  route?: { pickup?: string; dropoff?: string; estimatedKm?: number } | null;
  timing?: { tripDate?: string; endDate?: string; startTime?: string; endTime?: string } | null;
  tripType?: Trip['tripType'];
  odometer?: { start?: number; end?: number; totalKm?: number } | null;
  distanceKm?: number | null;
  charges?: {
    totalFare?: number;
    costPerKm?: number;
    subtotal?: number;
    discount?: number;
    discountRate?: number;
    clientPaidToDriver?: number;
    tax?: number;
    gstRate?: number;
    distanceCost?: number;
    waitingCost?: number;
    waitingMinutes?: number;
    additionalServices?: AdditionalService[];
  } | null;
  payment?: {
    method?: StoredPaymentMethod;
    status?: PaymentStatus;
    onlineMethod?: OnlinePaymentMethod;
    cashAmount?: number;
    onlineAmount?: number;
  } | null;
  tripDetails?: Trip['tripDetails'];
  tripDate?: string;
  tripTime?: string;
  status?: Trip['status'];
  createdAt?: string;
}

const COST_PER_KM = 20;
const WAITING_COST_PER_MIN = 2;
const formatCurrency = (value: number) =>
  (Number(value) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const getPaymentDetails = (form: PaymentForm, totalFare: number) => {
  const method: StoredPaymentMethod = form.mode === 'cash'
    ? 'cash'
    : form.mode === 'both' ? 'mixed' : form.onlineMethod;
  let cashAmount = 0;
  let onlineAmount = 0;

  if (form.status === 'paid') {
    const totalInCents = Math.round(totalFare * 100);
    if (totalInCents === 0) {
      cashAmount = 0;
      onlineAmount = 0;
    } else if (form.mode === 'cash') {
      cashAmount = totalInCents / 100;
    } else if (form.mode === 'online') {
      onlineAmount = totalInCents / 100;
    } else {
      const cashInCents = Math.round(Number(form.cashAmount) * 100);
      const onlineInCents = totalInCents - cashInCents;
      if (!Number.isFinite(cashInCents) || cashInCents <= 0 || onlineInCents <= 0) {
        throw new Error('For split payment, cash and online amounts must both be greater than zero and equal the trip total.');
      }
      cashAmount = cashInCents / 100;
      onlineAmount = onlineInCents / 100;
    }
  }

  return {
    method,
    status: form.status,
    onlineMethod: form.mode === 'cash' ? undefined : form.onlineMethod,
    cashAmount,
    onlineAmount,
  };
};

const AVAILABLE_SERVICES: AdditionalService[] = [
  { id: 'toll', name: 'Toll Charges', price: 150 },
  { id: 'parking', name: 'Parking Fee', price: 100 },
  { id: 'luggage', name: 'Extra Luggage', price: 200 },
  { id: 'ac', name: 'AC Charges', price: 300 },
  { id: 'night', name: 'Night Charges (10PM-6AM)', price: 500 },
  { id: 'extra-hours', name: 'Extra Hour Charge (after 8 hours)', price: 200 },
  { id: 'fuel-charge', name: 'Fuel Charge for one way', price: 0 },
];

const toTimeInputValue = (value: string) => {
  const match = value.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?$/i);
  if (!match) return '';
  let hour = Number(match[1]);
  const period = match[3]?.toLowerCase();
  if (period === 'pm' && hour < 12) hour += 12;
  if (period === 'am' && hour === 12) hour = 0;
  if (hour > 23 || Number(match[2]) > 59) return '';
  return `${String(hour).padStart(2, '0')}:${match[2]}`;
};

const normalizeTrip = (trip: ApiTrip): Trip => ({
  _id: String(trip._id || ''),
  tripNumber: trip.tripNumber || '',
  customer: {
    id: trip.customer?.id ? String(trip.customer.id) : undefined,
    name: trip.customer?.name || 'Unknown customer',
    phone: trip.customer?.phone || '',
  },
  memberId: trip.memberId || undefined,
  employeeId: trip.employeeId || undefined,
  driver: {
    name: trip.driver?.name || 'Unassigned',
    driverId: trip.driver?.driverId ? String(trip.driver.driverId) : undefined,
  },
  vehicle: {
    model: trip.vehicle?.model || '',
    number: trip.vehicle?.plate || trip.vehicle?.number || '',
    vehicleId: trip.vehicle?.vehicleId ? String(trip.vehicle.vehicleId) : undefined,
  },
  route: {
    pickup: trip.route?.pickup || '',
    dropoff: trip.route?.dropoff || '',
  },
  charges: {
    totalFare: Number(trip.charges?.totalFare) || 0,
    costPerKm: Number(trip.charges?.costPerKm) || COST_PER_KM,
    subtotal: Number(trip.charges?.subtotal) || 0,
    discount: Number(trip.charges?.discount) || 0,
    discountRate: Number(trip.charges?.discountRate) || 0,
    clientPaidToDriver: Number(trip.charges?.clientPaidToDriver) || 0,
    tax: Number(trip.charges?.tax) || 0,
    gstRate: Number(trip.charges?.gstRate) || 0,
    distanceCost: Number(trip.charges?.distanceCost) || 0,
    waitingCost: Number(trip.charges?.waitingCost) || 0,
    waitingMinutes: Number(trip.charges?.waitingMinutes) || 0,
    additionalServices: trip.charges?.additionalServices || [],
  },
  payment: {
    method: trip.payment?.method || 'cash',
    status: trip.payment?.status === 'paid' ? 'paid' : 'pending',
    onlineMethod: trip.payment?.onlineMethod,
    cashAmount: Number(trip.payment?.cashAmount) || 0,
    onlineAmount: Number(trip.payment?.onlineAmount) || 0,
  },
  tripDetails: {
    startOdometer: trip.odometer?.start ?? trip.tripDetails?.startOdometer,
    endOdometer: trip.odometer?.end ?? trip.tripDetails?.endOdometer,
    totalKm: trip.odometer?.totalKm ?? trip.tripDetails?.totalKm ?? trip.distanceKm ?? trip.route?.estimatedKm,
    waitingTime: trip.charges?.waitingMinutes ?? trip.tripDetails?.waitingTime,
    additionalServices: trip.charges?.additionalServices || trip.tripDetails?.additionalServices || [],
  },
  status: trip.status || 'pending',
  tripDate: String(trip.timing?.tripDate || trip.tripDate || ''),
  tripEndDate: String(trip.timing?.endDate || trip.timing?.tripDate || trip.tripDate || ''),
  tripTime: toTimeInputValue(trip.timing?.startTime || trip.tripTime || ''),
  tripEndTime: toTimeInputValue(trip.timing?.endTime || ''),
  tripType: trip.tripType || 'One Way',
  createdAt: trip.createdAt || '',
});

const getPaymentMethodLabel = (payment: Trip['payment']) => {
  if (payment.method === 'mixed') {
    return `Cash + Online (${(payment.onlineMethod || 'upi').toUpperCase()})`;
  }
  if (payment.method === 'upi' || payment.method === 'card' || payment.method === 'wallet') {
    return `Online (${payment.method.toUpperCase()})`;
  }
  return 'Cash';
};

const defaultServicePrices = () =>
  Object.fromEntries(AVAILABLE_SERVICES.map(service => [
    service.id,
    service.id === 'fuel-charge' ? '' : String(service.price),
  ]));

const getVehicleFuelEfficiency = (vehicle?: Vehicle) => {
  const configuredEfficiency = Number(vehicle?.fuelEfficiency);
  if (Number.isFinite(configuredEfficiency) && configuredEfficiency > 0) return configuredEfficiency;
  const recordedMileage = Number(vehicle?.avgMileage);
  return Number.isFinite(recordedMileage) && recordedMileage > 0 ? recordedMileage : 0;
};

const getFuelQuantity = (distanceKm: number, mileage: number) =>
  mileage > 0 && distanceKm > 0 ? distanceKm / mileage : 0;

const getServiceAmount = (
  serviceId: string,
  rate: number,
  extraHours: number,
  fuelQuantity: number,
) => {
  const quantity = serviceId === 'extra-hours'
    ? extraHours
    : serviceId === 'fuel-charge' ? fuelQuantity : 1;
  const amount = rate * quantity;
  return serviceId === 'fuel-charge' ? Math.round(amount * 100) / 100 : amount;
};

const getExtraHourQuantity = (
  startDate: string,
  startTime: string,
  endDate: string,
  endTime: string,
) => {
  if (!startDate || !startTime || !endDate || !endTime) return null;
  const start = new Date(`${startDate}T${startTime}`).getTime();
  const end = new Date(`${endDate}T${endTime}`).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  return Math.max(0, (end - start) / 3_600_000 - 8);
};

const toDateInputValue = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return new Date().toISOString().split('T')[0];
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

export default function DynamicTripsPage() {
  // const [sidebarOpen, setSidebarOpen] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalTripsCount, setTotalTripsCount] = useState(0);
  const [companyTotalTrips, setCompanyTotalTrips] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const searchMountedRef = useRef(false);
  const [tripStats, setTripStats] = useState({
    activeTrips: 0,
    completedTrips: 0,
    totalRevenue: 0,
  });
  const [loading, setLoading] = useState(true);
  const [pageLoading, setPageLoading] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [assigningTrip, setAssigningTrip] = useState<Trip | null>(null);
  const [assignmentForm, setAssignmentForm] = useState({ driverId: '', vehicleId: '' });
  // const [savingAssignment, setSavingAssignment] = useState(false);
  const [paymentTrip, setPaymentTrip] = useState<Trip | null>(null);
  const [paymentForm, setPaymentForm] = useState<PaymentForm>({
    status: 'pending',
    mode: 'cash',
    onlineMethod: 'upi',
    cashAmount: '',
  });
  const [savingPayment, setSavingPayment] = useState(false);
  const [membershipLookup, setMembershipLookup] = useState<MembershipLookup | null>(null);
  const [membershipChecking, setMembershipChecking] = useState(false);

  // Dynamic data from DB
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [registrySearchResults, setRegistrySearchResults] = useState<Customer[]>([]);
  const [registrySearchError, setRegistrySearchError] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);

  const [formData, setFormData] = useState({
    customerId: '',
    customerName: '',
    customerPhone: '',
    membershipId: '',
    membershipType: 'member' as 'member' | 'employee',
    vehicleId: '',
    driverId: '',
    fromLocation: '',
    toLocation: '',
    startOdometer: '',
    endOdometer: '',
    waitingTime: '0',
    selectedServices: [] as string[],
    servicePrices: defaultServicePrices(),
    fuelMileage: '',
    ratePerKm: String(COST_PER_KM),
    existingBaseFare: 0,
    existingDistanceCost: 0,
    tripDate: new Date().toISOString().split('T')[0],
    tripEndDate: new Date().toISOString().split('T')[0],
    tripTime: new Date().toTimeString().slice(0, 5),
    tripEndTime: '',
    tripType: 'One Way' as 'One Way' | 'Round Trip' | 'Local',
    gstEnabled: false,
    clientPaidToDriver: '',
    paymentStatus: 'pending' as PaymentStatus,
    paymentMode: 'cash' as PaymentMode,
    onlineMethod: 'upi' as OnlinePaymentMethod,
    cashPaid: '',
  });

  useEffect(() => {
    const identity = formData.membershipId.trim();
    if (!showModal || identity.length < 3) {
      setMembershipLookup(null);
      setMembershipChecking(false);
      return;
    }

    const controller = new AbortController();
    setMembershipLookup(null);
    setMembershipChecking(true);
    const timeout = window.setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/membership/lookup?type=${formData.membershipType}&id=${encodeURIComponent(identity)}`,
          { cache: 'no-store', signal: controller.signal },
        );
        const result = await response.json();
        if (response.status === 404) {
          setMembershipLookup({
            identity,
            type: formData.membershipType,
            valid: false,
            error: `No registered ${formData.membershipType} found`,
          });
        } else if (!response.ok) {
          setMembershipLookup({
            identity,
            type: formData.membershipType,
            valid: false,
            error: result.error || 'Could not verify this ID',
          });
        } else {
          setMembershipLookup({
            identity,
            type: formData.membershipType,
            valid: true,
            name: result.name,
            mobileNo: result.mobileNo,
            baseStation: result.baseStation,
            designation: result.designation,
            discountPct: result.discountPct,
            lookupMs: result.lookupMs,
          });
        }
      } catch (reason) {
        if (reason instanceof Error && reason.name !== 'AbortError') {
          setMembershipLookup({
            identity,
            type: formData.membershipType,
            valid: false,
            error: reason.message,
          });
        }
      } finally {
        if (!controller.signal.aborted) setMembershipChecking(false);
      }
    }, 200);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [formData.membershipId, formData.membershipType, showModal]);

  useEffect(() => {
    if (!showModal || !membershipLookup?.valid) return;
    const identity = formData.membershipId.trim().toLocaleUpperCase();
    if (
      membershipLookup.identity.toLocaleUpperCase() !== identity
      || membershipLookup.type !== formData.membershipType
    ) return;

    const matchingCustomer = customers.find(customer =>
      !customer.registryType &&
      (formData.membershipType === 'member' ? customer.memberId : customer.employeeId)
        ?.toLocaleUpperCase() === identity,
    ) || customers.find(customer =>
      !customer.registryType &&
      Boolean(membershipLookup.mobileNo)
      && customer.phone?.replace(/\D/g, '') === membershipLookup.mobileNo?.replace(/\D/g, ''),
    );
    const matchingRegistryCustomer = customers.find(customer =>
      customer.registryType === formData.membershipType
      && (formData.membershipType === 'member' ? customer.memberId : customer.employeeId)
        ?.toLocaleUpperCase() === identity,
    ) || registrySearchResults.find(customer =>
      customer.registryType === formData.membershipType
      && (formData.membershipType === 'member' ? customer.memberId : customer.employeeId)
        ?.toLocaleUpperCase() === identity,
    );

    setFormData(previous => ({
      ...previous,
      customerId: matchingCustomer?._id || matchingRegistryCustomer?._id || '',
      customerName: matchingCustomer?.name || matchingRegistryCustomer?.name || membershipLookup.name || '',
      customerPhone: matchingCustomer?.phone || matchingRegistryCustomer?.phone || membershipLookup.mobileNo || '',
    }));
  }, [customers, registrySearchResults, formData.membershipId, formData.membershipType, membershipLookup, showModal]);

  useEffect(() => {
    const query = customerSearch.trim();
    if (!showModal || query.length < 2) {
      setRegistrySearchResults([]);
      setRegistrySearchError('');
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      try {
        const [memberResponse, employeeResponse] = await Promise.all([
          fetch(`/api/membership?type=members&q=${encodeURIComponent(query)}&limit=100`, { signal: controller.signal }),
          fetch(`/api/membership?type=employees&q=${encodeURIComponent(query)}&limit=100`, { signal: controller.signal }),
        ]);
        if (!memberResponse.ok || !employeeResponse.ok) {
          throw new Error('Could not search the member and employee registries');
        }
        const [memberData, employeeData] = await Promise.all([
          memberResponse.json(),
          employeeResponse.json(),
        ]);
        const savedMemberIds = new Set(customers.map(customer => customer.memberId?.toLocaleUpperCase()).filter(Boolean));
        const savedEmployeeIds = new Set(customers.map(customer => customer.employeeId?.toLocaleUpperCase()).filter(Boolean));
        const registryOptions: Customer[] = [
          ...(Array.isArray(memberData.rows) ? memberData.rows : []).map((record: MembershipRegistryRow): Customer => ({
            _id: `member:${record.memberId}`,
            name: record.name,
            phone: record.mobileNo,
            memberId: record.memberId,
            status: 'active',
            registryType: 'member',
          })),
          ...(Array.isArray(employeeData.rows) ? employeeData.rows : []).map((record: MembershipRegistryRow): Customer => ({
            _id: `employee:${record.employeeCode}`,
            name: record.name,
            phone: record.mobileNo,
            employeeId: record.employeeCode,
            status: 'active',
            registryType: 'employee',
          })),
        ].filter(customer =>
          !(customer.memberId && savedMemberIds.has(customer.memberId.toLocaleUpperCase()))
          && !(customer.employeeId && savedEmployeeIds.has(customer.employeeId.toLocaleUpperCase())),
        );
        setRegistrySearchResults(registryOptions);
        setRegistrySearchError('');
      } catch (error) {
        if (error instanceof Error && error.name !== 'AbortError') {
          console.error('Error searching membership registries:', error);
          setRegistrySearchError('Could not search members and employees. Try again.');
        }
      }
    }, 250);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [customerSearch, customers, showModal]);

  // Load all data on mount
  useEffect(() => {
    loadAllData();
  }, []);

  const loadAllData = async () => {
    setLoading(true);
    try {
      await Promise.all([
        loadTrips(page, limit),
        loadCustomers(),
        loadVehicles(),
        loadDrivers(),
      ]);
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
    }
  };

  // Debounced server-side search by customer name, phone, or invoice/trip ID
  useEffect(() => {
    if (!searchMountedRef.current) {
      searchMountedRef.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      setPage(1);
      void loadTrips(1, limit, searchQuery);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const loadTrips = async (targetPage = page, targetLimit = limit, q = searchQuery) => {
    try {
      setPageLoading(true);
      const params = new URLSearchParams({
        page: String(targetPage),
        limit: String(targetLimit),
      });
      if (q.trim()) params.set('q', q.trim());

      const res = await fetch(`/api/trip?${params.toString()}`, {
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('Failed to fetch trips');
      const data = await res.json();
      const normalized = (Array.isArray(data.trips) ? data.trips : []).map((trip: ApiTrip) => normalizeTrip(trip));
      setTrips(normalized);
      setTotalTripsCount(Number(data.total) ?? normalized.length);
      setCompanyTotalTrips(Number(data.stats?.totalTrips) || Number(data.total) || normalized.length);
      setTotalPages(Number(data.totalPages) || 1);
      setTripStats({
        activeTrips: Number(data.stats?.activeTrips) || 0,
        completedTrips: Number(data.stats?.completedTrips) || 0,
        totalRevenue: Number(data.stats?.totalRevenue) || 0,
      });
    } catch (error) {
      console.error('Error loading trips:', error);
    } finally {
      setPageLoading(false);
    }
  };

  const handlePageChange = (nextPage: number, nextLimit = limit) => {
    const clamped = Math.max(1, Math.min(nextPage, totalPages));
    setPage(clamped);
    setLimit(nextLimit);
    void loadTrips(clamped, nextLimit, searchQuery);
  };

  const loadCustomers = async () => {
    try {
      const res = await fetch('/api/customer', { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to fetch customers');
      const data = await res.json();
      setCustomers(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error loading customers:', error);
    }
  };

  const loadVehicles = async () => {
    try {
      const res = await fetch('/api/vehicle', { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to fetch vehicles');
      const data = await res.json();
      setVehicles(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error loading vehicles:', error);
    }
  };

  const loadDrivers = async () => {
    try {
      const res = await fetch('/api/driver?active=true', { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to fetch drivers');
      const data = await res.json();
      setDrivers(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error loading drivers:', error);
    }
  };

  const getMembership = () => {
    const selectedCustomer = customers.find(customer => customer._id === formData.customerId);
    const membershipId = formData.membershipId.trim();
    const lookupMatchesCurrent = Boolean(
      membershipLookup
      && membershipLookup.identity.toLocaleUpperCase() === membershipId.toLocaleUpperCase()
      && membershipLookup.type === formData.membershipType,
    );
    const customerEligible = !selectedCustomer || selectedCustomer.status === 'active';
    const match = lookupMatchesCurrent && membershipLookup?.valid && customerEligible
      ? membershipLookup
      : null;
    const riderTier = match?.type === 'employee' ? 'official' : match ? 'member' : 'public';
    return {
      valid: !membershipId || Boolean(match),
      customerEligible,
      riderTier,
      discountPct: match?.discountPct || 0,
      memberId: match?.type === 'member' ? match.identity : '',
      employeeId: match?.type === 'employee' ? match.identity : '',
      membershipId,
      name: match?.name,
      lookupMs: match?.lookupMs,
    };
  };

  const calculateTotals = () => {
    const start = parseFloat(formData.startOdometer) || 0;
    const end = parseFloat(formData.endOdometer) || 0;
    const totalKm = end > start ? end - start : 0;
    const selectedVehicle = vehicles.find(vehicle => vehicle._id === formData.vehicleId);
    const fuelMileage = Number.parseFloat(formData.fuelMileage)
      || getVehicleFuelEfficiency(selectedVehicle)
      || 15;
    const fuelQuantity = getFuelQuantity(totalKm, fuelMileage);
    const kmCost = totalKm * (Number(formData.ratePerKm) || 0);
    
    const waitingMinutes = parseFloat(formData.waitingTime) || 0;
    const waitingCost = waitingMinutes * WAITING_COST_PER_MIN;
    const hasOdometerReadings = formData.startOdometer !== '' || formData.endOdometer !== '';
    const distanceCost = hasOdometerReadings ? kmCost : formData.existingDistanceCost;
    
    const extraHours = getExtraHourQuantity(
      formData.tripDate,
      formData.tripTime,
      formData.tripEndDate,
      formData.tripEndTime,
    ) ?? 0;
    const servicesCost = formData.selectedServices.reduce(
      (sum, serviceId) => sum + getServiceAmount(
        serviceId,
        Number(formData.servicePrices[serviceId]) || 0,
        extraHours,
        fuelQuantity,
      ),
      0,
    );
    
    const membership = getMembership();
    const baseFare = distanceCost + (hasOdometerReadings ? 0 : formData.existingBaseFare);
    const subtotal = baseFare + waitingCost + servicesCost;
    const discountableAmount = getTripDiscountableAmount(
      subtotal,
      waitingCost,
      formData.selectedServices.map((serviceId) => ({
        id: serviceId,
        price: getServiceAmount(
          serviceId,
          Number(formData.servicePrices[serviceId]) || 0,
          extraHours,
          fuelQuantity,
        ),
      })),
    );
    const discountAmount = Math.round(discountableAmount * membership.discountPct / 100);
    const netAmount = Math.max(0, subtotal - discountAmount);
    const taxableAmount = getTripGstTaxableAmount(
      subtotal,
      discountAmount,
      formData.selectedServices.map((serviceId) => ({
        id: serviceId,
        price: getServiceAmount(
          serviceId,
          Number(formData.servicePrices[serviceId]) || 0,
          extraHours,
          fuelQuantity,
        ),
      })),
    );
    const gstIncluded = formData.gstEnabled;
    const gstAmount = gstIncluded ? Math.round(taxableAmount * 5) / 100 : 0;
    const grossTotal = netAmount + gstAmount;
    const clientPaidToDriver = Math.max(0, Number(formData.clientPaidToDriver) || 0);
    const totalCost = getTripAmountDue(grossTotal, clientPaidToDriver);
    
    return {
      totalKm,
      kmCost,
      distanceCost,
      waitingCost,
      servicesCost,
      extraHours,
      fuelQuantity,
      fuelMileage,
      baseFare,
      subtotal,
      discountAmount,
      gstIncluded,
      gstAmount,
      grossTotal,
      clientPaidToDriver,
      totalCost,
      discountPct: membership.discountPct,
    };
  };

  const handleAddTrip = () => {
    setEditingTrip(null);
    setCustomerSearch('');
    setFormData({
      customerId: '',
      customerName: '',
      customerPhone: '',
      membershipId: '',
      membershipType: 'member',
      vehicleId: '',
      driverId: '',
      fromLocation: '',
      toLocation: '',
      startOdometer: '',
      endOdometer: '',
      waitingTime: '0',
      selectedServices: [],
      servicePrices: defaultServicePrices(),
      fuelMileage: '15',
      ratePerKm: String(COST_PER_KM),
      existingBaseFare: 0,
      existingDistanceCost: 0,
      tripDate: new Date().toISOString().split('T')[0],
      tripEndDate: new Date().toISOString().split('T')[0],
      tripTime: new Date().toTimeString().slice(0, 5),
      tripEndTime: '',
      tripType: 'One Way',
      gstEnabled: false,
      clientPaidToDriver: '',
      paymentStatus: 'pending',
      paymentMode: 'cash',
      onlineMethod: 'upi',
      cashPaid: '',
    });
    setShowModal(true);
  };

  const handleEditTrip = (trip: Trip) => {
    setEditingTrip(trip);
    
    const customer = customers.find(c => c._id === trip.customer.id)
      || (trip.customer.phone
        ? customers.find(c => c.phone?.replace(/\D/g, '') === trip.customer.phone.replace(/\D/g, ''))
        : undefined);
    setCustomerSearch(customer?.name || '');
    const vehicle = vehicles.find(v => v._id === trip.vehicle.vehicleId)
      || vehicles.find(v => v.plate === trip.vehicle.number);
    const driver = drivers.find(d => d._id === trip.driver.driverId)
      || drivers.find(d => d.name === trip.driver.name);
    const fuelService = trip.tripDetails?.additionalServices?.find(service => service.id === 'fuel-charge');
    const fuelMileage = Number(fuelService?.mileage) || getVehicleFuelEfficiency(vehicle);

    setFormData({
      customerId: customer?._id || trip.customer.id || '',
      customerName: customer?.name || trip.customer.name || '',
      customerPhone: customer?.phone || trip.customer.phone || '',
      membershipId: trip.employeeId || trip.memberId || customer?.employeeId || customer?.memberId || '',
      membershipType: trip.employeeId || customer?.employeeId ? 'employee' : 'member',
      vehicleId: vehicle?._id || trip.vehicle.vehicleId || '',
      driverId: driver?._id || trip.driver.driverId || '',
      fromLocation: trip.route.pickup,
      toLocation: trip.route.dropoff,
      startOdometer: trip.tripDetails?.startOdometer?.toString() || '',
      endOdometer: trip.tripDetails?.endOdometer?.toString() || '',
      waitingTime: trip.tripDetails?.waitingTime?.toString() || '0',
      selectedServices: trip.tripDetails?.additionalServices?.map(service => service.id) || [],
      servicePrices: {
        ...defaultServicePrices(),
        ...(trip.tripDetails?.additionalServices || []).reduce<Record<string, string>>(
          (prices, service) => ({ ...prices, [service.id]: String(service.rate ?? service.price) }),
          {},
        ),
      },
      fuelMileage: String(fuelMileage > 0 ? fuelMileage : 15),
      ratePerKm: String(trip.charges.costPerKm || COST_PER_KM),
      existingDistanceCost: trip.charges.distanceCost || 0,
      existingBaseFare: Math.max(
        trip.charges.totalFare
          + (trip.charges.clientPaidToDriver || 0)
          + (trip.charges.discount || 0)
          - (trip.charges.tax || 0)
          - (trip.charges.distanceCost || 0)
          - (trip.charges.waitingCost || (trip.tripDetails?.waitingTime || 0) * WAITING_COST_PER_MIN)
          - (trip.tripDetails?.additionalServices || []).reduce((sum, service) => sum + service.price, 0),
        0,
      ),
      tripDate: trip.tripDate ? toDateInputValue(trip.tripDate) : new Date().toISOString().split('T')[0],
      tripEndDate: trip.tripEndDate
        ? toDateInputValue(trip.tripEndDate)
        : trip.tripDate ? toDateInputValue(trip.tripDate) : new Date().toISOString().split('T')[0],
      tripTime: trip.tripTime || new Date().toTimeString().slice(0, 5),
      tripEndTime: trip.tripEndTime || '',
      tripType: trip.tripType || 'One Way',
      gstEnabled: (trip.charges.gstRate || 0) > 0 || (trip.charges.tax || 0) > 0,
      clientPaidToDriver: String(trip.charges.clientPaidToDriver || 0),
      paymentStatus: trip.payment.status,
      paymentMode: trip.payment.method === 'mixed'
        ? 'both'
        : trip.payment.method === 'cash' ? 'cash' : 'online',
      onlineMethod: trip.payment.onlineMethod
        || (trip.payment.method === 'upi' || trip.payment.method === 'card' || trip.payment.method === 'wallet'
          ? trip.payment.method
          : 'upi'),
      cashPaid: trip.payment.cashAmount.toString(),
    });
    setShowModal(true);
  };

  useEffect(() => {
    if (loading) return;

    const url = new URL(window.location.href);
    const editId = url.searchParams.get('edit');
    if (!editId) return;

    const trip = trips.find((item) => item._id === editId);
    if (!trip) return;

    handleEditTrip(trip);
    url.searchParams.delete('edit');
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }, [loading, trips, customers, vehicles, drivers]);

  const toggleService = (service: AdditionalService) => {
    setFormData(prev => ({
      ...prev,
      selectedServices: prev.selectedServices.includes(service.id)
        ? prev.selectedServices.filter(id => id !== service.id)
        : [...prev.selectedServices, service.id]
    }));
  };

  const handleSubmit = async () => {
    // Validation
    if (!formData.customerName.trim() || !formData.vehicleId || !formData.driverId ||
        !formData.fromLocation || !formData.toLocation) {
      alert('Please fill all required fields');
      return;
    }
    if (!formData.tripDate || !formData.tripEndDate || formData.tripEndDate < formData.tripDate) {
      alert('End date must be the same as or later than the trip date');
      return;
    }
    const startDateTime = new Date(`${formData.tripDate}T${formData.tripTime}`);
    const endDateTime = formData.tripEndTime
      ? new Date(`${formData.tripEndDate}T${formData.tripEndTime}`)
      : null;
    if (endDateTime && endDateTime <= startDateTime) {
      alert('Trip end date and time must be after the start date and time');
      return;
    }
    if (!Number.isFinite(Number(formData.ratePerKm)) || Number(formData.ratePerKm) <= 0) {
      alert('Enter a valid per-kilometer rate');
      return;
    }
    if (formData.selectedServices.includes('extra-hours') && !formData.tripEndTime) {
      alert('Enter the trip end time to calculate extra hours');
      return;
    }
    if (formData.selectedServices.includes('fuel-charge')) {
      const selectedVehicle = vehicles.find(vehicle => vehicle._id === formData.vehicleId);
      if ((Number.parseFloat(formData.fuelMileage) || getVehicleFuelEfficiency(selectedVehicle) || 15) <= 0) {
        alert('Enter a valid mileage (km/L) for fuel calculation');
        return;
      }
      if (!Number.isFinite(Number(formData.servicePrices['fuel-charge'])) || Number(formData.servicePrices['fuel-charge']) <= 0) {
        alert('Enter a valid fuel rate per litre');
        return;
      }
    }
    const clientPaidToDriver = Number(formData.clientPaidToDriver || 0);
    const { grossTotal } = calculateTotals();
    if (
      !Number.isFinite(clientPaidToDriver)
      || clientPaidToDriver < 0
      || clientPaidToDriver > grossTotal
    ) {
      alert('Amount paid to the driver must be between ₹0 and the trip total');
      return;
    }

    const start = Number(formData.startOdometer);
    const end = Number(formData.endOdometer);

    if (end <= start) {
      alert('End odometer must be greater than start odometer');
      return;
    }

    setSubmitLoading(true);

    try {
      const customer = customers.find(c => c._id === formData.customerId && !c.registryType);
      const vehicle = vehicles.find(v => v._id === formData.vehicleId);
      const driver = drivers.find(d => d._id === formData.driverId);

      if ((!customer && !formData.customerName.trim()) || !vehicle || !driver) {
        alert('Enter a customer name and select a valid vehicle and driver');
        return;
      }

      const membership = getMembership();
      if (!membership.valid) {
        alert(membershipChecking
          ? 'Wait for the member or employee ID check to finish'
          : membershipLookup?.error || 'Enter a valid registered member or employee ID');
        return;
      }

      const { totalKm, distanceCost, waitingCost, subtotal, discountAmount, gstAmount, gstIncluded, totalCost, fuelQuantity, fuelMileage } = calculateTotals();
      const selectedServicesList = AVAILABLE_SERVICES
        .filter(service => formData.selectedServices.includes(service.id))
        .map(service => {
          const rate = Number(formData.servicePrices[service.id]) || 0;
          const quantity = service.id === 'extra-hours'
            ? getExtraHourQuantity(
                formData.tripDate,
                formData.tripTime,
                formData.tripEndDate,
                formData.tripEndTime,
              ) ?? 0
            : service.id === 'fuel-charge'
              ? fuelQuantity
            : 1;
          return {
            ...service,
            rate,
            quantity,
            ...(service.id === 'fuel-charge' ? { mileage: fuelMileage } : {}),
            price: service.id === 'fuel-charge'
              ? Math.round(rate * quantity * 100) / 100
              : rate * quantity,
          };
        });
      const payment = getPaymentDetails({
        status: formData.paymentStatus,
        mode: formData.paymentMode,
        onlineMethod: formData.onlineMethod,
        cashAmount: formData.cashPaid,
      }, totalCost);

      const tripData = {
        customer: {
          ...(customer ? { id: customer._id } : {}),
          name: customer?.name || formData.customerName.trim(),
          phone: customer?.phone || formData.customerPhone.trim(),
        },
        memberId: membership.memberId || undefined,
        employeeId: membership.employeeId || undefined,
        pricing: {
          riderTier: membership.riderTier,
          memberId: membership.memberId || undefined,
          employeeId: membership.employeeId || undefined,
        },
        driver: {
          name: driver.name,
          driverId: driver._id,
        },
        vehicle: {
          model: vehicle.model,
          plate: vehicle.plate,
          vehicleId: vehicle._id,
        },
        route: {
          pickup: formData.fromLocation,
          dropoff: formData.toLocation,
        },
        timing: {
          tripDate: new Date(`${formData.tripDate}T00:00:00`),
          endDate: new Date(`${formData.tripEndDate}T00:00:00`),
          startTime: formData.tripTime,
          endTime: formData.tripEndTime,
        },
        tripType: formData.tripType,
        charges: {
          costPerKm: Number(formData.ratePerKm) || 0,
          distanceCost,
          waitingMinutes: Number(formData.waitingTime) || 0,
          waitingCost,
          additionalServices: selectedServicesList,
          subtotal,
          discount: discountAmount,
          gstRate: gstIncluded ? 5 : 0,
          tax: gstAmount,
          clientPaidToDriver,
          totalFare: totalCost,
        },
        payment,
        odometer: {
          start,
          end,
          totalKm,
        },
        status: editingTrip?.status || 'ongoing',
      };

      if (editingTrip) {
        // Update existing trip
        const response = await fetch('/api/trip', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            _id: editingTrip._id,
            ...tripData,
          }),
        });
        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.error || 'Failed to update trip');
        }
      } else {
        // Create new trip
        const response = await fetch('/api/trip', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(tripData),
        });
        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.error || 'Failed to create trip');
        }
      }

      await Promise.all([loadTrips(), loadCustomers()]);
      setShowModal(false);
    } catch (error) {
      console.error('Error submitting trip:', error);
      alert(error instanceof Error ? error.message : 'Failed to save trip. Please try again.');
    } finally {
      setSubmitLoading(false);
    }
  };

  const openPaymentEditor = (trip: Trip) => {
    const method = trip.payment.method;
    setPaymentForm({
      status: trip.payment.status,
      mode: method === 'mixed' ? 'both' : method === 'cash' ? 'cash' : 'online',
      onlineMethod: trip.payment.onlineMethod
        || (method === 'upi' || method === 'card' || method === 'wallet' ? method : 'upi'),
      cashAmount: trip.payment.cashAmount ? String(trip.payment.cashAmount) : '',
    });
    setPaymentTrip(trip);
  };

  const savePayment = async () => {
    if (!paymentTrip) return;
    setSavingPayment(true);
    try {
      const payment = getPaymentDetails(paymentForm, paymentTrip.charges.totalFare);
      const response = await fetch('/api/trip', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ _id: paymentTrip._id, payment }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to update payment');
      await loadTrips();
      setPaymentTrip(null);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Failed to update payment');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleCompleteTrip = async (id: string) => {
    try {
      await fetch('/api/trip', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          _id: id,
          status: 'completed',
        }),
      });
      await loadTrips();
    } catch (error) {
      console.error('Error completing trip:', error);
    }
  };

  const handleDeleteTrip = async (id: string) => {
    if (!confirm('Are you sure you want to delete this trip?')) return;

    try {
      await fetch('/api/trip', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      await loadTrips();
    } catch (error) {
      console.error('Error deleting trip:', error);
    }
  };

  const {
    totalKm, distanceCost, waitingCost, subtotal, discountAmount, discountPct,
    gstAmount, gstIncluded, grossTotal, clientPaidToDriver, totalCost, extraHours, fuelQuantity, fuelMileage,
  } = calculateTotals();
  const extraHourQuantity = getExtraHourQuantity(
    formData.tripDate,
    formData.tripTime,
    formData.tripEndDate,
    formData.tripEndTime,
  );
  const currentMembership = getMembership();
  const filteredCustomers = [...customers, ...registrySearchResults].filter(customer => {
    const query = customerSearch.trim().toLocaleLowerCase();
    return customer._id === formData.customerId || !query || [customer.name, customer.phone, customer.memberId, customer.employeeId]
      .some(value => value?.toLocaleLowerCase().includes(query));
  }).slice(0, 100);

  const sameId = (left?: string | null, right?: string | null) =>
    left != null && right != null && String(left) === String(right);
  const assignedVehicleForDriver = (driver: Driver) =>
    vehicles.find(vehicle =>
      sameId(vehicle._id, driver.vehicleId)
      && (!vehicle.assignedDriverId || sameId(vehicle.assignedDriverId, driver._id)),
    ) || vehicles.find(vehicle =>
      sameId(vehicle.assignedDriverId, driver._id)
      && (!driver.vehicleId || sameId(driver.vehicleId, vehicle._id)),
    ) || (assigningTrip && sameId(driver._id, assignmentForm.driverId)
      ? vehicles.find(vehicle => sameId(vehicle._id, assigningTrip.vehicle.vehicleId))
      : undefined);
  const assignedDriverForVehicle = (vehicle: Vehicle) =>
    drivers.find(driver =>
      sameId(driver._id, vehicle.assignedDriverId)
      && (!driver.vehicleId || sameId(driver.vehicleId, vehicle._id)),
    ) || drivers.find(driver =>
      sameId(driver.vehicleId, vehicle._id)
      && (!vehicle.assignedDriverId || sameId(vehicle.assignedDriverId, driver._id)),
    ) || (assigningTrip && sameId(vehicle._id, assignmentForm.vehicleId)
      ? drivers.find(driver => sameId(driver._id, assigningTrip.driver.driverId))
      : undefined);
  // const assignmentDrivers = drivers.filter(driver => {
  //   const vehicle = assignedVehicleForDriver(driver);
  //   const isCurrentSelection = Boolean(
  //     vehicle
  //     && sameId(driver._id, assignmentForm.driverId)
  //     && sameId(vehicle._id, assignmentForm.vehicleId),
  //   );
  //   return Boolean(vehicle)
  //     && (driver.status !== 'on-trip' || isCurrentSelection)
  //     && (vehicle?.status === 'available' || isCurrentSelection);
  // });
  // const assignmentVehicles = vehicles.filter(vehicle => {
  //   const driver = assignedDriverForVehicle(vehicle);
  //   const isCurrentSelection = Boolean(
  //     driver
  //     && sameId(vehicle._id, assignmentForm.vehicleId)
  //     && sameId(driver._id, assignmentForm.driverId),
  //   );
  //   return Boolean(driver)
  //     && (vehicle.status === 'available' || isCurrentSelection)
  //     && (driver?.status !== 'on-trip' || isCurrentSelection);
  // });

  const openAssignment = (trip: Trip) => {
    const tripVehicle = vehicles.find(vehicle => sameId(vehicle._id, trip.vehicle.vehicleId));
    const tripDriver = drivers.find(driver => sameId(driver._id, trip.driver.driverId));
    const currentPairIsCompatible = Boolean(
      tripVehicle
      && tripDriver
      && (!tripVehicle.assignedDriverId || sameId(tripVehicle.assignedDriverId, tripDriver._id))
      && (!tripDriver.vehicleId || sameId(tripDriver.vehicleId, tripVehicle._id)),
    );
    const driver = currentPairIsCompatible
      ? tripDriver
      : tripVehicle
        ? assignedDriverForVehicle(tripVehicle)
        : tripDriver
          ? drivers.find(candidate => sameId(candidate._id, tripDriver._id)
            && Boolean(assignedVehicleForDriver(candidate)))
          : undefined;
    const vehicle = driver ? assignedVehicleForDriver(driver) : undefined;
    setAssignmentForm({
      driverId: driver?._id || '',
      vehicleId: (vehicle || (currentPairIsCompatible ? tripVehicle : undefined))?._id || '',
    });
    setAssigningTrip(trip);
  };

  // const saveAssignment = async () => {
  //   if (!assigningTrip || !assignmentForm.driverId || !assignmentForm.vehicleId) {
  //     alert('Select both a driver and a vehicle');
  //     return;
  //   }

  //   const driver = drivers.find(item => sameId(item._id, assignmentForm.driverId));
  //   const vehicle = vehicles.find(item => sameId(item._id, assignmentForm.vehicleId));
  //   const currentPairCanBeRepaired = Boolean(
  //     assigningTrip.driver.driverId === assignmentForm.driverId
  //     && assigningTrip.vehicle.vehicleId === assignmentForm.vehicleId
  //     && (!driver?.vehicleId || sameId(driver.vehicleId, assignmentForm.vehicleId))
  //     && (!vehicle?.assignedDriverId || sameId(vehicle.assignedDriverId, assignmentForm.driverId)),
  //   );
  //   const pairIsAssigned = Boolean(
  //     driver
  //     && vehicle
  //     && (
  //       (sameId(driver.vehicleId, vehicle._id) && sameId(vehicle.assignedDriverId, driver._id))
  //       || (sameId(driver.vehicleId, vehicle._id) && !vehicle.assignedDriverId)
  //       || (sameId(vehicle.assignedDriverId, driver._id) && !driver.vehicleId)
  //       || currentPairCanBeRepaired
  //     ),
  //   );
  //   if (!pairIsAssigned) {
  //     alert('Select the vehicle already assigned to this driver.');
  //     return;
  //   }

  //   setSavingAssignment(true);
  //   try {
  //     const response = await fetch('/api/trip', {
  //       method: 'PATCH',
  //       headers: { 'Content-Type': 'application/json' },
  //       body: JSON.stringify({
  //         _id: assigningTrip._id,
  //         driverId: assignmentForm.driverId,
  //         vehicleId: assignmentForm.vehicleId,
  //       }),
  //     });
  //     const data = await response.json();
  //     if (!response.ok) throw new Error(data.error || 'Could not assign driver');
  //     await Promise.all([loadTrips(), loadVehicles(), loadDrivers()]);
  //     setAssigningTrip(null);
  //   } catch (error) {
  //     alert(error instanceof Error ? error.message : 'Could not assign driver');
  //   } finally {
  //     setSavingAssignment(false);
  //   }
  // };

  const totalRevenue = tripStats.totalRevenue;
  const activeTrips = tripStats.activeTrips;
  const completedTrips = tripStats.completedTrips;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: '#F8F9FA' }}>
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-lg font-medium" style={{ color: '#1A2332' }}>Loading trips...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-6" style={{ backgroundColor: '#F8F9FA' }}>
      <div className="max-w-7xl mx-auto">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold mb-1" style={{ color: '#1A2332' }}>Trip Management</h1>
            <p style={{ color: '#5A6C7D' }}>Create and manage trips dynamically</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => exportToExcel(
                'Trips',
                'Trips',
                ['Trip ID', 'Customer', 'Phone', 'Member ID', 'Employee ID', 'Driver', 'Vehicle', 'Pickup', 'Dropoff', 'Total KM', 'Waiting (min)', 'Paid to driver (₹)', 'Total Cost (₹)', 'Trip Status', 'Payment Status', 'Payment Method', 'Start Date', 'End Date', 'Start Time', 'End Time'],
                trips.map(trip => [
                  trip.tripNumber,
                  trip.customer.name,
                  trip.customer.phone,
                  trip.memberId || '',
                  trip.employeeId || '',
                  trip.driver.name,
                  `${trip.vehicle.number} ${trip.vehicle.model}`.trim(),
                  trip.route.pickup,
                  trip.route.dropoff,
                  trip.tripDetails?.totalKm || 0,
                  trip.tripDetails?.waitingTime || 0,
                  trip.charges.clientPaidToDriver || 0,
                  trip.charges.totalFare,
                  trip.status,
                  trip.payment.status,
                  getPaymentMethodLabel(trip.payment),
                  trip.tripDate ? new Date(trip.tripDate).toLocaleDateString('en-IN') : '',
                  trip.tripEndDate ? new Date(trip.tripEndDate).toLocaleDateString('en-IN') : '',
                  trip.tripTime || '',
                  trip.tripEndTime || '',
                ]),
              )}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium border hover:bg-gray-50 transition-all text-sm"
              style={{ borderColor: '#E5E7EB', color: '#5A6C7D' }}
            >
              <Download className="w-4 h-4" />
              Export Excel
            </button>
            <button
              onClick={handleAddTrip}
              className="flex items-center gap-2 px-6 py-3 rounded-lg text-white font-medium shadow-sm hover:shadow-md transition-all"
              style={{ background: 'linear-gradient(135deg, #2563EB 0%, #1E40AF 100%)' }}
            >
              <Plus className="w-5 h-5" />
              Create Trip
            </button>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          {[
            { label: 'Total Trips', value: companyTotalTrips, icon: Navigation, color: '#2563EB' },
            { label: 'Active Trips', value: activeTrips, icon: Clock, color: '#F59E0B' },
            { label: 'Completed', value: completedTrips, icon: Package, color: '#10B981' },
            { label: 'Revenue', value: `₹${formatCurrency(totalRevenue)}`, icon: DollarSign, color: '#8B5CF6' }
          ].map((stat, idx) => (
            <div key={idx} className="bg-white rounded-xl p-6 shadow-sm" style={{ border: '1px solid #E5E7EB' }}>
              <div className="flex items-center justify-between mb-3">
                <stat.icon className="w-8 h-8" style={{ color: stat.color }} />
                <span className="text-3xl font-bold" style={{ color: '#1A2332' }}>{stat.value}</span>
              </div>
              <p className="text-sm font-medium" style={{ color: '#5A6C7D' }}>{stat.label}</p>
            </div>
          ))}
        </div>

        {/* Search Bar */}
        <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by customer name, phone, or invoice ID (e.g. INV-0143)..."
              className="w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-9 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          {searchQuery.trim() && (
            <p className="text-xs font-medium text-gray-500">
              {pageLoading ? 'Searching...' : `${totalTripsCount} matching trip${totalTripsCount === 1 ? '' : 's'}`}
            </p>
          )}
        </div>

        {/* Trips List */}
        <div className="grid grid-cols-1 gap-6">
          {trips.length === 0 ? (
            <div className="bg-white rounded-xl p-12 text-center" style={{ border: '1px solid #E5E7EB' }}>
              <Navigation className="w-16 h-16 mx-auto mb-4" style={{ color: '#9CA3AF' }} />
              <h3 className="text-xl font-bold mb-2" style={{ color: '#1A2332' }}>
                {searchQuery.trim() ? 'No matching trips found' : 'No trips yet'}
              </h3>
              <p style={{ color: '#5A6C7D' }}>
                {searchQuery.trim()
                  ? `No trips matched "${searchQuery.trim()}". Try another name or invoice ID.`
                  : 'Create your first trip to get started'}
              </p>
            </div>
          ) : (
            trips.map(trip => (
              <div key={trip._id} className="bg-white rounded-xl shadow-sm hover:shadow-md transition-all" style={{ border: '1px solid #E5E7EB' }}>
                <div className="p-6">
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-4">
                      <div className="w-16 h-16 rounded-full flex items-center justify-center text-white text-xl font-bold" style={{ background: 'linear-gradient(135deg, #2563EB 0%, #1E40AF 100%)' }}>
                        <Navigation className="w-8 h-8" />
                      </div>
                      <div>
                        <h3 className="text-lg font-bold" style={{ color: '#1A2332' }}>{trip.tripNumber}</h3>
                        <p className="text-sm" style={{ color: '#5A6C7D' }}>
                          {new Date(trip.createdAt).toLocaleDateString('en-IN', { 
                            day: '2-digit', 
                            month: 'short', 
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </p>
                        <span className={`inline-block mt-2 text-xs font-medium px-3 py-1 rounded-full ${
                          trip.status === 'ongoing' ? 'bg-yellow-100 text-yellow-700' : 
                          trip.status === 'completed' ? 'bg-green-100 text-green-700' :
                          'bg-gray-100 text-gray-700'
                        }`}>
                          {trip.status.toUpperCase()}
                        </span>
                        <span className={`inline-block mt-2 ml-2 text-xs font-medium px-3 py-1 rounded-full ${
                          trip.payment.status === 'paid' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'
                        }`}>
                          {trip.payment.status === 'paid'
                            ? `PAID · ${getPaymentMethodLabel(trip.payment).toUpperCase()}`
                            : 'PAYMENT PENDING'}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                      {trip.status !== 'cancelled' && (
                        <button
                          onClick={() => openPaymentEditor(trip)}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-lg border text-sm font-medium hover:bg-green-50"
                          style={{
                            borderColor: trip.payment.status === 'paid' ? '#10B981' : '#F59E0B',
                            color: trip.payment.status === 'paid' ? '#047857' : '#B45309',
                          }}
                        >
                          <DollarSign className="w-4 h-4" />
                          {trip.payment.status === 'paid' ? 'Payment' : 'Record Payment'}
                        </button>
                      )}
                      <Link
                        href={`/Dashboard/Trip/Report/${trip._id}`}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg border text-sm font-medium hover:bg-gray-50"
                        style={{ borderColor: '#E5E7EB', color: '#5A6C7D' }}
                      >
                        <FileText className="w-4 h-4" />
                        Report
                      </Link>
                      {trip.status === 'completed' && (
                        <Link
                          href={`/invoice/${trip._id}`}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-white"
                          style={{ background: 'linear-gradient(135deg, #8B5CF6, #7C3AED)' }}
                        >
                          <FileText className="w-4 h-4" />
                          GST Invoice
                        </Link>
                      )}
                      {/* {!['completed', 'cancelled'].includes(trip.status) && (
                        <button
                          onClick={() => openAssignment(trip)}
                          className="px-3 py-2 rounded-lg border font-medium text-sm hover:bg-blue-50"
                          style={{ borderColor: '#2563EB', color: '#2563EB' }}
                        >
                          {trip.driver.driverId && trip.vehicle.vehicleId ? 'Reassign' : 'Assign'}
                        </button>
                      )} */}
                      {['pending', 'accepted', 'ongoing'].includes(trip.status) && (
                        <>
                          {trip.status === 'ongoing' && (
                            <button
                              onClick={() => handleEditTrip(trip)}
                              className="p-2 rounded-lg transition-all hover:bg-blue-50"
                              style={{ border: '1px solid #2563EB', color: '#2563EB' }}
                              aria-label="Edit trip"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                          )}
                          <button 
                            onClick={() => handleCompleteTrip(trip._id)}
                            className="px-4 py-2 rounded-lg font-medium text-white transition-all"
                            style={{ background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)' }}
                          >
                            <Check className="w-4 h-4 inline mr-1" />
                            Complete
                          </button>
                        </>
                      )}
                      <button 
                        onClick={() => handleDeleteTrip(trip._id)}
                        className="p-2 rounded-lg transition-all hover:bg-red-50" 
                        style={{ border: '1px solid #EF4444', color: '#EF4444' }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-4">
                    <div>
                      <p className="text-xs mb-2 font-medium" style={{ color: '#9CA3AF' }}>CUSTOMER</p>
                      <div className="flex items-center gap-2">
                        <User className="w-4 h-4" style={{ color: '#5A6C7D' }} />
                        <div>
                          <p className="font-medium" style={{ color: '#1A2332' }}>                          {trip.customer.name}</p>
                          <p className="text-sm" style={{ color: '#5A6C7D' }}>{trip.customer.phone}</p>
                          {(trip.memberId || trip.employeeId) && (
                            <p className="text-xs font-medium text-blue-700">
                              {trip.employeeId ? `Employee ID: ${trip.employeeId}` : `Member ID: ${trip.memberId}`}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                    <div>
                      <p className="text-xs mb-2 font-medium" style={{ color: '#9CA3AF' }}>VEHICLE</p>
                      <div className="flex items-center gap-2">
                        <Car className="w-4 h-4" style={{ color: '#5A6C7D' }} />
                        <div>
                          <p className="font-medium" style={{ color: '#1A2332' }}>{trip.vehicle.number}</p>
                          <p className="text-sm" style={{ color: '#5A6C7D' }}>{trip.vehicle.model}</p>
                        </div>
                      </div>
                    </div>
                    <div>
                      <p className="text-xs mb-2 font-medium" style={{ color: '#9CA3AF' }}>DRIVER</p>
                      <div className="flex items-center gap-2">
                        <User className="w-4 h-4" style={{ color: '#5A6C7D' }} />
                        <p className="font-medium" style={{ color: '#1A2332' }}>{trip.driver.name}</p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                    <div className="flex items-start gap-2">
                      <MapPin className="w-5 h-5 mt-0.5" style={{ color: '#10B981' }} />
                      <div>
                        <p className="text-xs mb-1" style={{ color: '#9CA3AF' }}>FROM</p>
                        <p className="font-medium" style={{ color: '#1A2332' }}>{trip.route.pickup}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <MapPin className="w-5 h-5 mt-0.5" style={{ color: '#EF4444' }} />
                      <div>
                        <p className="text-xs mb-1" style={{ color: '#9CA3AF' }}>TO</p>
                        <p className="font-medium" style={{ color: '#1A2332' }}>{trip.route.dropoff}</p>
                      </div>
                    </div>
                  </div>

                  <div className="pt-4" style={{ borderTop: '1px solid #E5E7EB' }}>
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                      <div>
                        <p className="text-xs mb-1" style={{ color: '#9CA3AF' }}>Start KM</p>
                        <p className="font-bold" style={{ color: '#1A2332' }}>
                          {trip.tripDetails?.startOdometer || '-'}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs mb-1" style={{ color: '#9CA3AF' }}>End KM</p>
                        <p className="font-bold" style={{ color: '#1A2332' }}>
                          {trip.tripDetails?.endOdometer || '-'}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs mb-1" style={{ color: '#9CA3AF' }}>Total KM</p>
                        <p className="font-bold text-blue-600">
                          {(trip.tripDetails?.totalKm || 0).toFixed(2)} km
                        </p>
                      </div>
                      <div>
                        <p className="text-xs mb-1" style={{ color: '#9CA3AF' }}>Waiting</p>
                        <p className="font-bold" style={{ color: '#1A2332' }}>
                          {trip.tripDetails?.waitingTime || 0} min
                        </p>
                      </div>
                      <div>
                        <p className="text-xs mb-1" style={{ color: '#9CA3AF' }}>Total Cost</p>
                        <p className="font-bold text-green-600">
                          ₹{formatCurrency(trip.charges?.totalFare || 0)}
                        </p>
                      </div>
                    </div>
                    
                    {trip.tripDetails?.additionalServices && trip.tripDetails.additionalServices.length > 0 && (
                      <div className="mt-4">
                        <p className="text-xs mb-2 font-medium" style={{ color: '#9CA3AF' }}>ADDITIONAL SERVICES</p>
                        <div className="flex flex-wrap gap-2">
                          {trip.tripDetails.additionalServices.map(service => (
                            <span key={service.id} className="text-xs px-3 py-1 rounded-full bg-blue-50 text-blue-700 font-medium">
                              {service.name} - ₹{formatCurrency(service.price)}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Pagination Bar */}
        {totalTripsCount > 0 && (
          <div
            className="mt-6 flex flex-col gap-3 rounded-xl bg-white px-5 py-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
            style={{ border: '1px solid #E5E7EB' }}
          >
            <div className="flex flex-wrap items-center gap-3 text-sm" style={{ color: '#5A6C7D' }}>
              <span>
                Showing{' '}
                <strong style={{ color: '#1A2332' }}>
                  {(page - 1) * limit + 1}–{Math.min(page * limit, totalTripsCount)}
                </strong>{' '}
                of <strong style={{ color: '#1A2332' }}>{totalTripsCount}</strong> trips
              </span>
              <select
                value={limit}
                onChange={(e) => handlePageChange(1, Number(e.target.value))}
                className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 focus:border-blue-500 focus:outline-none"
                aria-label="Trips per page"
              >
                <option value={10}>10 / page</option>
                <option value={20}>20 / page</option>
                <option value={50}>50 / page</option>
              </select>
              {pageLoading && (
                <span className="text-xs font-medium text-blue-600">Updating...</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1 || pageLoading}
                onClick={() => handlePageChange(page - 1)}
                className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>

              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
                .reduce<(number | 'ellipsis')[]>((acc, p, idx, arr) => {
                  if (idx > 0 && p - arr[idx - 1] > 1) acc.push('ellipsis');
                  acc.push(p);
                  return acc;
                }, [])
                .map((item, idx) =>
                  item === 'ellipsis' ? (
                    <span key={`e-${idx}`} className="px-1.5 text-xs text-gray-400">
                      ...
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      disabled={pageLoading}
                      onClick={() => handlePageChange(item)}
                      className={`min-w-[32px] rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                        item === page
                          ? 'text-white shadow-sm'
                          : 'border border-gray-200 text-gray-700 hover:bg-gray-50'
                      }`}
                      style={
                        item === page
                          ? { background: 'linear-gradient(135deg, #2563EB 0%, #1E40AF 100%)' }
                          : undefined
                      }
                    >
                      {item}
                    </button>
                  ),
                )}

              <button
                type="button"
                disabled={page >= totalPages || pageLoading}
                onClick={() => handlePageChange(page + 1)}
                className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}

        {/* Create/Edit Trip Modal */}
        {showModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-xl max-w-7xl w-full max-h-[92vh] flex flex-col">
              
              <div className="flex items-center justify-between px-6 py-4 border-b shrink-0" style={{ borderColor: '#E5E7EB' }}>
                <h2 className="text-lg font-bold" style={{ color: '#1A2332' }}>
                  {editingTrip ? 'Edit Trip' : 'Create New Trip'}
                </h2>
                <button onClick={() => setShowModal(false)} className="p-1 hover:bg-gray-100 rounded-lg">
                  <X className="w-5 h-5" style={{ color: '#5A6C7D' }} />
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20rem] flex-1 min-h-0 overflow-y-auto lg:overflow-hidden">
                <div className="px-6 py-4 space-y-4 lg:overflow-y-auto">
                
                {/* Date and Time */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1" style={{ color: '#1A2332' }}>Start Date *</label>
                    <input
                      type="date"
                      value={formData.tripDate}
                      onChange={(e) => setFormData({ ...formData, tripDate: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg"
                      style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1" style={{ color: '#1A2332' }}>End Date *</label>
                    <input
                      type="date"
                      min={formData.tripDate}
                      value={formData.tripEndDate}
                      onChange={(e) => setFormData({ ...formData, tripEndDate: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg"
                      style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1" style={{ color: '#1A2332' }}>Start Time *</label>
                    <input
                      type="time"
                      value={formData.tripTime}
                      onChange={(e) => setFormData({ ...formData, tripTime: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg"
                      style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1" style={{ color: '#1A2332' }}>End Time</label>
                    <input
                      type="time"
                      value={formData.tripEndTime}
                      onChange={(e) => setFormData({ ...formData, tripEndTime: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg"
                      style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1" style={{ color: '#1A2332' }}>Trip Type</label>
                    <select
                      value={formData.tripType}
                      onChange={(e) => setFormData({ ...formData, tripType: e.target.value as typeof formData.tripType })}
                      className="w-full px-3 py-2.5 rounded-lg"
                      style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                    >
                      <option value="One Way">One Way</option>
                      <option value="Round Trip">Round Trip</option>
                      <option value="Local">Local</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-center justify-between gap-4 rounded-lg border px-4 py-3" style={{ borderColor: '#DBEAFE', backgroundColor: '#F8FAFF' }}>
                  <span>
                    <span className="block text-sm font-semibold" style={{ color: '#1A2332' }}>Include GST (5%)</span>
                    <span className="block text-xs mt-1" style={{ color: '#5A6C7D' }}>
                      Other additional service prices are GST-inclusive; GST applies to the fare, extra-hour and fuel charges only when enabled.
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={gstIncluded}
                    onChange={(e) => setFormData({ ...formData, gstEnabled: e.target.checked })}
                    className="h-5 w-5 accent-blue-600"
                    aria-label="Include GST on this trip"
                  />
                </label>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <label className="block text-sm font-medium" style={{ color: '#1A2332' }}>
                    ID Type
                    <select
                      value={formData.membershipType}
                      onChange={(e) => setFormData({
                        ...formData,
                        membershipType: e.target.value as 'member' | 'employee',
                        customerId: '',
                        customerName: '',
                        customerPhone: '',
                      })}
                      className="mt-1 w-full px-3 py-2.5 rounded-lg"
                      style={{ border: '1px solid #E5E7EB', outline: 'none' }}
                    >
                      <option value="member">Member ID</option>
                      <option value="employee">Employee E-Code</option>
                    </select>
                  </label>
                  <label className="block text-sm font-medium md:col-span-2" style={{ color: '#1A2332' }}>
                    {formData.membershipType === 'member' ? 'Member ID' : 'Employee E-Code'} (Optional)
                    <input
                      type="text"
                      value={formData.membershipId}
                      onChange={(e) => setFormData({
                        ...formData,
                        membershipId: e.target.value,
                        customerId: '',
                        customerName: '',
                        customerPhone: '',
                      })}
                      placeholder={formData.membershipType === 'member' ? 'e.g. 031222100101280' : 'e.g. CC-10014'}
                      className="mt-1 w-full px-3 py-2.5 rounded-lg"
                      style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                    />
                  </label>
                </div>
                {formData.membershipId.trim() ? (
                  <p className={`-mt-3 text-xs ${currentMembership.valid ? 'text-green-700' : membershipLookup?.error ? 'text-red-600' : 'text-amber-700'}`}>
                    {membershipChecking
                      ? 'Checking indexed registry…'
                      : currentMembership.valid
                        ? `Verified ${formData.membershipType === 'employee' ? 'employee' : 'member'}: ${currentMembership.name}`
                        : !currentMembership.customerEligible
                          ? 'Membership discount is only available to active customers'
                          : membershipLookup?.error
                          || (formData.membershipId.trim().length < 3
                            ? 'Enter at least 3 characters to verify'
                            : 'ID not verified yet')}
                  </p>
                ) : (
                  <p className="-mt-3 text-xs" style={{ color: '#5A6C7D' }}>
                    Optional; no member or employee discount will be applied.
                  </p>
                )}

                {/* Customer Details */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <label className="block text-sm font-medium" style={{ color: '#1A2332' }}>
                    Existing Customer
                    <input
                      type="search"
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      placeholder="Search name, phone, member or employee ID"
                      className="mt-1 w-full rounded-lg px-3 py-2.5"
                      style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                    />
                    <select
                      value={formData.customerId}
                      onChange={(e) => {
                        const selected = [...customers, ...registrySearchResults]
                          .find(customer => customer._id === e.target.value);
                        setCustomerSearch(selected?.name || '');
                        setFormData({
                          ...formData,
                          customerId: selected?._id || '',
                          customerName: selected?.name || '',
                          customerPhone: selected?.phone || '',
                          membershipId: selected?.employeeId || selected?.memberId || '',
                          membershipType: selected?.employeeId ? 'employee' : 'member',
                        });
                      }}
                      className="mt-1 w-full rounded-lg px-3 py-2.5"
                      style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                    >
                      <option value="">Create new customer</option>
                      {filteredCustomers.map(customer => (
                        <option key={customer._id} value={customer._id}>
                          {customer.name}
                          {customer.phone ? ` (${customer.phone})` : ''}
                          {customer.memberId ? ` — Member ${customer.memberId}` : ''}
                          {customer.employeeId ? ` — Employee ${customer.employeeId}` : ''}
                        </option>
                      ))}
                    </select>
                    <span className="mt-1 block text-xs font-normal" style={{ color: registrySearchError ? '#DC2626' : '#6B7280' }}>
                      {registrySearchError || 'Search by name, phone or ID to find saved customers, members and employees.'}
                    </span>
                  </label>
                  <label className="block text-sm font-medium" style={{ color: '#1A2332' }}>
                    Customer Name *
                    <input
                      value={formData.customerName}
                      onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
                      readOnly={Boolean(formData.customerId)}
                      className="mt-1 w-full rounded-lg px-3 py-2.5 read-only:bg-gray-50"
                      style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                      placeholder="Enter customer name"
                    />
                  </label>
                  <label className="block text-sm font-medium" style={{ color: '#1A2332' }}>
                    Mobile Number (Optional)
                    <input
                      type="tel"
                      value={formData.customerPhone}
                      onChange={(e) => setFormData({ ...formData, customerPhone: e.target.value })}
                      readOnly={Boolean(formData.customerId)}
                      className="mt-1 w-full rounded-lg px-3 py-2.5 read-only:bg-gray-50"
                      style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                      placeholder="Enter mobile number"
                    />
                    {!formData.customerId && (
                      <span className="mt-1 block text-xs font-normal" style={{ color: '#6B7280' }}>
                        Without a mobile number, customer details are saved only with this trip.
                      </span>
                    )}
                  </label>
                </div>

                {/* Vehicle and Driver */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <label className="block text-sm font-medium" style={{ color: '#1A2332' }}>
                    Vehicle *
                    <select
                      value={formData.vehicleId}
                      onChange={(e) => {
                        const selectedVehicle = vehicles.find(vehicle => vehicle._id === e.target.value);
                        setFormData(prev => ({
                          ...prev,
                          vehicleId: e.target.value,
                          fuelMileage: String(getVehicleFuelEfficiency(selectedVehicle) || 15),
                        }));
                      }}
                      className="mt-1 w-full rounded-lg px-3 py-2.5"
                      style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                    >
                      <option value="">Select Vehicle</option>
                      {vehicles.map(vehicle => (
                        <option key={vehicle._id} value={vehicle._id}>
                          {vehicle.plate || vehicle.name} - {vehicle.model} ({vehicle.status.replace('-', ' ')})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-sm font-medium" style={{ color: '#1A2332' }}>
                    Driver *
                    <select
                      value={formData.driverId}
                      onChange={(e) => setFormData({ ...formData, driverId: e.target.value })}
                      className="mt-1 w-full rounded-lg px-3 py-2.5"
                      style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                    >
                      <option value="">Select Driver</option>
                      {drivers.map(driver => (
                        <option key={driver._id} value={driver._id}>
                          {driver.name} ({driver.status.replace('-', ' ')}){driver.phone ? ` · ${driver.phone}` : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* Route Information */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1" style={{ color: '#1A2332' }}>From Location *</label>
                    <input
                      type="text"
                      value={formData.fromLocation}
                      onChange={(e) => setFormData({ ...formData, fromLocation: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg"
                      style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                      placeholder="e.g., Connaught Place, Delhi"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1" style={{ color: '#1A2332' }}>To Location *</label>
                    <input
                      type="text"
                      value={formData.toLocation}
                      onChange={(e) => setFormData({ ...formData, toLocation: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg"
                      style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                      placeholder="e.g., Gurugram Cyber City"
                    />
                  </div>
                </div>

                {/* Odometer Readings */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1" style={{ color: '#1A2332' }}>Start Odometer (km) *</label>
                    <input
                      type="number"
                      value={formData.startOdometer}
                      onChange={(e) => setFormData({ ...formData, startOdometer: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg"
                      style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                      placeholder="15000"
                      min="0"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1" style={{ color: '#1A2332' }}>End Odometer (km) *</label>
                    <input
                      type="number"
                      value={formData.endOdometer}
                      onChange={(e) => setFormData({ ...formData, endOdometer: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg"
                      style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                      placeholder="15035"
                      min="0"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1" style={{ color: '#1A2332' }}>Applied Rate (₹/km) *</label>
                    <input
                      type="number"
                      value={formData.ratePerKm}
                      onChange={(e) => setFormData({ ...formData, ratePerKm: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg"
                      style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                      min="0.01"
                      step="0.01"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1" style={{ color: '#1A2332' }}>Waiting Time (minutes)</label>
                    <input
                      type="number"
                      value={formData.waitingTime}
                      onChange={(e) => setFormData({ ...formData, waitingTime: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg"
                      style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                      placeholder="0"
                      min="0"
                    />
                  </div>
                </div>

                {/* Additional Services */}
                <div>
                  <label className="block text-sm font-medium mb-2" style={{ color: '#1A2332' }}>Additional Services (Optional)</label>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {AVAILABLE_SERVICES.map(service => (
                      <div
                        key={service.id}
                        className={`flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 transition-all ${service.id === 'fuel-charge' ? 'flex-wrap' : ''}`}
                        style={{ border: formData.selectedServices.includes(service.id) ? '2px solid #2563EB' : '1px solid #E5E7EB' }}
                      >
                        <input
                          id={`service-${service.id}`}
                          type="checkbox"
                          checked={formData.selectedServices.includes(service.id)}
                          onChange={() => toggleService(service)}
                          className="w-4 h-4 accent-blue-600"
                        />
                        <label htmlFor={`service-${service.id}`} className="flex-1 cursor-pointer">
                          <p className="font-medium text-sm" style={{ color: '#1A2332' }}>{service.name}</p>
                        </label>
                        {service.id === 'extra-hours' ? (
                          <div className="flex items-center gap-2">
                            <span className="min-w-20 text-xs" style={{ color: '#5A6C7D' }}>
                              {extraHourQuantity == null ? 'Set end time' : `${extraHourQuantity.toFixed(2)} hrs ×`}
                            </span>
                            <div className="relative w-28">
                              <span className="absolute left-2 top-1/2 -translate-y-1/2 text-sm" style={{ color: '#5A6C7D' }}>₹</span>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                aria-label="Extra hour rate per hour"
                                value={formData.servicePrices[service.id]}
                                onChange={(e) => setFormData({
                                  ...formData,
                                  servicePrices: { ...formData.servicePrices, [service.id]: e.target.value },
                                })}
                                className="w-full rounded-md py-2 pl-6 pr-2 text-sm"
                                style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                              />
                            </div>
                            <span className="text-xs" style={{ color: '#5A6C7D' }}>/hr</span>
                          </div>
                        ) : service.id === 'fuel-charge' ? (
                          <div className="ml-7 flex w-full flex-wrap items-center gap-2">
                            <span className="min-w-16 text-xs font-medium" style={{ color: '#5A6C7D' }}>
                              {fuelQuantity.toFixed(2)} L ×
                            </span>
                            <div className="flex items-center gap-1">
                              <span className="text-xs" style={{ color: '#5A6C7D' }}>Mileage:</span>
                              <input
                                type="number"
                                min="1"
                                step="0.1"
                                aria-label="Vehicle mileage in km/L"
                                value={formData.fuelMileage}
                                onChange={(e) => setFormData({ ...formData, fuelMileage: e.target.value })}
                                placeholder="15"
                                className="w-16 rounded-md px-2 py-1.5 text-sm"
                                style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                              />
                              <span className="text-xs" style={{ color: '#5A6C7D' }}>km/L</span>
                            </div>
                            <div className="relative w-24">
                              <span className="absolute left-2 top-1/2 -translate-y-1/2 text-sm" style={{ color: '#5A6C7D' }}>₹</span>
                              <input
                                type="number"
                                min="0.01"
                                step="0.01"
                                aria-label="Fuel rate per litre"
                                value={formData.servicePrices[service.id]}
                                onChange={(e) => setFormData({
                                  ...formData,
                                  servicePrices: { ...formData.servicePrices, [service.id]: e.target.value },
                                })}
                                placeholder="Rate/L"
                                className="w-full rounded-md py-1.5 pl-6 pr-2 text-sm"
                                style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                              />
                            </div>
                            <span className="text-xs" style={{ color: '#5A6C7D' }}>/L</span>
                          </div>
                        ) : (
                          <div className="relative w-28">
                            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-sm" style={{ color: '#5A6C7D' }}>₹</span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              aria-label={`${service.name} charge`}
                              value={formData.servicePrices[service.id]}
                              onChange={(e) => setFormData({
                                ...formData,
                                servicePrices: { ...formData.servicePrices, [service.id]: e.target.value },
                              })}
                              className="w-full rounded-md py-2 pl-6 pr-2 text-sm"
                              style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Payment */}
                <div className="p-4 rounded-lg space-y-3" style={{ backgroundColor: '#F8F9FA', border: '1px solid #E5E7EB' }}>
                  <h3 className="font-bold" style={{ color: '#1A2332' }}>Payment</h3>
                  <label className="block text-sm font-medium" style={{ color: '#1A2332' }}>
                    Paid to driver
                    <input
                      type="number"
                      min="0"
                      max={grossTotal}
                      step="0.01"
                      value={formData.clientPaidToDriver}
                      onChange={(e) => setFormData({
                        ...formData,
                        clientPaidToDriver: e.target.value,
                      })}
                      className="mt-1 w-full px-3 py-2.5 rounded-lg"
                      style={{ border: '1px solid #E5E7EB', outline: 'none' }}
                      placeholder="0"
                    />
                  </label>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <label className="block text-sm font-medium" style={{ color: '#1A2332' }}>
                      Payment Status
                      <select
                        value={formData.paymentStatus}
                        onChange={(e) => setFormData({
                          ...formData,
                          paymentStatus: e.target.value as PaymentStatus,
                        })}
                        className="mt-1 w-full px-3 py-2.5 rounded-lg"
                        style={{ border: '1px solid #E5E7EB', outline: 'none' }}
                      >
                        <option value="pending">Not Paid (Pending)</option>
                        <option value="paid">Paid</option>
                      </select>
                    </label>

                    {formData.paymentStatus === 'paid' ? (
                      <label className="block text-sm font-medium" style={{ color: '#1A2332' }}>
                        Payment Method
                        <select
                          value={formData.paymentMode}
                          onChange={(e) => setFormData({
                            ...formData,
                            paymentMode: e.target.value as PaymentMode,
                          })}
                          className="mt-1 w-full px-3 py-2.5 rounded-lg"
                          style={{ border: '1px solid #E5E7EB', outline: 'none' }}
                        >
                          <option value="cash">Cash</option>
                          <option value="online">Online</option>
                          <option value="both">Both (Cash + Online)</option>
                        </select>
                      </label>
                    ) : (
                      <p className="self-end pb-2 text-sm" style={{ color: '#5A6C7D' }}>
                        Payment is pending; choose a method when marking it paid.
                      </p>
                    )}
                  </div>

                  {formData.paymentStatus === 'paid' && formData.paymentMode !== 'cash' && (
                    <label className="block text-sm font-medium md:w-1/2" style={{ color: '#1A2332' }}>
                      Online Method
                      <select
                        value={formData.onlineMethod}
                        onChange={(e) => setFormData({
                          ...formData,
                          onlineMethod: e.target.value as OnlinePaymentMethod,
                        })}
                        className="mt-1 w-full px-3 py-2.5 rounded-lg"
                        style={{ border: '1px solid #E5E7EB', outline: 'none' }}
                      >
                        <option value="upi">UPI</option>
                        <option value="card">Card</option>
                        <option value="wallet">Wallet</option>
                      </select>
                    </label>
                  )}

                  {formData.paymentStatus === 'paid' && formData.paymentMode === 'both' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <label className="block text-sm font-medium" style={{ color: '#1A2332' }}>
                        Cash Amount
                        <input
                          type="number"
                          min="0.01"
                          max={totalCost}
                          step="0.01"
                          value={formData.cashPaid}
                          onChange={(e) => setFormData({ ...formData, cashPaid: e.target.value })}
                          className="mt-1 w-full px-3 py-2.5 rounded-lg"
                          style={{ border: '1px solid #E5E7EB', outline: 'none' }}
                          placeholder="Enter cash portion"
                        />
                      </label>
                      <div className="text-sm font-medium" style={{ color: '#1A2332' }}>
                        Online Amount
                        <p className="mt-1 px-3 py-2.5 rounded-lg bg-white" style={{ border: '1px solid #E5E7EB' }}>
                          ₹{formatCurrency(Math.max(totalCost - (Number(formData.cashPaid) || 0), 0))}
                        </p>
                      </div>
                    </div>
                  )}
                  {formData.paymentStatus === 'paid' && (
                    <p className="text-xs" style={{ color: '#5A6C7D' }}>
                      Trip total: ₹{formatCurrency(totalCost)}
                    </p>
                  )}
                </div>

                </div>

                <aside className="border-t lg:border-t-0 lg:border-l px-6 py-5 bg-gray-50 lg:overflow-y-auto" style={{ borderColor: '#E5E7EB' }}>
                  <div className="lg:sticky lg:top-0 space-y-5">
                    <div>
                      <h3 className="text-lg font-bold" style={{ color: '#1A2332' }}>Live Preview</h3>
                      <p className="text-sm mt-1" style={{ color: '#5A6C7D' }}>
                        Fare breakdown updates as you edit the trip.
                      </p>
                    </div>

                    <div className="rounded-lg bg-white p-4 space-y-3" style={{ border: '1px solid #E5E7EB' }}>
                      <h4 className="font-bold" style={{ color: '#1A2332' }}>Cost Breakdown</h4>
                      <div className="flex justify-between gap-3 text-sm">
                        <span style={{ color: '#5A6C7D' }}>
                          {formData.startOdometer || formData.endOdometer
                            ? `Distance (${totalKm} km × ₹${formatCurrency(Number(formData.ratePerKm) || 0)}/km)`
                            : 'Distance charge'}
                        </span>
                        <span className="font-medium" style={{ color: '#1A2332' }}>₹{formatCurrency(distanceCost)}</span>
                      </div>
                      {formData.existingBaseFare > 0 && !formData.startOdometer && !formData.endOdometer && (
                        <div className="flex justify-between gap-3 text-sm">
                          <span style={{ color: '#5A6C7D' }}>Existing trip fare</span>
                          <span className="font-medium" style={{ color: '#1A2332' }}>₹{formatCurrency(formData.existingBaseFare)}</span>
                        </div>
                      )}
                      {waitingCost > 0 && (
                        <div className="flex justify-between gap-3 text-sm">
                          <span style={{ color: '#5A6C7D' }}>Waiting ({formData.waitingTime} min)</span>
                          <span className="font-medium" style={{ color: '#1A2332' }}>₹{formatCurrency(waitingCost)}</span>
                        </div>
                      )}
                      {formData.selectedServices.map(serviceId => {
                        const service = AVAILABLE_SERVICES.find(item => item.id === serviceId);
                        if (!service) return null;
                        return (
                          <div key={service.id} className="flex justify-between gap-3 text-sm">
                            <span style={{ color: '#5A6C7D' }}>
                              {service.id === 'extra-hours'
                                ? `${service.name} (${extraHourQuantity?.toFixed(2) ?? '0.00'} × ₹${formatCurrency(Number(formData.servicePrices[service.id]) || 0)}/hr)`
                                : service.id === 'fuel-charge'
                                  ? `${service.name} (${fuelQuantity.toFixed(2)} L × ₹${formatCurrency(Number(formData.servicePrices[service.id]) || 0)}/L)`
                                  : service.name}
                            </span>
                            <span className="font-medium" style={{ color: '#1A2332' }}>
                              ₹{formatCurrency(getServiceAmount(
                                service.id,
                                Number(formData.servicePrices[service.id]) || 0,
                                extraHours,
                                fuelQuantity,
                              ))}
                            </span>
                          </div>
                        );
                      })}
                      <div className="flex justify-between gap-3 border-t pt-3 text-sm" style={{ borderColor: '#E5E7EB' }}>
                        <span className="font-medium" style={{ color: '#1A2332' }}>Subtotal</span>
                        <span className="font-medium" style={{ color: '#1A2332' }}>₹{formatCurrency(subtotal)}</span>
                      </div>
                      {discountAmount > 0 && (
                        <div className="flex justify-between gap-3 text-sm text-green-700">
                          <span>{currentMembership.riderTier === 'official' ? 'Employee' : 'Member'} discount ({discountPct}%)</span>
                          <span className="font-semibold">− ₹{formatCurrency(discountAmount)}</span>
                        </div>
                      )}
                      {gstIncluded && (
                        <div className="flex justify-between gap-3 text-sm">
                          <span style={{ color: '#5A6C7D' }}>GST (5%)</span>
                          <span className="font-medium" style={{ color: '#1A2332' }}>₹{formatCurrency(gstAmount)}</span>
                        </div>
                      )}
                      {clientPaidToDriver > 0 && (
                        <div className="flex justify-between gap-3 text-sm text-red-700">
                          <span>Paid to driver</span>
                          <span className="font-semibold">− ₹{formatCurrency(clientPaidToDriver)}</span>
                        </div>
                      )}
                      <div className="flex justify-between gap-3 border-t pt-3" style={{ borderColor: '#E5E7EB' }}>
                        <span className="font-bold" style={{ color: '#1A2332' }}>Total Cost</span>
                        <span className="font-bold text-xl text-green-600">₹{formatCurrency(totalCost)}</span>
                      </div>
                    </div>

                    <div className="rounded-lg bg-white p-4 space-y-2 text-sm" style={{ border: '1px solid #E5E7EB' }}>
                      <h4 className="font-bold" style={{ color: '#1A2332' }}>Trip Details</h4>
                      <p style={{ color: '#5A6C7D' }}>Customer: {formData.customerName || 'Not entered'}</p>
                      <p style={{ color: '#5A6C7D' }}>Route: {formData.fromLocation || 'Pickup'} → {formData.toLocation || 'Drop-off'}</p>
                      {(currentMembership.memberId || currentMembership.employeeId) && (
                        <p className="font-medium text-blue-700">
                          {currentMembership.employeeId ? 'Employee ID' : 'Member ID'}: {currentMembership.membershipId}
                        </p>
                      )}
                    </div>
                  </div>
                </aside>
              </div>

              {/* Modal Footer */}
              <div className="flex gap-3 px-6 py-4 border-t shrink-0" style={{ borderColor: '#E5E7EB' }}>
                <button
                  onClick={() => setShowModal(false)}
                  disabled={submitLoading}
                  className="flex-1 px-4 py-2.5 rounded-lg font-medium transition-all"
                  style={{ border: '1px solid #E5E7EB', color: '#5A6C7D' }}
                >
                  Cancel
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={submitLoading}
                  className="flex-1 px-4 py-2.5 rounded-lg text-white font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{ background: submitLoading ? '#9CA3AF' : 'linear-gradient(135deg, #2563EB 0%, #1E40AF 100%)' }}
                >
                  {submitLoading ? (
                    <span className="flex items-center justify-center gap-2">
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      {editingTrip ? 'Updating...' : 'Creating...'}
                    </span>
                  ) : (
                    editingTrip ? 'Update Trip' : 'Create Trip'
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {paymentTrip && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
              <div className="flex items-center justify-between border-b px-6 py-4">
                <div>
                  <h2 className="text-lg font-bold text-gray-900">Update Payment</h2>
                  <p className="text-sm text-gray-500">Trip #{paymentTrip.tripNumber}</p>
                </div>
                <button
                  onClick={() => setPaymentTrip(null)}
                  disabled={savingPayment}
                  className="rounded-lg p-1 hover:bg-gray-100"
                  aria-label="Close payment dialog"
                >
                  <X className="h-5 w-5 text-gray-500" />
                </button>
              </div>
              <div className="space-y-4 px-6 py-5">
                <div className="flex justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm">
                  <span className="text-gray-600">Trip total</span>
                  <span className="font-semibold">₹{formatCurrency(paymentTrip.charges.totalFare)}</span>
                </div>
                <label className="block text-sm font-medium text-gray-700">
                  Payment Status
                  <select
                    value={paymentForm.status}
                    onChange={(event) => setPaymentForm({
                      ...paymentForm,
                      status: event.target.value === 'paid' ? 'paid' : 'pending',
                    })}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2.5"
                  >
                    <option value="pending">Not Paid (Pending)</option>
                    <option value="paid">Paid</option>
                  </select>
                </label>

                {paymentForm.status === 'paid' ? (
                  <>
                    <label className="block text-sm font-medium text-gray-700">
                      Payment Method
                      <select
                        value={paymentForm.mode}
                        onChange={(event) => setPaymentForm({
                          ...paymentForm,
                          mode: event.target.value === 'online' || event.target.value === 'both'
                            ? event.target.value
                            : 'cash',
                        })}
                        className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2.5"
                      >
                        <option value="cash">Cash</option>
                        <option value="online">Online</option>
                        <option value="both">Both (Cash + Online)</option>
                      </select>
                    </label>
                    {paymentForm.mode !== 'cash' && (
                      <label className="block text-sm font-medium text-gray-700">
                        Online Method
                        <select
                          value={paymentForm.onlineMethod}
                          onChange={(event) => setPaymentForm({
                            ...paymentForm,
                            onlineMethod: event.target.value === 'card' || event.target.value === 'wallet'
                              ? event.target.value
                              : 'upi',
                          })}
                          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2.5"
                        >
                          <option value="upi">UPI</option>
                          <option value="card">Card</option>
                          <option value="wallet">Wallet</option>
                        </select>
                      </label>
                    )}
                    {paymentForm.mode === 'both' && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <label className="block text-sm font-medium text-gray-700">
                          Cash Amount
                          <input
                            type="number"
                            min="0.01"
                            max={paymentTrip.charges.totalFare}
                            step="0.01"
                            value={paymentForm.cashAmount}
                            onChange={(event) => setPaymentForm({
                              ...paymentForm,
                              cashAmount: event.target.value,
                            })}
                            className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2.5"
                            placeholder="Enter cash portion"
                          />
                        </label>
                        <div className="text-sm font-medium text-gray-700">
                          Online Amount
                          <p className="mt-1 rounded-lg border border-gray-300 bg-gray-50 px-3 py-2.5">
                            ₹{formatCurrency(Math.max(
                              paymentTrip.charges.totalFare - (Number(paymentForm.cashAmount) || 0),
                              0,
                            ))}
                          </p>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-gray-500">No payment received yet.</p>
                )}
              </div>
              <div className="flex justify-end gap-2 border-t px-6 py-4">
                <button
                  onClick={() => setPaymentTrip(null)}
                  disabled={savingPayment}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700"
                >
                  Cancel
                </button>
                <button
                  onClick={savePayment}
                  disabled={savingPayment}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  {savingPayment ? 'Saving…' : 'Save Payment'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* {assigningTrip && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
              <div className="flex items-center justify-between border-b px-6 py-4">
                <div>
                  <h2 className="text-lg font-bold text-gray-900">Assign driver and vehicle</h2>
                  <p className="text-sm text-gray-500">Trip #{assigningTrip.tripNumber}</p>
                </div>
                <button
                  onClick={() => setAssigningTrip(null)}
                  disabled={savingAssignment}
                  className="rounded-lg p-1 hover:bg-gray-100"
                  aria-label="Close assignment dialog"
                >
                  <X className="h-5 w-5 text-gray-500" />
                </button>
              </div>
              <div className="space-y-4 px-6 py-5">
                <label className="block text-sm font-medium text-gray-700">
                  Vehicle
                  <select
                    value={assignmentForm.vehicleId}
                    onChange={(event) => {
                      const vehicleId = event.target.value;
                      const vehicle = vehicles.find(item => sameId(item._id, vehicleId));
                      const driver = vehicle ? assignedDriverForVehicle(vehicle) : undefined;
                      setAssignmentForm({
                        vehicleId,
                        driverId: driver?._id || '',
                      });
                    }}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2.5"
                  >
                    <option value="">Select vehicle</option>
                    {assignmentVehicles.map(vehicle => {
                      const driver = assignedDriverForVehicle(vehicle);
                      return (
                        <option key={vehicle._id} value={vehicle._id}>
                          {vehicle.plate || vehicle.name} · {vehicle.model}
                          {driver ? ` — Driver: ${driver.name}` : ''}
                        </option>
                      );
                    })}
                  </select>
                </label>
                <label className="block text-sm font-medium text-gray-700">
                  Driver
                  <select
                    value={assignmentForm.driverId}
                    onChange={(event) => {
                      const driverId = event.target.value;
                      const driver = drivers.find(item => sameId(item._id, driverId));
                      const vehicle = driver ? assignedVehicleForDriver(driver) : undefined;
                      setAssignmentForm({
                        driverId,
                        vehicleId: vehicle?._id || '',
                      });
                    }}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2.5"
                  >
                    <option value="">Select driver</option>
                    {assignmentDrivers.map(driver => {
                      const vehicle = assignedVehicleForDriver(driver);
                      return (
                        <option key={driver._id} value={driver._id}>
                          {driver.name}{vehicle ? ` — Vehicle: ${vehicle.plate || vehicle.name}` : ''}
                        </option>
                      );
                    })}
                  </select>
                </label>
              </div>
              <div className="flex justify-end gap-2 border-t px-6 py-4">
                <button
                  onClick={() => setAssigningTrip(null)}
                  disabled={savingAssignment}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700"
                >
                  Cancel
                </button>
                <button
                  onClick={saveAssignment}
                  disabled={savingAssignment || !assignmentForm.driverId || !assignmentForm.vehicleId}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  {savingAssignment ? 'Saving…' : 'Save assignment'}
                </button>
              </div>
            </div>
          </div>
        )} */}
      </div>
    </div>
  );
}