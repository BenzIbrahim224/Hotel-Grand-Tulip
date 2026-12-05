export enum RoomType {
  Single = 'Single',
  Deluxe = 'Deluxe',
  Suite = 'Suite',
  Penthouse = 'Penthouse',
}

export enum RoomStatus {
  Available = 'Available',
  Occupied = 'Occupied',
  Maintenance = 'Maintenance',
}

export enum PaymentMethod {
  Card = 'Card',
  Cash = 'Cash',
  BankTransfer = 'Bank Transfer',
  UPI = 'UPI',
}

export type ActiveView =
  | 'dashboard'
  | 'rooms'
  | 'checkin'
  | 'guests'
  | 'billing'
  | 'console'
  | 'code'
  | 'presentation';

export interface Room {
  roomNumber: number;
  floor: number;
  type: RoomType;
  label: string;
  ratePerNight: number;
  capacity: number;
  areaSqFt: number;
  bedConfig: string;
  status: RoomStatus;
  amenities: string[];
  notes?: string;
}

export interface ServiceCharge {
  id: string;
  description: string;
  category: 'Dining' | 'Laundry' | 'Transfer' | 'Wellness' | 'Other';
  amount: number;
  date: string;
}

export interface Booking {
  bookingId: number;
  roomNumber: number;
  roomType: RoomType;
  ratePerNight: number;
  guestName: string;
  phone: string;
  email: string;
  idProof: string;
  guestsCount: number;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  services: ServiceCharge[];
  discountPercent: number;
  taxRate: number;
  paymentMethod: PaymentMethod;
  status: 'Active' | 'CheckedOut';
  notes: string;
  settledAt?: string;
}

export interface COperationLog {
  id: string;
  timestamp: string;
  fnName: string;
  signature: string;
  fileOp: string;
  summary: string;
  sourceLine: number;
}

export interface ProjectProfile {
  hotelName: string;
  hotelAddress: string;
  hotelPhone: string;
  projectTitle: string;
  studentName: string;
  studentId: string;
  courseName: string;
  department: string;
  university: string;
  advisorName: string;
  compilerInfo: string;
  demoDate: string;
  currencySymbol: string;
}

export interface BillingTotals {
  roomSubtotal: number;
  servicesSubtotal: number;
  grossSubtotal: number;
  discountAmount: number;
  taxableAmount: number;
  taxAmount: number;
  grandTotal: number;
}

export function calculateBookingTotals(booking: Booking): BillingTotals {
  const roomSubtotal = booking.ratePerNight * booking.nights;
  const servicesSubtotal = booking.services.reduce((sum, item) => sum + item.amount, 0);
  const grossSubtotal = roomSubtotal + servicesSubtotal;
  const discountAmount = Math.round((grossSubtotal * booking.discountPercent) / 100 * 100) / 100;
  const taxableAmount = Math.max(0, grossSubtotal - discountAmount);
  const taxAmount = Math.round(taxableAmount * booking.taxRate * 100) / 100;
  const grandTotal = Math.round((taxableAmount + taxAmount) * 100) / 100;

  return {
    roomSubtotal,
    servicesSubtotal,
    grossSubtotal,
    discountAmount,
    taxableAmount,
    taxAmount,
    grandTotal,
  };
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const base = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(base.getTime())) return isoDate;
  base.setDate(base.getDate() + Math.max(1, days));
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatMoney(amount: number, symbol = '$'): string {
  return `${symbol}${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
