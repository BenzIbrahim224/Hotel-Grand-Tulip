import {
  AuditLogRecord,
  BUNDLED_CSV_URLS,
  BookingRecord,
  BookingStatus,
  FeedbackRecord,
  NoticeRecord,
  OrchidDatabase,
  OrchidRoomType,
  OrderRecord,
  RegistrationRecord,
  RoomRecord,
  RoomStatus,
  ShiftRecord,
  UserRecord,
  UserRole,
} from '../types/orchid';
import { bookingStatusName, roleName, roomStatusName } from './orchidLogic';

export type CsvFileKey =
  | 'users.csv'
  | 'rooms.csv'
  | 'bookings.csv'
  | 'orders.csv'
  | 'feedback.csv'
  | 'shifts.csv'
  | 'notices.csv'
  | 'audit_log.csv'
  | 'registrations.csv';

export const ALL_CSV_FILE_KEYS: CsvFileKey[] = [
  'users.csv',
  'rooms.csv',
  'bookings.csv',
  'orders.csv',
  'feedback.csv',
  'shifts.csv',
  'notices.csv',
  'audit_log.csv',
  'registrations.csv',
];

export interface CsvTableSnapshot {
  fileName: CsvFileKey;
  cMacro: string;
  structName: string;
  records: number;
  bytes: number;
  content: string;
  description: string;
}

export interface CsvImportEntry {
  sourceName: string;
  target: CsvFileKey;
  rows: number;
  skipped: number;
}

export interface CsvImportResult {
  patch: Partial<OrchidDatabase>;
  imported: CsvImportEntry[];
  ignored: string[];
}

/** Matches csvField() in Hotel_management_ce5c263f.c */
function csvEscape(s: string): string {
  if (!/[,"\r\n]/.test(s)) return s;
  return `"${s.replace(/"/g, '""')}"`;
}

export function serializeDatabaseToCsvFiles(db: OrchidDatabase): CsvTableSnapshot[] {
  const encoder = new TextEncoder();
  const make = (
    fileName: CsvFileKey,
    cMacro: string,
    structName: string,
    records: number,
    lines: string[],
    description: string
  ): CsvTableSnapshot => {
    const content = lines.join('\n') + '\n';
    return {
      fileName,
      cMacro,
      structName,
      records,
      bytes: encoder.encode(content).byteLength,
      content,
      description,
    };
  };

  const usersLines = [
    'username,email,phone,role,security_question,security_answer_hash,password_hash,status,loyalty_points,created_date',
    ...db.users.map((u) =>
      [
        csvEscape(u.username),
        csvEscape(u.email),
        csvEscape(u.phone),
        csvEscape(roleName(u.role)),
        csvEscape(u.securityQuestion),
        csvEscape(u.securityAnswerHash),
        csvEscape(u.passwordHash),
        csvEscape(u.active ? 'Active' : 'Disabled'),
        String(u.loyaltyPoints),
        csvEscape(u.createdDate),
      ].join(',')
    ),
  ];

  const roomsLines = [
    'room_number,type,price_per_night,capacity,status,guest_username',
    ...db.rooms.map((r) =>
      [
        String(r.number),
        csvEscape(r.type),
        r.price.toFixed(2),
        String(r.capacity),
        csvEscape(roomStatusName(r.status)),
        csvEscape(r.guestUsername || 'NONE'),
      ].join(',')
    ),
  ];

  const bookingsLines = [
    'booking_id,room_number,guest,nights,check_in_date,status,rate,service_charge,total_billed,payment_method,check_out_date,discount_percent',
    ...db.bookings.map((b) =>
      [
        String(b.id),
        String(b.roomNumber),
        csvEscape(b.guest),
        String(b.nights),
        csvEscape(b.checkInDate),
        csvEscape(bookingStatusName(b.status)),
        b.rate.toFixed(2),
        b.serviceCharge.toFixed(2),
        b.totalBilled.toFixed(2),
        csvEscape(b.paymentMethod),
        csvEscape(b.checkOutDate),
        b.discountApplied.toFixed(2),
      ].join(',')
    ),
  ];

  const ordersLines = [
    'booking_id,item,quantity,unit_price',
    ...db.orders.map((o) =>
      [
        String(o.bookingId),
        csvEscape(o.item),
        String(o.qty),
        o.unitPrice.toFixed(2),
      ].join(',')
    ),
  ];

  const feedbackLines = [
    'username,rating,comment,feedback_date',
    ...db.feedbacks.map((f) =>
      [
        csvEscape(f.username),
        String(f.rating),
        csvEscape(f.comment),
        csvEscape(f.date),
      ].join(',')
    ),
  ];

  const shiftsLines = [
    'staff,shift_date,shift_name',
    ...db.shifts.map((s) =>
      [csvEscape(s.staff), csvEscape(s.date), csvEscape(s.shift)].join(',')
    ),
  ];

  const noticesLines = [
    'author,notice_date,message',
    ...db.notices.map((n) =>
      [csvEscape(n.author), csvEscape(n.date), csvEscape(n.text)].join(',')
    ),
  ];

  const logLines = [
    'logged_at,username,action',
    ...db.auditLogs.map((l) =>
      [csvEscape(l.loggedAt), csvEscape(l.username), csvEscape(l.action)].join(',')
    ),
  ];

  const regList = db.registrations ?? [];
  const registrationLines = [
    'username,email,phone,requested_role,security_question,security_answer_hash,password_hash,request_date,status,reviewed_by',
    ...regList.map((r) =>
      [
        csvEscape(r.username),
        csvEscape(r.email),
        csvEscape(r.phone),
        csvEscape(roleName(r.requestedRole)),
        csvEscape(r.securityQuestion),
        csvEscape(r.securityAnswerHash),
        csvEscape(r.passwordHash),
        csvEscape(r.requestDate),
        csvEscape(r.status),
        csvEscape(r.reviewedBy),
      ].join(',')
    ),
  ];

  return [
    make('users.csv', 'USER_FILE', 'User', db.users.length, usersLines, 'Accounts, roles, salted FNV-1a password & security hashes, loyalty points'),
    make('rooms.csv', 'ROOM_FILE', 'Room', db.rooms.length, roomsLines, 'Room inventory, category, nightly price, capacity, status, occupant'),
    make('bookings.csv', 'BOOKING_FILE', 'Booking', db.bookings.length, bookingsLines, 'Reservations, check-ins, completed stays, VAT-inclusive totals'),
    make('orders.csv', 'ORDER_FILE', 'Order', db.orders.length, ordersLines, 'Itemized room service & extra orders linked by booking_id'),
    make('feedback.csv', 'FEEDBACK_FILE', 'Feedback', db.feedbacks.length, feedbackLines, 'Guest star ratings (1–5) and review comments'),
    make('shifts.csv', 'SHIFT_FILE', 'Shift', db.shifts.length, shiftsLines, 'Staff Morning, Evening, and Night shift schedules'),
    make('notices.csv', 'NOTICE_FILE', 'Notice', db.notices.length, noticesLines, 'Internal staff notice board shown automatically on login'),
    make('audit_log.csv', 'LOG_FILE', 'CSV append', db.auditLogs.length, logLines, 'Append-only timestamped security and operation audit trail'),
    make('registrations.csv', 'REG_FILE', 'Registration', regList.length, registrationLines, 'Staff registration approval queue (pending, approved, rejected)'),
  ];
}

/** Matches csvSplit() in Hotel_management_ce5c263f.c, plus UTF-8 BOM stripping and multiline quotes. */
export function parseCsvRows(raw: string): string[][] {
  const cleaned = raw.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (cleaned[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
    } else if (ch === '\n') {
      row.push(field);
      field = '';
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }
  return rows;
}

function parseRoleValue(s: string): UserRole {
  const v = s.trim().toLowerCase();
  if (v === 'admin' || v === '1') return UserRole.Admin;
  if (v === 'manager' || v === '2') return UserRole.Manager;
  if (v === 'receptionist' || v === '3') return UserRole.Receptionist;
  return UserRole.Guest;
}

function parseRoomStatusValue(s: string): RoomStatus {
  const v = s.trim().toLowerCase();
  if (v === 'available' || v === '0') return RoomStatus.Available;
  if (v === 'reserved' || v === '1') return RoomStatus.Reserved;
  if (v === 'occupied' || v === '2') return RoomStatus.Occupied;
  if (v === 'maintenance' || v === '3') return RoomStatus.Maintenance;
  return RoomStatus.Available;
}

function parseBookingStatusValue(s: string): BookingStatus {
  const v = s.trim().toLowerCase();
  if (v === 'reserved' || v === '0') return BookingStatus.Reserved;
  if (v === 'checked-in' || v === 'checkedin' || v === 'checked in' || v === '1') {
    return BookingStatus.CheckedIn;
  }
  if (v === 'checked-out' || v === 'checkedout' || v === 'checked out' || v === '2') {
    return BookingStatus.CheckedOut;
  }
  return BookingStatus.Cancelled;
}

function normalizeRoomType(s: string): OrchidRoomType {
  const v = s.trim().toLowerCase();
  if (v === 'single') return 'Single';
  if (v === 'double') return 'Double';
  if (v === 'deluxe') return 'Deluxe';
  if (v === 'suite') return 'Suite';
  return 'Single';
}

function toSafeInt(s: string, fallback = 0): number {
  const n = Number.parseInt(s.trim(), 10);
  return Number.isFinite(n) ? n : fallback;
}

function toSafeFloat(s: string, fallback = 0): number {
  const n = Number.parseFloat(s.trim());
  return Number.isFinite(n) ? n : fallback;
}

/** Auto-detects which of the 8 C CSV tables a file belongs to using filename or header row. */
export function detectCsvFileKey(fileName: string, headerRow?: string[]): CsvFileKey | null {
  const base = fileName.split(/[\\/]/).pop()?.toLowerCase().trim() ?? '';
  const stripped = base.replace(/\.bak$/i, '').replace(/\.tmp$/i, '');

  // Ignore non-CSV files inside folder uploads (like hotel.c, hotel.exe, etc.)
  if (!stripped.endsWith('.csv') && !base.endsWith('.bak')) {
    return null;
  }

  for (const key of ALL_CSV_FILE_KEYS) {
    const stem = key.replace('.csv', '');
    if (stripped === key || stripped.startsWith(`${stem} `) || stripped.startsWith(`${stem}_(`) || stripped.startsWith(`${stem}(`)) {
      return key;
    }
  }

  // Match by header columns (handles renamed files like my_rooms.csv)
  if (headerRow && headerRow.length >= 3) {
    const h = headerRow.map((c) => c.trim().toLowerCase());
    const joined = h.join(',');
    if (joined.startsWith('username,email,phone,role')) return 'users.csv';
    if (joined.startsWith('username,email,phone,requested_role')) return 'registrations.csv';
    if (joined.startsWith('room_number,type,price')) return 'rooms.csv';
    if (joined.startsWith('booking_id,room_number,guest')) return 'bookings.csv';
    if (joined.startsWith('booking_id,item,quantity')) return 'orders.csv';
    if (joined.startsWith('username,rating,comment')) return 'feedback.csv';
    if (joined.startsWith('staff,shift_date,shift_name')) return 'shifts.csv';
    if (joined.startsWith('author,notice_date,message')) return 'notices.csv';
    if (joined.startsWith('logged_at,username,action')) return 'audit_log.csv';
  }

  return null;
}

function looksLikeHeader(key: CsvFileKey, row: string[]): boolean {
  const first = (row[0] ?? '').trim().toLowerCase();
  const second = (row[1] ?? '').trim().toLowerCase();
  switch (key) {
    case 'users.csv':
    case 'registrations.csv':
      return first === 'username' && second === 'email';
    case 'rooms.csv':
      return first === 'room_number' || first === 'room';
    case 'bookings.csv':
      return first === 'booking_id' || first === 'id';
    case 'orders.csv':
      return first === 'booking_id' && second === 'item';
    case 'feedback.csv':
      return first === 'username' && second === 'rating';
    case 'shifts.csv':
      return first === 'staff' && (second === 'shift_date' || second === 'date');
    case 'notices.csv':
      return first === 'author' && (second === 'notice_date' || second === 'date');
    case 'audit_log.csv':
      return first === 'logged_at' || first === 'timestamp';
  }
}

export function importCsvFiles(
  files: { name: string; content: string }[],
  explicitTarget?: CsvFileKey
): CsvImportResult {
  const patch: Partial<OrchidDatabase> = {};
  const imported: CsvImportEntry[] = [];
  const ignored: string[] = [];
  const stamp = Date.now();

  for (const file of files) {
    const allRows = parseCsvRows(file.content);
    const target = explicitTarget ?? detectCsvFileKey(file.name, allRows[0]);
    if (!target) {
      ignored.push(file.name);
      continue;
    }

    const dataRows =
      allRows.length > 0 && looksLikeHeader(target, allRows[0])
        ? allRows.slice(1)
        : allRows;

    let skipped = 0;

    switch (target) {
      case 'users.csv': {
        const users: UserRecord[] = [];
        for (const f of dataRows) {
          if (f.length < 10 || !f[0].trim()) {
            skipped++;
            continue;
          }
          const st = f[7].trim().toLowerCase();
          users.push({
            username: f[0].trim(),
            email: f[1].trim(),
            phone: f[2].trim(),
            role: parseRoleValue(f[3]),
            securityQuestion: f[4].trim(),
            securityAnswerHash: f[5].trim(),
            passwordHash: f[6].trim(),
            active: st === 'active' || st === '1' || st === 'true',
            loyaltyPoints: Math.max(0, toSafeInt(f[8], 0)),
            createdDate: f[9].trim(),
          });
        }
        patch.users = users;
        imported.push({ sourceName: file.name, target, rows: users.length, skipped });
        break;
      }

      case 'rooms.csv': {
        const rooms: RoomRecord[] = [];
        for (const f of dataRows) {
          const num = toSafeInt(f[0], -1);
          if (f.length < 6 || num <= 0) {
            skipped++;
            continue;
          }
          rooms.push({
            number: num,
            type: normalizeRoomType(f[1]),
            price: Math.max(0, toSafeFloat(f[2], 0)),
            capacity: Math.max(1, toSafeInt(f[3], 1)),
            status: parseRoomStatusValue(f[4]),
            guestUsername: f[5].trim() || 'NONE',
          });
        }
        rooms.sort((a, b) => a.number - b.number);
        patch.rooms = rooms;
        imported.push({ sourceName: file.name, target, rows: rooms.length, skipped });
        break;
      }

      case 'bookings.csv': {
        const bookings: BookingRecord[] = [];
        for (const f of dataRows) {
          const id = toSafeInt(f[0], -1);
          if (f.length < 12 || id <= 0) {
            skipped++;
            continue;
          }
          bookings.push({
            id,
            roomNumber: toSafeInt(f[1], 0),
            guest: f[2].trim(),
            nights: Math.max(1, toSafeInt(f[3], 1)),
            checkInDate: f[4].trim(),
            status: parseBookingStatusValue(f[5]),
            rate: Math.max(0, toSafeFloat(f[6], 0)),
            serviceCharge: Math.max(0, toSafeFloat(f[7], 0)),
            totalBilled: Math.max(0, toSafeFloat(f[8], 0)),
            paymentMethod: f[9].trim() || 'NONE',
            checkOutDate: f[10].trim() || 'NONE',
            discountApplied: Math.max(0, toSafeFloat(f[11], 0)),
          });
        }
        patch.bookings = bookings;
        imported.push({ sourceName: file.name, target, rows: bookings.length, skipped });
        break;
      }

      case 'orders.csv': {
        const orders: OrderRecord[] = [];
        dataRows.forEach((f, idx) => {
          const bookingId = toSafeInt(f[0], -1);
          if (f.length < 4 || bookingId <= 0 || !f[1].trim()) {
            skipped++;
            return;
          }
          orders.push({
            id: `ord-imp-${stamp}-${idx}`,
            bookingId,
            item: f[1].trim(),
            qty: Math.max(1, toSafeInt(f[2], 1)),
            unitPrice: Math.max(0, toSafeFloat(f[3], 0)),
          });
        });
        patch.orders = orders;
        imported.push({ sourceName: file.name, target, rows: orders.length, skipped });
        break;
      }

      case 'feedback.csv': {
        const feedbacks: FeedbackRecord[] = [];
        dataRows.forEach((f, idx) => {
          if (f.length < 4 || !f[0].trim()) {
            skipped++;
            return;
          }
          const rawRating = toSafeInt(f[1], 5);
          feedbacks.push({
            id: `fb-imp-${stamp}-${idx}`,
            username: f[0].trim(),
            rating: Math.min(5, Math.max(1, rawRating)),
            comment: f[2].trim(),
            date: f[3].trim(),
          });
        });
        patch.feedbacks = feedbacks;
        imported.push({ sourceName: file.name, target, rows: feedbacks.length, skipped });
        break;
      }

      case 'shifts.csv': {
        const shifts: ShiftRecord[] = [];
        dataRows.forEach((f, idx) => {
          if (f.length < 3 || !f[0].trim()) {
            skipped++;
            return;
          }
          shifts.push({
            id: `shf-imp-${stamp}-${idx}`,
            staff: f[0].trim(),
            date: f[1].trim(),
            shift: f[2].trim(),
          });
        });
        patch.shifts = shifts;
        imported.push({ sourceName: file.name, target, rows: shifts.length, skipped });
        break;
      }

      case 'notices.csv': {
        const notices: NoticeRecord[] = [];
        dataRows.forEach((f, idx) => {
          if (f.length < 3 || !f[2].trim()) {
            skipped++;
            return;
          }
          notices.push({
            id: `ntc-imp-${stamp}-${idx}`,
            author: f[0].trim(),
            date: f[1].trim(),
            text: f[2].trim(),
          });
        });
        patch.notices = notices;
        imported.push({ sourceName: file.name, target, rows: notices.length, skipped });
        break;
      }

      case 'audit_log.csv': {
        const auditLogs: AuditLogRecord[] = [];
        dataRows.forEach((f, idx) => {
          if (f.length < 3 || !f[0].trim()) {
            skipped++;
            return;
          }
          auditLogs.push({
            id: `log-imp-${stamp}-${idx}`,
            loggedAt: f[0].trim(),
            username: f[1].trim(),
            action: f[2].trim(),
          });
        });
        patch.auditLogs = auditLogs;
        imported.push({ sourceName: file.name, target, rows: auditLogs.length, skipped });
        break;
      }

      case 'registrations.csv': {
        const registrations: RegistrationRecord[] = [];
        dataRows.forEach((f, idx) => {
          if (f.length < 10 || !f[0].trim()) {
            skipped++;
            return;
          }
          registrations.push({
            id: `reg-imp-${stamp}-${idx}`,
            username: f[0].trim(),
            email: f[1].trim(),
            phone: f[2].trim(),
            requestedRole: parseRoleValue(f[3]),
            securityQuestion: f[4].trim(),
            securityAnswerHash: f[5].trim(),
            passwordHash: f[6].trim(),
            requestDate: f[7].trim(),
            status: f[8].trim() || 'Pending',
            reviewedBy: f[9].trim(),
          });
        });
        patch.registrations = registrations;
        imported.push({
          sourceName: file.name,
          target,
          rows: registrations.length,
          skipped,
        });
        break;
      }
    }
  }

  return { patch, imported, ignored };
}

/** Fetches and parses all 8 user-attached CSV files directly from /assets/aistudio/*.csv. */
export async function loadBundledCsvDatabase(
  fallback: OrchidDatabase
): Promise<OrchidDatabase> {
  const entries = Object.entries(BUNDLED_CSV_URLS) as [CsvFileKey, string][];
  const fetched = await Promise.all(
    entries.map(async ([key, url]) => {
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        const content = await res.text();
        return { name: key, content };
      } catch {
        return null;
      }
    })
  );

  const valid = fetched.filter((x): x is { name: CsvFileKey; content: string } => x !== null);
  if (valid.length === 0) return fallback;

  const { patch } = importCsvFiles(valid);
  return {
    users: patch.users && patch.users.length > 0 ? patch.users : fallback.users,
    rooms: patch.rooms ?? fallback.rooms,
    bookings: patch.bookings ?? [],
    orders: patch.orders ?? [],
    feedbacks: [],
    shifts: patch.shifts ?? [],
    notices: patch.notices ?? [],
    auditLogs: patch.auditLogs ?? fallback.auditLogs,
    registrations: patch.registrations ?? [],
  };
}

