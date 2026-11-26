'use client';
import React, { useEffect, useState } from 'react';
import { Car, Menu, Bell, Settings, Plus, Edit, Trash2, MapPin, Calendar, X, User, Navigation, Clock, DollarSign, Package, Check, AlertCircle, FileText, Download } from 'lucide-react';
import Link from 'next/link';
import { exportToExcel } from '@/lib/exportToExcel';

interface Customer {
  _id: string;
  name: string;
  phone: string;
  email?: string;
}

interface Vehicle {
  _id: string;
  plate: string;
  name?: string;
  model: string;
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

interface Trip {
  _id: string;
  tripNumber: string;
  customer: {
    id?: string;
    name: string;
    phone: string;
  };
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
  tripTime?: string;
  tripEndTime?: string;
  createdAt: string;
}

interface ApiTrip {
  _id?: string;
  tripNumber?: string;
  customer?: { id?: string; name?: string; phone?: string } | null;
  driver?: { name?: string; driverId?: string } | null;
  vehicle?: { model?: string; plate?: string; number?: string; vehicleId?: string } | null;
  route?: { pickup?: string; dropoff?: string; estimatedKm?: number } | null;
  timing?: { tripDate?: string; startTime?: string; endTime?: string } | null;
  odometer?: { start?: number; end?: number; totalKm?: number } | null;
  distanceKm?: number | null;
  charges?: {
    totalFare?: number;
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
    if (form.mode === 'cash') {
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
  tripTime: toTimeInputValue(trip.timing?.startTime || trip.tripTime || ''),
  tripEndTime: toTimeInputValue(trip.timing?.endTime || ''),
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
  Object.fromEntries(AVAILABLE_SERVICES.map(service => [service.id, String(service.price)]));

const toDateInputValue = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return new Date().toISOString().split('T')[0];
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

export default function DynamicTripsPage() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [assigningTrip, setAssigningTrip] = useState<Trip | null>(null);
  const [assignmentForm, setAssignmentForm] = useState({ driverId: '', vehicleId: '' });
  const [savingAssignment, setSavingAssignment] = useState(false);
  const [paymentTrip, setPaymentTrip] = useState<Trip | null>(null);
  const [paymentForm, setPaymentForm] = useState<PaymentForm>({
    status: 'pending',
    mode: 'cash',
    onlineMethod: 'upi',
    cashAmount: '',
  });
  const [savingPayment, setSavingPayment] = useState(false);

  // Dynamic data from DB
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);

  const [formData, setFormData] = useState({
    customerId: '',
    vehicleId: '',
    driverId: '',
    fromLocation: '',
    toLocation: '',
    startOdometer: '',
    endOdometer: '',
    waitingTime: '0',
    selectedServices: [] as string[],
    servicePrices: defaultServicePrices(),
    existingBaseFare: 0,
    existingDistanceCost: 0,
    tripDate: new Date().toISOString().split('T')[0],
    tripTime: new Date().toTimeString().slice(0, 5),
    tripEndTime: '',
    paymentStatus: 'pending' as PaymentStatus,
    paymentMode: 'cash' as PaymentMode,
    onlineMethod: 'upi' as OnlinePaymentMethod,
    cashPaid: '',
  });

  // Load all data on mount
  useEffect(() => {
    loadAllData();
  }, []);

  const loadAllData = async () => {
    setLoading(true);
    try {
      await Promise.all([
        loadTrips(),
        loadCustomers(),
        loadVehicles(),
        loadDrivers()
      ]);
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadTrips = async () => {
    try {
      const res = await fetch('/api/trip');
      if (!res.ok) throw new Error('Failed to fetch trips');
      const data = await res.json();
      setTrips((Array.isArray(data.trips) ? data.trips : []).map((trip: ApiTrip) => normalizeTrip(trip)));
    } catch (error) {
      console.error('Error loading trips:', error);
    }
  };

  const loadCustomers = async () => {
    try {
      const res = await fetch('/api/customer');
      if (!res.ok) throw new Error('Failed to fetch customers');
      const data = await res.json();
      setCustomers(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error loading customers:', error);
    }
  };

  const loadVehicles = async () => {
    try {
      const res = await fetch('/api/vehicle');
      if (!res.ok) throw new Error('Failed to fetch vehicles');
      const data = await res.json();
      setVehicles(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error loading vehicles:', error);
    }
  };

  const loadDrivers = async () => {
    try {
      const res = await fetch('/api/driver?active=true');
      if (!res.ok) throw new Error('Failed to fetch drivers');
      const data = await res.json();
      setDrivers(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error loading drivers:', error);
    }
  };

  const calculateTotals = () => {
    const start = parseFloat(formData.startOdometer) || 0;
    const end = parseFloat(formData.endOdometer) || 0;
    const totalKm = end > start ? end - start : 0;
    const kmCost = totalKm * COST_PER_KM;
    
    const waitingMinutes = parseFloat(formData.waitingTime) || 0;
    const waitingCost = waitingMinutes * WAITING_COST_PER_MIN;
    const hasOdometerReadings = formData.startOdometer !== '' || formData.endOdometer !== '';
    const distanceCost = hasOdometerReadings ? kmCost : formData.existingDistanceCost;
    
    const servicesCost = formData.selectedServices.reduce(
      (sum, serviceId) => sum + (Number(formData.servicePrices[serviceId]) || 0),
      0,
    );
    
    const totalCost = distanceCost + waitingCost + servicesCost
      + (hasOdometerReadings ? 0 : formData.existingBaseFare);
    
    return { totalKm, kmCost, distanceCost, waitingCost, servicesCost, totalCost };
  };

  const handleAddTrip = () => {
    setEditingTrip(null);
    setFormData({
      customerId: '',
      vehicleId: '',
      driverId: '',
      fromLocation: '',
      toLocation: '',
      startOdometer: '',
      endOdometer: '',
      waitingTime: '0',
      selectedServices: [],
      servicePrices: defaultServicePrices(),
      existingBaseFare: 0,
      existingDistanceCost: 0,
      tripDate: new Date().toISOString().split('T')[0],
      tripTime: new Date().toTimeString().slice(0, 5),
      tripEndTime: '',
      paymentStatus: 'pending',
      paymentMode: 'cash',
      onlineMethod: 'upi',
      cashPaid: '',
    });
    setShowModal(true);
  };

  const handleEditTrip = (trip: Trip) => {
    setEditingTrip(trip);
    
    // Find customer ID
    const customer = customers.find(c => c._id === trip.customer.id)
      || customers.find(c => c.name === trip.customer.name);
    const vehicle = vehicles.find(v => v._id === trip.vehicle.vehicleId)
      || vehicles.find(v => v.plate === trip.vehicle.number);
    const driver = drivers.find(d => d._id === trip.driver.driverId)
      || drivers.find(d => d.name === trip.driver.name);

    setFormData({
      customerId: customer?._id || trip.customer.id || '',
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
          (prices, service) => ({ ...prices, [service.id]: String(service.price) }),
          {},
        ),
      },
      existingDistanceCost: trip.charges.distanceCost || 0,
      existingBaseFare: Math.max(
        trip.charges.totalFare
          - (trip.charges.distanceCost || 0)
          - (trip.charges.waitingCost || (trip.tripDetails?.waitingTime || 0) * WAITING_COST_PER_MIN)
          - (trip.tripDetails?.additionalServices || []).reduce((sum, service) => sum + service.price, 0),
        0,
      ),
      tripDate: trip.tripDate ? toDateInputValue(trip.tripDate) : new Date().toISOString().split('T')[0],
      tripTime: trip.tripTime || new Date().toTimeString().slice(0, 5),
      tripEndTime: trip.tripEndTime || '',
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
    if (!formData.customerId || !formData.vehicleId || !formData.driverId || 
        !formData.fromLocation || !formData.toLocation) {
      alert('Please fill all required fields');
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
      const customer = customers.find(c => c._id === formData.customerId);
      const vehicle = vehicles.find(v => v._id === formData.vehicleId);
      const driver = drivers.find(d => d._id === formData.driverId);

      if (!customer || !vehicle || !driver) {
        alert('Invalid customer, vehicle, or driver selected');
        return;
      }

      const { totalKm, kmCost, waitingCost, totalCost } = calculateTotals();
      const selectedServicesList = AVAILABLE_SERVICES
        .filter(service => formData.selectedServices.includes(service.id))
        .map(service => ({
          ...service,
          price: Number(formData.servicePrices[service.id]) || 0,
        }));
      const payment = getPaymentDetails({
        status: formData.paymentStatus,
        mode: formData.paymentMode,
        onlineMethod: formData.onlineMethod,
        cashAmount: formData.cashPaid,
      }, totalCost);

      const tripData = {
        customer: {
          id: customer._id,
          name: customer.name,
          phone: customer.phone,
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
          startTime: formData.tripTime,
          endTime: formData.tripEndTime,
        },
        charges: {
          costPerKm: COST_PER_KM,
          distanceCost: kmCost,
          waitingMinutes: Number(formData.waitingTime) || 0,
          waitingCost,
          additionalServices: selectedServicesList,
          subtotal: totalCost,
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

      await loadTrips();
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

  const { totalKm, distanceCost, waitingCost, servicesCost, totalCost } = calculateTotals();
  
  // Filter available vehicles and drivers
  const availableVehicles = vehicles.filter(v => 
    v.status === 'available' || v._id === formData.vehicleId
  );
  const availableDrivers = drivers.filter(d => 
    d.status === 'available' || d._id === formData.driverId
  );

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
  const assignmentDrivers = drivers.filter(driver => {
    const vehicle = assignedVehicleForDriver(driver);
    const isCurrentSelection = Boolean(
      vehicle
      && sameId(driver._id, assignmentForm.driverId)
      && sameId(vehicle._id, assignmentForm.vehicleId),
    );
    return Boolean(vehicle)
      && (driver.status !== 'on-trip' || isCurrentSelection)
      && (vehicle?.status === 'available' || isCurrentSelection);
  });
  const assignmentVehicles = vehicles.filter(vehicle => {
    const driver = assignedDriverForVehicle(vehicle);
    const isCurrentSelection = Boolean(
      driver
      && sameId(vehicle._id, assignmentForm.vehicleId)
      && sameId(driver._id, assignmentForm.driverId),
    );
    return Boolean(driver)
      && (vehicle.status === 'available' || isCurrentSelection)
      && (driver?.status !== 'on-trip' || isCurrentSelection);
  });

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

  const saveAssignment = async () => {
    if (!assigningTrip || !assignmentForm.driverId || !assignmentForm.vehicleId) {
      alert('Select both a driver and a vehicle');
      return;
    }

    const driver = drivers.find(item => sameId(item._id, assignmentForm.driverId));
    const vehicle = vehicles.find(item => sameId(item._id, assignmentForm.vehicleId));
    const currentPairCanBeRepaired = Boolean(
      assigningTrip.driver.driverId === assignmentForm.driverId
      && assigningTrip.vehicle.vehicleId === assignmentForm.vehicleId
      && (!driver?.vehicleId || sameId(driver.vehicleId, assignmentForm.vehicleId))
      && (!vehicle?.assignedDriverId || sameId(vehicle.assignedDriverId, assignmentForm.driverId)),
    );
    const pairIsAssigned = Boolean(
      driver
      && vehicle
      && (
        (sameId(driver.vehicleId, vehicle._id) && sameId(vehicle.assignedDriverId, driver._id))
        || (sameId(driver.vehicleId, vehicle._id) && !vehicle.assignedDriverId)
        || (sameId(vehicle.assignedDriverId, driver._id) && !driver.vehicleId)
        || currentPairCanBeRepaired
      ),
    );
    if (!pairIsAssigned) {
      alert('Select the vehicle already assigned to this driver.');
      return;
    }

    setSavingAssignment(true);
    try {
      const response = await fetch('/api/trip', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          _id: assigningTrip._id,
          driverId: assignmentForm.driverId,
          vehicleId: assignmentForm.vehicleId,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not assign driver');
      await Promise.all([loadTrips(), loadVehicles(), loadDrivers()]);
      setAssigningTrip(null);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Could not assign driver');
    } finally {
      setSavingAssignment(false);
    }
  };

  const totalRevenue = trips.reduce((sum, t) => sum + (t.charges?.totalFare || 0), 0);
  const activeTrips = trips.filter(t => ['pending', 'accepted', 'ongoing'].includes(t.status)).length;
  const completedTrips = trips.filter(t => t.status === 'completed').length;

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
                ['Trip ID', 'Customer', 'Phone', 'Driver', 'Vehicle', 'Pickup', 'Dropoff', 'Total KM', 'Waiting (min)', 'Total Cost (₹)', 'Trip Status', 'Payment Status', 'Payment Method', 'Date', 'Start Time', 'End Time'],
                trips.map(trip => [
                  trip.tripNumber,
                  trip.customer.name,
                  trip.customer.phone,
                  trip.driver.name,
                  `${trip.vehicle.number} ${trip.vehicle.model}`.trim(),
                  trip.route.pickup,
                  trip.route.dropoff,
                  trip.tripDetails?.totalKm || 0,
                  trip.tripDetails?.waitingTime || 0,
                  trip.charges.totalFare,
                  trip.status,
                  trip.payment.status,
                  getPaymentMethodLabel(trip.payment),
                  trip.tripDate ? new Date(trip.tripDate).toLocaleDateString('en-IN') : '',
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
            { label: 'Total Trips', value: trips.length, icon: Navigation, color: '#2563EB' },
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

        {/* Trips List */}
        <div className="grid grid-cols-1 gap-6">
          {trips.length === 0 ? (
            <div className="bg-white rounded-xl p-12 text-center" style={{ border: '1px solid #E5E7EB' }}>
              <Navigation className="w-16 h-16 mx-auto mb-4" style={{ color: '#9CA3AF' }} />
              <h3 className="text-xl font-bold mb-2" style={{ color: '#1A2332' }}>No trips yet</h3>
              <p style={{ color: '#5A6C7D' }}>Create your first trip to get started</p>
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
                      {!['completed', 'cancelled'].includes(trip.status) && (
                        <button
                          onClick={() => openAssignment(trip)}
                          className="px-3 py-2 rounded-lg border font-medium text-sm hover:bg-blue-50"
                          style={{ borderColor: '#2563EB', color: '#2563EB' }}
                        >
                          {trip.driver.driverId && trip.vehicle.vehicleId ? 'Reassign' : 'Assign'}
                        </button>
                      )}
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

        {/* Create/Edit Trip Modal */}
        {showModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-xl max-w-3xl w-full max-h-[90vh] flex flex-col">
              
              <div className="flex items-center justify-between px-6 py-4 border-b shrink-0" style={{ borderColor: '#E5E7EB' }}>
                <h2 className="text-lg font-bold" style={{ color: '#1A2332' }}>
                  {editingTrip ? 'Edit Trip' : 'Create New Trip'}
                </h2>
                <button onClick={() => setShowModal(false)} className="p-1 hover:bg-gray-100 rounded-lg">
                  <X className="w-5 h-5" style={{ color: '#5A6C7D' }} />
                </button>
              </div>

              <div className="px-6 py-4 space-y-4 overflow-y-auto flex-1">
                
                {/* Date and Time */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1" style={{ color: '#1A2332' }}>Trip Date *</label>
                    <input
                      type="date"
                      value={formData.tripDate}
                      onChange={(e) => setFormData({ ...formData, tripDate: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg"
                      style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                    />
                  </div>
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
                </div>

                {/* Customer, Vehicle, Driver */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1" style={{ color: '#1A2332' }}>
                      Customer *
                      {customers.length === 0 && <span className="text-red-600 text-xs ml-2">(No customers)</span>}
                    </label>
                    <select
                      value={formData.customerId}
                      onChange={(e) => setFormData({ ...formData, customerId: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg"
                      style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                    >
                      <option value="">Select Customer</option>
                      {customers.map(c => (
                        <option key={c._id} value={c._id}>
                          {c.name} ({c.phone})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1" style={{ color: '#1A2332' }}>
                      Vehicle *
                      {availableVehicles.length === 0 && <span className="text-red-600 text-xs ml-2">(None available)</span>}
                    </label>
                    <select
                      value={formData.vehicleId}
                      onChange={(e) => setFormData({ ...formData, vehicleId: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg"
                      style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                    >
                      <option value="">Select Vehicle</option>
                      {availableVehicles.map(v => (
                        <option key={v._id} value={v._id}>
                          {v.plate || v.name} - {v.model}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1" style={{ color: '#1A2332' }}>
                      Driver *
                      {availableDrivers.length === 0 && <span className="text-red-600 text-xs ml-2">(None available)</span>}
                    </label>
                    <select
                      value={formData.driverId}
                      onChange={(e) => setFormData({ ...formData, driverId: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg"
                      style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                    >
                      <option value="">Select Driver</option>
                      {availableDrivers.map(d => (
                        <option key={d._id} value={d._id}>
                          {d.name} ({d.phone})
                        </option>
                      ))}
                    </select>
                  </div>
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
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
                        className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 transition-all"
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
                            className="w-full pl-6 pr-2 py-2 rounded-md text-sm"
                            style={{ border: '1px solid #E5E7EB', color: '#1A2332', outline: 'none' }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Payment */}
                <div className="p-4 rounded-lg space-y-3" style={{ backgroundColor: '#F8F9FA', border: '1px solid #E5E7EB' }}>
                  <h3 className="font-bold" style={{ color: '#1A2332' }}>Payment</h3>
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

                {/* Cost Breakdown */}
                <div className="p-4 rounded-lg" style={{ backgroundColor: '#F8F9FA', border: '1px solid #E5E7EB' }}>
                  <h3 className="font-bold mb-3" style={{ color: '#1A2332' }}>Cost Breakdown</h3>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                    <span style={{ color: '#5A6C7D' }}>
                      {formData.startOdometer || formData.endOdometer
                        ? `Distance: ${totalKm} km × ₹${formatCurrency(COST_PER_KM)}/km`
                        : 'Distance charge'}
                    </span>
                      <span className="font-medium" style={{ color: '#1A2332' }}>₹{formatCurrency(distanceCost)}</span>
                    </div>
                    {formData.existingBaseFare > 0 && !formData.startOdometer && !formData.endOdometer && (
                      <div className="flex justify-between text-sm">
                        <span style={{ color: '#5A6C7D' }}>Existing trip fare</span>
                        <span className="font-medium" style={{ color: '#1A2332' }}>₹{formatCurrency(formData.existingBaseFare)}</span>
                      </div>
                    )}
                    {parseFloat(formData.waitingTime) > 0 && (
                      <div className="flex justify-between text-sm">
                        <span style={{ color: '#5A6C7D' }}>Waiting: {formData.waitingTime} min × ₹{formatCurrency(WAITING_COST_PER_MIN)}/min</span>
                        <span className="font-medium" style={{ color: '#1A2332' }}>₹{formatCurrency(waitingCost)}</span>
                      </div>
                    )}
                    {servicesCost > 0 && (
                      <div className="flex justify-between text-sm">
                        <span style={{ color: '#5A6C7D' }}>Additional Services ({formData.selectedServices.length})</span>
                        <span className="font-medium" style={{ color: '#1A2332' }}>₹{formatCurrency(servicesCost)}</span>
                      </div>
                    )}
                    <div className="pt-2 mt-2 flex justify-between" style={{ borderTop: '1px solid #E5E7EB' }}>
                      <span className="font-bold" style={{ color: '#1A2332' }}>Total Cost</span>
                      <span className="font-bold text-xl text-green-600">₹{formatCurrency(totalCost)}</span>
                    </div>
                  </div>
                </div>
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

        {assigningTrip && (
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
        )}
      </div>
    </div>
  );
}