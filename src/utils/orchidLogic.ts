import {
  BillSummary,
  BookingRecord,
  BookingStatus,
  COUNTRIES,
  HOTEL_NAME,
  OrderRecord,
  RoomStatus,
  UserRole,
  VAT_RATE,
} from '../types/orchid';

/**
 * Exact bit-for-bit match of hashText() in Hotel_management_ce5c263f.c:
 *   unsigned long long h = 1469598103934665603ULL;
 *   const char *salt = "GIO$2026";
 *   prime = 1099511628211ULL;
 *   snprintf(out, 20, "%016llx", h);
 */
const FNV_OFFSET = 1469598103934665603n;
const FNV_PRIME = 1099511628211n;
const MASK_64 = 0xffffffffffffffffn;
const HASH_SALT = 'GIO$2026';

export function hashText(input: string): string {
  const encoder = new TextEncoder();
  const saltBytes = encoder.encode(HASH_SALT);
  const inputBytes = encoder.encode(input);
  let h = FNV_OFFSET;

  for (const b of saltBytes) {
    h ^= BigInt(b);
    h = (h * FNV_PRIME) & MASK_64;
  }
  for (const b of inputBytes) {
    h ^= BigInt(b);
    h = (h * FNV_PRIME) & MASK_64;
  }
  return h.toString(16).padStart(16, '0');
}

export function roleName(role: UserRole): string {
  switch (role) {
    case UserRole.Admin:
      return 'Admin';
    case UserRole.Manager:
      return 'Manager';
    case UserRole.Receptionist:
      return 'Receptionist';
    case UserRole.Guest:
      return 'Guest';
    default:
      return 'Unknown';
  }
}

export function roomStatusName(status: RoomStatus): string {
  switch (status) {
    case RoomStatus.Available:
      return 'Available';
    case RoomStatus.Reserved:
      return 'Reserved';
    case RoomStatus.Occupied:
      return 'Occupied';
    case RoomStatus.Maintenance:
      return 'Maintenance';
    default:
      return '?';
  }
}

export function roomStatusChar(status: RoomStatus): string {
  return 'AROM'[status] ?? '?';
}

export function bookingStatusName(status: BookingStatus): string {
  switch (status) {
    case BookingStatus.Reserved:
      return 'Reserved';
    case BookingStatus.CheckedIn:
      return 'Checked-In';
    case BookingStatus.CheckedOut:
      return 'Checked-Out';
    case BookingStatus.Cancelled:
      return 'Cancelled';
    default:
      return '?';
  }
}

export function discountForPoints(pts: number): number {
  if (pts >= 500) return 10;
  if (pts >= 200) return 5;
  return 0;
}

export function tierShort(pts: number): 'Gold' | 'Silver' | 'Standard' {
  if (pts >= 500) return 'Gold';
  if (pts >= 200) return 'Silver';
  return 'Standard';
}

export function tierName(pts: number): string {
  if (pts >= 500) return 'Gold (10% off room charge)';
  if (pts >= 200) return 'Silver (5% off room charge)';
  return 'Standard (earn 200 points for Silver)';
}

/**
 * Exact match of computeBill() in Hotel_management_ce5c263f.c:
 * Discount applies strictly to room charge, then 15% VAT on (room - discount + services).
 */
export function computeBill(
  booking: Pick<BookingRecord, 'rate' | 'nights' | 'serviceCharge'>,
  discountPct: number
): BillSummary {
  const room = booking.rate * booking.nights;
  const services = booking.serviceCharge;
  const discount = (room * discountPct) / 100;
  const vat = (room - discount + services) * VAT_RATE;
  const total = room - discount + services + vat;
  return {
    room: round2(room),
    services: round2(services),
    discountPct,
    discount: round2(discount),
    vat: round2(vat),
    total: round2(total),
  };
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function formatUsd(n: number): string {
  return `$${n.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function isReservedUsername(name: string): boolean {
  const low = name.trim().toLowerCase();
  return low === 'admin' || low === 'manager' || low === 'receptionist';
}

export function isValidUsername(name: string): boolean {
  return /^[A-Za-z0-9_]{3,20}$/.test(name);
}

export function isValidEmail(email: string): boolean {
  const s = email.trim();
  if (!s || s.length >= 50 || s.includes(' ')) return false;
  const parts = s.split('@');
  if (parts.length !== 2 || !parts[0]) return false;
  const low = s.toLowerCase();
  return low.endsWith('@gmail.com') || low.endsWith('@diu.edu.bd');
}

export function isValidPassword(pwd: string): boolean {
  if (pwd.length < 6) return false;
  const up = /[A-Z]/.test(pwd);
  const lo = /[a-z]/.test(pwd);
  const sp = /[^A-Za-z0-9]/.test(pwd);
  return up && lo && sp;
}

export function validatePhone(
  rawCode: string,
  rawDigits: string
): { valid: boolean; error?: string; formatted?: string } {
  const cleaned = rawCode.trim() || '+880';
  const code = cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
  if (!/^\+\d{1,3}$/.test(code)) {
    return { valid: false, error: 'Invalid country code (examples: +880, +91, +1, +44).' };
  }
  const num = rawDigits.trim();
  if (!/^\d+$/.test(num)) {
    return { valid: false, error: 'Phone number must contain digits only.' };
  }
  const entry = COUNTRIES.find((c) => c.code === code);
  if (entry) {
    if (num.length !== entry.digits) {
      return {
        valid: false,
        error: `${entry.country} (${entry.code}) requires exactly ${entry.digits} digits.`,
      };
    }
    if (code === '+880' && !/^01[3-9]/.test(num)) {
      return {
        valid: false,
        error: 'Bangladesh mobile numbers must start with 013–019.',
      };
    }
  } else if (num.length < 7 || num.length > 12) {
    return { valid: false, error: 'Unlisted country code requires 7 to 12 digits.' };
  }
  return { valid: true, formatted: `${code}-${num}` };
}

export function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function nowTimestamp(): string {
  const d = new Date();
  const date = todayIso();
  const time = [d.getHours(), d.getMinutes(), d.getSeconds()]
    .map((x) => String(x).padStart(2, '0'))
    .join(':');
  return `${date} ${time}`;
}

export function isValidIsoDate(d: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const [y, m, day] = d.split('-').map(Number);
  if (m < 1 || m > 12 || day < 1) return false;
  const dim = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0) dim[1] = 29;
  return day <= dim[m - 1];
}

export function addDays(isoDate: string, nights: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  dt.setDate(dt.getDate() + nights);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function dateDiffDays(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split('-').map(Number);
  const [y2, m2, d2] = toIso.split('-').map(Number);
  const t1 = new Date(y1, m1 - 1, d1, 12, 0, 0).getTime();
  const t2 = new Date(y2, m2 - 1, d2, 12, 0, 0).getTime();
  return Math.round((t2 - t1) / 86400000);
}

/**
 * Exact match of printInvoice() in Hotel_management_ce5c263f.c
 */
export function formatCInvoice(
  b: BookingRecord,
  bill: BillSummary,
  orders: OrderRecord[],
  isFinal: boolean
): string {
  const matching = orders.filter((o) => o.bookingId === b.id);
  const lines: string[] = [
    '==========================================',
    `   ${HOTEL_NAME}`,
    `   ${isFinal ? 'FINAL INVOICE' : 'CURRENT BILL (ESTIMATE)'}`,
    '==========================================',
    `Booking ID : ${b.id}`,
    `Guest      : ${b.guest}`,
    `Room       : ${b.roomNumber}`,
    `Check-in   : ${b.checkInDate}`,
    `Nights     : ${b.nights}`,
    '------------------------------------------',
    `${`Room (${b.nights} x $${b.rate.toFixed(2)})`.padEnd(30)} $${bill.room.toFixed(2).padStart(9)}`,
  ];

  for (const o of matching) {
    const left = `  ${o.item.slice(0, 16).padEnd(16)} x${String(o.qty).padEnd(3)} @ $${o.unitPrice.toFixed(2).padEnd(6)}`;
    lines.push(`${left.padEnd(30)} $${(o.qty * o.unitPrice).toFixed(2).padStart(9)}`);
  }

  if (bill.discount > 0) {
    lines.push(
      `${`Loyalty discount (${bill.discountPct.toFixed(0)}%)`.padEnd(30)}-$${bill.discount.toFixed(2).padStart(8)}`
    );
  }
  lines.push(
    `${`VAT (${(VAT_RATE * 100).toFixed(0)}%)`.padEnd(30)} $${bill.vat.toFixed(2).padStart(9)}`
  );
  lines.push('------------------------------------------');
  lines.push(`${'TOTAL'.padEnd(30)} $${bill.total.toFixed(2).padStart(9)}`);
  lines.push('==========================================');

  if (isFinal && b.paymentMethod) {
    lines.push(`Paid by ${b.paymentMethod} on ${b.checkOutDate || todayIso()}.`);
  }

  return lines.join('\n');
}
