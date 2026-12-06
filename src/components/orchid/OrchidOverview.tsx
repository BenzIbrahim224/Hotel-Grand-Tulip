import { ArrowUpRight, Terminal } from 'lucide-react';
import {
  ActiveView,
  BookingStatus,
  HOTEL_DISPLAY_NAME,
  OrchidDatabase,
  PresenterProfile,
  ROOM_IMAGES,
  RoomStatus,
  UserRecord,
  UserRole,
} from '../../types/orchid';
import {
  addDays,
  computeBill,
  dateDiffDays,
  discountForPoints,
  formatUsd,
  roleName,
  roomStatusChar,
  roomStatusName,
  tierName,
  todayIso,
} from '../../utils/orchidLogic';
import { ResilientImage } from '../ResilientImage';

interface OrchidOverviewProps {
  db: OrchidDatabase;
  currentUser: UserRecord;
  profile: PresenterProfile;
  onNavigate: (view: ActiveView) => void;
  onOpenAuth: () => void;
  onOpenInvoice: (bookingId: number) => void;
}

export function OrchidOverview({
  db,
  currentUser,
  profile,
  onNavigate,
  onOpenAuth,
  onOpenInvoice,
}: OrchidOverviewProps) {
  const td = todayIso();
  const isGuest = currentUser.role === UserRole.Guest;

  const availCount = db.rooms.filter((r) => r.status === RoomStatus.Available).length;
  const reservedCount = db.rooms.filter((r) => r.status === RoomStatus.Reserved).length;
  const occCount = db.rooms.filter((r) => r.status === RoomStatus.Occupied).length;
  const maintCount = db.rooms.filter((r) => r.status === RoomStatus.Maintenance).length;
  const usable = db.rooms.length - maintCount;
  const occupancyPct = usable > 0 ? (100 * occCount) / usable : 0;

  const checkedOutBookings = db.bookings.filter((b) => b.status === BookingStatus.CheckedOut);
  const totalRevenue = checkedOutBookings.reduce((s, b) => s + b.totalBilled, 0);

  const avgRating =
    db.feedbacks.length > 0
      ? db.feedbacks.reduce((s, f) => s + f.rating, 0) / db.feedbacks.length
      : 0;

  // Today's movement & overdue stays (matching todaysMovement() & overdueStays())
  const arrivalsToday = db.bookings.filter(
    (b) => b.status === BookingStatus.Reserved && b.checkInDate <= td
  );
  const departuresToday = db.bookings.filter(
    (b) => b.status === BookingStatus.CheckedIn && addDays(b.checkInDate, b.nights) === td
  );
  const overdue = db.bookings.filter(
    (b) => b.status === BookingStatus.CheckedIn && addDays(b.checkInDate, b.nights) < td
  );

  // Guest-specific metrics
  const myBookings = db.bookings.filter((b) => b.guest === currentUser.username);
  const myActive = myBookings.filter(
    (b) => b.status === BookingStatus.Reserved || b.status === BookingStatus.CheckedIn
  );
  const mySpent = myBookings
    .filter((b) => b.status === BookingStatus.CheckedOut)
    .reduce((s, b) => s + b.totalBilled, 0);
  const myDiscount = discountForPoints(currentUser.loyaltyPoints);

  // Floor map grouping (matching roomBoard())
  const floors = [...new Set(db.rooms.map((r) => Math.floor(r.number / 100)))].sort((a, b) => a - b);

  const tileStyle: Record<RoomStatus, string> = {
    [RoomStatus.Available]: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    [RoomStatus.Reserved]: 'bg-sky-50 border-sky-200 text-sky-900',
    [RoomStatus.Occupied]: 'bg-amber-50 border-amber-200 text-amber-900',
    [RoomStatus.Maintenance]: 'bg-red-50 border-red-200 text-red-900',
  };

  return (
    <div className="space-y-6">
      {/* Hero Showcase Banner */}
      <section className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-900 min-h-[250px] flex items-end">
        <ResilientImage
          src={ROOM_IMAGES.lobby}
          alt={HOTEL_DISPLAY_NAME}
          className="absolute inset-0 w-full h-full object-cover object-center"
          fallbackLabel={HOTEL_DISPLAY_NAME}
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/55 to-slate-950/20"
          aria-hidden="true"
        />
        <div className="relative z-10 w-full p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-medium text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{roleName(currentUser.role)} Dashboard</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{currentUser.username}</span>
              <span aria-hidden="true">·</span>
              <span>{profile.university}</span>
              <span aria-hidden="true">·</span>
              <span>9 CSV tables · 15% VAT</span>
            </p>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white text-balance">
              {profile.projectTitle}
            </h1>
            <p className="text-sm text-slate-200 max-w-xl leading-relaxed">
              4-role C hotel management system with FNV-1a password hashing, atomic CSV saves,
              room service orders, loyalty tiers, shift scheduling, and audit logging.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('console')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-950 bg-white rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              <Terminal className="h-4 w-4" />
              Run C Console
            </button>
            <button
              type="button"
              onClick={() => onNavigate('presentation')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-slate-900/80 border border-white/25 rounded-lg hover:bg-slate-900 transition-colors whitespace-nowrap"
            >
              Present Slides
              <ArrowUpRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Staff Notice Board Preview (mirrors showNotices(false) on staff login) */}
      {!isGuest && db.notices.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-semibold text-teal-800">
              Latest Staff Notice · {db.notices[db.notices.length - 1].date} by{' '}
              <span className="font-mono">{db.notices[db.notices.length - 1].author}</span>
            </p>
            <p className="text-sm text-slate-700 truncate">
              {db.notices[db.notices.length - 1].text}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('ops')}
            className="text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap shrink-0"
          >
            All notices ({db.notices.length})
          </button>
        </section>
      )}

      {/* 4-Column Flat KPI Strip */}
      {isGuest ? (
        <section className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="p-5 sm:p-6">
            <p className="text-xs text-slate-500">Loyalty points</p>
            <p className="mt-2 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
              {currentUser.loyaltyPoints}
            </p>
            <p className="mt-1 text-xs text-teal-700 font-medium">
              {tierName(currentUser.loyaltyPoints)}
            </p>
          </div>
          <div className="p-5 sm:p-6">
            <p className="text-xs text-slate-500">Active bookings</p>
            <p className="mt-2 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
              {myActive.length} / 3
            </p>
            <p className="mt-1 text-xs text-slate-500">Max 3 concurrent stays</p>
          </div>
          <div className="p-5 sm:p-6">
            <p className="text-xs text-slate-500">Room discount</p>
            <p className="mt-2 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
              {myDiscount}%
            </p>
            <p className="mt-1 text-xs text-slate-500">Applied to room charge</p>
          </div>
          <div className="p-5 sm:p-6">
            <p className="text-xs text-slate-500">Lifetime spent</p>
            <p className="mt-2 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
              {formatUsd(mySpent)}
            </p>
            <p className="mt-1 text-xs text-slate-500">1 pt earned per $10 spent</p>
          </div>
        </section>
      ) : (
        <section className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="p-5 sm:p-6">
            <p className="text-xs text-slate-500">Rooms inventory</p>
            <p className="mt-2 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
              {db.rooms.length}
            </p>
            <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
              A:{availCount} · R:{reservedCount} · O:{occCount} · M:{maintCount}
            </p>
          </div>
          <div className="p-5 sm:p-6">
            <p className="text-xs text-slate-500">Occupancy rate</p>
            <p className="mt-2 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
              {occupancyPct.toFixed(1)}%
            </p>
            <p className="mt-1 text-xs text-amber-700 font-medium tabular-nums">
              {occCount} of {usable} usable rooms
            </p>
          </div>
          <div className="p-5 sm:p-6">
            <p className="text-xs text-slate-500">Settled revenue (incl. 15% VAT)</p>
            <p className="mt-2 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
              {formatUsd(totalRevenue)}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {checkedOutBookings.length} completed stay{checkedOutBookings.length !== 1 ? 's' : ''}
            </p>
          </div>
          <div className="p-5 sm:p-6">
            <p className="text-xs text-slate-500">Users &amp; feedback</p>
            <p className="mt-2 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
              {db.users.length}
            </p>
            <p className="mt-1 text-xs text-emerald-700 font-medium tabular-nums">
              Avg rating: {avgRating.toFixed(2)} / 5 ({db.feedbacks.length})
            </p>
          </div>
        </section>
      )}

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Cols: Guest active stays OR Staff Floor Board + Today's Movement */}
        <div className="lg:col-span-7 space-y-6">
          {isGuest ? (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">My Bookings</h2>
                <button
                  type="button"
                  onClick={() => onNavigate('bookings')}
                  className="text-xs font-medium text-teal-700 hover:underline"
                >
                  Book a room
                </button>
              </div>
              {myBookings.length === 0 ? (
                <div className="p-10 text-center space-y-2 text-xs text-slate-500">
                  <p className="text-sm font-medium text-slate-900">No bookings yet</p>
                  <p>Browse available rooms and reserve your first stay.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs text-slate-500">
                        <th className="py-2.5 pl-6 pr-3 font-medium">ID</th>
                        <th className="py-2.5 px-3 font-medium">Room</th>
                        <th className="py-2.5 px-3 font-medium">Check-in</th>
                        <th className="py-2.5 px-3 font-medium">Nights</th>
                        <th className="py-2.5 pl-3 pr-6 font-medium text-right">Estimate / Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {myBookings.map((b) => {
                        const amount =
                          b.status === BookingStatus.CheckedOut
                            ? b.totalBilled
                            : computeBill(b, myDiscount).total;
                        return (
                          <tr
                            key={b.id}
                            onClick={() => onOpenInvoice(b.id)}
                            className="hover:bg-slate-50 cursor-pointer"
                          >
                            <td className="py-3 pl-6 pr-3 font-mono text-slate-500">#{b.id}</td>
                            <td className="py-3 px-3 font-mono font-semibold text-slate-900">
                              {b.roomNumber}
                            </td>
                            <td className="py-3 px-3 font-mono text-slate-600">{b.checkInDate}</td>
                            <td className="py-3 px-3 font-mono text-slate-600">{b.nights}</td>
                            <td className="py-3 pl-3 pr-6 font-mono font-semibold text-slate-900 text-right tabular-nums">
                              {formatUsd(amount)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ) : (
            <>
              {/* Floor Status Board (roomBoard()) */}
              <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Room Status Board
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono">
                      A = Available · R = Reserved · O = Occupied · M = Maintenance
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('rooms')}
                    className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap"
                  >
                    Manage rooms
                  </button>
                </div>

                <div className="space-y-3">
                  {floors.map((floor) => {
                    const floorRooms = db.rooms
                      .filter((r) => Math.floor(r.number / 100) === floor)
                      .sort((a, b) => a.number - b.number);
                    return (
                      <div
                        key={floor}
                        className="flex flex-col sm:flex-row sm:items-center gap-2.5 pb-3 border-b border-slate-100 last:border-0 last:pb-0"
                      >
                        <span className="text-xs font-mono font-medium text-slate-500 w-20 shrink-0 tabular-nums">
                          Floor {String(floor).padStart(2, '0')}
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {floorRooms.map((r) => (
                            <button
                              key={r.number}
                              type="button"
                              onClick={() => onNavigate('rooms')}
                              title={`Room ${r.number} (${r.type}, $${r.price}/nt) — ${roomStatusName(r.status)}`}
                              className={`px-3 py-2 rounded-lg border font-mono text-xs tabular-nums transition-opacity hover:opacity-85 text-left ${tileStyle[r.status]}`}
                            >
                              <span className="font-semibold">
                                [{r.number}:{roomStatusChar(r.status)}]
                              </span>
                              <span className="ml-1.5 font-sans text-[11px] opacity-80">
                                {r.type}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Today's Arrivals, Departures & Overdue (todaysMovement() + overdueStays()) */}
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Today&apos;s Front-Desk Movement
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                      {td} · {arrivalsToday.length} arrival(s) · {departuresToday.length} departure(s) · {overdue.length} overdue
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('bookings')}
                    className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap"
                  >
                    Open bookings
                  </button>
                </div>

                <div className="divide-y divide-slate-100 text-xs">
                  {overdue.map((b) => {
                    const due = addDays(b.checkInDate, b.nights);
                    const days = dateDiffDays(due, td);
                    return (
                      <div
                        key={`od-${b.id}`}
                        className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-slate-50"
                      >
                        <div>
                          <span className="font-semibold text-red-700">Overdue ({days}d)</span>
                          <span className="text-slate-400 mx-1.5">·</span>
                          <span className="font-mono font-semibold text-slate-900">
                            Room {b.roomNumber}
                          </span>
                          <span className="text-slate-400 mx-1.5">·</span>
                          <span className="text-slate-800">{b.guest}</span>
                          <span className="text-slate-400 ml-1.5 font-mono">due {due}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenInvoice(b.id)}
                          className="text-teal-700 font-medium hover:underline whitespace-nowrap"
                        >
                          Check out
                        </button>
                      </div>
                    );
                  })}

                  {arrivalsToday.map((b) => (
                    <div
                      key={`ar-${b.id}`}
                      className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-slate-50"
                    >
                      <div>
                        <span className="font-semibold text-sky-700">
                          {b.checkInDate < td ? 'Late arrival' : 'Arrival'}
                        </span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="font-mono font-semibold text-slate-900">
                          Room {b.roomNumber}
                        </span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="text-slate-800">{b.guest}</span>
                        <span className="text-slate-400 ml-1.5 font-mono">
                          #{b.id} ({b.nights}n)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate('bookings')}
                        className="text-slate-800 font-medium hover:underline whitespace-nowrap"
                      >
                        Check in
                      </button>
                    </div>
                  ))}

                  {departuresToday.map((b) => (
                    <div
                      key={`dp-${b.id}`}
                      className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-slate-50"
                    >
                      <div>
                        <span className="font-semibold text-amber-700">Departure today</span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="font-mono font-semibold text-slate-900">
                          Room {b.roomNumber}
                        </span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="text-slate-800">{b.guest}</span>
                        <span className="text-slate-400 ml-1.5 font-mono">#{b.id}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenInvoice(b.id)}
                        className="text-teal-700 font-medium hover:underline whitespace-nowrap"
                      >
                        Invoice
                      </button>
                    </div>
                  ))}

                  {overdue.length === 0 &&
                    arrivalsToday.length === 0 &&
                    departuresToday.length === 0 && (
                      <p className="px-6 py-6 text-slate-500 text-center">
                        No arrivals, departures, or overdue stays scheduled for {td}.
                      </p>
                    )}
                </div>
              </section>
            </>
          )}
        </div>

        {/* Right 5 Cols: Role Demo Card + Recent Audit Log */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                4-Role Access Showcase
              </h2>
              <button
                type="button"
                onClick={onOpenAuth}
                className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap"
              >
                Switch role
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Your C program implements strict role-based dashboards with salted FNV-1a password hashing. Switch accounts anytime to demonstrate permissions:
            </p>
            <div className="divide-y divide-slate-100 text-xs pt-1">
              {[
                { role: 'Admin', count: '27 actions', user: 'admin / Admin@123' },
                { role: 'Manager', count: '22 actions', user: 'manager / Manager@123' },
                {
                  role: 'Receptionist',
                  count: '21 actions',
                  user: db.users.some((u) => u.username === 'kamal')
                    ? 'receptionist · kamal'
                    : 'receptionist / Reception@123',
                },
                {
                  role: 'Guest',
                  count: '12 actions',
                  user:
                    db.users.find((u) => u.role === UserRole.Guest)?.username ??
                    'Self-register',
                },
              ].map((r) => (
                <div key={r.role} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-900">{r.role}</span>
                    <span className="text-slate-400 mx-1.5">·</span>
                    <span className="text-slate-500">{r.count}</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500">{r.user}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Audit Log</h2>
                <p className="text-xs text-slate-500 font-mono">audit_log.csv</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(isGuest ? 'code' : 'reports')}
                className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap"
              >
                {isGuest ? 'View CSV' : 'Search logs'}
              </button>
            </div>
            <ul className="divide-y divide-slate-100 text-xs">
              {[...db.auditLogs]
                .reverse()
                .slice(0, 6)
                .map((log) => (
                  <li key={log.id} className="px-6 py-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-mono font-medium text-teal-700">
                        {log.username}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                        {log.loggedAt.slice(5)}
                      </span>
                    </div>
                    <p className="text-slate-600 mt-0.5">{log.action}</p>
                  </li>
                ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
