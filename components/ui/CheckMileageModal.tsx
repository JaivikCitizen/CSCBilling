'use client';

import { useEffect, useMemo, useState } from 'react';
import { Gauge, X } from 'lucide-react';

type Vehicle = {
  _id: string;
  name: string;
  plate: string;
  shortCode?: string;
  fuelType?: string;
  mileage?: string;
  avgMileage?: number | null;
  fuelEfficiency?: number | null;
};

type FuelRow = {
  _id: string;
  date: string;
  amount: number;
  quantity: number;
  ratePerUnit: number;
  meterReading: number | null;
  kmSinceLast: number | null;
  mileage: number | null;
};

type FuelSummary = {
  avgMileage: number | null;
  avgRate: number | null;
  fills: number;
};

export default function CheckMileageModal({ onClose }: { onClose: () => void }) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loadingVehicles, setLoadingVehicles] = useState(true);
  const [vehicleId, setVehicleId] = useState('');

  const [fuelRows, setFuelRows] = useState<FuelRow[]>([]);
  const [fuelSummary, setFuelSummary] = useState<FuelSummary | null>(null);
  const [loadingFuel, setLoadingFuel] = useState(false);

  const [startKm, setStartKm] = useState('');
  const [endKm, setEndKm] = useState('');
  const [distanceKm, setDistanceKm] = useState('');
  const [fuelUsed, setFuelUsed] = useState('');
  const [fuelRate, setFuelRate] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/vehicle', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => {
        if (cancelled) return;
        const arr = Array.isArray(list) ? list : list?.rows ?? [];
        setVehicles(arr);
        if (arr.length > 0) setVehicleId(arr[0]._id);
      })
      .catch(() => {
        if (!cancelled) setVehicles([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingVehicles(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v._id === vehicleId) ?? null,
    [vehicles, vehicleId],
  );

  useEffect(() => {
    if (!vehicleId) {
      setFuelRows([]);
      setFuelSummary(null);
      return;
    }
    let cancelled = false;
    setLoadingFuel(true);
    fetch(`/api/fuel?vehicleId=${vehicleId}&limit=5`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const rows: FuelRow[] = Array.isArray(data.rows) ? data.rows : [];
        setFuelRows(rows);
        setFuelSummary(data.summary ?? null);

        const latestReading = rows.find((r) => r.meterReading != null)?.meterReading;
        if (latestReading != null) {
          setStartKm(String(latestReading));
        } else {
          setStartKm('');
        }
        setEndKm('');
        setDistanceKm('');
        if (data.summary?.avgRate) {
          setFuelRate(String(data.summary.avgRate));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFuelRows([]);
          setFuelSummary(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingFuel(false);
      });
    return () => {
      cancelled = true;
    };
  }, [vehicleId]);

  const handleOdometerChange = (nextStart: string, nextEnd: string) => {
    setStartKm(nextStart);
    setEndKm(nextEnd);
    const s = Number(nextStart);
    const e = Number(nextEnd);
    if (nextStart !== '' && nextEnd !== '' && Number.isFinite(s) && Number.isFinite(e) && e >= s) {
      setDistanceKm(String(Math.round((e - s) * 100) / 100));
    }
  };

  const vehicleMileage =
    fuelSummary?.avgMileage ??
    selectedVehicle?.avgMileage ??
    selectedVehicle?.fuelEfficiency ??
    null;

  const unit = selectedVehicle?.fuelType?.toLowerCase().includes('cng') ? 'kg' : 'L';
  const distNum = Number(distanceKm);
  const hasDistance = distanceKm !== '' && Number.isFinite(distNum) && distNum > 0;
  const fuelNum = Number(fuelUsed);
  const hasFuel = fuelUsed !== '' && Number.isFinite(fuelNum) && fuelNum > 0;
  const rateNum = Number(fuelRate);
  const hasRate = fuelRate !== '' && Number.isFinite(rateNum) && rateNum > 0;

  const actualMileage =
    hasDistance && hasFuel ? Math.round((distNum / fuelNum) * 100) / 100 : null;
  const estFuelNeeded =
    hasDistance && vehicleMileage && vehicleMileage > 0
      ? Math.round((distNum / vehicleMileage) * 100) / 100
      : null;
  const estFuelCost =
    estFuelNeeded != null && hasRate ? Math.round(estFuelNeeded * rateNum) : null;

  const displayPlate = (v: Vehicle) =>
    v.plate?.startsWith('PENDING') ? v.shortCode || 'Unplated' : v.plate;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-2 sm:p-4">
      <div className="w-full max-w-xl max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-xl bg-white shadow-xl">
        <div className="sticky top-0 flex items-center justify-between border-b border-gray-200 bg-white px-5 py-4">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-blue-50 p-1.5 text-blue-600">
              <Gauge className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-semibold text-gray-900">Check Mileage & Distance</h2>
              <p className="text-xs text-gray-500">
                Select a vehicle and enter KM / fuel to check mileage or distance estimate
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-gray-500 hover:bg-gray-100"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">
              Select Vehicle (Gadi)
            </label>
            <select
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              disabled={loadingVehicles}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            >
              {loadingVehicles && <option value="">Loading vehicles…</option>}
              {!loadingVehicles && vehicles.length === 0 && (
                <option value="">No vehicles found</option>
              )}
              {vehicles.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.shortCode ? `${v.shortCode} — ` : ''}
                  {v.name} ({displayPlate(v)})
                </option>
              ))}
            </select>
          </div>

          {selectedVehicle && (
            <div className="grid grid-cols-3 gap-3 rounded-lg border border-blue-100 bg-blue-50/70 p-3 text-xs">
              <div>
                <div className="text-gray-500">Avg Mileage</div>
                <div className="mt-0.5 text-sm font-semibold text-gray-900">
                  {loadingFuel
                    ? '…'
                    : vehicleMileage
                      ? `${vehicleMileage} km/${unit}`
                      : 'No data'}
                </div>
              </div>
              <div>
                <div className="text-gray-500">Fuel Type</div>
                <div className="mt-0.5 text-sm font-semibold text-gray-900">
                  {selectedVehicle.fuelType || '—'}
                </div>
              </div>
              <div>
                <div className="text-gray-500">Odometer</div>
                <div className="mt-0.5 text-sm font-semibold text-gray-900">
                  {selectedVehicle.mileage || '0 km'}
                </div>
              </div>
            </div>
          )}

          <div className="space-y-3 rounded-lg border border-gray-200 p-4">
            <div className="text-sm font-medium text-gray-800">
              Distance & Mileage Calculator
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block">
                <span className="mb-1 block text-[11px] text-gray-600">Start KM</span>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  placeholder="e.g. 45200"
                  value={startKm}
                  onChange={(e) => handleOdometerChange(e.target.value, endKm)}
                  className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] text-gray-600">End KM</span>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  placeholder="e.g. 45480"
                  value={endKm}
                  onChange={(e) => handleOdometerChange(startKm, e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-gray-700">
                  Distance (km)
                </span>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  placeholder="e.g. 280"
                  value={distanceKm}
                  onChange={(e) => setDistanceKm(e.target.value)}
                  className="w-full rounded-lg border border-blue-300 bg-blue-50/30 px-2.5 py-1.5 text-sm font-medium"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[11px] text-gray-600">
                  Fuel Used ({unit}) — optional
                </span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder={`e.g. 14 ${unit}`}
                  value={fuelUsed}
                  onChange={(e) => setFuelUsed(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] text-gray-600">
                  Fuel Rate (₹/{unit}) — optional
                </span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="e.g. 90"
                  value={fuelRate}
                  onChange={(e) => setFuelRate(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm"
                />
              </label>
            </div>

            {(hasDistance || actualMileage !== null) && (
              <div className="mt-2 space-y-1.5 rounded-lg bg-gray-50 p-3 text-sm">
                {hasDistance && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">Distance covered</span>
                    <strong className="text-gray-900">{distNum} km</strong>
                  </div>
                )}
                {actualMileage !== null && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">Calculated mileage</span>
                    <strong
                      className={
                        vehicleMileage && actualMileage < vehicleMileage * 0.85
                          ? 'text-red-600'
                          : 'text-emerald-700'
                      }
                    >
                      {actualMileage} km/{unit}
                      {vehicleMileage ? ` (avg ${vehicleMileage})` : ''}
                    </strong>
                  </div>
                )}
                {estFuelNeeded !== null && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">
                      Est. fuel needed (@ {vehicleMileage} km/{unit})
                    </span>
                    <strong className="text-gray-900">
                      {estFuelNeeded} {unit}
                    </strong>
                  </div>
                )}
                {estFuelCost !== null && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">Est. fuel cost</span>
                    <strong className="text-gray-900">
                      ₹{estFuelCost.toLocaleString('en-IN')}
                    </strong>
                  </div>
                )}
              </div>
            )}
          </div>

          {fuelRows.length > 0 && (
            <div>
              <div className="mb-2 text-xs font-medium text-gray-600">
                Recent Fuel Fills (Last {fuelRows.length})
              </div>
              <div className="overflow-x-auto rounded-lg border border-gray-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 text-gray-500">
                    <tr>
                      <th className="px-3 py-2 font-medium">Date</th>
                      <th className="px-3 py-2 text-right font-medium">Meter</th>
                      <th className="px-3 py-2 text-right font-medium">KM</th>
                      <th className="px-3 py-2 text-right font-medium">Qty</th>
                      <th className="px-3 py-2 text-right font-medium">Mileage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fuelRows.map((r) => (
                      <tr key={r._id} className="border-t border-gray-100">
                        <td className="px-3 py-2 text-gray-700">{r.date.slice(0, 10)}</td>
                        <td className="px-3 py-2 text-right text-gray-700">
                          {r.meterReading != null ? `${r.meterReading} km` : '—'}
                        </td>
                        <td className="px-3 py-2 text-right text-gray-700">
                          {r.kmSinceLast != null ? `${r.kmSinceLast} km` : '—'}
                        </td>
                        <td className="px-3 py-2 text-right text-gray-700">
                          {r.quantity ? `${r.quantity} ${unit}` : '—'}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-gray-900">
                          {r.mileage != null ? `${r.mileage} km/${unit}` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
