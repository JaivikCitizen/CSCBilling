import readXlsxFile from 'read-excel-file/browser';

type Driver = { _id: string; name: string; aliases?: string[] };

type SettlementImport = {
  date: string;
  driverId: string;
  driverName: string;
  dutyType: 'day' | 'night' | 'leave' | 'off' | 'service' | 'unknown';
  dutyNote: string;
  shift: 'day' | 'night' | null;
  openingBalance: number;
  earnings: Record<string, number>;
  fuelExpense: number;
  tollExpense: number;
  transferToBank: number;
  cashGiven: number;
  closingBalance: number;
  origin: 'sheet';
  source: { workbook: string; sheet: string; layout: string; row: number };
};

type RawSettlement = Omit<SettlementImport, 'driverId' | 'driverName'> & {
  driverName: string;
};

const CHANNELS = [
  'uber',
  'rapido',
  'uberCash',
  'rapidoCash',
  'rapidoAccount',
  'upiBank',
  'personalUpi',
  'offline',
  'advance',
] as const;

const clean = (value: unknown) => String(value ?? '').trim();
const keyOf = (value: unknown) =>
  clean(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const isDriverHeader = (value: unknown) => {
  const name = clean(value);
  const normalized = keyOf(name);
  return Boolean(normalized)
    && /\p{L}/u.test(name)
    && !['total', 'nettotal', 'grandtotal', 'summary'].includes(normalized);
};

function amount(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const text = clean(value).replace(/[₹,\s]/g, '');
  if (!text) return 0;
  const parts = text.split('+');
  if (parts.length > 1) return parts.reduce((sum, part) => sum + (Number(part) || 0), 0);
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseDate(value: unknown): string | null {
  const formattedDate = (year: number, month: number, day: number) => {
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) return null;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  };
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return formattedDate(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate());
  }
  if (typeof value === 'number') {
    const parsed = new Date(Math.round((value - 25569) * 86400000));
    if (!Number.isNaN(parsed.getTime())) {
      return formattedDate(parsed.getUTCFullYear(), parsed.getUTCMonth() + 1, parsed.getUTCDate());
    }
  }
  const text = clean(value);
  const dmy = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dmy) return formattedDate(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]));
  const ymd = text.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/);
  if (ymd) return formattedDate(Number(ymd[1]), Number(ymd[2]), Number(ymd[3]));
  return null;
}

function dutyType(value: unknown): SettlementImport['dutyType'] {
  const duty = keyOf(value);
  if (duty.includes('leave') || duty.includes('absent')) return 'leave';
  if (duty === 'off' || duty.includes('offduty') || duty.includes('weeklyoff')) return 'off';
  if (duty.includes('service') || duty.includes('repair')) return 'service';
  if (duty.includes('night')) return 'night';
  if (duty.includes('day')) return 'day';
  return duty ? 'day' : 'unknown';
}

function valueFor(fields: Record<string, unknown>, names: string[]): unknown {
  for (const name of names) {
    const value = fields[keyOf(name)];
    if (value !== undefined && value !== null && clean(value) !== '') return value;
  }
  return '';
}

function makeSettlement(
  date: string,
  driverName: string,
  fields: Record<string, unknown>,
  source: SettlementImport['source'],
): RawSettlement {
  const earnings = Object.fromEntries(CHANNELS.map((channel) => [channel, 0])) as Record<string, number>;
  const earningsLabels: Record<(typeof CHANNELS)[number], string[]> = {
    uber: ['uber'],
    rapido: ['rapido'],
    uberCash: ['uber cash'],
    rapidoCash: ['rapido cash'],
    rapidoAccount: ['rapido a/c', 'rapido account', 'rapido ac'],
    upiBank: ['upi icici', 'upi bank', 'upi'],
    personalUpi: ['personal upi'],
    offline: ['offline'],
    advance: ['advance'],
  };
  for (const channel of CHANNELS) {
    earnings[channel] = amount(valueFor(fields, earningsLabels[channel]));
  }

  const dutyOffice = valueFor(fields, ['duty office', 'duty', 'duty type']);
  const time = clean(valueFor(fields, ['duty time', 'duty note']));
  const otherExpenses = amount(valueFor(fields, ['rapido recharge']))
    + amount(valueFor(fields, ['toll/other expense', 'toll other expense', 'toll', 'other expense']));

  return {
    date,
    driverName,
    dutyType: dutyType(dutyOffice),
    dutyNote: time,
    shift: null,
    openingBalance: amount(valueFor(fields, ['opening balance', 'opening balance ₹'])),
    earnings,
    fuelExpense: amount(valueFor(fields, ['fuel expense', 'fuel'])),
    tollExpense: otherExpenses,
    transferToBank: amount(valueFor(fields, ['transfer to icici', 'transfer to bank', 'to bank'])),
    cashGiven: amount(valueFor(fields, ['given cash', 'cash to office', 'cash given'])),
    closingBalance: amount(valueFor(fields, ['rest amount', 'carried forward', 'closing balance'])),
    origin: 'sheet',
    source,
  };
}

function flatRows(
  rows: unknown[][],
  sheetName: string,
  workbookName: string,
): RawSettlement[] {
  if (!rows.length) return [];
  const headers = rows[0].map(keyOf);
  const dateIndex = headers.indexOf('date');
  const driverIndex = headers.findIndex((header) => header === 'driver' || header === 'drivername');
  if (dateIndex < 0 || driverIndex < 0) return [];

  const result: RawSettlement[] = [];
  for (let index = 1; index < rows.length; index += 1) {
    const row = rows[index];
    const date = parseDate(row[dateIndex]);
    const driverName = clean(row[driverIndex]);
    if (!date || !driverName) continue;

    const fields: Record<string, unknown> = {};
    headers.forEach((header, column) => { fields[header] = row[column]; });
    result.push(makeSettlement(date, driverName, fields, {
      workbook: workbookName, sheet: sheetName, layout: 'flat', row: index + 1,
    }));
  }
  return result;
}

function groupedRows(
  rows: unknown[][],
  sheetName: string,
  workbookName: string,
): RawSettlement[] {
  const result: RawSettlement[] = [];
  let date: string | null = null;
  let awaitingDriverHeader = false;
  let driverColumns: string[] = [];
  let fieldsByDriver = new Map<number, Record<string, unknown>>();
  const flush = (row: number) => {
    if (!date || driverColumns.length === 0) return;
    driverColumns.forEach((driverName, column) => {
      const fields = fieldsByDriver.get(column);
      if (!driverName || !fields) return;
      result.push(makeSettlement(date!, driverName, fields, {
        workbook: workbookName, sheet: sheetName, layout: 'daily-book', row,
      }));
    });
    driverColumns = [];
    fieldsByDriver = new Map();
  };

  rows.forEach((row, rowIndex) => {
    const label = keyOf(row[0]);
    if (label === 'date') {
      flush(rowIndex);
      date = parseDate(row.slice(1).find((cell) => clean(cell) !== ''));
      awaitingDriverHeader = Boolean(date);
      return;
    }
    if (label === 'drivername' || label === 'driver') {
      if (!date || !awaitingDriverHeader) return;
      flush(rowIndex);
      driverColumns = row.slice(1).map((cell) => isDriverHeader(cell) ? clean(cell) : '');
      fieldsByDriver = new Map(driverColumns.map((_, column) => [column, {}]));
      awaitingDriverHeader = false;
      return;
    }
    if (!label) {
      flush(rowIndex);
      return;
    }
    if (awaitingDriverHeader) awaitingDriverHeader = false;
    if (!date || driverColumns.length === 0 || !label) return;

    for (let column = 0; column < driverColumns.length; column += 1) {
      const fields = fieldsByDriver.get(column);
      if (fields) fields[label] = row[column + 1];
    }
  });
  flush(rows.length);
  return result;
}

function validateWorkbook(file: File) {
  if (!/\.(xlsx|xlsm)$/i.test(file.name)) {
    throw new Error('Choose an Excel workbook (.xlsx or .xlsm).');
  }
}

export async function getSettlementSheetNames(file: File) {
  validateWorkbook(file);
  const workbook = await readXlsxFile(file);
  return workbook.map(({ sheet }) => sheet);
}

export async function importSettlements(file: File, drivers: Driver[], sheetName?: string) {
  validateWorkbook(file);

  const workbook = await readXlsxFile(file);
  if (workbook.length > 1 && !sheetName) {
    throw new Error('Choose the worksheet you want to import.');
  }
  const selectedSheets = sheetName
    ? workbook.filter((sheet) => sheet.sheet === sheetName)
    : workbook.slice(0, 1);
  if (sheetName && selectedSheets.length === 0) {
    throw new Error('The selected worksheet was not found in this workbook.');
  }
  const rawRows = selectedSheets.flatMap(({ sheet: worksheetName, data }) => {
    const rows = data as unknown[][];
    const flat = flatRows(rows, worksheetName, file.name);
    return flat.length ? flat : groupedRows(rows, worksheetName, file.name);
  });
  if (!rawRows.length) {
    throw new Error('No settlement rows found. Check that the sheet has Date and Driver Name rows.');
  }

  const driverEntries = drivers.map((driver) => ({
    driver,
    names: [driver.name, ...(driver.aliases ?? [])].filter(Boolean),
  }));
  const distinctDrivers = (entries: typeof driverEntries) =>
    [...new Map(entries.map(({ driver }) => [driver._id, driver])).values()];
  const resolvedRows: { row: RawSettlement; driver: Driver }[] = [];
  const unknownNames = new Set<string>();
  const ambiguousNames = new Set<string>();

  for (const row of rawRows) {
    const sheetNameKey = keyOf(row.driverName);
    let matches = distinctDrivers(driverEntries.filter(({ names }) =>
      names.some((name) => keyOf(name) === sheetNameKey),
    ).map((entry) => entry));

    // Older books often use a driver's first name while the app stores their
    // full name (for example, "Ramesh" in the sheet and "Ramesh Kumar" in the app).
    if (matches.length === 0 && !/\s/.test(clean(row.driverName))) {
      matches = distinctDrivers(driverEntries.filter(({ names }) =>
        names.some((name) => keyOf(name.split(/\s+/)[0]) === sheetNameKey),
      ).map((entry) => entry));
    }

    if (matches.length === 1) resolvedRows.push({ row, driver: matches[0] });
    else if (matches.length > 1) ambiguousNames.add(row.driverName);
    else unknownNames.add(row.driverName);
  }

  if (resolvedRows.length === 0) {
    const skippedNames = [...new Set([...unknownNames, ...ambiguousNames])];
    const worksheet = selectedSheets.map(({ sheet }) => sheet).join(', ');
    throw new Error(`No driver names in worksheet "${worksheet}" matched a driver in the app. Skipped names: ${skippedNames.join(', ') || 'none'}.`);
  }

  // The legacy book has one row per driver per date. If a sheet repeats that
  // row, the last version wins and the API upsert keeps the database unique.
  const uniqueRows = new Map<string, SettlementImport>();
  for (const { row, driver } of resolvedRows) {
    const record = { ...row, driverId: driver._id, driverName: driver.name };
    uniqueRows.set(`${record.date}:${driver._id}`, record);
  }

  let imported = 0;
  const failures: string[] = [];
  for (const row of uniqueRows.values()) {
    try {
      const response = await fetch('/api/settlement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(row),
      });
      const result = await response.json();
      if (!response.ok) {
        failures.push(`${row.driverName} (${row.date}): ${result.error ?? 'Could not save'}`);
      } else {
        imported += 1;
      }
    } catch (error) {
      failures.push(`${row.driverName} (${row.date}): ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  return {
    total: uniqueRows.size,
    imported,
    failures,
    skipped: rawRows.length - resolvedRows.length,
    skippedNames: [...new Set([...unknownNames, ...ambiguousNames])],
    months: [...new Set([...uniqueRows.values()].map((row) => row.date.slice(0, 7)))].sort(),
  };
}
