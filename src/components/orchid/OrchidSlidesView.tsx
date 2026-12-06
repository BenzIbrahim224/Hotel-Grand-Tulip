import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BedDouble,
  CalendarCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Code2,
  Database,
  Lock,
  Maximize2,
  Minimize2,
  Receipt,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Terminal,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  ActiveView,
  BookingStatus,
  HOTEL_DISPLAY_NAME,
  HOTEL_NAME,
  MAX_ACTIVE_BOOKINGS_PER_GUEST,
  MAX_LOGIN_ATTEMPTS,
  OrchidDatabase,
  PresenterProfile,
  ROOM_IMAGES,
  RoomStatus,
  SERVICE_MENU,
  UserRole,
  VAT_RATE,
} from '../../types/orchid';
import { ParsedCAnalysis } from '../../utils/cCodeParser';
import { computeBill, discountForPoints, formatUsd, hashText } from '../../utils/orchidLogic';
import { ResilientImage } from '../ResilientImage';

interface OrchidSlidesViewProps {
  profile: PresenterProfile;
  onUpdateProfile: (next: PresenterProfile) => void;
  db: OrchidDatabase;
  analysis: ParsedCAnalysis;
  onNavigate: (view: ActiveView) => void;
  onOpenAuth: () => void;
  onResetDemoData: () => void;
  onLoadSampleDemo: () => void;
  onNotify: (msg: string) => void;
}

const SLIDE_TITLES = [
  'Title & Presenter',
  'Problem & Goals',
  'Role Access (RBAC)',
  'Architecture & CSV',
  'Data Structures',
  'Security & Rules',
  'Billing & Loyalty',
  'Live Demo Flow',
] as const;

const FALLBACK_STRUCTS = [
  { name: 'User', fields: 10, size: 328, summary: 'username, email, phone, role, secQ, secAHash, passHash, active, loyaltyPts, created' },
  { name: 'Room', fields: 6, size: 76, summary: 'number, type, price, capacity, status, guestUsername' },
  { name: 'Booking', fields: 12, size: 172, summary: 'id, roomNumber, guest, nights, checkIn, status, rate, service, total, method, checkOut, disc' },
  { name: 'Order', fields: 4, size: 68, summary: 'bookingId, item[48], qty, unitPrice' },
  { name: 'Feedback', fields: 4, size: 224, summary: 'username, rating, comment[160], date' },
  { name: 'Shift', fields: 3, size: 92, summary: 'staff, date, shiftName' },
  { name: 'Notice', fields: 3, size: 236, summary: 'author, date, text[180]' },
  { name: 'Bill', fields: 6, size: 24, summary: 'room, services, discountPct, discount, vat, total' },
];

const CSV_FILES = [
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

export function OrchidSlidesView({
  profile,
  onUpdateProfile,
  db,
  analysis,
  onNavigate,
  onOpenAuth,
  onResetDemoData,
  onLoadSampleDemo,
  onNotify,
}: OrchidSlidesViewProps) {
  const [tab, setTab] = useState<'deck' | 'customize'>('deck');
  const [slide, setSlide] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [draft, setDraft] = useState<PresenterProfile>(profile);
  const deckRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  const totalSlides = SLIDE_TITLES.length;

  const goNext = useCallback(() => {
    setSlide((prev) => Math.min(totalSlides - 1, prev + 1));
  }, [totalSlides]);

  const goPrev = useCallback(() => {
    setSlide((prev) => Math.max(0, prev - 1));
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const el = deckRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      onNotify('Fullscreen is blocked by the browser container.');
    }
  }, [onNotify]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (tab !== 'deck') return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        void toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, goNext, goPrev, toggleFullscreen]);

  const metrics = useMemo(() => {
    const completed = db.bookings.filter((b) => b.status === BookingStatus.CheckedOut);
    const totalRevenue = completed.reduce((acc, b) => acc + b.totalBilled, 0);
    const activeStays = db.bookings.filter((b) => b.status === BookingStatus.CheckedIn).length;
    const occupiedRooms = db.rooms.filter((r) => r.status === RoomStatus.Occupied).length;
    const avgRating =
      db.feedbacks.length > 0
        ? db.feedbacks.reduce((sum, f) => sum + f.rating, 0) / db.feedbacks.length
        : 0;
    return {
      totalRevenue,
      activeStays,
      occupiedRooms,
      totalRooms: db.rooms.length,
      avgRating,
      reviewCount: db.feedbacks.length,
      totalUsers: db.users.length,
      auditCount: db.auditLogs.length,
    };
  }, [db]);

  const sampleBill = useMemo(
    () => computeBill({ rate: 220, nights: 2, serviceCharge: 25 }, discountForPoints(540)),
    []
  );
  const adminHashSample = useMemo(() => hashText('Admin@123'), []);

  const structCards = useMemo(() => {
    if (analysis.structs.length > 0) {
      return analysis.structs.slice(0, 8).map((s) => ({
        name: s.name,
        fields: s.fields.filter((f) => !f.isPadding).length,
        size: s.totalSize,
        summary: s.fields
          .filter((f) => !f.isPadding)
          .slice(0, 5)
          .map((f) => f.name)
          .join(', '),
      }));
    }
    return FALLBACK_STRUCTS;
  }, [analysis.structs]);

  const maxStructSize = useMemo(
    () => Math.max(...structCards.map((s) => s.size), 1),
    [structCards]
  );

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile(draft);
    onNotify('Presenter profile updated across the showcase and slides.');
  };

  const handleConfirmReset = () => {
    onResetDemoData();
    setConfirmReset(false);
    onNotify('Database reloaded from your original attached CSV files.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 font-display">
            Presentation Deck
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            8-slide projector walkthrough tailored to your C source file · Arrow keys or Space to navigate
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setTab('deck')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'deck'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Slides (8)
            </button>
            <button
              type="button"
              onClick={() => setTab('customize')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                tab === 'customize'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Project Info
            </button>
          </div>

          {tab === 'deck' && (
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" />
                  Exit Fullscreen
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" />
                  Fullscreen
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {tab === 'deck' ? (
        <div
          ref={deckRef}
          className={`flex flex-col ${
            isFullscreen ? 'bg-slate-100 p-6 justify-between h-screen overflow-auto' : 'space-y-4'
          }`}
        >
          {/* Slide canvas */}
          <div
            className={`w-full rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col justify-between ${
              isFullscreen ? 'flex-1 max-w-[1440px] mx-auto' : 'min-h-[540px]'
            }`}
          >
            {/* Top slide meta bar */}
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-3 text-xs text-slate-500">
              <span className="font-mono uppercase tracking-wider text-slate-700">
                {HOTEL_NAME} · ANSI C
              </span>
              <span className="tabular-nums font-medium text-slate-700">
                Slide {String(slide + 1).padStart(2, '0')} / {String(totalSlides).padStart(2, '0')} · {SLIDE_TITLES[slide]}
              </span>
            </div>

            {/* Active slide body */}
            <div className="flex-1 p-6 md:p-10 flex flex-col justify-center">
              {slide === 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                  <div className="lg:col-span-7 space-y-6">
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">
                        {profile.courseName} · {profile.department}
                      </p>
                      <h2 className="text-3xl md:text-5xl font-bold tracking-tight text-slate-900 font-display leading-tight">
                        {profile.projectTitle || HOTEL_NAME}
                      </h2>
                      <p className="text-base md:text-lg text-slate-600">
                        {profile.projectTitle && profile.projectTitle !== HOTEL_NAME
                          ? `${HOTEL_DISPLAY_NAME} · Hotel Management System in Pure ANSI C`
                          : 'Role-Based Hotel Management System in Pure ANSI C'}
                      </p>
                    </div>

                    <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4 border-t border-slate-200 pt-5 text-sm">
                      <div>
                        <dt className="text-xs text-slate-500">Presenter</dt>
                        <dd className="font-semibold text-slate-900 mt-0.5">{profile.studentName}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500">Student ID</dt>
                        <dd className="font-mono font-medium text-slate-900 mt-0.5 tabular-nums">{profile.studentId}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500">Batch / Section</dt>
                        <dd className="font-medium text-slate-900 mt-0.5">{profile.sectionBatch}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500">Institution</dt>
                        <dd className="font-medium text-slate-900 mt-0.5">{profile.university}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500">Course Advisor</dt>
                        <dd className="font-medium text-slate-900 mt-0.5">{profile.advisorName}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500">Demo Date</dt>
                        <dd className="font-mono text-slate-900 mt-0.5 tabular-nums">{profile.demoDate}</dd>
                      </div>
                    </dl>

                    <p className="text-xs font-mono text-slate-500 border-t border-slate-100 pt-4">
                      {analysis.totalLines || 2377} LOC · Pure ANSI C · Zero External Libraries · {profile.compilerInfo} · 9 CSV Tables
                    </p>
                  </div>

                  <div className="lg:col-span-5">
                    <div className="overflow-hidden rounded-lg border border-slate-200 aspect-[4/3]">
                      <ResilientImage
                        src={ROOM_IMAGES.lobby}
                        alt="The Grand Imperial Orchid lobby"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <p className="mt-2 text-xs text-slate-500 text-right">
                      {HOTEL_DISPLAY_NAME} · 9 Seeded Rooms · 4 Role Dashboards
                    </p>
                  </div>
                </div>
              )}

              {slide === 1 && (
                <div className="space-y-8">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">
                      Motivation & Scope
                    </p>
                    <h2 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 font-display">
                      Problem Statement & Core Objectives
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="rounded-lg border border-slate-200 p-6 space-y-4">
                      <h3 className="text-base font-semibold text-slate-900">
                        Manual Hotel Desk Limitations
                      </h3>
                      <ul className="space-y-3 text-sm text-slate-600">
                        <li className="flex gap-2.5">
                          <span className="font-mono text-xs font-semibold text-rose-700 mt-0.5 tabular-nums">01</span>
                          <span>Paper ledgers invite double-bookings, missed check-outs, and inaccurate floor availability.</span>
                        </li>
                        <li className="flex gap-2.5">
                          <span className="font-mono text-xs font-semibold text-rose-700 mt-0.5 tabular-nums">02</span>
                          <span>Manual invoice arithmetic risks wrong 15% VAT totals, missed room-service charges, and misapplied discounts.</span>
                        </li>
                        <li className="flex gap-2.5">
                          <span className="font-mono text-xs font-semibold text-rose-700 mt-0.5 tabular-nums">03</span>
                          <span>No role separation or audit trail — anyone can modify room tariffs or delete guest records.</span>
                        </li>
                        <li className="flex gap-2.5">
                          <span className="font-mono text-xs font-semibold text-rose-700 mt-0.5 tabular-nums">04</span>
                          <span>Direct in-place file writes corrupt records if the program terminates mid-save.</span>
                        </li>
                      </ul>
                    </div>

                    <div className="rounded-lg border border-slate-200 p-6 space-y-4 bg-slate-50/60">
                      <h3 className="text-base font-semibold text-slate-900">
                        C System Solution Objectives
                      </h3>
                      <ul className="space-y-3 text-sm text-slate-700">
                        <li className="flex gap-2.5">
                          <Check className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
                          <span>Unified 4-state room engine (Available, Reserved, Occupied, Maintenance) with live floor board.</span>
                        </li>
                        <li className="flex gap-2.5">
                          <Check className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
                          <span>Deterministic <code className="font-mono text-xs bg-white border border-slate-200 px-1 py-0.5 rounded">computeBill()</code> combining room tariff, loyalty discount, 9 service items, and 15% VAT.</span>
                        </li>
                        <li className="flex gap-2.5">
                          <Check className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
                          <span>4-role RBAC with salted 64-bit FNV-1a password hashing and timestamped CSV audit logging.</span>
                        </li>
                        <li className="flex gap-2.5">
                          <Check className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
                          <span>Atomic <code className="font-mono text-xs bg-white border border-slate-200 px-1 py-0.5 rounded">.tmp</code> + <code className="font-mono text-xs bg-white border border-slate-200 px-1 py-0.5 rounded">rename()</code> CSV writes with one-click <code className="font-mono text-xs bg-white border border-slate-200 px-1 py-0.5 rounded">.bak</code> backup & restore.</span>
                        </li>
                      </ul>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                    <div className="p-4">
                      <p className="text-xs text-slate-500">Source Lines</p>
                      <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
                        {analysis.totalLines || 2377}
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-slate-500">Struct Definitions</p>
                      <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
                        {analysis.structs.length || 8}
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-slate-500">C Functions</p>
                      <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
                        {analysis.functions.length || 52}
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-slate-500">Role Actions</p>
                      <p className="text-2xl font-bold text-teal-700 tabular-nums mt-1">
                        82
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {slide === 2 && (
                <div className="space-y-6">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">
                      Access Control Matrix
                    </p>
                    <h2 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 font-display">
                      4-Role Hierarchy · 82 Dashboard Options
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      Every user logs through a single FNV-1a authentication gate and routes to their role-specific C menu loop.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {[
                      {
                        role: 'Admin',
                        code: 'ROLE = 1',
                        count: 27,
                        creds: 'admin / Admin@123',
                        items: [
                          'Create Manager & Receptionist',
                          'Activate / deactivate / delete users',
                          'Add, edit & delete hotel rooms',
                          'Reset any user password',
                          'Backup & restore all 8 CSV files',
                          'Full audit log & staff activity',
                        ],
                      },
                      {
                        role: 'Manager',
                        code: 'ROLE = 2',
                        count: 22,
                        creds: 'manager / Manager@123',
                        items: [
                          'Update room prices & maintenance',
                          'Revenue report (day / month / all)',
                          'Room-type occupancy analytics',
                          'Assign & cancel staff shifts',
                          'Post & delete staff notices',
                          'Audit log search & low-rated alerts',
                        ],
                      },
                      {
                        role: 'Receptionist',
                        code: 'ROLE = 3',
                        count: 21,
                        creds: 'receptionist / Reception@123',
                        items: [
                          'Walk-in & advance bookings',
                          'Check-in & cancel reservations',
                          'Extend stay & transfer rooms',
                          'Place 9-item room service orders',
                          'Check-out & print ASCII invoice',
                          'Today arrivals, departures & overdue',
                        ],
                      },
                      {
                        role: 'Guest',
                        code: 'ROLE = 4',
                        count: 12,
                        creds:
                          db.users.find((u) => u.role === UserRole.Guest)?.username ??
                          'Self-register',
                        items: [
                          'Self-register with email & phone check',
                          'Browse available rooms & rates',
                          'Book & cancel own reservations',
                          'Order room service while checked in',
                          'View own invoice & loyalty points',
                          'Submit 1–5 star stay feedback',
                        ],
                      },
                    ].map((r) => (
                      <div
                        key={r.role}
                        className="rounded-lg border border-slate-200 p-5 flex flex-col justify-between bg-white"
                      >
                        <div>
                          <div className="flex items-baseline justify-between border-b border-slate-100 pb-3">
                            <div>
                              <h3 className="text-base font-bold text-slate-900">{r.role}</h3>
                              <p className="text-[11px] font-mono text-slate-500">{r.code}</p>
                            </div>
                            <span className="text-xl font-bold text-teal-700 tabular-nums">
                              {r.count}
                            </span>
                          </div>
                          <ul className="mt-3 space-y-2 text-xs text-slate-600">
                            {r.items.map((item) => (
                              <li key={item} className="flex gap-1.5">
                                <span className="text-teal-700 font-bold">·</span>
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div className="mt-4 pt-3 border-t border-slate-100">
                          <p className="text-[11px] text-slate-400 uppercase tracking-wide">Default Login</p>
                          <p className="font-mono text-xs text-slate-800 mt-0.5">{r.creds}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {slide === 3 && (
                <div className="space-y-6">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">
                      Persistence Architecture
                    </p>
                    <h2 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 font-display">
                      Layered C Architecture & Atomic CSV Storage
                    </h2>
                  </div>

                  {/* Clean SVG flowchart */}
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 overflow-x-auto">
                    <svg
                      viewBox="0 0 920 230"
                      className="w-full min-w-[680px] h-auto"
                      role="img"
                      aria-label="System architecture flowchart from main to 8 CSV files"
                    >
                      {/* Stage 1: main() */}
                      <rect x="16" y="70" width="150" height="90" rx="8" fill="#0F172A" />
                      <text x="91" y="106" textAnchor="middle" fill="#FFFFFF" fontSize="14" fontWeight="700">main()</text>
                      <text x="91" y="126" textAnchor="middle" fill="#CBD5E1" fontSize="11">ensureDefaults()</text>
                      <text x="91" y="143" textAnchor="middle" fill="#5EEAD4" fontSize="10">Auth · FNV-1a Gate</text>

                      <line x1="166" y1="115" x2="210" y2="115" stroke="#64748B" strokeWidth="2" />
                      <polygon points="210,110 220,115 210,120" fill="#64748B" />

                      {/* Stage 2: 4 Dashboards */}
                      <rect x="220" y="24" width="156" height="38" rx="6" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
                      <text x="298" y="48" textAnchor="middle" fill="#0F172A" fontSize="12" fontWeight="600">adminMenu() · 27</text>

                      <rect x="220" y="72" width="156" height="38" rx="6" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
                      <text x="298" y="96" textAnchor="middle" fill="#0F172A" fontSize="12" fontWeight="600">managerMenu() · 22</text>

                      <rect x="220" y="120" width="156" height="38" rx="6" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
                      <text x="298" y="144" textAnchor="middle" fill="#0F172A" fontSize="12" fontWeight="600">receptionMenu() · 21</text>

                      <rect x="220" y="168" width="156" height="38" rx="6" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
                      <text x="298" y="192" textAnchor="middle" fill="#0F172A" fontSize="12" fontWeight="600">guestMenu() · 12</text>

                      <line x1="376" y1="43" x2="404" y2="115" stroke="#94A3B8" strokeWidth="1.5" />
                      <line x1="376" y1="91" x2="404" y2="115" stroke="#94A3B8" strokeWidth="1.5" />
                      <line x1="376" y1="139" x2="404" y2="115" stroke="#94A3B8" strokeWidth="1.5" />
                      <line x1="376" y1="187" x2="404" y2="115" stroke="#94A3B8" strokeWidth="1.5" />
                      <polygon points="402,110 412,115 402,120" fill="#64748B" />

                      {/* Stage 3: Business modules */}
                      <rect x="412" y="38" width="180" height="154" rx="8" fill="#FFFFFF" stroke="#0F766E" strokeWidth="1.5" />
                      <text x="502" y="64" textAnchor="middle" fill="#0F766E" fontSize="11" fontWeight="700">CORE C MODULES</text>
                      <text x="502" y="90" textAnchor="middle" fill="#1E293B" fontSize="11.5">Room & Floor Board</text>
                      <text x="502" y="112" textAnchor="middle" fill="#1E293B" fontSize="11.5">Booking Lifecycle</text>
                      <text x="502" y="134" textAnchor="middle" fill="#1E293B" fontSize="11.5">Billing · 15% VAT · Orders</text>
                      <text x="502" y="156" textAnchor="middle" fill="#1E293B" fontSize="11.5">Loyalty & User Admin</text>
                      <text x="502" y="178" textAnchor="middle" fill="#1E293B" fontSize="11.5">Shifts · Notices · Audit</text>

                      <line x1="592" y1="115" x2="634" y2="115" stroke="#64748B" strokeWidth="2" />
                      <polygon points="634,110 644,115 634,120" fill="#64748B" />

                      {/* Stage 4: Atomic save */}
                      <rect x="644" y="60" width="132" height="110" rx="8" fill="#0F766E" />
                      <text x="710" y="92" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="700">Atomic I/O</text>
                      <text x="710" y="112" textAnchor="middle" fill="#CCFBF1" fontSize="10">1. write *.csv.tmp</text>
                      <text x="710" y="129" textAnchor="middle" fill="#CCFBF1" fontSize="10">2. fclose + remove()</text>
                      <text x="710" y="146" textAnchor="middle" fill="#CCFBF1" fontSize="10">3. rename() to .csv</text>

                      <line x1="776" y1="115" x2="808" y2="115" stroke="#64748B" strokeWidth="2" />
                      <polygon points="808,110 818,115 808,120" fill="#64748B" />

                      {/* Stage 5: 9 CSV + .bak */}
                      <rect x="818" y="34" width="86" height="118" rx="6" fill="#0F172A" />
                      <text x="861" y="72" textAnchor="middle" fill="#FFFFFF" fontSize="18" fontWeight="700">9</text>
                      <text x="861" y="92" textAnchor="middle" fill="#E2E8F0" fontSize="11" fontWeight="600">CSV Files</text>
                      <text x="861" y="112" textAnchor="middle" fill="#94A3B8" fontSize="9.5">RFC-4180</text>
                      <text x="861" y="126" textAnchor="middle" fill="#94A3B8" fontSize="9.5">Escaped</text>

                      <rect x="818" y="164" width="86" height="36" rx="6" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
                      <text x="861" y="186" textAnchor="middle" fill="#0F172A" fontSize="10.5" fontWeight="600">*.csv.bak</text>
                      <line x1="861" y1="152" x2="861" y2="164" stroke="#64748B" strokeWidth="1.5" />
                    </svg>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {CSV_FILES.map((file) => {
                      const countMap: Record<string, number> = {
                        'users.csv': db.users.length,
                        'rooms.csv': db.rooms.length,
                        'bookings.csv': db.bookings.length,
                        'orders.csv': db.orders.length,
                        'feedback.csv': db.feedbacks.length,
                        'shifts.csv': db.shifts.length,
                        'notices.csv': db.notices.length,
                        'audit_log.csv': db.auditLogs.length,
                        'registrations.csv': (db.registrations ?? []).length,
                      };
                      return (
                        <div
                          key={file}
                          className="rounded-lg border border-slate-200 px-3.5 py-2 flex items-center justify-between bg-white"
                        >
                          <span className="font-mono text-xs text-slate-800">{file}</span>
                          <span className="text-xs font-semibold text-teal-700 tabular-nums">
                            {countMap[file]} rows
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {slide === 4 && (
                <div className="space-y-6">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">
                      Memory & Record Design
                    </p>
                    <h2 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 font-display">
                      Core C Data Structures (<code className="font-mono text-2xl">struct</code>)
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      Estimated x86-64 <code className="font-mono text-xs">sizeof()</code> computed directly from your parsed <code className="font-mono text-xs">hotel.c</code> source file.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {structCards.map((st) => {
                      const pct = Math.max(8, Math.round((st.size / maxStructSize) * 100));
                      return (
                        <div
                          key={st.name}
                          className="rounded-lg border border-slate-200 p-4 space-y-2 bg-white"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <div className="flex items-baseline gap-2">
                              <span className="font-mono text-sm font-bold text-slate-900">
                                typedef struct {st.name}
                              </span>
                              <span className="text-xs text-slate-500 tabular-nums">
                                {st.fields} fields
                              </span>
                            </div>
                            <span className="font-mono text-xs font-semibold text-teal-700 tabular-nums">
                              ~{st.size} B
                            </span>
                          </div>
                          <svg
                            viewBox="0 0 100 4"
                            preserveAspectRatio="none"
                            className="h-1.5 w-full rounded bg-slate-100 block overflow-hidden"
                            aria-hidden="true"
                          >
                            <rect x="0" y="0" width={pct} height="4" fill="#0F766E" />
                          </svg>
                          <p className="font-mono text-[11px] text-slate-500 truncate">
                            {st.summary}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {slide === 5 && (
                <div className="space-y-6">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">
                      Hardening & Data Hygiene
                    </p>
                    <h2 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 font-display">
                      Security, Salted FNV-1a & Input Validation
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-6 space-y-4">
                      <div className="rounded-lg bg-slate-950 p-5 text-slate-100 font-mono text-xs space-y-2">
                        <p className="text-teal-400 font-semibold">hashText() · 64-bit Salted FNV-1a</p>
                        <p className="text-slate-300">offset = 1469598103934665603ULL</p>
                        <p className="text-slate-300">prime  = 1099511628211ULL</p>
                        <p className="text-slate-300">salt   = &quot;GIO$2026&quot;</p>
                        <div className="border-t border-slate-800 pt-2 mt-2 text-[11px]">
                          <span className="text-slate-400">hash(&quot;Admin@123&quot;) = </span>
                          <span className="text-emerald-400 break-all">{adminHashSample}</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-3 text-xs">
                        <div className="rounded-lg border border-slate-200 p-3">
                          <Lock className="h-4 w-4 text-teal-700 mb-1.5" />
                          <p className="font-semibold text-slate-900">Masked Input</p>
                          <p className="text-slate-500 mt-0.5"><code className="font-mono">_getch()</code> / <code className="font-mono">termios</code> prints <code className="font-mono">*</code></p>
                        </div>
                        <div className="rounded-lg border border-slate-200 p-3">
                          <ShieldCheck className="h-4 w-4 text-teal-700 mb-1.5" />
                          <p className="font-semibold text-slate-900">Lockout Guard</p>
                          <p className="text-slate-500 mt-0.5">Max {MAX_LOGIN_ATTEMPTS} failed login attempts</p>
                        </div>
                        <div className="rounded-lg border border-slate-200 p-3">
                          <UserCheck className="h-4 w-4 text-teal-700 mb-1.5" />
                          <p className="font-semibold text-slate-900">Recovery</p>
                          <p className="text-slate-500 mt-0.5">Hashed security question answer</p>
                        </div>
                      </div>
                    </div>

                    <div className="lg:col-span-6 rounded-lg border border-slate-200 overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <tr>
                            <th className="px-4 py-2.5 font-semibold">Field</th>
                            <th className="px-4 py-2.5 font-semibold">Enforced Rule in C</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 text-slate-700">
                          <tr>
                            <td className="px-4 py-2.5 font-medium text-slate-900">Username</td>
                            <td className="px-4 py-2.5">3–20 chars (<code className="font-mono">a-z 0-9 _</code>); reserved names rejected</td>
                          </tr>
                          <tr>
                            <td className="px-4 py-2.5 font-medium text-slate-900">Email</td>
                            <td className="px-4 py-2.5">Must end with <code className="font-mono">@gmail.com</code> or <code className="font-mono">@diu.edu.bd</code></td>
                          </tr>
                          <tr>
                            <td className="px-4 py-2.5 font-medium text-slate-900">Password</td>
                            <td className="px-4 py-2.5">≥ 6 chars with uppercase, lowercase, digit & symbol</td>
                          </tr>
                          <tr>
                            <td className="px-4 py-2.5 font-medium text-slate-900">Phone</td>
                            <td className="px-4 py-2.5">12 country codes; <code className="font-mono">+880</code> requires 11 digits starting <code className="font-mono">013–019</code></td>
                          </tr>
                          <tr>
                            <td className="px-4 py-2.5 font-medium text-slate-900">Bookings</td>
                            <td className="px-4 py-2.5">1–60 nights, ISO date check, max {MAX_ACTIVE_BOOKINGS_PER_GUEST} active per guest</td>
                          </tr>
                          <tr>
                            <td className="px-4 py-2.5 font-medium text-slate-900">CSV Fields</td>
                            <td className="px-4 py-2.5">RFC-4180 quoting escapes commas, quotes & newlines</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {slide === 6 && (
                <div className="space-y-6">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">
                      Financial Engine
                    </p>
                    <h2 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 font-display">
                      Billing Formula, {(VAT_RATE * 100).toFixed(0)}% VAT & Loyalty Tiers
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-6 space-y-4">
                      <div className="rounded-lg border border-slate-200 p-5 space-y-3">
                        <h3 className="text-sm font-semibold text-slate-900">
                          Exact <code className="font-mono">computeBill()</code> Order
                        </h3>
                        <ol className="space-y-2 text-xs font-mono text-slate-700">
                          <li>1. room      = rate * nights</li>
                          <li>2. discount  = room * discountForPoints(pts)  <span className="text-slate-400">/* room only */</span></li>
                          <li>3. taxable   = (room - discount) + services</li>
                          <li>4. vat       = taxable * 0.15</li>
                          <li>5. total     = taxable + vat</li>
                          <li>6. earnedPts = floor(total / 10)</li>
                        </ol>
                      </div>

                      <div className="grid grid-cols-3 gap-3 text-center">
                        <div className="rounded-lg border border-slate-200 p-3">
                          <p className="text-xs font-semibold text-slate-900">Standard</p>
                          <p className="text-lg font-bold text-slate-700 tabular-nums mt-0.5">0%</p>
                          <p className="text-[11px] text-slate-500">0–199 pts</p>
                        </div>
                        <div className="rounded-lg border border-slate-200 p-3">
                          <p className="text-xs font-semibold text-slate-900">Silver</p>
                          <p className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">5%</p>
                          <p className="text-[11px] text-slate-500">200–499 pts</p>
                        </div>
                        <div className="rounded-lg border border-teal-200 bg-teal-50/50 p-3">
                          <p className="text-xs font-semibold text-teal-800">Gold</p>
                          <p className="text-lg font-bold text-teal-700 tabular-nums mt-0.5">10%</p>
                          <p className="text-[11px] text-teal-700">500+ pts</p>
                        </div>
                      </div>
                    </div>

                    <div className="lg:col-span-6 rounded-lg border border-slate-200 p-5 flex flex-col justify-between bg-slate-50/60">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                          Worked Example · Gold Guest (540 pts)
                        </p>
                        <p className="text-sm font-medium text-slate-900 mt-1">
                          Room 301 Suite ($220 × 2 nights) + Airport Pickup ($25)
                        </p>
                        <dl className="mt-4 space-y-2 text-sm">
                          <div className="flex justify-between">
                            <dt className="text-slate-600">Room Tariff</dt>
                            <dd className="font-mono tabular-nums text-slate-900">{formatUsd(sampleBill.room)}</dd>
                          </div>
                          <div className="flex justify-between text-teal-700">
                            <dt>Gold Discount ({sampleBill.discountPct}% on room)</dt>
                            <dd className="font-mono tabular-nums">-{formatUsd(sampleBill.discount)}</dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="text-slate-600">Room Service ({SERVICE_MENU.length}-item menu)</dt>
                            <dd className="font-mono tabular-nums text-slate-900">{formatUsd(sampleBill.services)}</dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="text-slate-600">VAT (15%)</dt>
                            <dd className="font-mono tabular-nums text-slate-900">{formatUsd(sampleBill.vat)}</dd>
                          </div>
                          <div className="flex justify-between border-t border-slate-300 pt-2.5 font-bold text-slate-900">
                            <dt>Grand Total</dt>
                            <dd className="font-mono tabular-nums">{formatUsd(sampleBill.total)}</dd>
                          </div>
                        </dl>
                      </div>
                      <p className="mt-4 text-xs text-slate-600 border-t border-slate-200 pt-3 tabular-nums">
                        Points Awarded on Checkout: <span className="font-semibold text-teal-700">+{Math.floor(sampleBill.total / 10)} pts</span> · 4 payment methods supported
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                    <div className="p-3.5">
                      <p className="text-xs text-slate-500">Live Paid Revenue</p>
                      <p className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">{formatUsd(metrics.totalRevenue)}</p>
                    </div>
                    <div className="p-3.5">
                      <p className="text-xs text-slate-500">Rooms Occupied</p>
                      <p className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">{metrics.occupiedRooms} / {metrics.totalRooms}</p>
                    </div>
                    <div className="p-3.5">
                      <p className="text-xs text-slate-500">Guest Rating Avg</p>
                      <p className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">{metrics.avgRating.toFixed(1)} / 5.0</p>
                    </div>
                    <div className="p-3.5">
                      <p className="text-xs text-slate-500">Audit Events</p>
                      <p className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">{metrics.auditCount}</p>
                    </div>
                  </div>
                </div>
              )}

              {slide === 7 && (
                <div className="space-y-6">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">
                      Interactive Demonstration
                    </p>
                    <h2 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 font-display">
                      Live Demo Walkthrough Checklist
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      Click any step during your viva to jump directly into the live synchronized module.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {[
                      {
                        step: '01',
                        title: 'Role Login & RBAC Switch',
                        desc: 'Test FNV-1a login, 3-attempt lockout, or switch across all 4 roles.',
                        icon: Users,
                        action: () => onOpenAuth(),
                        cta: 'Open Auth',
                      },
                      {
                        step: '02',
                        title: 'Rooms & Floor Board',
                        desc: 'Inspect grid, table & exact ASCII roomBoard(), toggle Maintenance.',
                        icon: BedDouble,
                        action: () => onNavigate('rooms'),
                        cta: 'Open Rooms',
                      },
                      {
                        step: '03',
                        title: 'Booking Lifecycle',
                        desc: 'Create walk-in, check in reservation, extend stay, or transfer room.',
                        icon: CalendarCheck,
                        action: () => onNavigate('bookings'),
                        cta: 'Open Bookings',
                      },
                      {
                        step: '04',
                        title: 'Orders & 15% VAT Invoice',
                        desc: 'Add room service from the 9-item menu, check out & print ASCII folio.',
                        icon: Receipt,
                        action: () => onNavigate('billing'),
                        cta: 'Open Billing',
                      },
                      {
                        step: '05',
                        title: 'Live ./hotel C Console',
                        desc: 'Run the terminal menu simulation synced live with the CSV database.',
                        icon: Terminal,
                        action: () => onNavigate('console'),
                        cta: 'Open Console',
                      },
                      {
                        step: '06',
                        title: 'Your hotel.c & 9 CSV Files',
                        desc: 'Show full C source, struct sizeof layout, FNV-1a tester & .bak backup.',
                        icon: Code2,
                        action: () => onNavigate('code'),
                        cta: 'Open Studio',
                      },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.step}
                          type="button"
                          onClick={item.action}
                          className="group text-left rounded-lg border border-slate-200 p-4 hover:border-teal-600 hover:bg-slate-50 transition-colors flex items-center justify-between gap-4 cursor-pointer"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <span className="font-mono text-xs font-bold text-teal-700 mt-0.5 tabular-nums">
                              {item.step}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                                <Icon className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                                <span className="truncate">{item.title}</span>
                              </p>
                              <p className="text-xs text-slate-600 mt-0.5">{item.desc}</p>
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 whitespace-nowrap shrink-0">
                            {item.cta}
                            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-lg bg-slate-950 px-5 py-3.5 text-slate-100">
                    <div className="flex items-center gap-2 font-mono text-xs">
                      <Database className="h-4 w-4 text-teal-400 shrink-0" />
                      <span className="text-slate-400">$</span>
                      <span>gcc &quot;Hotel management.c&quot; -o hotel &amp;&amp; ./hotel</span>
                    </div>
                    <p className="text-xs text-slate-300">
                      Thank you · Questions? — {profile.studentName} ({profile.studentId})
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Slide footer navigation */}
            <div className="border-t border-slate-200 bg-slate-50 px-6 py-3 flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={goPrev}
                disabled={slide === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Previous
              </button>

              <div className="hidden md:flex items-center gap-1 overflow-x-auto">
                {SLIDE_TITLES.map((title, idx) => (
                  <button
                    key={title}
                    type="button"
                    onClick={() => setSlide(idx)}
                    className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                      idx === slide
                        ? 'bg-slate-900 text-white font-semibold'
                        : 'text-slate-600 hover:bg-slate-200/70'
                    }`}
                    title={title}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={goNext}
                disabled={slide === totalSlides - 1}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Compact slide index list */}
          {!isFullscreen && (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
              {SLIDE_TITLES.map((title, idx) => (
                <button
                  key={title}
                  type="button"
                  onClick={() => setSlide(idx)}
                  className={`rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                    idx === slide
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <p className={`font-mono text-[10px] tabular-nums ${idx === slide ? 'text-teal-300' : 'text-slate-400'}`}>
                    0{idx + 1}
                  </p>
                  <p className="text-xs font-medium truncate mt-0.5">{title}</p>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-6 space-y-5"
          >
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Presenter & Course Information
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Shown on Slide 1, Slide 8, and the Overview banner. Saved automatically in your browser.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Project Subtitle / Title
                </label>
                <input
                  type="text"
                  value={draft.projectTitle}
                  onChange={(e) => setDraft({ ...draft, projectTitle: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Student Name
                </label>
                <input
                  type="text"
                  value={draft.studentName}
                  onChange={(e) => setDraft({ ...draft, studentName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Student ID
                </label>
                <input
                  type="text"
                  value={draft.studentId}
                  onChange={(e) => setDraft({ ...draft, studentId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Batch / Section
                </label>
                <input
                  type="text"
                  value={draft.sectionBatch}
                  onChange={(e) => setDraft({ ...draft, sectionBatch: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Course Name & Code
                </label>
                <input
                  type="text"
                  value={draft.courseName}
                  onChange={(e) => setDraft({ ...draft, courseName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Department
                </label>
                <input
                  type="text"
                  value={draft.department}
                  onChange={(e) => setDraft({ ...draft, department: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  University
                </label>
                <input
                  type="text"
                  value={draft.university}
                  onChange={(e) => setDraft({ ...draft, university: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Advisor / Instructor
                </label>
                <input
                  type="text"
                  value={draft.advisorName}
                  onChange={(e) => setDraft({ ...draft, advisorName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Compiler Info
                </label>
                <input
                  type="text"
                  value={draft.compilerInfo}
                  onChange={(e) => setDraft({ ...draft, compilerInfo: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Presentation Date
                </label>
                <input
                  type="text"
                  value={draft.demoDate}
                  onChange={(e) => setDraft({ ...draft, demoDate: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Save Project Info
              </button>
            </div>
          </form>

          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Database Presets
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                The app loads your real attached CSV files by default (5 accounts incl. <span className="font-mono">Rafsan004</span> &amp; <span className="font-mono">kamal</span>, 9 rooms, notice &amp; 20 audit logs). You can also populate sample bookings to demonstrate reports, then reset back anytime.
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onLoadSampleDemo}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50/70 px-3.5 py-2 text-xs font-medium text-teal-800 hover:bg-teal-100/70 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Database className="h-3.5 w-3.5" />
                  Load Sample Bookings
                </button>

                {!confirmReset && (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset to Attached CSVs
                  </button>
                )}
              </div>

              {confirmReset && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 space-y-2.5">
                  <p className="text-xs font-medium text-rose-900">
                    Reload your original attached CSV files?
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmReset}
                      className="rounded-md bg-rose-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Confirm Reload
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-2 text-xs text-slate-600">
              <h3 className="text-sm font-semibold text-slate-900">Keyboard Shortcuts</h3>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span>Next Slide</span>
                <span className="font-mono text-slate-900">→ or Space</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span>Previous Slide</span>
                <span className="font-mono text-slate-900">←</span>
              </div>
              <div className="flex justify-between py-1">
                <span>Toggle Fullscreen</span>
                <span className="font-mono text-slate-900">F</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
