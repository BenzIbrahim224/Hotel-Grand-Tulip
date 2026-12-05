import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, Send } from 'lucide-react';
import {
  BookingStatus,
  HOTEL_NAME,
  OrchidDatabase,
  PAYMENT_METHODS,
  PaymentMethodName,
  ROOM_TYPES,
  RoomStatus,
  SERVICE_MENU,
  UserRecord,
  UserRole,
} from '../../types/orchid';
import {
  addDays,
  bookingStatusName,
  computeBill,
  discountForPoints,
  formatCInvoice,
  hashText,
  roleName,
  roomStatusChar,
  roomStatusName,
  tierName,
  todayIso,
} from '../../utils/orchidLogic';
import { serializeDatabaseToCsvFiles } from '../../utils/csvEngine';

interface OrchidConsoleViewProps {
  db: OrchidDatabase;
  currentUser: UserRecord;
  onLogin: (username: string) => void;
  onCreateBooking: (payload: {
    guest: string;
    roomNumber: number;
    nights: number;
    checkInDate: string;
    walkIn: boolean;
  }) => { ok: boolean; error?: string; bookingId?: number };
  onCheckInReservation: (id: number) => void;
  onAddOrder: (bookingId: number, item: string, unitPrice: number, qty: number) => void;
  onCheckOut: (bookingId: number, pm: PaymentMethodName) => void;
  onToggleMaintenance: (roomNumber: number) => void;
  onPostNotice: (text: string) => void;
  onBackup: () => number;
}

interface TLine {
  id: string;
  text: string;
  tone?: 'normal' | 'accent' | 'muted' | 'success' | 'error' | 'input';
}

type Mode =
  | { kind: 'main_menu' }
  | { kind: 'login_user' }
  | { kind: 'login_pass'; username: string }
  | { kind: 'role_menu'; role: UserRole; user: string }
  | { kind: 'book_room'; guest: string; walkIn: boolean }
  | { kind: 'book_nights'; guest: string; roomNo: number; walkIn: boolean }
  | { kind: 'checkin_id' }
  | { kind: 'checkout_id' }
  | { kind: 'checkout_pm'; bookingId: number }
  | { kind: 'service_id' }
  | { kind: 'service_item'; bookingId: number }
  | { kind: 'service_qty'; bookingId: number; itemIdx: number }
  | { kind: 'maint_room' }
  | { kind: 'post_notice' }
  | { kind: 'search_log' };

let seq = 0;
const ln = (text: string, tone: TLine['tone'] = 'normal'): TLine => ({
  id: `oc-${++seq}`,
  text,
  tone,
});

function mainMenuLines(): TLine[] {
  return [
    ln('====================================', 'accent'),
    ln(`   ${HOTEL_NAME}`, 'accent'),
    ln('====================================', 'accent'),
    ln('1. Login (Admin / Manager / Receptionist / Guest)'),
    ln('2. Browse Available Rooms & Rates'),
    ln('3. Room Status Board [A/R/O/M]'),
    ln('4. Inspect 8 CSV Data Files'),
    ln('5. Enter Current Active Dashboard Directly'),
    ln(''),
  ];
}

function roleMenuLines(role: UserRole, user: string): TLine[] {
  const title = roleName(role).toUpperCase();
  const header = [ln(`=== ${title} DASHBOARD [${user}] ===`, 'accent')];
  if (role === UserRole.Admin) {
    return [
      ...header,
      ln(' 1. View All Users              6. Room Status Board'),
      ln(' 2. View All Rooms              7. System Statistics'),
      ln(' 3. View All Bookings           8. View Audit Logs'),
      ln(' 4. Hotel Report                9. Search Audit Logs'),
      ln(' 5. Data Files (8 CSVs)        10. Post Notice'),
      ln('11. Create .csv.bak Backup      0. Logout to Main Menu'),
      ln(''),
    ];
  }
  if (role === UserRole.Manager) {
    return [
      ...header,
      ln(' 1. View All Rooms              5. Hotel Report'),
      ln(' 2. Room Status Board           6. Guest List & Loyalty'),
      ln(' 3. Toggle Room Maintenance     7. Guest Feedback'),
      ln(' 4. Today Arrivals/Departures   8. View Shift Schedule'),
      ln(' 9. Post Notice                 0. Logout to Main Menu'),
      ln(''),
    ];
  }
  if (role === UserRole.Receptionist) {
    return [
      ...header,
      ln(' 1. View Available Rooms        5. Check-Out & Print Invoice'),
      ln(' 2. Room Status Board           6. Add Room Service Order'),
      ln(' 3. Walk-in Check-In (guest)    7. View Current Guests'),
      ln(' 4. Check-In Reservation        8. Today Arrivals/Departures'),
      ln(' 0. Logout to Main Menu'),
      ln(''),
    ];
  }
  return [
    ...header,
    ln(' 1. My Profile & Loyalty        4. Order Room Service'),
    ln(' 2. View Available Rooms        5. View Current Bill'),
    ln(' 3. Book a Room (Reservation)   6. My Booking History'),
    ln(' 0. Logout to Main Menu'),
    ln(''),
  ];
}

export function OrchidConsoleView({
  db,
  currentUser,
  onLogin,
  onCreateBooking,
  onCheckInReservation,
  onAddOrder,
  onCheckOut,
  onToggleMaintenance,
  onPostNotice,
  onBackup,
}: OrchidConsoleViewProps) {
  const boot = (): TLine[] => [
    ln('$ gcc hotel.c -o hotel', 'muted'),
    ln('$ ./hotel', 'muted'),
    ln(
      `[Ready] Synced with 8 live CSV tables (${db.rooms.length} rooms, ${db.bookings.length} bookings, ${db.users.length} users).`,
      'success'
    ),
    ln(''),
    ...roleMenuLines(currentUser.role, currentUser.username),
  ];

  const [lines, setLines] = useState<TLine[]>(boot);
  const [mode, setMode] = useState<Mode>({
    kind: 'role_menu',
    role: currentUser.role,
    user: currentUser.username,
  });
  const [input, setInput] = useState('');
  const [lastFn, setLastFn] = useState(
    `${roleName(currentUser.role).toLowerCase()}Dashboard("${currentUser.username}")`
  );

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [lines]);

  // Keep console synced when user switches role from sidebar modal
  useEffect(() => {
    if (mode.kind === 'role_menu' && mode.user !== currentUser.username) {
      setMode({ kind: 'role_menu', role: currentUser.role, user: currentUser.username });
      setLines((p) => [
        ...p,
        ln(`[Session switched to ${currentUser.username} (${roleName(currentUser.role)})]`, 'muted'),
        ...roleMenuLines(currentUser.role, currentUser.username),
      ]);
    }
  }, [currentUser.username, currentUser.role, mode]);

  const push = (...add: TLine[]) => setLines((p) => [...p, ...add]);

  const isPasswordPrompt = mode.kind === 'login_pass';

  const promptLabel = (): string => {
    switch (mode.kind) {
      case 'main_menu':
        return 'Enter your choice (1-5): ';
      case 'login_user':
        return 'Username: ';
      case 'login_pass':
        return 'Password (masked *): ';
      case 'role_menu':
        return 'Choice (or "menu"): ';
      case 'book_room':
        return 'Room number to book (0 cancel): ';
      case 'book_nights':
        return 'Number of nights (1-30): ';
      case 'checkin_id':
        return 'Booking ID to check in (0 cancel): ';
      case 'checkout_id':
        return 'Booking ID to check out (0 cancel): ';
      case 'checkout_pm':
        return 'Payment [1.Cash 2.Card 3.Mobile 4.Bank]: ';
      case 'service_id':
        return 'Checked-in Booking ID (0 cancel): ';
      case 'service_item':
        return 'Service Menu Item # (1-9): ';
      case 'service_qty':
        return 'Quantity (1-20): ';
      case 'maint_room':
        return 'Room # to toggle maintenance (0 cancel): ';
      case 'post_notice':
        return 'Notice text (blank cancel): ';
      case 'search_log':
        return 'Log keyword: ';
    }
  };

  const printRooms = (availOnly: boolean, staff: boolean) => {
    const list = [...db.rooms]
      .sort((a, b) => a.number - b.number)
      .filter((r) => (!availOnly ? true : r.status === RoomStatus.Available));
    const head = `${'Room'.padEnd(7)} ${'Type'.padEnd(9)} ${'Beds'.padEnd(5)} ${'Price/Nt'.padEnd(10)} ${'Status'.padEnd(12)}${staff ? ' Guest' : ''}`;
    push(
      ln(head, 'muted'),
      ln('-'.repeat(staff ? 62 : 48), 'muted'),
      ...list.map((r) => {
        const g =
          r.status === RoomStatus.Available || r.status === RoomStatus.Maintenance
            ? '-'
            : r.guestUsername;
        return ln(
          `${String(r.number).padEnd(7)} ${r.type.padEnd(9)} ${String(r.capacity).padEnd(5)} $${r.price.toFixed(2).padEnd(9)} ${roomStatusName(r.status).padEnd(12)}${staff ? ` ${g}` : ''}`,
          r.status === RoomStatus.Available
            ? 'success'
            : r.status === RoomStatus.Maintenance
              ? 'error'
              : 'normal'
        );
      }),
      ln('')
    );
  };

  const printBoard = () => {
    const floors = [...new Set(db.rooms.map((r) => Math.floor(r.number / 100)))].sort(
      (a, b) => a - b
    );
    const out: TLine[] = [
      ln('--- ROOM STATUS BOARD ---', 'accent'),
      ln('(A = Available, R = Reserved, O = Occupied, M = Maintenance)', 'muted'),
    ];
    floors.forEach((f) => {
      const row = db.rooms
        .filter((r) => Math.floor(r.number / 100) === f)
        .sort((a, b) => a.number - b.number)
        .map((r) => `[${r.number}:${roomStatusChar(r.status)}]`)
        .join(' ');
      out.push(ln(`Floor ${String(f).padStart(2, ' ')}: ${row}`));
    });
    const c = [0, 1, 2, 3].map((s) => db.rooms.filter((r) => r.status === s).length);
    out.push(ln(`Total ${db.rooms.length} | A:${c[0]} R:${c[1]} O:${c[2]} M:${c[3]}`, 'muted'), ln(''));
    push(...out);
  };

  const printReport = () => {
    const st = [0, 1, 2, 3].map((s) => db.rooms.filter((r) => r.status === s).length);
    const bs = [0, 1, 2, 3].map((s) => db.bookings.filter((b) => b.status === s).length);
    const done = db.bookings.filter((b) => b.status === BookingStatus.CheckedOut);
    const rev = done.reduce((s, b) => s + b.totalBilled, 0);
    const usable = db.rooms.length - st[3];
    const occ = usable > 0 ? (100 * st[2]) / usable : 0;
    push(
      ln('========== HOTEL REPORT ==========', 'accent'),
      ln(`Rooms: ${db.rooms.length} total | ${st[0]} available | ${st[1]} reserved | ${st[2]} occupied | ${st[3]} maintenance`),
      ln(`Occupancy rate: ${occ.toFixed(1)}%`),
      ln(`Bookings: ${bs[0]} reserved | ${bs[1]} checked-in | ${bs[2]} checked-out | ${bs[3]} cancelled`),
      ln(`Total revenue (incl. 15% VAT): $${rev.toFixed(2)}`, 'success'),
      ...(done.length > 0 ? [ln(`Average bill: $${(rev / done.length).toFixed(2)}`)] : []),
      ln('Revenue by room type:', 'muted'),
      ...ROOM_TYPES.map((t) => {
        const tRev = done
          .filter((b) => db.rooms.find((r) => r.number === b.roomNumber)?.type === t)
          .reduce((s, b) => s + b.totalBilled, 0);
        return ln(`  ${t.padEnd(8)} $${tRev.toFixed(2)}`);
      }),
      ln('==================================', 'accent'),
      ln('')
    );
  };

  const printFilesInfo = () => {
    const snaps = serializeDatabaseToCsvFiles(db);
    push(
      ln('--- DATA FILES (CSV) ---', 'accent'),
      ln(`${'File'.padEnd(16)} ${'Records'.padEnd(9)} Size`, 'muted'),
      ln('-'.repeat(40), 'muted'),
      ...snaps.map((s) =>
        ln(`${s.fileName.padEnd(16)} ${String(s.records).padEnd(9)} ${s.bytes} bytes`)
      ),
      ln('')
    );
  };

  const printBookings = (statusFilter: number, guestFilter?: string) => {
    const list = db.bookings.filter(
      (b) =>
        (statusFilter < 0 || b.status === statusFilter) &&
        (!guestFilter || b.guest === guestFilter)
    );
    push(
      ln(`${'ID'.padEnd(6)} ${'Room'.padEnd(6)} ${'Guest'.padEnd(15)} ${'Date'.padEnd(11)} ${'Nts'.padEnd(4)} ${'Status'.padEnd(12)} Services`, 'muted'),
      ln('-'.repeat(66), 'muted'),
      ...(list.length === 0
        ? [ln('No bookings found.', 'muted')]
        : list.map((b) =>
            ln(
              `${String(b.id).padEnd(6)} ${String(b.roomNumber).padEnd(6)} ${b.guest.padEnd(15)} ${b.checkInDate.padEnd(11)} ${String(b.nights).padEnd(4)} ${bookingStatusName(b.status).padEnd(12)} $${b.serviceCharge.toFixed(2)}`
            )
          )),
      ln('')
    );
  };

  const returnToRole = () =>
    setMode({ kind: 'role_menu', role: currentUser.role, user: currentUser.username });

  const handleCommand = (raw: string) => {
    const trimmed = raw.trim();
    const displayInput = isPasswordPrompt ? '*'.repeat(raw.length) : trimmed;
    push(ln(`${promptLabel()}${displayInput}`, 'input'));

    if (trimmed.toLowerCase() === 'clear' || trimmed.toLowerCase() === 'cls') {
      setLines([ln('Screen cleared. Type "menu" to show options.', 'muted'), ln('')]);
      return;
    }

    if (trimmed.toLowerCase() === 'menu') {
      if (mode.kind === 'main_menu') push(...mainMenuLines());
      else {
        returnToRole();
        push(...roleMenuLines(currentUser.role, currentUser.username));
      }
      return;
    }

    if (mode.kind === 'main_menu') {
      if (trimmed === '1') {
        setLastFn('loginUser()');
        setMode({ kind: 'login_user' });
      } else if (trimmed === '2') {
        setLastFn('showRooms(1, NULL, false)');
        printRooms(true, false);
      } else if (trimmed === '3') {
        setLastFn('roomBoard()');
        printBoard();
      } else if (trimmed === '4') {
        setLastFn('dataFilesInfo()');
        printFilesInfo();
      } else if (trimmed === '5') {
        returnToRole();
        push(...roleMenuLines(currentUser.role, currentUser.username));
      } else {
        push(ln('Please enter a number between 1 and 5.', 'error'), ln(''));
      }
      return;
    }

    if (mode.kind === 'login_user') {
      if (!trimmed) {
        setMode({ kind: 'main_menu' });
        push(...mainMenuLines());
        return;
      }
      setMode({ kind: 'login_pass', username: trimmed });
      return;
    }

    if (mode.kind === 'login_pass') {
      const h = hashText(raw);
      const u = db.users.find((x) => x.username === mode.username);
      push(ln(`  hashText() -> ${h}`, 'muted'));
      if (u && u.passwordHash === h) {
        if (!u.active) {
          push(ln('This account is deactivated. Contact the administrator.', 'error'), ln(''));
          setMode({ kind: 'main_menu' });
          return;
        }
        onLogin(u.username);
        setLastFn(`${roleName(u.role).toLowerCase()}Dashboard("${u.username}")`);
        push(
          ln(`Login successful. Welcome, ${u.username} (${roleName(u.role)})!`, 'success'),
          ...(u.role !== UserRole.Guest && db.notices.length > 0
            ? [
                ln('--- NOTICE BOARD ---', 'accent'),
                ...db.notices.map((n, i) => ln(` ${i + 1}. [${n.date}] ${n.author}: ${n.text}`, 'muted')),
              ]
            : []),
          ln(''),
          ...roleMenuLines(u.role, u.username)
        );
        setMode({ kind: 'role_menu', role: u.role, user: u.username });
      } else {
        push(ln('Invalid username or password.', 'error'), ln(''));
        setMode({ kind: 'main_menu' });
        push(...mainMenuLines());
      }
      return;
    }

    if (mode.kind === 'role_menu') {
      if (trimmed === '0') {
        setLastFn('logAction(me, "Logged out")');
        push(ln(`Logged out from ${mode.user}.`, 'muted'), ln(''), ...mainMenuLines());
        setMode({ kind: 'main_menu' });
        return;
      }

      if (mode.role === UserRole.Admin) {
        switch (trimmed) {
          case '1':
            setLastFn('showUsers(0, NULL)');
            push(
              ln(`${'Username'.padEnd(16)} ${'Role'.padEnd(13)} ${'Email'.padEnd(24)} Status`, 'muted'),
              ln('-'.repeat(64), 'muted'),
              ...db.users.map((u) =>
                ln(
                  `${u.username.padEnd(16)} ${roleName(u.role).padEnd(13)} ${u.email.padEnd(24)} ${u.active ? 'Active' : 'Disabled'}`
                )
              ),
              ln('')
            );
            break;
          case '2':
            setLastFn('showRooms(0, NULL, true)');
            printRooms(false, true);
            break;
          case '3':
            setLastFn('showBookings(-1, NULL)');
            printBookings(-1);
            break;
          case '4':
            setLastFn('showReport()');
            printReport();
            break;
          case '5':
            setLastFn('dataFilesInfo(me)');
            printFilesInfo();
            break;
          case '6':
            setLastFn('roomBoard()');
            printBoard();
            break;
          case '7':
            setLastFn('systemStats()');
            push(
              ln('========== SYSTEM STATISTICS ==========', 'accent'),
              ln(`Users: ${db.users.length} | Rooms: ${db.rooms.length} | Bookings: ${db.bookings.length}`),
              ln(`Orders: ${db.orders.length} | Feedback: ${db.feedbacks.length} | Shifts: ${db.shifts.length} | Notices: ${db.notices.length}`),
              ln(`Audit log: ${db.auditLogs.length} entries`),
              ln('=======================================', 'accent'),
              ln('')
            );
            break;
          case '8':
            setLastFn('viewLogs()');
            push(
              ln('--- AUDIT LOG (latest 12 shown) ---', 'accent'),
              ...db.auditLogs
                .slice(-12)
                .map((l) => ln(`[${l.loggedAt}] User: ${l.username} | Action: ${l.action}`, 'muted')),
              ln('')
            );
            break;
          case '9':
            setLastFn('searchLogs()');
            setMode({ kind: 'search_log' });
            break;
          case '10':
            setLastFn('postNotice(me)');
            setMode({ kind: 'post_notice' });
            break;
          case '11': {
            setLastFn('backupRestore(me)');
            const n = onBackup();
            push(ln(`Backup complete: ${n} file(s) saved as *.csv.bak`, 'success'), ln(''));
            break;
          }
          default:
            push(ln('Enter 0–11 (or "menu").', 'error'), ln(''));
        }
        return;
      }

      if (mode.role === UserRole.Manager) {
        switch (trimmed) {
          case '1':
            printRooms(false, true);
            break;
          case '2':
            printBoard();
            break;
          case '3':
            setLastFn('setRoomMaintenance(me)');
            printRooms(false, true);
            setMode({ kind: 'maint_room' });
            break;
          case '4': {
            const td = todayIso();
            setLastFn('todaysMovement()');
            push(ln(`--- TODAY'S MOVEMENT (${td}) ---`, 'accent'));
            printBookings(BookingStatus.Reserved);
            break;
          }
          case '5':
            printReport();
            break;
          case '6':
            setLastFn('guestList()');
            push(
              ln('--- GUEST LIST (highest loyalty first) ---', 'accent'),
              ...[...db.users]
                .filter((u) => u.role === UserRole.Guest)
                .sort((a, b) => b.loyaltyPoints - a.loyaltyPoints)
                .map((u) =>
                  ln(`${u.username.padEnd(16)} ${u.phone.padEnd(18)} ${String(u.loyaltyPoints).padStart(4)} pts  ${tierName(u.loyaltyPoints)}`)
                ),
              ln('')
            );
            break;
          case '7':
            setLastFn('viewFeedback()');
            push(
              ln('--- GUEST FEEDBACK ---', 'accent'),
              ...db.feedbacks.map((f) => ln(`[${f.date}] ${f.username.padEnd(14)} ${f.rating}/5  ${f.comment}`)),
              ln('')
            );
            break;
          case '8':
            setLastFn('viewShifts(NULL)');
            push(
              ln('--- SHIFT SCHEDULE ---', 'accent'),
              ...db.shifts.map((s) => ln(`${s.staff.padEnd(16)} ${s.date}  ${s.shift}`)),
              ln('')
            );
            break;
          case '9':
            setMode({ kind: 'post_notice' });
            break;
          default:
            push(ln('Enter 0–9 (or "menu").', 'error'), ln(''));
        }
        return;
      }

      if (mode.role === UserRole.Receptionist) {
        switch (trimmed) {
          case '1':
            printRooms(true, false);
            break;
          case '2':
            printBoard();
            break;
          case '3': {
            const g = db.users.find((u) => u.role === UserRole.Guest && u.active)?.username ?? 'rafi_rahman';
            setLastFn(`makeBooking("${g}", true, me)`);
            push(ln(`Using active guest: ${g}`, 'muted'));
            printRooms(true, false);
            setMode({ kind: 'book_room', guest: g, walkIn: true });
            break;
          }
          case '4':
            setLastFn('checkInBooking(me)');
            printBookings(BookingStatus.Reserved);
            setMode({ kind: 'checkin_id' });
            break;
          case '5':
            setLastFn('checkOutBooking(me)');
            printBookings(BookingStatus.CheckedIn);
            setMode({ kind: 'checkout_id' });
            break;
          case '6':
            setLastFn('addServiceToBooking(me, NULL)');
            printBookings(BookingStatus.CheckedIn);
            setMode({ kind: 'service_id' });
            break;
          case '7':
            printBookings(BookingStatus.CheckedIn);
            break;
          case '8':
            push(ln(`--- TODAY (${todayIso()}) ---`, 'accent'));
            printBookings(BookingStatus.Reserved);
            break;
          default:
            push(ln('Enter 0–8 (or "menu").', 'error'), ln(''));
        }
        return;
      }

      // Guest role menu
      switch (trimmed) {
        case '1':
          setLastFn('viewProfile(me)');
          push(
            ln('--- MY PROFILE ---', 'accent'),
            ln(`Username: ${currentUser.username} | Email: ${currentUser.email}`),
            ln(`Phone   : ${currentUser.phone} | Since: ${currentUser.createdDate}`),
            ln(`Loyalty : ${currentUser.loyaltyPoints} pts — ${tierName(currentUser.loyaltyPoints)}`, 'success'),
            ln('')
          );
          break;
        case '2':
          printRooms(true, false);
          break;
        case '3':
          setLastFn('makeBooking(me, false, me)');
          printRooms(true, false);
          setMode({ kind: 'book_room', guest: currentUser.username, walkIn: false });
          break;
        case '4':
          printBookings(BookingStatus.CheckedIn, currentUser.username);
          setMode({ kind: 'service_id' });
          break;
        case '5': {
          setLastFn('viewMyBill(me)');
          const active = db.bookings.filter(
            (b) => b.guest === currentUser.username && b.status === BookingStatus.CheckedIn
          );
          if (active.length === 0) {
            push(ln('You have no active stay at the moment.', 'muted'), ln(''));
          } else {
            const pct = discountForPoints(currentUser.loyaltyPoints);
            active.forEach((b) => {
              const bill = computeBill(b, pct);
              const txt = formatCInvoice(b, bill, db.orders, false);
              push(...txt.split('\n').map((s) => ln(s, 'success')), ln(''));
            });
          }
          break;
        }
        case '6':
          printBookings(-1, currentUser.username);
          break;
        default:
          push(ln('Enter 0–6 (or "menu").', 'error'), ln(''));
      }
      return;
    }

    // Sub-prompts
    if (trimmed === '0' && mode.kind !== 'post_notice' && mode.kind !== 'search_log') {
      push(ln('Cancelled.', 'muted'), ln(''));
      returnToRole();
      return;
    }

    if (mode.kind === 'book_room') {
      const rn = parseInt(trimmed, 10);
      const room = db.rooms.find((r) => r.number === rn && r.status === RoomStatus.Available);
      if (!room) {
        push(ln('That room is not available.', 'error'));
        return;
      }
      setMode({ kind: 'book_nights', guest: mode.guest, roomNo: rn, walkIn: mode.walkIn });
      return;
    }

    if (mode.kind === 'book_nights') {
      const nts = parseInt(trimmed, 10);
      if (Number.isNaN(nts) || nts < 1 || nts > 30) {
        push(ln('Please enter a number between 1 and 30.', 'error'));
        return;
      }
      const res = onCreateBooking({
        guest: mode.guest,
        roomNumber: mode.roomNo,
        nights: nts,
        checkInDate: todayIso(),
        walkIn: mode.walkIn,
      });
      if (!res.ok) {
        push(ln(res.error ?? 'Booking failed.', 'error'), ln(''));
      } else {
        push(
          ln(
            `${mode.walkIn ? 'Guest checked in' : 'Reservation confirmed'}! Booking ID: ${res.bookingId} (${todayIso()} -> ${addDays(todayIso(), nts)}).`,
            'success'
          ),
          ln('Saved atomically via bookings.csv.tmp -> bookings.csv', 'muted'),
          ln('')
        );
      }
      returnToRole();
      return;
    }

    if (mode.kind === 'checkin_id') {
      const id = parseInt(trimmed, 10);
      const b = db.bookings.find((x) => x.id === id && x.status === BookingStatus.Reserved);
      if (!b) {
        push(ln('No such reservation.', 'error'), ln(''));
      } else {
        onCheckInReservation(id);
        push(ln(`Guest ${b.guest} checked in to room ${b.roomNumber}.`, 'success'), ln(''));
      }
      returnToRole();
      return;
    }

    if (mode.kind === 'checkout_id') {
      const id = parseInt(trimmed, 10);
      const b = db.bookings.find((x) => x.id === id && x.status === BookingStatus.CheckedIn);
      if (!b) {
        push(ln('No such checked-in booking.', 'error'), ln(''));
        returnToRole();
        return;
      }
      const u = db.users.find((x) => x.username === b.guest);
      const pct = u ? discountForPoints(u.loyaltyPoints) : 0;
      const bill = computeBill(b, pct);
      const txt = formatCInvoice(b, bill, db.orders, true);
      push(...txt.split('\n').map((s) => ln(s, 'success')));
      setMode({ kind: 'checkout_pm', bookingId: id });
      return;
    }

    if (mode.kind === 'checkout_pm') {
      const pmIdx = parseInt(trimmed, 10);
      if (pmIdx < 1 || pmIdx > 4) {
        push(ln('Choose 1 (Cash), 2 (Card), 3 (Mobile Banking), or 4 (Bank Transfer).', 'error'));
        return;
      }
      const pm = PAYMENT_METHODS[pmIdx - 1];
      onCheckOut(mode.bookingId, pm);
      push(ln(`Payment received by ${pm}. Loyalty points updated in users.csv.`, 'success'), ln(''));
      returnToRole();
      return;
    }

    if (mode.kind === 'service_id') {
      const id = parseInt(trimmed, 10);
      const b = db.bookings.find((x) => x.id === id && x.status === BookingStatus.CheckedIn);
      if (!b) {
        push(ln('No such checked-in booking.', 'error'), ln(''));
        returnToRole();
        return;
      }
      push(
        ln('--- ROOM SERVICE & EXTRAS ---', 'accent'),
        ...SERVICE_MENU.map((m, i) => ln(`${String(i + 1).padStart(2, ' ')}. ${m.name.padEnd(16)} $${m.price.toFixed(2)}`))
      );
      setMode({ kind: 'service_item', bookingId: id });
      return;
    }

    if (mode.kind === 'service_item') {
      const it = parseInt(trimmed, 10);
      if (Number.isNaN(it) || it < 1 || it > SERVICE_MENU.length) {
        push(ln(`Enter 1 to ${SERVICE_MENU.length}.`, 'error'));
        return;
      }
      setMode({ kind: 'service_qty', bookingId: mode.bookingId, itemIdx: it - 1 });
      return;
    }

    if (mode.kind === 'service_qty') {
      const qty = parseInt(trimmed, 10);
      if (Number.isNaN(qty) || qty < 1 || qty > 20) {
        push(ln('Enter quantity between 1 and 20.', 'error'));
        return;
      }
      const item = SERVICE_MENU[mode.itemIdx];
      onAddOrder(mode.bookingId, item.name, item.price, qty);
      push(
        ln(`Added ${qty} x ${item.name} ($${(qty * item.price).toFixed(2)}) to booking ${mode.bookingId}.`, 'success'),
        ln('')
      );
      returnToRole();
      return;
    }

    if (mode.kind === 'maint_room') {
      const rn = parseInt(trimmed, 10);
      const r = db.rooms.find((x) => x.number === rn);
      if (!r || (r.status !== RoomStatus.Available && r.status !== RoomStatus.Maintenance)) {
        push(ln('Only Available or Maintenance rooms can be toggled.', 'error'), ln(''));
      } else {
        onToggleMaintenance(rn);
        push(ln(`Room ${rn} maintenance state updated in rooms.csv.`, 'success'), ln(''));
      }
      returnToRole();
      return;
    }

    if (mode.kind === 'post_notice') {
      if (trimmed) {
        onPostNotice(trimmed);
        push(ln('Notice posted to notices.csv.', 'success'), ln(''));
      }
      returnToRole();
      return;
    }

    if (mode.kind === 'search_log') {
      const q = trimmed.toLowerCase();
      const hits = db.auditLogs.filter((l) =>
        `${l.loggedAt} ${l.username} ${l.action}`.toLowerCase().includes(q)
      );
      push(
        ln(`--- LOG SEARCH: '${q}' (${hits.length} hits) ---`, 'accent'),
        ...hits.slice(-15).map((l) => ln(`[${l.loggedAt}] ${l.username} | ${l.action}`, 'muted')),
        ln('')
      );
      returnToRole();
    }
  };

  const quickCmd = (cmd: string) => {
    setMode({ kind: 'role_menu', role: currentUser.role, user: currentUser.username });
    setTimeout(() => {
      handleCommand(cmd);
      inputRef.current?.focus();
    }, 0);
  };

  const toneCls: Record<NonNullable<TLine['tone']>, string> = {
    normal: 'text-slate-200',
    accent: 'text-teal-300',
    muted: 'text-slate-400',
    success: 'text-emerald-300',
    error: 'text-rose-400',
    input: 'text-amber-200 font-medium',
  };

  const quickButtons =
    currentUser.role === UserRole.Admin
      ? [
          { c: '1', label: '1. View All Users' },
          { c: '2', label: '2. View All Rooms' },
          { c: '6', label: '6. Room Status Board' },
          { c: '4', label: '4. Hotel Report' },
          { c: '5', label: '5. Data Files (8 CSVs)' },
          { c: '7', label: '7. System Statistics' },
          { c: '8', label: '8. View Audit Logs' },
          { c: '11', label: '11. Create .csv.bak Backup' },
          { c: '0', label: '0. Logout -> Login Screen' },
        ]
      : currentUser.role === UserRole.Manager
        ? [
            { c: '1', label: '1. View All Rooms' },
            { c: '2', label: '2. Room Status Board' },
            { c: '3', label: '3. Toggle Maintenance' },
            { c: '5', label: '5. Hotel Report' },
            { c: '6', label: '6. Guest Loyalty List' },
            { c: '7', label: '7. View Feedback' },
            { c: '8', label: '8. Shift Schedule' },
            { c: '0', label: '0. Logout -> Login Screen' },
          ]
        : currentUser.role === UserRole.Receptionist
          ? [
              { c: '1', label: '1. Available Rooms' },
              { c: '2', label: '2. Room Status Board' },
              { c: '3', label: '3. Walk-in Check-In' },
              { c: '4', label: '4. Check-In Reservation' },
              { c: '5', label: '5. Check-Out & Print Bill' },
              { c: '6', label: '6. Add Service Order' },
              { c: '0', label: '0. Logout -> Login Screen' },
            ]
          : [
              { c: '1', label: '1. My Profile & Loyalty' },
              { c: '2', label: '2. Available Rooms' },
              { c: '3', label: '3. Book a Room' },
              { c: '4', label: '4. Order Room Service' },
              { c: '5', label: '5. View Current Bill' },
              { c: '0', label: '0. Logout -> Login Screen' },
            ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-8 bg-slate-950 border border-slate-800 rounded-xl overflow-hidden flex flex-col">
        <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2 text-xs font-mono">
          <span className="text-white truncate">
            ./hotel — {roleName(currentUser.role)} [{currentUser.username}]
          </span>
          <button
            type="button"
            onClick={() => {
              setLines(boot());
              setMode({ kind: 'role_menu', role: currentUser.role, user: currentUser.username });
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] text-slate-300 border border-slate-700 rounded hover:bg-slate-800 shrink-0"
          >
            <RotateCcw className="h-3 w-3" />
            Restart
          </button>
        </div>

        <div
          ref={scrollRef}
          onClick={() => inputRef.current?.focus()}
          className="h-[500px] overflow-y-auto p-5 font-mono text-xs leading-6 terminal-scroll cursor-text"
        >
          {lines.map((l) => (
            <div key={l.id} className={`whitespace-pre-wrap break-words ${toneCls[l.tone ?? 'normal']}`}>
              {l.text || '\u00A0'}
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleCommand(input);
            setInput('');
          }}
          className="px-4 py-3 bg-slate-900 border-t border-slate-800 flex items-center gap-2"
        >
          <span className="font-mono text-xs text-teal-300 whitespace-nowrap shrink-0">
            {promptLabel()}
          </span>
          <input
            ref={inputRef}
            type={isPasswordPrompt ? 'password' : 'text'}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={isPasswordPrompt ? 'e.g. Admin@123' : 'Type choice and press Enter...'}
            autoComplete="off"
            className="flex-1 bg-transparent text-amber-100 font-mono text-xs focus:outline-none placeholder:text-slate-600"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-950 bg-teal-400 hover:bg-teal-300 rounded-md shrink-0"
          >
            <Send className="h-3 w-3" />
            Enter
          </button>
        </form>
      </div>

      <aside className="lg:col-span-4 space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Quick {roleName(currentUser.role)} Triggers
          </h3>
          <div className="space-y-1.5">
            {quickButtons.map((b) => (
              <button
                key={b.c}
                type="button"
                onClick={() => quickCmd(b.c)}
                className="w-full text-left px-3 py-2 text-xs font-mono text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
          <p className="text-slate-500">Last invoked C function</p>
          <p className="font-mono font-semibold text-teal-700 break-all">{lastFn}</p>
          <p className="text-slate-500 pt-1 leading-relaxed">
            Try choosing <span className="font-mono">0</span> to test the masked <span className="font-mono">readPassword()</span> FNV-1a login live with <span className="font-mono">admin / Admin@123</span>, <span className="font-mono">manager / Manager@123</span>, or <span className="font-mono">receptionist / Reception@123</span>.
          </p>
        </div>
      </aside>
    </div>
  );
}
