'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';

interface PeriodPickerProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function formatDisplayDate(d: Date): string {
  return `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

function sameDay(a: Date | null, b: Date | null): boolean {
  if (!a || !b) return false;
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function toDayTime(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function parsePeriodString(val: string): { start: Date | null; end: Date | null } {
  if (!val?.trim()) return { start: null, end: null };
  const parts = val.split(/\s+to\s+/i);
  const start = new Date(parts[0]);
  const end = parts[1] ? new Date(parts[1]) : null;
  return {
    start: Number.isNaN(start.getTime()) ? null : start,
    end: end && !Number.isNaN(end.getTime()) ? end : null,
  };
}

export function PeriodPicker({
  value,
  onChange,
  placeholder = 'Select billing period...',
}: PeriodPickerProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const parsed = useMemo(() => parsePeriodString(value), [value]);
  const [draftStart, setDraftStart] = useState<Date | null>(parsed.start);
  const [draftEnd, setDraftEnd] = useState<Date | null>(parsed.end);
  const [hoverDate, setHoverDate] = useState<Date | null>(null);

  const initialView = parsed.start || new Date();
  const [viewYear, setViewYear] = useState(initialView.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialView.getMonth());

  useEffect(() => {
    if (open) {
      setDraftStart(parsed.start);
      setDraftEnd(parsed.end);
      const base = parsed.start || new Date();
      setViewYear(base.getFullYear());
      setViewMonth(base.getMonth());
    }
  }, [open, parsed.start, parsed.end]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();

  const applyRange = (start: Date, end: Date, closeAfter = true) => {
    const [s, e] = toDayTime(start) <= toDayTime(end) ? [start, end] : [end, start];
    setDraftStart(s);
    setDraftEnd(e);
    onChange(sameDay(s, e) ? formatDisplayDate(s) : `${formatDisplayDate(s)} to ${formatDisplayDate(e)}`);
    if (closeAfter) setOpen(false);
  };

  const handleDayClick = (day: number) => {
    const clicked = new Date(viewYear, viewMonth, day);
    if (!draftStart || (draftStart && draftEnd)) {
      setDraftStart(clicked);
      setDraftEnd(null);
    } else {
      applyRange(draftStart, clicked, true);
    }
  };

  const selectFullMonth = (year: number, month: number) => {
    const start = new Date(year, month, 1);
    const end = new Date(year, month + 1, 0);
    setViewYear(year);
    setViewMonth(month);
    applyRange(start, end, true);
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const now = new Date();
  const previewEnd = draftStart && !draftEnd ? hoverDate : draftEnd;

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-sm text-slate-900 hover:border-blue-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition"
        >
          <span className="flex items-center gap-2 truncate">
            <Calendar className="h-4 w-4 shrink-0 text-blue-600" />
            <span className={`truncate ${value ? 'text-slate-900' : 'text-slate-400'}`}>
              {value || placeholder}
            </span>
          </span>
          {value && (
            <span
              role="button"
              tabIndex={0}
              aria-label="Clear period"
              onClick={(e) => {
                e.stopPropagation();
                setDraftStart(null);
                setDraftEnd(null);
                onChange('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation();
                  onChange('');
                }
              }}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
        </button>
      </div>

      {open && (
        <div
          className="absolute left-0 z-50 mt-2 w-[300px] rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl"
          style={{ boxShadow: '0 14px 35px -8px rgba(15, 23, 42, 0.18)' }}
        >
          {/* Quick Presets */}
          <div className="mb-3 flex flex-wrap gap-1.5 border-b border-slate-100 pb-2.5">
            <button
              type="button"
              onClick={() => selectFullMonth(now.getFullYear(), now.getMonth())}
              className="rounded-md bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 transition"
            >
              This Month
            </button>
            <button
              type="button"
              onClick={() => {
                const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
                selectFullMonth(prev.getFullYear(), prev.getMonth());
              }}
              className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 transition"
            >
              Last Month
            </button>
            <button
              type="button"
              onClick={() => selectFullMonth(viewYear, viewMonth)}
              className="rounded-md bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 transition"
            >
              Full {MONTHS_SHORT[viewMonth]}
            </button>
          </div>

          {/* Month Header */}
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={prevMonth}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 transition"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-xs font-bold text-slate-900">
              {MONTHS_FULL[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 transition"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-bold uppercase text-slate-400">
            {WEEKDAYS.map((day) => (
              <div key={day} className="py-1">
                {day}
              </div>
            ))}
          </div>

          {/* Calendar Grid */}
          <div className="grid grid-cols-7 gap-y-0.5 text-center text-xs">
            {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
              <div key={`empty-${idx}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const current = new Date(viewYear, viewMonth, day);
              const t = toDayTime(current);
              const sTime = draftStart ? toDayTime(draftStart) : null;
              const eTime = previewEnd ? toDayTime(previewEnd) : null;
              const minT = sTime != null && eTime != null ? Math.min(sTime, eTime) : sTime;
              const maxT = sTime != null && eTime != null ? Math.max(sTime, eTime) : sTime;

              const isStart = sTime != null && t === sTime;
              const isEnd = eTime != null && t === eTime;
              const isEndpoint = isStart || isEnd;
              const inRange = minT != null && maxT != null && t > minT && t < maxT;

              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => handleDayClick(day)}
                  onMouseEnter={() => {
                    if (draftStart && !draftEnd) setHoverDate(current);
                  }}
                  className={`h-8 w-full rounded-md text-xs font-medium transition ${
                    isEndpoint
                      ? 'bg-blue-600 font-bold text-white shadow-sm'
                      : inRange
                        ? 'bg-blue-50 text-blue-700 font-semibold'
                        : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* Footer Hint & Manual Text Fallback */}
          <div className="mt-3 border-t border-slate-100 pt-2.5">
            <div className="mb-1.5 text-[10.5px] font-medium text-slate-500">
              {draftStart && !draftEnd
                ? `Start: ${formatDisplayDate(draftStart)} — click end date`
                : 'Click start & end date, or type custom:'}
            </div>
            <input
              type="text"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder="Oct 1, 2026 to Oct 31, 2026"
              className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>
      )}
    </div>
  );
}
