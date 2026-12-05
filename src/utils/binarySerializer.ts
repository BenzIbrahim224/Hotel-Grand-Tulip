import {
  Booking,
  calculateBookingTotals,
  ProjectProfile,
  Room,
  RoomStatus,
  RoomType,
} from '../types/hotel';

export interface StructFieldSpec {
  name: string;
  cType: string;
  offset: number;
  size: number;
  colorClass: string;
  description: string;
}

export const ROOM_STRUCT_SIZE = 96;
export const BOOKING_STRUCT_SIZE = 256;

export const ROOM_STRUCT_FIELDS: StructFieldSpec[] = [
  {
    name: 'roomNumber',
    cType: 'int',
    offset: 0,
    size: 4,
    colorClass: 'bg-teal-600 text-white',
    description: 'Unique 3-digit room number (e.g. 101, 204)',
  },
  {
    name: 'floor',
    cType: 'int',
    offset: 4,
    size: 4,
    colorClass: 'bg-sky-600 text-white',
    description: 'Floor level index (1 to 4)',
  },
  {
    name: 'typeCode',
    cType: 'int',
    offset: 8,
    size: 4,
    colorClass: 'bg-indigo-600 text-white',
    description: 'Enum: 0=Single, 1=Deluxe, 2=Suite, 3=Penthouse',
  },
  {
    name: 'capacity',
    cType: 'int',
    offset: 12,
    size: 4,
    colorClass: 'bg-slate-600 text-white',
    description: 'Maximum guest occupancy',
  },
  {
    name: 'ratePerNight',
    cType: 'double',
    offset: 16,
    size: 8,
    colorClass: 'bg-emerald-700 text-white',
    description: 'IEEE-754 64-bit nightly tariff',
  },
  {
    name: 'status',
    cType: 'int',
    offset: 24,
    size: 4,
    colorClass: 'bg-amber-600 text-white',
    description: 'Enum: 0=Available, 1=Occupied, 2=Maintenance',
  },
  {
    name: 'areaSqFt',
    cType: 'int',
    offset: 28,
    size: 4,
    colorClass: 'bg-slate-500 text-white',
    description: 'Interior floor area in square feet',
  },
  {
    name: 'label[32]',
    cType: 'char[32]',
    offset: 32,
    size: 32,
    colorClass: 'bg-cyan-700 text-white',
    description: 'Null-terminated category string',
  },
  {
    name: 'bedConfig[32]',
    cType: 'char[32]',
    offset: 64,
    size: 32,
    colorClass: 'bg-slate-700 text-white',
    description: 'Null-terminated bed configuration string',
  },
];

export const BOOKING_STRUCT_FIELDS: StructFieldSpec[] = [
  {
    name: 'bookingId',
    cType: 'int',
    offset: 0,
    size: 4,
    colorClass: 'bg-teal-600 text-white',
    description: 'Auto-increment primary key stored in bookings.dat',
  },
  {
    name: 'roomNumber',
    cType: 'int',
    offset: 4,
    size: 4,
    colorClass: 'bg-sky-600 text-white',
    description: 'Foreign reference to Room.roomNumber',
  },
  {
    name: 'nights',
    cType: 'int',
    offset: 8,
    size: 4,
    colorClass: 'bg-indigo-600 text-white',
    description: 'Length of stay in nights',
  },
  {
    name: 'guestsCount',
    cType: 'int',
    offset: 12,
    size: 4,
    colorClass: 'bg-slate-600 text-white',
    description: 'Number of registered occupants',
  },
  {
    name: 'guestName[64]',
    cType: 'char[64]',
    offset: 16,
    size: 64,
    colorClass: 'bg-cyan-700 text-white',
    description: 'Null-terminated guest full name buffer',
  },
  {
    name: 'phone[24]',
    cType: 'char[24]',
    offset: 80,
    size: 24,
    colorClass: 'bg-emerald-700 text-white',
    description: 'Contact phone string',
  },
  {
    name: 'email[48]',
    cType: 'char[48]',
    offset: 104,
    size: 48,
    colorClass: 'bg-slate-700 text-white',
    description: 'Guest email address buffer',
  },
  {
    name: 'idProof[24]',
    cType: 'char[24]',
    offset: 152,
    size: 24,
    colorClass: 'bg-violet-700 text-white',
    description: 'Passport / Government ID string',
  },
  {
    name: 'checkInDate[16]',
    cType: 'char[16]',
    offset: 176,
    size: 16,
    colorClass: 'bg-amber-700 text-white',
    description: 'ISO date string YYYY-MM-DD',
  },
  {
    name: 'checkOutDate[16]',
    cType: 'char[16]',
    offset: 192,
    size: 16,
    colorClass: 'bg-amber-600 text-white',
    description: 'Expected departure YYYY-MM-DD',
  },
  {
    name: 'ratePerNight',
    cType: 'double',
    offset: 208,
    size: 8,
    colorClass: 'bg-teal-700 text-white',
    description: 'Snapshot nightly rate at check-in',
  },
  {
    name: 'servicesTotal',
    cType: 'double',
    offset: 216,
    size: 8,
    colorClass: 'bg-sky-700 text-white',
    description: 'Accumulated room service total',
  },
  {
    name: 'discountPct',
    cType: 'double',
    offset: 224,
    size: 8,
    colorClass: 'bg-indigo-700 text-white',
    description: 'Applied discount percentage (0–100)',
  },
  {
    name: 'grandTotal',
    cType: 'double',
    offset: 232,
    size: 8,
    colorClass: 'bg-emerald-800 text-white',
    description: 'Final computed folio total incl. 10% tax',
  },
  {
    name: 'isActive',
    cType: 'int',
    offset: 240,
    size: 4,
    colorClass: 'bg-rose-700 text-white',
    description: '1 = Active Stay, 0 = Checked Out',
  },
  {
    name: 'paymentCode',
    cType: 'int',
    offset: 244,
    size: 4,
    colorClass: 'bg-slate-600 text-white',
    description: '0=Card, 1=Cash, 2=Bank, 3=UPI',
  },
  {
    name: '_padding[8]',
    cType: 'char[8]',
    offset: 248,
    size: 8,
    colorClass: 'bg-slate-400 text-slate-950',
    description: '8-byte struct alignment / reserved flags',
  },
];

function writeCString(buf: Uint8Array, offset: number, maxLen: number, str: string) {
  const encoder = new TextEncoder();
  const encoded = encoder.encode(str);
  const limit = Math.min(encoded.length, maxLen - 1);
  for (let i = 0; i < limit; i++) {
    buf[offset + i] = encoded[i];
  }
  buf[offset + limit] = 0;
}

export function serializeBookingToBytes(booking: Booking): Uint8Array {
  const buf = new Uint8Array(BOOKING_STRUCT_SIZE);
  const view = new DataView(buf.buffer);
  const totals = calculateBookingTotals(booking);

  view.setInt32(0, booking.bookingId, true);
  view.setInt32(4, booking.roomNumber, true);
  view.setInt32(8, booking.nights, true);
  view.setInt32(12, booking.guestsCount, true);

  writeCString(buf, 16, 64, booking.guestName);
  writeCString(buf, 80, 24, booking.phone);
  writeCString(buf, 104, 48, booking.email);
  writeCString(buf, 152, 24, booking.idProof);
  writeCString(buf, 176, 16, booking.checkInDate);
  writeCString(buf, 192, 16, booking.checkOutDate);

  view.setFloat64(208, booking.ratePerNight, true);
  view.setFloat64(216, totals.servicesSubtotal, true);
  view.setFloat64(224, booking.discountPercent, true);
  view.setFloat64(232, totals.grandTotal, true);
  view.setInt32(240, booking.status === 'Active' ? 1 : 0, true);

  const payMap: Record<string, number> = {
    Card: 0,
    Cash: 1,
    'Bank Transfer': 2,
    UPI: 3,
  };
  view.setInt32(244, payMap[booking.paymentMethod] ?? 0, true);

  return buf;
}

export function serializeAllBookingsBinary(bookings: Booking[]): Uint8Array {
  const out = new Uint8Array(bookings.length * BOOKING_STRUCT_SIZE);
  bookings.forEach((b, idx) => {
    out.set(serializeBookingToBytes(b), idx * BOOKING_STRUCT_SIZE);
  });
  return out;
}

export function serializeRoomToBytes(room: Room): Uint8Array {
  const buf = new Uint8Array(ROOM_STRUCT_SIZE);
  const view = new DataView(buf.buffer);
  const typeMap: Record<RoomType, number> = {
    [RoomType.Single]: 0,
    [RoomType.Deluxe]: 1,
    [RoomType.Suite]: 2,
    [RoomType.Penthouse]: 3,
  };
  const statusMap: Record<RoomStatus, number> = {
    [RoomStatus.Available]: 0,
    [RoomStatus.Occupied]: 1,
    [RoomStatus.Maintenance]: 2,
  };

  view.setInt32(0, room.roomNumber, true);
  view.setInt32(4, room.floor, true);
  view.setInt32(8, typeMap[room.type], true);
  view.setInt32(12, room.capacity, true);
  view.setFloat64(16, room.ratePerNight, true);
  view.setInt32(24, statusMap[room.status], true);
  view.setInt32(28, room.areaSqFt, true);
  writeCString(buf, 32, 32, room.label);
  writeCString(buf, 64, 32, room.bedConfig);
  return buf;
}

export function generateAsciiReceipt(booking: Booking, profile: ProjectProfile): string {
  const totals = calculateBookingTotals(booking);
  const sym = profile.currencySymbol || '$';
  const W = 54;
  const line = (ch = '-') => `+${ch.repeat(W - 2)}+`;
  const center = (text: string) => {
    const t = text.slice(0, W - 4);
    const left = Math.floor((W - 2 - t.length) / 2);
    const right = W - 2 - t.length - left;
    return `|${' '.repeat(left)}${t}${' '.repeat(right)}|`;
  };
  const row = (left: string, right: string) => {
    const r = right.slice(0, 18);
    const maxL = W - 4 - r.length - 1;
    const l = left.slice(0, maxL);
    const gap = Math.max(1, W - 4 - l.length - r.length);
    return `| ${l}${' '.repeat(gap)}${r} |`;
  };
  const fmt = (n: number) => `${sym}${n.toFixed(2)}`;

  const lines: string[] = [
    line('='),
    center(profile.hotelName.toUpperCase()),
    center(profile.hotelAddress),
    center(`Tel: ${profile.hotelPhone}`),
    line('='),
    center(booking.status === 'Active' ? 'PROFORMA GUEST FOLIO' : 'OFFICIAL TAX RECEIPT'),
    line('-'),
    row(`Booking ID : #${booking.bookingId}`, `Room: ${booking.roomNumber}`),
    row(`Guest      : ${booking.guestName}`, booking.roomType),
    row(`ID Proof   : ${booking.idProof}`, `Guests: ${booking.guestsCount}`),
    row(`Phone      : ${booking.phone}`, ''),
    row(`Check-In   : ${booking.checkInDate}`, `Nights: ${booking.nights}`),
    row(`Check-Out  : ${booking.checkOutDate}`, booking.status === 'Active' ? 'OPEN' : 'PAID'),
    line('-'),
    row('DESCRIPTION', 'AMOUNT'),
    line('-'),
    row(
      `Room ${booking.roomNumber} (${booking.nights} x ${fmt(booking.ratePerNight)})`,
      fmt(totals.roomSubtotal)
    ),
  ];

  booking.services.forEach((s) => {
    lines.push(row(`+ ${s.description}`, fmt(s.amount)));
  });

  lines.push(line('-'));
  lines.push(row('Subtotal', fmt(totals.grossSubtotal)));
  if (booking.discountPercent > 0) {
    lines.push(row(`Discount (${booking.discountPercent}%)`, `-${fmt(totals.discountAmount)}`));
  }
  lines.push(row(`Tax (${Math.round(booking.taxRate * 100)}%)`, fmt(totals.taxAmount)));
  lines.push(line('='));
  lines.push(row('GRAND TOTAL', fmt(totals.grandTotal)));
  lines.push(line('='));
  lines.push(row('Payment Mode', booking.paymentMethod));
  if (booking.settledAt) {
    lines.push(row('Settled On', booking.settledAt));
  }
  lines.push(line('-'));
  lines.push(center('Generated by hotel_management.c (printf)'));
  lines.push(center('Thank you for staying with us.'));
  lines.push(line('='));

  return lines.join('\n');
}

export function exportBookingsToCsv(bookings: Booking[]): string {
  const headers = [
    'BookingID',
    'RoomNumber',
    'RoomType',
    'GuestName',
    'Phone',
    'Email',
    'IDProof',
    'Guests',
    'CheckInDate',
    'CheckOutDate',
    'Nights',
    'RatePerNight',
    'ServicesSubtotal',
    'DiscountPercent',
    'TaxAmount',
    'GrandTotal',
    'PaymentMethod',
    'Status',
  ];

  const escape = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const rows = bookings.map((b) => {
    const t = calculateBookingTotals(b);
    return [
      b.bookingId,
      b.roomNumber,
      b.roomType,
      b.guestName,
      b.phone,
      b.email,
      b.idProof,
      b.guestsCount,
      b.checkInDate,
      b.checkOutDate,
      b.nights,
      b.ratePerNight.toFixed(2),
      t.servicesSubtotal.toFixed(2),
      b.discountPercent,
      t.taxAmount.toFixed(2),
      t.grandTotal.toFixed(2),
      b.paymentMethod,
      b.status,
    ]
      .map(escape)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}
