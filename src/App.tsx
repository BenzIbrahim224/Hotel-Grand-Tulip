/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  BedDouble,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Code2,
  LayoutDashboard,
  Menu,
  Plus,
  Presentation,
  Receipt,
  Terminal,
  Users,
  X,
} from 'lucide-react';
import {
  ActiveView,
  AuditLogRecord,
  BookingRecord,
  BookingStatus,
  HOTEL_DISPLAY_NAME,
  MAX_ACTIVE_BOOKINGS_PER_GUEST,
  OrchidDatabase,
  PaymentMethodName,
  PresenterProfile,
  RoomRecord,
  RoomStatus,
  SOURCE_FILE_URL,
  UserRecord,
  UserRole,
} from './types/orchid';
import {
  createInitialOrchidDatabase,
  createSampleDemoDatabase,
  DEFAULT_PRESENTER,
} from './data/orchidSeed';
import { parseCCode } from './utils/cCodeParser';
import { CsvImportEntry, loadBundledCsvDatabase } from './utils/csvEngine';
import {
  computeBill,
  discountForPoints,
  hashText,
  isValidPassword,
  nowTimestamp,
  roleName,
  round2,
  todayIso,
} from './utils/orchidLogic';
import { AuthModal } from './components/orchid/AuthModal';
import { OrchidOverview } from './components/orchid/OrchidOverview';
import { OrchidRoomsView } from './components/orchid/OrchidRoomsView';
import { OrchidBookingsView } from './components/orchid/OrchidBookingsView';
import { OrchidBillingView } from './components/orchid/OrchidBillingView';
import { OrchidUsersView } from './components/orchid/OrchidUsersView';
import { OrchidOpsView } from './components/orchid/OrchidOpsView';
import { OrchidReportsView } from './components/orchid/OrchidReportsView';
import { OrchidConsoleView } from './components/orchid/OrchidConsoleView';
import { OrchidCodeStudio } from './components/orchid/OrchidCodeStudio';
import { OrchidSlidesView } from './components/orchid/OrchidSlidesView';

const STORAGE_DB_KEY = 'orchid_db_v2';
const STORAGE_BACKUP_KEY = 'orchid_backup_v2';
const STORAGE_PRESENTER_KEY = 'orchid_presenter_v1';
const STORAGE_USER_KEY = 'orchid_current_user_v1';

interface BackupSnapshot {
  db: OrchidDatabase;
  savedAt: string;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function makeLog(username: string, action: string): AuditLogRecord {
  return {
    id: makeId('log'),
    loggedAt: nowTimestamp(),
    username,
    action,
  };
}

function loadInitialDb(): OrchidDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_DB_KEY);
    if (!raw) return createInitialOrchidDatabase();
    const parsed = JSON.parse(raw) as Partial<OrchidDatabase>;
    if (
      Array.isArray(parsed.users) &&
      parsed.users.length > 0 &&
      Array.isArray(parsed.rooms) &&
      Array.isArray(parsed.bookings) &&
      Array.isArray(parsed.orders) &&
      Array.isArray(parsed.feedbacks) &&
      Array.isArray(parsed.shifts) &&
      Array.isArray(parsed.notices) &&
      Array.isArray(parsed.auditLogs)
    ) {
      return {
        ...(parsed as OrchidDatabase),
        registrations: Array.isArray(parsed.registrations) ? parsed.registrations : [],
      };
    }
  } catch {
    // Fallback to clean attached CSV mirror if storage is unavailable or corrupted
  }
  return createInitialOrchidDatabase();
}

function loadInitialBackup(): BackupSnapshot | null {
  try {
    const raw = localStorage.getItem(STORAGE_BACKUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BackupSnapshot>;
    if (parsed && parsed.db && typeof parsed.savedAt === 'string') {
      return parsed as BackupSnapshot;
    }
  } catch {
    // Ignore invalid backup storage
  }
  return null;
}

function loadInitialPresenter(): PresenterProfile {
  try {
    const raw = localStorage.getItem(STORAGE_PRESENTER_KEY);
    if (!raw) return DEFAULT_PRESENTER;
    const parsed = JSON.parse(raw) as Partial<PresenterProfile>;
    return { ...DEFAULT_PRESENTER, ...parsed };
  } catch {
    return DEFAULT_PRESENTER;
  }
}

function loadInitialUsername(): string {
  try {
    return localStorage.getItem(STORAGE_USER_KEY) || 'admin';
  } catch {
    return 'admin';
  }
}

function cloneDb(db: OrchidDatabase): OrchidDatabase {
  return JSON.parse(JSON.stringify(db)) as OrchidDatabase;
}

const VIEW_LABELS: Record<ActiveView, string> = {
  dashboard: 'Overview',
  rooms: 'Rooms & Board',
  bookings: 'Bookings',
  billing: 'Billing & Orders',
  users: 'Users & Loyalty',
  ops: 'Staff Ops',
  reports: 'Reports & Audit',
  code: 'Your hotel.c & CSV',
  console: 'Live C Console',
  presentation: 'Presentation Slides',
};

export default function App() {
  const [db, setDb] = useState<OrchidDatabase>(loadInitialDb);
  const [backup, setBackup] = useState<BackupSnapshot | null>(loadInitialBackup);
  const [profile, setProfile] = useState<PresenterProfile>(loadInitialPresenter);
  const [currentUsername, setCurrentUsername] = useState<string>(loadInitialUsername);
  const [activeView, setActiveView] = useState<ActiveView>('dashboard');
  const [authOpen, setAuthOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [draftBooking, setDraftBooking] = useState<{ roomNumber: number | null; walkIn: boolean } | null>(
    null
  );
  const [selectedBookingId, setSelectedBookingId] = useState<number | null>(null);
  const [sourceCode, setSourceCode] = useState('');
  const [sourceLoading, setSourceLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Load user's real attached C source file
  useEffect(() => {
    let active = true;
    setSourceLoading(true);
    fetch(SOURCE_FILE_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((text) => {
        if (active) {
          setSourceCode(text);
          setSourceLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setSourceCode('/* Could not load attached Hotel_management_ce5c263f.c file. */');
          setSourceLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  // Load user's real attached CSV database on fresh session (no saved v2 edits yet)
  useEffect(() => {
    let hasSaved = false;
    try {
      hasSaved = Boolean(localStorage.getItem(STORAGE_DB_KEY));
    } catch {
      hasSaved = false;
    }
    if (hasSaved) return;
    let active = true;
    void loadBundledCsvDatabase(createInitialOrchidDatabase()).then((loaded) => {
      if (active) setDb(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  const analysis = useMemo(() => parseCCode(sourceCode), [sourceCode]);

  // Persist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DB_KEY, JSON.stringify(db));
    } catch {
      // Ignore quota errors
    }
  }, [db]);

  useEffect(() => {
    try {
      if (backup) {
        localStorage.setItem(STORAGE_BACKUP_KEY, JSON.stringify(backup));
      } else {
        localStorage.removeItem(STORAGE_BACKUP_KEY);
      }
    } catch {
      // Ignore quota errors
    }
  }, [backup]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PRESENTER_KEY, JSON.stringify(profile));
    } catch {
      // Ignore quota errors
    }
  }, [profile]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_USER_KEY, currentUsername);
    } catch {
      // Ignore quota errors
    }
  }, [currentUsername]);

  const currentUser = useMemo<UserRecord>(() => {
    return (
      db.users.find((u) => u.username.toLowerCase() === currentUsername.toLowerCase()) ??
      db.users[0]
    );
  }, [db.users, currentUsername]);

  const isGuest = currentUser.role === UserRole.Guest;

  // Keep Guests out of staff-only Reports view if role switches while there
  useEffect(() => {
    if (isGuest && activeView === 'reports') {
      setActiveView('dashboard');
    }
  }, [isGuest, activeView]);

  const handleNavigate = useCallback((view: ActiveView) => {
    setActiveView(view);
    setMobileNavOpen(false);
  }, []);

  // --- Auth handlers ---
  const handleLoginSuccess = useCallback(
    (username: string) => {
      setCurrentUsername(username);
      setDb((prev) => ({
        ...prev,
        auditLogs: [...prev.auditLogs, makeLog(username, 'Logged in')],
      }));
      const matched = db.users.find((u) => u.username.toLowerCase() === username.toLowerCase());
      notify(`Signed in as ${username}${matched ? ` (${roleName(matched.role)})` : ''}.`);
    },
    [db.users, notify]
  );

  const handleLogFailedLogin = useCallback((username: string, reason?: string) => {
    const label =
      reason === 'deactivated'
        ? 'Login blocked (account deactivated)'
        : 'Failed login attempt';
    setDb((prev) => ({
      ...prev,
      auditLogs: [...prev.auditLogs, makeLog(username || 'unknown', label)],
    }));
  }, []);

  const handleRegisterGuest = useCallback(
    (user: Omit<UserRecord, 'createdDate'>) => {
      const next: UserRecord = { ...user, createdDate: todayIso() };
      setDb((prev) => ({
        ...prev,
        users: [...prev.users, next],
        auditLogs: [...prev.auditLogs, makeLog(next.username, 'Registered new guest account')],
      }));
      notify(`Guest account "${next.username}" registered in users.csv.`);
    },
    [notify]
  );

  const handleResetPasswordFromAuth = useCallback(
    (username: string, newHash: string) => {
      setDb((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.username.toLowerCase() === username.toLowerCase()
            ? { ...u, passwordHash: newHash }
            : u
        ),
        auditLogs: [
          ...prev.auditLogs,
          makeLog(username, 'Reset password via security question'),
        ],
      }));
      notify(`Password updated for ${username}.`);
    },
    [notify]
  );

  const handleResetPasswordFromAdmin = useCallback(
    (username: string, newHash: string) => {
      setDb((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.username.toLowerCase() === username.toLowerCase()
            ? { ...u, passwordHash: newHash }
            : u
        ),
        auditLogs: [
          ...prev.auditLogs,
          makeLog(currentUser.username, `Reset password for ${username}`),
        ],
      }));
      notify(`Password reset for ${username}.`);
    },
    [currentUser.username, notify]
  );

  const handleLogFailedReset = useCallback((username: string) => {
    setDb((prev) => ({
      ...prev,
      auditLogs: [
        ...prev.auditLogs,
        makeLog(username || 'unknown', 'Failed password reset attempt'),
      ],
    }));
  }, []);

  const handleChangeOwnPassword = useCallback(
    (currentPwd: string, newPwd: string): { ok: boolean; error?: string } => {
      if (hashText(currentPwd) !== currentUser.passwordHash) {
        return { ok: false, error: 'Current password does not match the stored FNV-1a hash.' };
      }
      if (!isValidPassword(newPwd)) {
        return {
          ok: false,
          error: 'New password must be 6+ chars with upper, lower, digit, and symbol.',
        };
      }
      const nextHash = hashText(newPwd);
      setDb((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.username === currentUser.username ? { ...u, passwordHash: nextHash } : u
        ),
        auditLogs: [...prev.auditLogs, makeLog(currentUser.username, 'Changed own password')],
      }));
      notify('Your password hash has been updated in users.csv.');
      return { ok: true };
    },
    [currentUser.passwordHash, currentUser.username, notify]
  );

  // --- Users handlers ---
  const handleCreateAccount = useCallback(
    (user: Omit<UserRecord, 'createdDate'>) => {
      const next: UserRecord = { ...user, createdDate: todayIso() };
      setDb((prev) => ({
        ...prev,
        users: [...prev.users, next],
        auditLogs: [
          ...prev.auditLogs,
          makeLog(
            currentUser.username,
            `Created ${roleName(next.role)} account (${next.username})`
          ),
        ],
      }));
      notify(`${roleName(next.role)} account "${next.username}" created.`);
    },
    [currentUser.username, notify]
  );

  const handleToggleUser = useCallback(
    (username: string) => {
      const target = db.users.find((u) => u.username === username);
      if (!target) return;
      if (target.role === UserRole.Admin || target.username === currentUser.username) {
        notify('Admin or active current account cannot be deactivated.');
        return;
      }
      const nextActive = !target.active;
      setDb((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.username === username ? { ...u, active: nextActive } : u
        ),
        auditLogs: [
          ...prev.auditLogs,
          makeLog(
            currentUser.username,
            `${nextActive ? 'Activated' : 'Deactivated'} account (${username})`
          ),
        ],
      }));
      notify(`Account "${username}" ${nextActive ? 'activated' : 'deactivated'}.`);
    },
    [currentUser.username, db.users, notify]
  );

  const handleDeleteUser = useCallback(
    (username: string): { ok: boolean; error?: string } => {
      const target = db.users.find((u) => u.username === username);
      if (!target) return { ok: false, error: 'User not found.' };
      if (target.role === UserRole.Admin) {
        return { ok: false, error: 'Admin accounts cannot be deleted.' };
      }
      if (target.username === currentUser.username) {
        return { ok: false, error: 'You cannot delete the currently signed-in user.' };
      }
      const hasActive = db.bookings.some(
        (b) =>
          b.guest === username &&
          (b.status === BookingStatus.Reserved || b.status === BookingStatus.CheckedIn)
      );
      if (hasActive) {
        return {
          ok: false,
          error: 'User has an active reservation or checked-in stay.',
        };
      }
      setDb((prev) => ({
        ...prev,
        users: prev.users.filter((u) => u.username !== username),
        auditLogs: [
          ...prev.auditLogs,
          makeLog(currentUser.username, `Deleted user (${username})`),
        ],
      }));
      notify(`User "${username}" deleted from users.csv.`);
      return { ok: true };
    },
    [currentUser.username, db.bookings, db.users, notify]
  );

  const handleEditContact = useCallback(
    (username: string, email: string, phone: string) => {
      setDb((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.username === username ? { ...u, email, phone } : u
        ),
        auditLogs: [
          ...prev.auditLogs,
          makeLog(currentUser.username, `Changed contact details for ${username}`),
        ],
      }));
      notify(`Contact details updated for ${username}.`);
    },
    [currentUser.username, notify]
  );

  // --- Rooms handlers ---
  const handleAddRoom = useCallback(
    (room: Omit<RoomRecord, 'status' | 'guestUsername'>): boolean => {
      if (db.rooms.some((r) => r.number === room.number)) {
        notify(`Room ${room.number} already exists.`);
        return false;
      }
      const created: RoomRecord = {
        ...room,
        status: RoomStatus.Available,
        guestUsername: 'NONE',
      };
      setDb((prev) => ({
        ...prev,
        rooms: [...prev.rooms, created].sort((a, b) => a.number - b.number),
        auditLogs: [
          ...prev.auditLogs,
          makeLog(
            currentUser.username,
            `Added room ${room.number} (${room.type}, $${room.price.toFixed(2)})`
          ),
        ],
      }));
      notify(`Room ${room.number} added to rooms.csv.`);
      return true;
    },
    [currentUser.username, db.rooms, notify]
  );

  const handleEditRoom = useCallback(
    (
      roomNumber: number,
      updates: Partial<Pick<RoomRecord, 'price' | 'type' | 'capacity'>>
    ) => {
      setDb((prev) => ({
        ...prev,
        rooms: prev.rooms.map((r) =>
          r.number === roomNumber ? { ...r, ...updates } : r
        ),
        auditLogs: [
          ...prev.auditLogs,
          makeLog(currentUser.username, `Edited room ${roomNumber}`),
        ],
      }));
      notify(`Room ${roomNumber} updated.`);
    },
    [currentUser.username, notify]
  );

  const handleDeleteRoom = useCallback(
    (roomNumber: number) => {
      const target = db.rooms.find((r) => r.number === roomNumber);
      if (!target) return;
      if (target.status === RoomStatus.Reserved || target.status === RoomStatus.Occupied) {
        notify(`Room ${roomNumber} cannot be deleted while reserved or occupied.`);
        return;
      }
      setDb((prev) => ({
        ...prev,
        rooms: prev.rooms.filter((r) => r.number !== roomNumber),
        auditLogs: [
          ...prev.auditLogs,
          makeLog(currentUser.username, `Deleted room ${roomNumber}`),
        ],
      }));
      notify(`Room ${roomNumber} removed from rooms.csv.`);
    },
    [currentUser.username, db.rooms, notify]
  );

  const handleToggleMaintenance = useCallback(
    (roomNumber: number) => {
      const target = db.rooms.find((r) => r.number === roomNumber);
      if (!target) return;
      if (target.status === RoomStatus.Reserved || target.status === RoomStatus.Occupied) {
        notify(`Room ${roomNumber} is currently in use and cannot change maintenance status.`);
        return;
      }
      const nextStatus =
        target.status === RoomStatus.Maintenance
          ? RoomStatus.Available
          : RoomStatus.Maintenance;
      setDb((prev) => ({
        ...prev,
        rooms: prev.rooms.map((r) =>
          r.number === roomNumber
            ? { ...r, status: nextStatus, guestUsername: 'NONE' }
            : r
        ),
        auditLogs: [
          ...prev.auditLogs,
          makeLog(
            currentUser.username,
            nextStatus === RoomStatus.Maintenance
              ? `Room ${roomNumber} set to Maintenance`
              : `Room ${roomNumber} returned to service`
          ),
        ],
      }));
      notify(
        nextStatus === RoomStatus.Maintenance
          ? `Room ${roomNumber} placed under Maintenance.`
          : `Room ${roomNumber} is now Available.`
      );
    },
    [currentUser.username, db.rooms, notify]
  );

  const handleStartBooking = useCallback((roomNumber: number, walkIn: boolean) => {
    setDraftBooking({ roomNumber, walkIn });
    setActiveView('bookings');
    setMobileNavOpen(false);
  }, []);

  // --- Bookings handlers ---
  const handleCreateBooking = useCallback(
    (payload: {
      guest: string;
      roomNumber: number;
      nights: number;
      checkInDate: string;
      walkIn: boolean;
    }): { ok: boolean; error?: string; bookingId?: number } => {
      const guestRecord = db.users.find(
        (u) => u.username.toLowerCase() === payload.guest.toLowerCase()
      );
      if (!guestRecord) {
        return { ok: false, error: `Guest account "${payload.guest}" does not exist.` };
      }
      if (!guestRecord.active) {
        return { ok: false, error: `Guest account "${guestRecord.username}" is deactivated.` };
      }
      const room = db.rooms.find((r) => r.number === payload.roomNumber);
      if (!room) {
        return { ok: false, error: `Room ${payload.roomNumber} not found.` };
      }
      if (room.status !== RoomStatus.Available) {
        return { ok: false, error: `Room ${payload.roomNumber} is not available.` };
      }
      if (!Number.isFinite(payload.nights) || payload.nights < 1 || payload.nights > 60) {
        return { ok: false, error: 'Nights must be between 1 and 60.' };
      }
      const activeCount = db.bookings.filter(
        (b) =>
          b.guest === guestRecord.username &&
          (b.status === BookingStatus.Reserved || b.status === BookingStatus.CheckedIn)
      ).length;
      if (activeCount >= MAX_ACTIVE_BOOKINGS_PER_GUEST) {
        return {
          ok: false,
          error: `${guestRecord.username} already has ${MAX_ACTIVE_BOOKINGS_PER_GUEST} active bookings (max allowed in C).`,
        };
      }

      const nextId =
        db.bookings.length > 0
          ? Math.max(...db.bookings.map((b) => b.id)) + 1
          : 1001;
      const newBooking: BookingRecord = {
        id: nextId,
        roomNumber: room.number,
        guest: guestRecord.username,
        nights: Math.floor(payload.nights),
        checkInDate: payload.checkInDate || todayIso(),
        status: payload.walkIn ? BookingStatus.CheckedIn : BookingStatus.Reserved,
        rate: room.price,
        serviceCharge: 0,
        totalBilled: 0,
        paymentMethod: 'NONE',
        checkOutDate: 'NONE',
        discountApplied: 0,
      };

      setDb((prev) => ({
        ...prev,
        rooms: prev.rooms.map((r) =>
          r.number === room.number
            ? {
                ...r,
                status: payload.walkIn ? RoomStatus.Occupied : RoomStatus.Reserved,
                guestUsername: guestRecord.username,
              }
            : r
        ),
        bookings: [...prev.bookings, newBooking],
        auditLogs: [
          ...prev.auditLogs,
          makeLog(
            currentUser.username,
            `${payload.walkIn ? 'Walk-in' : 'Reserved'} booking #${nextId} (Room ${room.number}, ${guestRecord.username}, ${newBooking.nights}n)`
          ),
        ],
      }));
      notify(
        `${payload.walkIn ? 'Walk-in check-in' : 'Reservation'} #${nextId} saved for Room ${room.number}.`
      );
      return { ok: true, bookingId: nextId };
    },
    [currentUser.username, db.bookings, db.rooms, db.users, notify]
  );

  const handleCheckInReservation = useCallback(
    (bookingId: number) => {
      const target = db.bookings.find((b) => b.id === bookingId);
      if (!target || target.status !== BookingStatus.Reserved) return;
      setDb((prev) => ({
        ...prev,
        bookings: prev.bookings.map((b) =>
          b.id === bookingId ? { ...b, status: BookingStatus.CheckedIn } : b
        ),
        rooms: prev.rooms.map((r) =>
          r.number === target.roomNumber
            ? { ...r, status: RoomStatus.Occupied, guestUsername: target.guest }
            : r
        ),
        auditLogs: [
          ...prev.auditLogs,
          makeLog(currentUser.username, `Checked in booking #${bookingId}`),
        ],
      }));
      notify(`Booking #${bookingId} checked in (Room ${target.roomNumber}).`);
    },
    [currentUser.username, db.bookings, notify]
  );

  const handleCancelReservation = useCallback(
    (bookingId: number) => {
      const target = db.bookings.find((b) => b.id === bookingId);
      if (!target || target.status !== BookingStatus.Reserved) return;
      setDb((prev) => ({
        ...prev,
        bookings: prev.bookings.map((b) =>
          b.id === bookingId ? { ...b, status: BookingStatus.Cancelled } : b
        ),
        rooms: prev.rooms.map((r) =>
          r.number === target.roomNumber
            ? { ...r, status: RoomStatus.Available, guestUsername: 'NONE' }
            : r
        ),
        auditLogs: [
          ...prev.auditLogs,
          makeLog(currentUser.username, `Cancelled booking #${bookingId}`),
        ],
      }));
      notify(`Reservation #${bookingId} cancelled and Room ${target.roomNumber} released.`);
    },
    [currentUser.username, db.bookings, notify]
  );

  const handleExtendStay = useCallback(
    (bookingId: number, extraNights: number) => {
      const target = db.bookings.find((b) => b.id === bookingId);
      if (!target || extraNights < 1) return;
      if (target.nights + extraNights > 60) {
        notify('Total stay cannot exceed 60 nights.');
        return;
      }
      setDb((prev) => ({
        ...prev,
        bookings: prev.bookings.map((b) =>
          b.id === bookingId ? { ...b, nights: b.nights + extraNights } : b
        ),
        auditLogs: [
          ...prev.auditLogs,
          makeLog(
            currentUser.username,
            `Extended booking #${bookingId} by +${extraNights} night(s)`
          ),
        ],
      }));
      notify(`Booking #${bookingId} extended to ${target.nights + extraNights} nights.`);
    },
    [currentUser.username, db.bookings, notify]
  );

  const handleTransferRoom = useCallback(
    (bookingId: number, newRoomNumber: number) => {
      const target = db.bookings.find((b) => b.id === bookingId);
      const newRoom = db.rooms.find((r) => r.number === newRoomNumber);
      if (!target || !newRoom || newRoom.status !== RoomStatus.Available) {
        notify(`Room ${newRoomNumber} is not available for transfer.`);
        return;
      }
      const oldRoomNumber = target.roomNumber;
      const roomStatusForBooking =
        target.status === BookingStatus.CheckedIn
          ? RoomStatus.Occupied
          : RoomStatus.Reserved;
      setDb((prev) => ({
        ...prev,
        bookings: prev.bookings.map((b) =>
          b.id === bookingId
            ? { ...b, roomNumber: newRoom.number, rate: newRoom.price }
            : b
        ),
        rooms: prev.rooms.map((r) => {
          if (r.number === oldRoomNumber) {
            return { ...r, status: RoomStatus.Available, guestUsername: 'NONE' };
          }
          if (r.number === newRoom.number) {
            return { ...r, status: roomStatusForBooking, guestUsername: target.guest };
          }
          return r;
        }),
        auditLogs: [
          ...prev.auditLogs,
          makeLog(
            currentUser.username,
            `Moved booking #${bookingId} from Room ${oldRoomNumber} to Room ${newRoom.number}`
          ),
        ],
      }));
      notify(`Booking #${bookingId} transferred to Room ${newRoom.number}.`);
    },
    [currentUser.username, db.bookings, db.rooms, notify]
  );

  const handleOpenInvoice = useCallback((bookingId: number) => {
    setSelectedBookingId(bookingId);
    setActiveView('billing');
    setMobileNavOpen(false);
  }, []);

  // --- Billing & Orders handlers ---
  const handleAddOrder = useCallback(
    (bookingId: number, itemName: string, unitPrice: number, qty: number) => {
      if (qty < 1) return;
      const charge = round2(unitPrice * qty);
      setDb((prev) => ({
        ...prev,
        orders: [
          ...prev.orders,
          { id: makeId('ord'), bookingId, item: itemName, qty, unitPrice },
        ],
        bookings: prev.bookings.map((b) =>
          b.id === bookingId
            ? { ...b, serviceCharge: round2(b.serviceCharge + charge) }
            : b
        ),
        auditLogs: [
          ...prev.auditLogs,
          makeLog(
            currentUser.username,
            `Service ${itemName} x${qty} on booking #${bookingId}`
          ),
        ],
      }));
      notify(`Added ${itemName} × ${qty} ($${charge.toFixed(2)}) to Booking #${bookingId}.`);
    },
    [currentUser.username, notify]
  );

  const handleCheckOut = useCallback(
    (bookingId: number, paymentMethod: PaymentMethodName) => {
      const target = db.bookings.find((b) => b.id === bookingId);
      if (!target || target.status !== BookingStatus.CheckedIn) return;
      const guest = db.users.find((u) => u.username === target.guest);
      const pts = guest ? guest.loyaltyPoints : 0;
      const bill = computeBill(target, discountForPoints(pts));
      const earnedPts = Math.floor(bill.total / 10);
      const checkoutDate = todayIso();

      setDb((prev) => ({
        ...prev,
        bookings: prev.bookings.map((b) =>
          b.id === bookingId
            ? {
                ...b,
                status: BookingStatus.CheckedOut,
                totalBilled: bill.total,
                discountApplied: bill.discountPct,
                paymentMethod,
                checkOutDate: checkoutDate,
              }
            : b
        ),
        rooms: prev.rooms.map((r) =>
          r.number === target.roomNumber
            ? { ...r, status: RoomStatus.Available, guestUsername: 'NONE' }
            : r
        ),
        users: prev.users.map((u) =>
          u.username === target.guest
            ? { ...u, loyaltyPoints: u.loyaltyPoints + earnedPts }
            : u
        ),
        auditLogs: [
          ...prev.auditLogs,
          makeLog(
            currentUser.username,
            `Checked out booking #${bookingId}, total $${bill.total.toFixed(2)} (${paymentMethod})`
          ),
        ],
      }));
      notify(
        `Checked out #${bookingId} · Total $${bill.total.toFixed(2)} · +${earnedPts} loyalty pts awarded.`
      );
    },
    [currentUser.username, db.bookings, db.users, notify]
  );

  // --- Ops handlers ---
  const handleAssignShift = useCallback(
    (staff: string, date: string, shift: string): { ok: boolean; error?: string } => {
      const dup = db.shifts.some(
        (s) => s.staff === staff && s.date === date && s.shift === shift
      );
      if (dup) {
        return {
          ok: false,
          error: `${staff} is already scheduled for ${shift} on ${date}.`,
        };
      }
      setDb((prev) => ({
        ...prev,
        shifts: [...prev.shifts, { id: makeId('shf'), staff, date, shift }],
        auditLogs: [
          ...prev.auditLogs,
          makeLog(currentUser.username, `Assigned shift for ${staff} on ${date}`),
        ],
      }));
      notify(`Shift assigned to ${staff} on ${date}.`);
      return { ok: true };
    },
    [currentUser.username, db.shifts, notify]
  );

  const handleCancelShift = useCallback(
    (id: string) => {
      setDb((prev) => ({
        ...prev,
        shifts: prev.shifts.filter((s) => s.id !== id),
        auditLogs: [...prev.auditLogs, makeLog(currentUser.username, 'Cancelled shift')],
      }));
      notify('Shift removed from shifts.csv.');
    },
    [currentUser.username, notify]
  );

  const handlePostNotice = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      setDb((prev) => ({
        ...prev,
        notices: [
          { id: makeId('ntc'), author: currentUser.username, date: todayIso(), text: trimmed },
          ...prev.notices,
        ],
        auditLogs: [...prev.auditLogs, makeLog(currentUser.username, 'Posted a notice')],
      }));
      notify('Notice posted to notices.csv.');
    },
    [currentUser.username, notify]
  );

  const handleDeleteNotice = useCallback(
    (id: string) => {
      setDb((prev) => ({
        ...prev,
        notices: prev.notices.filter((n) => n.id !== id),
        auditLogs: [...prev.auditLogs, makeLog(currentUser.username, 'Deleted a notice')],
      }));
      notify('Notice deleted.');
    },
    [currentUser.username, notify]
  );

  const handleSubmitFeedback = useCallback(
    (rating: number, comment: string) => {
      setDb((prev) => ({
        ...prev,
        feedbacks: [
          {
            id: makeId('fb'),
            username: currentUser.username,
            rating,
            comment: comment.trim(),
            date: todayIso(),
          },
          ...prev.feedbacks,
        ],
        auditLogs: [
          ...prev.auditLogs,
          makeLog(currentUser.username, `Submitted feedback (${rating}/5)`),
        ],
      }));
      notify('Thank you — review saved to feedback.csv.');
    },
    [currentUser.username, notify]
  );

  // --- Backup & Reset handlers ---
  const handleCreateBackup = useCallback((): number => {
    const savedAt = nowTimestamp();
    const snapshot = cloneDb(db);
    setBackup({ db: snapshot, savedAt });
    setDb((prev) => ({
      ...prev,
      auditLogs: [
        ...prev.auditLogs,
        makeLog(currentUser.username, 'Created data backup (9 CSV files)'),
      ],
    }));
    notify('All 9 CSV files backed up to *.csv.bak.');
    return 9;
  }, [currentUser.username, db, notify]);

  const handleRestoreBackup = useCallback((): boolean => {
    if (!backup) return false;
    const restored = cloneDb(backup.db);
    restored.auditLogs = [
      ...restored.auditLogs,
      makeLog(currentUser.username, `Restored data from backup (${backup.savedAt})`),
    ];
    setDb(restored);
    notify(`Database restored from backup (${backup.savedAt}).`);
    return true;
  }, [backup, currentUser.username, notify]);

  const handleImportCsvPatch = useCallback(
    (patch: Partial<OrchidDatabase>, imported: CsvImportEntry[]) => {
      if (Object.keys(patch).length === 0) return;

      // Auto-save a .bak restore point before replacing any table
      const savedAt = nowTimestamp();
      setBackup({ db: cloneDb(db), savedAt });

      const tableNames = imported.map((item) => item.target).join(', ');
      const totalRows = imported.reduce((sum, item) => sum + item.rows, 0);

      setDb((prev) => {
        const next: OrchidDatabase = {
          ...prev,
          ...patch,
        };
        if (!patch.auditLogs) {
          next.auditLogs = [
            ...prev.auditLogs,
            makeLog(
              currentUser.username,
              `Imported CSV database (${tableNames}; ${totalRows} rows)`
            ),
          ];
        }
        return next;
      });

      if (patch.users && patch.users.length > 0) {
        const exists = patch.users.some(
          (u) => u.username.toLowerCase() === currentUsername.toLowerCase()
        );
        if (!exists) {
          const fallback =
            patch.users.find((u) => u.role === UserRole.Admin && u.active) ??
            patch.users.find((u) => u.active) ??
            patch.users[0];
          setCurrentUsername(fallback.username);
        }
      }

      if (patch.bookings && selectedBookingId !== null) {
        if (!patch.bookings.some((b) => b.id === selectedBookingId)) {
          setSelectedBookingId(null);
        }
      }

      notify(
        `Loaded ${imported.length} CSV file${imported.length === 1 ? '' : 's'} (${totalRows} rows). Previous state backed up.`
      );
    },
    [currentUser.username, currentUsername, db, notify, selectedBookingId]
  );

  const handleResetDemoData = useCallback(() => {
    const fallback = createInitialOrchidDatabase();
    setDb(fallback);
    setBackup(null);
    setCurrentUsername('admin');
    setSelectedBookingId(null);
    setDraftBooking(null);
    try {
      localStorage.removeItem(STORAGE_DB_KEY);
    } catch {
      // Ignore storage errors
    }
    void loadBundledCsvDatabase(fallback).then((loaded) => {
      setDb(loaded);
    });
  }, []);

  const handleLoadSampleDemo = useCallback(() => {
    setBackup({ db: cloneDb(db), savedAt: nowTimestamp() });
    setDb(createSampleDemoDatabase());
    setSelectedBookingId(null);
    setDraftBooking(null);
    notify('Loaded sample bookings, invoices, orders & shifts. Your real CSVs are backed up in *.csv.bak.');
  }, [db, notify]);

  const deskNav = useMemo(
    () => [
      { id: 'dashboard' as ActiveView, label: 'Overview', icon: LayoutDashboard },
      { id: 'rooms' as ActiveView, label: 'Rooms & Board', icon: BedDouble },
      { id: 'bookings' as ActiveView, label: 'Bookings', icon: CalendarCheck },
      { id: 'billing' as ActiveView, label: 'Billing & Orders', icon: Receipt },
      {
        id: 'users' as ActiveView,
        label: isGuest ? 'My Profile' : 'Users & Loyalty',
        icon: Users,
      },
      {
        id: 'ops' as ActiveView,
        label: isGuest ? 'Notices & Reviews' : 'Staff Ops',
        icon: ClipboardList,
      },
      ...(!isGuest
        ? [{ id: 'reports' as ActiveView, label: 'Reports & Audit', icon: BarChart3 }]
        : []),
    ],
    [isGuest]
  );

  const projectNav = useMemo(
    () => [
      { id: 'code' as ActiveView, label: 'Your hotel.c & CSV', icon: Code2 },
      { id: 'console' as ActiveView, label: 'Live C Console', icon: Terminal },
      { id: 'presentation' as ActiveView, label: 'Presentation Slides', icon: Presentation },
    ],
    []
  );

  const renderTopCta = () => {
    if (activeView === 'code' || activeView === 'console') {
      return (
        <button
          type="button"
          onClick={() => handleNavigate('presentation')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Presentation className="h-3.5 w-3.5" />
          Present Slides
        </button>
      );
    }
    if (activeView === 'presentation') {
      return (
        <button
          type="button"
          onClick={() => setAuthOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeftRight className="h-3.5 w-3.5" />
          Switch Role
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={() => {
          setDraftBooking({ roomNumber: null, walkIn: false });
          handleNavigate('bookings');
        }}
        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Plus className="h-3.5 w-3.5" />
        New Booking
      </button>
    );
  };

  const userInitials = currentUser.username.slice(0, 2).toUpperCase();

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      {/* Brand header */}
      <div className="flex items-center justify-between px-4 h-14 border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => handleNavigate('dashboard')}
          className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white font-display text-xs font-bold tracking-tight shrink-0">
            GO
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 font-display truncate leading-tight">
              Grand Imperial Orchid
            </p>
            <p className="text-[11px] font-mono text-slate-500 truncate">
              ANSI C · 9 CSV Tables
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <p className="px-2.5 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Hotel Desk
          </p>
          <ul className="space-y-0.5">
            {deskNav.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-teal-300' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div>
          <p className="px-2.5 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            C Project
          </p>
          <ul className="space-y-0.5">
            {projectNav.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-teal-300' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </nav>

      {/* Current user & role switcher */}
      <div className="border-t border-slate-200 p-3 shrink-0">
        <button
          type="button"
          onClick={() => {
            setMobileNavOpen(false);
            setAuthOpen(true);
          }}
          className="w-full flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-teal-700 text-white text-xs font-semibold shrink-0">
              {userInitials}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate font-mono">
                {currentUser.username}
              </p>
              <p className="text-[11px] text-slate-500 truncate">
                {roleName(currentUser.role)} · Switch role
              </p>
            </div>
          </div>
          <ArrowLeftRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 fixed inset-y-0 left-0 z-30 no-print">
        {sidebarContent}
      </aside>

      {/* Mobile sidebar drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-64 max-w-[85vw] z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main workspace */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        <header className="sticky top-0 z-20 h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-500 truncate">
                {HOTEL_DISPLAY_NAME}
              </span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {activeView === 'users' && isGuest
                  ? 'My Profile'
                  : activeView === 'ops' && isGuest
                  ? 'Notices & Reviews'
                  : VIEW_LABELS[activeView]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">{renderTopCta()}</div>
        </header>

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {activeView === 'dashboard' && (
            <OrchidOverview
              db={db}
              currentUser={currentUser}
              profile={profile}
              onNavigate={handleNavigate}
              onOpenAuth={() => setAuthOpen(true)}
              onOpenInvoice={handleOpenInvoice}
            />
          )}

          {activeView === 'rooms' && (
            <OrchidRoomsView
              rooms={db.rooms}
              currentUser={currentUser}
              onAddRoom={handleAddRoom}
              onEditRoom={handleEditRoom}
              onDeleteRoom={handleDeleteRoom}
              onToggleMaintenance={handleToggleMaintenance}
              onStartBooking={handleStartBooking}
            />
          )}

          {activeView === 'bookings' && (
            <OrchidBookingsView
              rooms={db.rooms}
              bookings={db.bookings}
              users={db.users}
              currentUser={currentUser}
              draftBooking={draftBooking}
              onClearDraft={() => setDraftBooking(null)}
              onCreateBooking={handleCreateBooking}
              onCheckInReservation={handleCheckInReservation}
              onCancelReservation={handleCancelReservation}
              onExtendStay={handleExtendStay}
              onTransferRoom={handleTransferRoom}
              onOpenInvoice={handleOpenInvoice}
            />
          )}

          {activeView === 'billing' && (
            <OrchidBillingView
              bookings={db.bookings}
              orders={db.orders}
              users={db.users}
              currentUser={currentUser}
              selectedBookingId={selectedBookingId}
              onSelectBooking={setSelectedBookingId}
              onAddOrder={handleAddOrder}
              onCheckOut={handleCheckOut}
              onNotify={notify}
            />
          )}

          {activeView === 'users' && (
            <OrchidUsersView
              users={db.users}
              bookings={db.bookings}
              currentUser={currentUser}
              onCreateAccount={handleCreateAccount}
              onToggleUser={handleToggleUser}
              onDeleteUser={handleDeleteUser}
              onEditContact={handleEditContact}
              onResetPassword={handleResetPasswordFromAdmin}
              onChangeOwnPassword={handleChangeOwnPassword}
              onNotify={notify}
            />
          )}

          {activeView === 'ops' && (
            <OrchidOpsView
              users={db.users}
              bookings={db.bookings}
              shifts={db.shifts}
              notices={db.notices}
              feedbacks={db.feedbacks}
              currentUser={currentUser}
              onAssignShift={handleAssignShift}
              onCancelShift={handleCancelShift}
              onPostNotice={handlePostNotice}
              onDeleteNotice={handleDeleteNotice}
              onSubmitFeedback={handleSubmitFeedback}
            />
          )}

          {activeView === 'reports' && !isGuest && <OrchidReportsView db={db} />}

          {activeView === 'console' && (
            <OrchidConsoleView
              db={db}
              currentUser={currentUser}
              onLogin={handleLoginSuccess}
              onCreateBooking={handleCreateBooking}
              onCheckInReservation={handleCheckInReservation}
              onAddOrder={handleAddOrder}
              onCheckOut={handleCheckOut}
              onToggleMaintenance={handleToggleMaintenance}
              onPostNotice={handlePostNotice}
              onBackup={handleCreateBackup}
            />
          )}

          {activeView === 'code' && (
            <OrchidCodeStudio
              sourceCode={sourceCode}
              sourceLoading={sourceLoading}
              analysis={analysis}
              db={db}
              hasBackup={Boolean(backup)}
              backupTime={backup ? backup.savedAt : null}
              onCreateBackup={handleCreateBackup}
              onRestoreBackup={handleRestoreBackup}
              onImportCsvPatch={handleImportCsvPatch}
              onReloadAttachedCsv={handleResetDemoData}
              onLoadSampleDemo={handleLoadSampleDemo}
              onNotify={notify}
            />
          )}

          {activeView === 'presentation' && (
            <OrchidSlidesView
              profile={profile}
              onUpdateProfile={setProfile}
              db={db}
              analysis={analysis}
              onNavigate={handleNavigate}
              onOpenAuth={() => setAuthOpen(true)}
              onResetDemoData={handleResetDemoData}
              onLoadSampleDemo={handleLoadSampleDemo}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Role Auth / Registration / Password Recovery Modal */}
      <AuthModal
        open={authOpen}
        users={db.users}
        currentUser={currentUser}
        onClose={() => setAuthOpen(false)}
        onLoginSuccess={handleLoginSuccess}
        onLogFailedLogin={handleLogFailedLogin}
        onRegisterGuest={handleRegisterGuest}
        onResetPassword={handleResetPasswordFromAuth}
        onLogFailedReset={handleLogFailedReset}
      />

      {/* Toast feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg border border-slate-700 max-w-sm no-print"
        >
          <CheckCircle2 className="h-4 w-4 text-teal-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
