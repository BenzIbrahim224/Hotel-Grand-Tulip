import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import {
  BookingStatus,
  OrchidDatabase,
  PAYMENT_METHODS,
  ROOM_TYPES,
  RoomStatus,
  UserRole,
} from '../../types/orchid';
import { formatUsd, roleName, todayIso } from '../../utils/orchidLogic';

interface OrchidReportsViewProps {
  db: OrchidDatabase;
}

export function OrchidReportsView({ db }: OrchidReportsViewProps) {
  const td = todayIso();
  const [periodMode, setPeriodMode] = useState<'month' | 'day' | 'all'>('month');
  const [periodKey, setPeriodKey] = useState(td.slice(0, 7)); // YYYY-MM
  const [logQuery, setLogQuery] = useState('');

  const roomCounts = [0, 1, 2, 3].map(
    (s) => db.rooms.filter((r) => r.status === (s as RoomStatus)).length
  );
  const bookingCounts = [0, 1, 2, 3].map(
    (s) => db.bookings.filter((b) => b.status === (s as BookingStatus)).length
  );

  const usableRooms = db.rooms.length - roomCounts[RoomStatus.Maintenance];
  const occupancyPct = usableRooms > 0 ? (100 * roomCounts[RoomStatus.Occupied]) / usableRooms : 0;

  const completedAll = db.bookings.filter((b) => b.status === BookingStatus.CheckedOut);
  const totalRevenue = completedAll.reduce((s, b) => s + b.totalBilled, 0);
  const avgBill = completedAll.length > 0 ? totalRevenue / completedAll.length : 0;

  const revByType = useMemo(() => {
    const map = ROOM_TYPES.map((t) => {
      const sum = completedAll.reduce((acc, b) => {
        const room = db.rooms.find((r) => r.number === b.roomNumber);
        return room?.type === t ? acc + b.totalBilled : acc;
      }, 0);
      return { type: t, amount: sum };
    });
    const max = Math.max(1, ...map.map((m) => m.amount));
    return map.map((m) => ({ ...m, pct: Math.round((m.amount / max) * 100) }));
  }, [completedAll, db.rooms]);

  // revenueReport() by day (YYYY-MM-DD) or month (YYYY-MM)
  const periodBookings = useMemo(() => {
    if (periodMode === 'all') return completedAll;
    const key = periodKey.trim();
    if (!key) return completedAll;
    return completedAll.filter((b) => b.checkOutDate.startsWith(key));
  }, [completedAll, periodMode, periodKey]);

  const periodTotal = periodBookings.reduce((s, b) => s + b.totalBilled, 0);
  const periodServices = periodBookings.reduce((s, b) => s + b.serviceCharge, 0);
  const revByPayment = PAYMENT_METHODS.map((pm) => ({
    pm,
    amount: periodBookings
      .filter((b) => b.paymentMethod === pm)
      .reduce((s, b) => s + b.totalBilled, 0),
  }));

  // staffActivity() computed directly from audit_log.csv
  const staffSummary = useMemo(() => {
    const staff = db.users.filter(
      (u) => u.role === UserRole.Manager || u.role === UserRole.Receptionist
    );
    return staff.map((u) => {
      const mine = db.auditLogs.filter((l) => l.username === u.username);
      return {
        username: u.username,
        role: roleName(u.role),
        logins: mine.filter((l) => l.action === 'Logged in').length,
        checkIns: mine.filter(
          (l) => l.action.startsWith('Checked in') || l.action.startsWith('Walk-in')
        ).length,
        checkOuts: mine.filter((l) => l.action.startsWith('Checked out')).length,
        total: mine.length,
      };
    });
  }, [db.users, db.auditLogs]);

  // searchLogs()
  const filteredLogs = useMemo(() => {
    const q = logQuery.trim().toLowerCase();
    const rev = [...db.auditLogs].reverse();
    if (!q) return rev.slice(0, 200);
    return rev.filter((l) =>
      `${l.loggedAt} ${l.username} ${l.action}`.toLowerCase().includes(q)
    );
  }, [db.auditLogs, logQuery]);

  const roleCounts = [1, 2, 3, 4].map(
    (r) => db.users.filter((u) => u.role === (r as UserRole)).length
  );
  const disabledUsers = db.users.filter((u) => !u.active).length;

  return (
    <div className="space-y-6">
      {/* System Statistics Strip (systemStats()) */}
      <section className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs text-slate-500">Occupancy rate</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {occupancyPct.toFixed(1)}%
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            A:{roomCounts[0]} · R:{roomCounts[1]} · O:{roomCounts[2]} · M:{roomCounts[3]}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Total revenue (incl. 15% VAT)</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {formatUsd(totalRevenue)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            Avg bill: {formatUsd(avgBill)} ({completedAll.length} stays)
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Booking states</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {db.bookings.length}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            Res:{bookingCounts[0]} · In:{bookingCounts[1]} · Out:{bookingCounts[2]} · Can:{bookingCounts[3]}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">System records</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {db.users.length} users
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {roleCounts[0]}A · {roleCounts[1]}M · {roleCounts[2]}R · {roleCounts[3]}G ({disabledUsers} off)
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Revenue Report by Day/Month (revenueReport()) */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Revenue Report (Day / Month)
              </h2>
              <p className="text-xs text-slate-500 font-mono">revenueReport()</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex p-0.5 bg-slate-100 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setPeriodMode('day');
                    setPeriodKey(td);
                  }}
                  className={`px-2.5 py-1 rounded-md font-medium ${
                    periodMode === 'day' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Day
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPeriodMode('month');
                    setPeriodKey(td.slice(0, 7));
                  }}
                  className={`px-2.5 py-1 rounded-md font-medium ${
                    periodMode === 'month' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Month
                </button>
                <button
                  type="button"
                  onClick={() => setPeriodMode('all')}
                  className={`px-2.5 py-1 rounded-md font-medium ${
                    periodMode === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  All
                </button>
              </div>
              {periodMode !== 'all' && (
                <input
                  type={periodMode === 'day' ? 'date' : 'month'}
                  value={periodKey}
                  onChange={(e) => setPeriodKey(e.target.value)}
                  className="px-2.5 py-1 text-xs font-mono border border-slate-300 rounded-lg"
                />
              )}
            </div>
          </div>

          {periodBookings.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500">
              No completed stays in period {periodKey}.
            </p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs text-slate-500">
                      <th className="py-2 pl-6 pr-2 font-medium">ID</th>
                      <th className="py-2 px-2 font-medium">Room</th>
                      <th className="py-2 px-2 font-medium">Guest</th>
                      <th className="py-2 px-2 font-medium">Check-out</th>
                      <th className="py-2 px-2 font-medium">Payment</th>
                      <th className="py-2 pl-2 pr-6 font-medium text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {periodBookings.map((b) => (
                      <tr key={b.id}>
                        <td className="py-2.5 pl-6 pr-2 font-mono text-slate-500">#{b.id}</td>
                        <td className="py-2.5 px-2 font-mono font-semibold text-slate-900">
                          {b.roomNumber}
                        </td>
                        <td className="py-2.5 px-2 font-mono text-slate-700">{b.guest}</td>
                        <td className="py-2.5 px-2 font-mono text-slate-600 tabular-nums">
                          {b.checkOutDate}
                        </td>
                        <td className="py-2.5 px-2 text-slate-600">{b.paymentMethod}</td>
                        <td className="py-2.5 pl-2 pr-6 font-mono font-semibold text-slate-900 text-right tabular-nums">
                          {formatUsd(b.totalBilled)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/60 space-y-2 text-xs">
                <div className="flex flex-wrap justify-between gap-2 font-mono tabular-nums text-slate-800">
                  <span>
                    Stays: {periodBookings.length} · Services sold: {formatUsd(periodServices)}
                  </span>
                  <span className="font-semibold">
                    Period Total: {formatUsd(periodTotal)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono text-slate-500 tabular-nums">
                  {revByPayment.map((p) => (
                    <span key={p.pm}>
                      {p.pm}: {formatUsd(p.amount)}
                    </span>
                  ))}
                </div>
              </div>
            </>
          )}
        </section>

        {/* Right 5 Cols: Revenue by Room Type + Staff Activity */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Revenue by Room Type
              </h2>
              <p className="text-xs text-slate-500 font-mono">showReport()</p>
            </div>
            <div className="space-y-3.5">
              {revByType.map((row) => (
                <div key={row.type} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-800">{row.type}</span>
                    <span className="font-mono text-slate-900 tabular-nums">
                      {formatUsd(row.amount)}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-700 rounded-full"
                      style={{ width: `${row.amount > 0 ? Math.max(4, row.pct) : 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">
                Staff Activity Summary
              </h2>
              <p className="text-xs text-slate-500 font-mono">
                staffActivity() · parsed from audit_log.csv
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-slate-500">
                    <th className="py-2 pl-6 pr-2 font-medium">Staff</th>
                    <th className="py-2 px-2 font-medium text-right">Logins</th>
                    <th className="py-2 px-2 font-medium text-right">In</th>
                    <th className="py-2 px-2 font-medium text-right">Out</th>
                    <th className="py-2 pl-2 pr-6 font-medium text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {staffSummary.map((s) => (
                    <tr key={s.username}>
                      <td className="py-2.5 pl-6 pr-2">
                        <span className="font-semibold text-slate-900">{s.username}</span>
                        <span className="block font-sans text-[11px] text-slate-500">
                          {s.role}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-700">{s.logins}</td>
                      <td className="py-2.5 px-2 text-right text-slate-700">{s.checkIns}</td>
                      <td className="py-2.5 px-2 text-right text-slate-700">{s.checkOuts}</td>
                      <td className="py-2.5 pl-2 pr-6 text-right font-semibold text-slate-900">
                        {s.total}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>

      {/* Audit Log Search (viewLogs() & searchLogs()) */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Audit Log ({filteredLogs.length} of {db.auditLogs.length} entries)
            </h2>
            <p className="text-xs text-slate-500 font-mono">
              audit_log.csv · viewLogs() / searchLogs()
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={logQuery}
              onChange={(e) => setLogQuery(e.target.value)}
              placeholder="Search user, action, date..."
              className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>
        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 font-mono text-xs">
          {filteredLogs.length === 0 ? (
            <p className="p-8 text-center font-sans text-slate-500">
              No matching audit entries.
            </p>
          ) : (
            filteredLogs.map((l) => (
              <div
                key={l.id}
                className="px-6 py-2.5 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 hover:bg-slate-50"
              >
                <span className="text-slate-400 tabular-nums shrink-0">[{l.loggedAt}]</span>
                <span className="text-teal-700 font-medium w-28 shrink-0 truncate">
                  {l.username}
                </span>
                <span className="text-slate-700 font-sans">{l.action}</span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
