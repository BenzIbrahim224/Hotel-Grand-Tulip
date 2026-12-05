import {
  BookingStatus,
  OrchidDatabase,
  PresenterProfile,
  RoomStatus,
  UserRole,
} from '../types/orchid';
import { addDays, hashText, todayIso } from '../utils/orchidLogic';

export const DEFAULT_PRESENTER: PresenterProfile = {
  projectTitle: 'THE GRAND IMPERIAL ORCHID',
  studentName: 'Ibrahim',
  studentId: '241-15-004',
  sectionBatch: 'Batch 66 · Section A',
  courseName: 'Structured Programming in C (CSE 112)',
  department: 'Department of Computer Science & Engineering',
  university: 'Daffodil International University',
  advisorName: 'Course Instructor',
  compilerInfo: 'GCC (C11) · Zero external libraries',
  demoDate: addDays(todayIso(), 1),
};

export function createInitialOrchidDatabase(): OrchidDatabase {
  const td = todayIso();
  const dMinus1 = addDays(td, -1);
  const dMinus2 = addDays(td, -2);
  const dMinus3 = addDays(td, -3);
  const dMinus4 = addDays(td, -4);
  const dMinus5 = addDays(td, -5);
  const dPlus1 = addDays(td, 1);

  return {
    users: [
      {
        username: 'admin',
        email: 'admin@gmail.com',
        phone: '+880-01700000000',
        role: UserRole.Admin,
        securityQuestion: "Name of the hotel's flower?",
        securityAnswerHash: hashText('orchid'),
        passwordHash: hashText('Admin@123'),
        active: true,
        loyaltyPoints: 0,
        createdDate: dMinus5,
      },
      {
        username: 'manager',
        email: 'manager@gmail.com',
        phone: '+880-01700000001',
        role: UserRole.Manager,
        securityQuestion: "Name of the hotel's flower?",
        securityAnswerHash: hashText('orchid'),
        passwordHash: hashText('Manager@123'),
        active: true,
        loyaltyPoints: 0,
        createdDate: dMinus5,
      },
      {
        username: 'receptionist',
        email: 'reception@gmail.com',
        phone: '+880-01700000002',
        role: UserRole.Receptionist,
        securityQuestion: "Name of the hotel's flower?",
        securityAnswerHash: hashText('orchid'),
        passwordHash: hashText('Reception@123'),
        active: true,
        loyaltyPoints: 0,
        createdDate: dMinus5,
      },
      {
        username: 'rafi_rahman',
        email: 'rafi.cse@diu.edu.bd',
        phone: '+880-01712345678',
        role: UserRole.Guest,
        securityQuestion: 'Your favorite city?',
        securityAnswerHash: hashText('dhaka'),
        passwordHash: hashText('Guest@123'),
        active: true,
        loyaltyPoints: 540, // Gold (10% off)
        createdDate: dMinus5,
      },
      {
        username: 'nadia_islam',
        email: 'nadia.islam@gmail.com',
        phone: '+880-01819283746',
        role: UserRole.Guest,
        securityQuestion: 'First pet name?',
        securityAnswerHash: hashText('milo'),
        passwordHash: hashText('Guest@123'),
        active: true,
        loyaltyPoints: 245, // Silver (5% off)
        createdDate: dMinus4,
      },
      {
        username: 'tanvir_hasan',
        email: 'tanvir@diu.edu.bd',
        phone: '+880-01911223344',
        role: UserRole.Guest,
        securityQuestion: 'Mother maiden city?',
        securityAnswerHash: hashText('sylhet'),
        passwordHash: hashText('Guest@123'),
        active: true,
        loyaltyPoints: 85, // Standard (0%)
        createdDate: dMinus3,
      },
      {
        username: 'farhana_akbar',
        email: 'farhana.akbar@gmail.com',
        phone: '+880-01677889900',
        role: UserRole.Guest,
        securityQuestion: 'Favorite flower?',
        securityAnswerHash: hashText('rose'),
        passwordHash: hashText('Guest@123'),
        active: true,
        loyaltyPoints: 30,
        createdDate: dMinus2,
      },
    ],
    // Exact 9 seed rooms from ensureDefaults() in Hotel_management_ce5c263f.c
    rooms: [
      { number: 101, type: 'Single', price: 60, capacity: 1, status: RoomStatus.Occupied, guestUsername: 'tanvir_hasan' },
      { number: 102, type: 'Single', price: 60, capacity: 1, status: RoomStatus.Available, guestUsername: 'NONE' },
      { number: 103, type: 'Double', price: 90, capacity: 2, status: RoomStatus.Reserved, guestUsername: 'farhana_akbar' },
      { number: 104, type: 'Double', price: 90, capacity: 2, status: RoomStatus.Available, guestUsername: 'NONE' },
      { number: 201, type: 'Deluxe', price: 130, capacity: 2, status: RoomStatus.Occupied, guestUsername: 'nadia_islam' },
      { number: 202, type: 'Deluxe', price: 130, capacity: 3, status: RoomStatus.Maintenance, guestUsername: 'NONE' },
      { number: 203, type: 'Double', price: 95, capacity: 2, status: RoomStatus.Available, guestUsername: 'NONE' },
      { number: 301, type: 'Suite', price: 220, capacity: 4, status: RoomStatus.Occupied, guestUsername: 'rafi_rahman' },
      { number: 302, type: 'Suite', price: 250, capacity: 4, status: RoomStatus.Available, guestUsername: 'NONE' },
    ],
    bookings: [
      // Completed stays (so reports & revenue charts have real VAT-inclusive history)
      {
        id: 1001,
        roomNumber: 302,
        guest: 'rafi_rahman',
        nights: 2,
        checkInDate: dMinus5,
        status: BookingStatus.CheckedOut,
        rate: 250,
        serviceCharge: 65, // Spa 40 + Airport Pickup 25
        totalBilled: 592.25, // (500 - 50 + 65) * 1.15
        paymentMethod: 'Card',
        checkOutDate: dMinus3,
        discountApplied: 10,
      },
      {
        id: 1002,
        roomNumber: 104,
        guest: 'nadia_islam',
        nights: 2,
        checkInDate: dMinus4,
        status: BookingStatus.CheckedOut,
        rate: 90,
        serviceCharge: 23, // Breakfast 8 + Dinner 15
        totalBilled: 223.1, // (180 - 9 + 23) * 1.15
        paymentMethod: 'Mobile Banking',
        checkOutDate: dMinus2,
        discountApplied: 5,
      },
      {
        id: 1003,
        roomNumber: 102,
        guest: 'tanvir_hasan',
        nights: 1,
        checkInDate: dMinus2,
        status: BookingStatus.CheckedOut,
        rate: 60,
        serviceCharge: 13.5, // Lunch 12 + Mineral Water 1.5
        totalBilled: 84.53, // (60 + 13.5) * 1.15
        paymentMethod: 'Cash',
        checkOutDate: td,
        discountApplied: 0,
      },
      // Active Checked-In stays
      {
        id: 1004,
        roomNumber: 301,
        guest: 'rafi_rahman',
        nights: 2,
        checkInDate: dMinus2, // departs today!
        status: BookingStatus.CheckedIn,
        rate: 220,
        serviceCharge: 48, // Spa 40 + Breakfast 8
        totalBilled: 0,
        paymentMethod: '',
        checkOutDate: '',
        discountApplied: 0,
      },
      {
        id: 1005,
        roomNumber: 201,
        guest: 'nadia_islam',
        nights: 3,
        checkInDate: dMinus1,
        status: BookingStatus.CheckedIn,
        rate: 130,
        serviceCharge: 20, // Laundry 5 + Dinner 15
        totalBilled: 0,
        paymentMethod: '',
        checkOutDate: '',
        discountApplied: 0,
      },
      {
        id: 1006,
        roomNumber: 101,
        guest: 'tanvir_hasan',
        nights: 1,
        checkInDate: dMinus2, // 1 day overdue so overdueStays() demo shines!
        status: BookingStatus.CheckedIn,
        rate: 60,
        serviceCharge: 8, // Breakfast 8
        totalBilled: 0,
        paymentMethod: '',
        checkOutDate: '',
        discountApplied: 0,
      },
      // Active Reservation (arriving today!)
      {
        id: 1007,
        roomNumber: 103,
        guest: 'farhana_akbar',
        nights: 2,
        checkInDate: td,
        status: BookingStatus.Reserved,
        rate: 90,
        serviceCharge: 0,
        totalBilled: 0,
        paymentMethod: '',
        checkOutDate: '',
        discountApplied: 0,
      },
    ],
    orders: [
      { id: 'ord-1', bookingId: 1001, item: 'Spa Session', qty: 1, unitPrice: 40 },
      { id: 'ord-2', bookingId: 1001, item: 'Airport Pickup', qty: 1, unitPrice: 25 },
      { id: 'ord-3', bookingId: 1002, item: 'Breakfast', qty: 1, unitPrice: 8 },
      { id: 'ord-4', bookingId: 1002, item: 'Dinner', qty: 1, unitPrice: 15 },
      { id: 'ord-5', bookingId: 1003, item: 'Lunch', qty: 1, unitPrice: 12 },
      { id: 'ord-6', bookingId: 1003, item: 'Mineral Water', qty: 1, unitPrice: 1.5 },
      { id: 'ord-7', bookingId: 1004, item: 'Spa Session', qty: 1, unitPrice: 40 },
      { id: 'ord-8', bookingId: 1004, item: 'Breakfast', qty: 1, unitPrice: 8 },
      { id: 'ord-9', bookingId: 1005, item: 'Laundry', qty: 1, unitPrice: 5 },
      { id: 'ord-10', bookingId: 1005, item: 'Dinner', qty: 1, unitPrice: 15 },
      { id: 'ord-11', bookingId: 1006, item: 'Breakfast', qty: 1, unitPrice: 8 },
    ],
    feedbacks: [
      {
        id: 'fb-1',
        username: 'rafi_rahman',
        rating: 5,
        comment: 'Smooth suite check-in and spotless spa facilities. Gold tier discount applied cleanly.',
        date: dMinus3,
      },
      {
        id: 'fb-2',
        username: 'nadia_islam',
        rating: 4,
        comment: 'Very quiet floor and quick dinner service. Mobile banking checkout was convenient.',
        date: dMinus2,
      },
      {
        id: 'fb-3',
        username: 'tanvir_hasan',
        rating: 2,
        comment: 'AC took a while to cool down in the evening; housekeeping fixed it next morning.',
        date: td,
      },
    ],
    shifts: [
      { id: 'sh-1', staff: 'receptionist', date: td, shift: 'Morning (06:00-14:00)' },
      { id: 'sh-2', staff: 'manager', date: td, shift: 'Evening (14:00-22:00)' },
      { id: 'sh-3', staff: 'receptionist', date: dPlus1, shift: 'Evening (14:00-22:00)' },
      { id: 'sh-4', staff: 'manager', date: dPlus1, shift: 'Morning (06:00-14:00)' },
    ],
    notices: [
      {
        id: 'nt-1',
        author: 'admin',
        date: dMinus1,
        text: 'Room 202 is under scheduled AC inspection. Do not assign until returned to service.',
      },
      {
        id: 'nt-2',
        author: 'manager',
        date: td,
        text: 'Follow up with Room 101 regarding overdue checkout and remind guests of loyalty perks.',
      },
    ],
    auditLogs: [
      { id: 'al-1', loggedAt: `${dMinus5} 08:00:01`, username: 'system', action: 'Default accounts created' },
      { id: 'al-2', loggedAt: `${dMinus5} 09:12:14`, username: 'admin', action: 'Logged in' },
      { id: 'al-3', loggedAt: `${dMinus5} 10:05:32`, username: 'rafi_rahman', action: 'Registered new guest account' },
      { id: 'al-4', loggedAt: `${dMinus3} 11:20:09`, username: 'receptionist', action: 'Checked out booking 1001, total $592.25' },
      { id: 'al-5', loggedAt: `${dMinus2} 10:44:51`, username: 'receptionist', action: 'Checked out booking 1002, total $223.10' },
      { id: 'al-6', loggedAt: `${dMinus2} 14:18:05`, username: 'receptionist', action: 'Walk-in booking 1004 (room 301) for rafi_rahman' },
      { id: 'al-7', loggedAt: `${dMinus1} 09:00:12`, username: 'manager', action: 'Logged in' },
      { id: 'al-8', loggedAt: `${dMinus1} 09:15:40`, username: 'manager', action: 'Room 202 set to Maintenance' },
      { id: 'al-9', loggedAt: `${dMinus1} 15:02:19`, username: 'receptionist', action: 'Checked in booking 1005' },
      { id: 'al-10', loggedAt: `${td} 08:30:00`, username: 'receptionist', action: 'Logged in' },
      { id: 'al-11', loggedAt: `${td} 09:42:11`, username: 'receptionist', action: 'Checked out booking 1003, total $84.53' },
      { id: 'al-12', loggedAt: `${td} 10:11:04`, username: 'farhana_akbar', action: 'Reserved booking 1007 (room 103) for farhana_akbar' },
    ],
  };
}
