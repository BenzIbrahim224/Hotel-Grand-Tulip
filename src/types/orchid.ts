export enum UserRole {
  Admin = 1,
  Manager = 2,
  Receptionist = 3,
  Guest = 4,
}

export enum RoomStatus {
  Available = 0,
  Reserved = 1,
  Occupied = 2,
  Maintenance = 3,
}

export enum BookingStatus {
  Reserved = 0,
  CheckedIn = 1,
  CheckedOut = 2,
  Cancelled = 3,
}

export type OrchidRoomType = 'Single' | 'Double' | 'Deluxe' | 'Suite';

export type PaymentMethodName =
  | 'Cash'
  | 'Card'
  | 'Mobile Banking'
  | 'Bank Transfer';

export type ActiveView =
  | 'dashboard'
  | 'rooms'
  | 'bookings'
  | 'billing'
  | 'users'
  | 'ops'
  | 'reports'
  | 'console'
  | 'code'
  | 'presentation';

export interface UserRecord {
  username: string;
  email: string;
  phone: string;
  role: UserRole;
  securityQuestion: string;
  securityAnswerHash: string;
  passwordHash: string;
  active: boolean;
  loyaltyPoints: number;
  createdDate: string; // YYYY-MM-DD
}

export interface RoomRecord {
  number: number;
  type: OrchidRoomType;
  price: number;
  capacity: number;
  status: RoomStatus;
  guestUsername: string; // "NONE" when available/maintenance
}

export interface BookingRecord {
  id: number;
  roomNumber: number;
  guest: string;
  nights: number;
  checkInDate: string; // YYYY-MM-DD
  status: BookingStatus;
  rate: number;
  serviceCharge: number;
  totalBilled: number;
  paymentMethod: string;
  checkOutDate: string;
  discountApplied: number;
}

export interface OrderRecord {
  id: string;
  bookingId: number;
  item: string;
  qty: number;
  unitPrice: number;
}

export interface FeedbackRecord {
  id: string;
  username: string;
  rating: number; // 1..5
  comment: string;
  date: string;
}

export interface ShiftRecord {
  id: string;
  staff: string;
  date: string;
  shift: string;
}

export interface NoticeRecord {
  id: string;
  author: string;
  date: string;
  text: string;
}

export interface AuditLogRecord {
  id: string;
  loggedAt: string; // YYYY-MM-DD HH:MM:SS
  username: string;
  action: string;
}

export interface RegistrationRecord {
  id: string;
  username: string;
  email: string;
  phone: string;
  requestedRole: UserRole;
  securityQuestion: string;
  securityAnswerHash: string;
  passwordHash: string;
  requestDate: string; // YYYY-MM-DD
  status: string; // Pending | Approved | Rejected
  reviewedBy: string;
}

export interface BillSummary {
  room: number;
  services: number;
  discountPct: number;
  discount: number;
  vat: number;
  total: number;
}

export interface OrchidDatabase {
  users: UserRecord[];
  rooms: RoomRecord[];
  bookings: BookingRecord[];
  orders: OrderRecord[];
  feedbacks: FeedbackRecord[];
  shifts: ShiftRecord[];
  notices: NoticeRecord[];
  auditLogs: AuditLogRecord[];
  registrations: RegistrationRecord[];
}

export interface PresenterProfile {
  projectTitle: string;
  studentName: string;
  studentId: string;
  sectionBatch: string;
  courseName: string;
  department: string;
  university: string;
  advisorName: string;
  compilerInfo: string;
  demoDate: string;
}

export const HOTEL_NAME = 'THE GRAND IMPERIAL ORCHID';
export const HOTEL_DISPLAY_NAME = 'The Grand Imperial Orchid';
export const VAT_RATE = 0.15;
export const MAX_LOGIN_ATTEMPTS = 3;
export const MAX_ACTIVE_BOOKINGS_PER_GUEST = 3;
export const SOURCE_FILE_URL = '/assets/aistudio/Hotel_management_ce5c263f.c';

export const BUNDLED_CSV_URLS = {
  'users.csv': '/assets/aistudio/users_96db389f.csv',
  'rooms.csv': '/assets/aistudio/rooms_5f5eb0c5.csv',
  'bookings.csv': '/assets/aistudio/bookings_ce0cc09b.csv',
  'orders.csv': '/assets/aistudio/orders_7db3e4ab.csv',
  'shifts.csv': '/assets/aistudio/shifts_29551a4c.csv',
  'notices.csv': '/assets/aistudio/notices_b136e180.csv',
  'audit_log.csv': '/assets/aistudio/audit_log_95594ac5.csv',
  'registrations.csv': '/assets/aistudio/registrations_6806b994.csv',
} as const;

export const ROOM_TYPES: OrchidRoomType[] = ['Single', 'Double', 'Deluxe', 'Suite'];

export const PAYMENT_METHODS: PaymentMethodName[] = [
  'Cash',
  'Card',
  'Mobile Banking',
  'Bank Transfer',
];

export const SHIFT_NAMES = [
  'Morning (06:00-14:00)',
  'Evening (14:00-22:00)',
  'Night (22:00-06:00)',
] as const;

export const SERVICE_MENU: { name: string; price: number }[] = [
  { name: 'Breakfast', price: 8.0 },
  { name: 'Lunch', price: 12.0 },
  { name: 'Dinner', price: 15.0 },
  { name: 'Laundry', price: 5.0 },
  { name: 'Spa Session', price: 40.0 },
  { name: 'Airport Pickup', price: 25.0 },
  { name: 'Extra Bed', price: 20.0 },
  { name: 'Mineral Water', price: 1.5 },
  { name: 'Late Checkout', price: 30.0 },
];

export const COUNTRIES: { code: string; country: string; digits: number }[] = [
  { code: '+880', country: 'Bangladesh', digits: 11 },
  { code: '+91', country: 'India', digits: 10 },
  { code: '+92', country: 'Pakistan', digits: 10 },
  { code: '+1', country: 'USA/Canada', digits: 10 },
  { code: '+44', country: 'United Kingdom', digits: 10 },
  { code: '+971', country: 'UAE', digits: 9 },
  { code: '+966', country: 'Saudi Arabia', digits: 9 },
  { code: '+60', country: 'Malaysia', digits: 10 },
  { code: '+65', country: 'Singapore', digits: 8 },
  { code: '+61', country: 'Australia', digits: 9 },
  { code: '+81', country: 'Japan', digits: 10 },
  { code: '+977', country: 'Nepal', digits: 10 },
];

export const ROOM_IMAGES: Record<OrchidRoomType, string> & { lobby: string } = {
  lobby: '/src/assets/images/hotel_lobby_hero_1796468135148.jpg',
  Single: '/src/assets/images/room_standard_single_1796468136023.jpg',
  Double: '/src/assets/images/room_deluxe_double_1796468137245.jpg',
  Deluxe: '/src/assets/images/room_executive_suite_1796468138986.jpg',
  Suite: '/src/assets/images/room_penthouse_suite_1796468139014.jpg',
};
