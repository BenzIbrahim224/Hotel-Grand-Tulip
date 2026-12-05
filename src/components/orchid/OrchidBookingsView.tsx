import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import {
  BookingRecord,
  BookingStatus,
  MAX_ACTIVE_BOOKINGS_PER_GUEST,
  RoomRecord,
  RoomStatus,
  UserRecord,
  UserRole,
  VAT_RATE,
} from '../../types/orchid';
import {
  addDays,
  bookingStatusName,
  dateDiffDays,
  formatUsd,
  todayIso,
} from '../../utils/orchidLogic';

interface OrchidBookingsViewProps {
  rooms: RoomRecord[];
  bookings: BookingRecord[];
  users: UserRecord[];
  currentUser: UserRecord;
  draftBooking: { roomNumber: number | null; walkIn: boolean } | null;
  onClearDraft: () => void;
  onCreateBooking: (payload: {
    guest: string;
    roomNumber: number;
    nights: number;
    checkInDate: string;
    walkIn: boolean;
  }) => { ok: boolean; error?: string };
  onCheckInReservation: (bookingId: number) => void;
  onCancelReservation: (bookingId: number) => void;
  onExtendStay: (bookingId: number, extraNights: number) => void;
  onTransferRoom: (bookingId: number, newRoomNumber: number) => void;
  onOpenInvoice: (bookingId: number) => void;
}

type BookingTab = 'all' | 'reserved' | 'checkedin' | 'today' | 'overdue' | 'checkedout';

const STATUS_STYLE: Record<BookingStatus, string> = {
  [BookingStatus.Reserved]: 'text-sky-700 font-medium',
  [BookingStatus.CheckedIn]: 'text-amber-700 font-medium',
  [BookingStatus.CheckedOut]: 'text-emerald-700 font-medium',
  [BookingStatus.Cancelled]: 'text-slate-400',
};

export function OrchidBookingsView({
  rooms,
  bookings,
  users,
  currentUser,
  draftBooking,
  onClearDraft,
  onCreateBooking,
  onCheckInReservation,
  onCancelReservation,
  onExtendStay,
  onTransferRoom,
  onOpenInvoice,
}: OrchidBookingsViewProps) {
  const td = todayIso();
  const isGuest = currentUser.role === UserRole.Guest;
  const canOperateDesk =
    currentUser.role === UserRole.Admin || currentUser.role === UserRole.Receptionist;

  const [tab, setTab] = useState<BookingTab>('all');
  const [query, setQuery] = useState('');

  // Create Booking Modal
  const [modalOpen, setModalOpen] = useState(false);
  const activeGuests = useMemo(
    () => users.filter((u) => u.role === UserRole.Guest && u.active),
    [users]
  );
  const availableRooms = useMemo(
    () =>
      rooms
        .filter((r) => r.status === RoomStatus.Available)
        .sort((a, b) => a.number - b.number),
    [rooms]
  );

  const [walkIn, setWalkIn] = useState(false);
  const [guestName, setGuestName] = useState(
    isGuest ? currentUser.username : (activeGuests[0]?.username ?? '')
  );
  const [roomNo, setRoomNo] = useState<number>(availableRooms[0]?.number ?? 0);
  const [nights, setNights] = useState(2);
  const [checkInDate, setCheckInDate] = useState(td);
  const [formErr, setFormErr] = useState<string | null>(null);

  // Extend Stay Modal
  const [extendTarget, setExtendTarget] = useState<BookingRecord | null>(null);
  const [extraNights, setExtraNights] = useState(1);

  // Transfer Room Modal
  const [transferTarget, setTransferTarget] = useState<BookingRecord | null>(null);
  const [transferRoomNo, setTransferRoomNo] = useState<number>(
    availableRooms[0]?.number ?? 0
  );

  useEffect(() => {
    if (draftBooking) {
      setWalkIn(isGuest ? false : draftBooking.walkIn);
      if (draftBooking.roomNumber) setRoomNo(draftBooking.roomNumber);
      else if (availableRooms[0]) setRoomNo(availableRooms[0].number);
      setGuestName(isGuest ? currentUser.username : (activeGuests[0]?.username ?? ''));
      setCheckInDate(td);
      setFormErr(null);
      setModalOpen(true);
      onClearDraft();
    }
  }, [draftBooking, availableRooms, activeGuests, isGuest, currentUser.username, td, onClearDraft]);

  const scopedBookings = useMemo(() => {
    const base = isGuest
      ? bookings.filter((b) => b.guest === currentUser.username)
      : bookings;
    return [...base].sort((a, b) => b.id - a.id);
  }, [bookings, isGuest, currentUser.username]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedBookings.filter((b) => {
      const expectedOut = addDays(b.checkInDate, b.nights);
      if (tab === 'reserved' && b.status !== BookingStatus.Reserved) return false;
      if (tab === 'checkedin' && b.status !== BookingStatus.CheckedIn) return false;
      if (tab === 'checkedout' && b.status !== BookingStatus.CheckedOut) return false;
      if (tab === 'today') {
        const isArr = b.status === BookingStatus.Reserved && b.checkInDate <= td;
        const isDep = b.status === BookingStatus.CheckedIn && expectedOut === td;
        if (!isArr && !isDep) return false;
      }
      if (tab === 'overdue') {
        if (b.status !== BookingStatus.CheckedIn || expectedOut >= td) return false;
      }
      if (q) {
        return (
          b.guest.toLowerCase().includes(q) ||
          String(b.id).includes(q) ||
          String(b.roomNumber).includes(q)
        );
      }
      return true;
    });
  }, [scopedBookings, tab, query, td]);

  const chosenRoom = availableRooms.find((r) => r.number === roomNo) ?? null;
  const estBase = (chosenRoom?.price ?? 0) * nights;
  const estWithVat = estBase * (1 + VAT_RATE);

  const activeCountForGuest = bookings.filter(
    (b) =>
      b.guest === guestName &&
      (b.status === BookingStatus.Reserved || b.status === BookingStatus.CheckedIn)
  ).length;

  const handleSubmitNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chosenRoom) {
      setFormErr('No available room selected.');
      return;
    }
    if (!walkIn && checkInDate < td) {
      setFormErr('Reservation date cannot be in the past.');
      return;
    }
    const res = onCreateBooking({
      guest: isGuest ? currentUser.username : guestName,
      roomNumber: chosenRoom.number,
      nights,
      checkInDate: walkIn ? td : checkInDate,
      walkIn: isGuest ? false : walkIn,
    });
    if (!res.ok) {
      setFormErr(res.error ?? 'Could not create booking.');
      return;
    }
    setModalOpen(false);
    setFormErr(null);
  };

  const overdueCount = scopedBookings.filter(
    (b) => b.status === BookingStatus.CheckedIn && addDays(b.checkInDate, b.nights) < td
  ).length;

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto self-start">
          {(
            [
              { id: 'all', label: `All (${scopedBookings.length})` },
              {
                id: 'reserved',
                label: `Reserved (${scopedBookings.filter((b) => b.status === BookingStatus.Reserved).length})`,
              },
              {
                id: 'checkedin',
                label: `Checked-In (${scopedBookings.filter((b) => b.status === BookingStatus.CheckedIn).length})`,
              },
              ...(!isGuest
                ? [
                    { id: 'today' as const, label: "Today's Movement" },
                    { id: 'overdue' as const, label: `Overdue (${overdueCount})` },
                  ]
                : []),
              {
                id: 'checkedout',
                label: `Completed (${scopedBookings.filter((b) => b.status === BookingStatus.CheckedOut).length})`,
              },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                tab === t.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-52">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search ID, room, guest..."
              className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-teal-600 focus:outline-none"
            />
          </div>
          {(isGuest || canOperateDesk) && (
            <button
              type="button"
              disabled={availableRooms.length === 0}
              onClick={() => {
                setRoomNo(availableRooms[0]?.number ?? 0);
                setGuestName(isGuest ? currentUser.username : (activeGuests[0]?.username ?? ''));
                setWalkIn(false);
                setCheckInDate(td);
                setFormErr(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              {isGuest ? 'Book a Room' : 'New Booking / Walk-In'}
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-xs text-slate-500">
          No bookings found for this view.
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs text-slate-500">
                  <th className="py-2.5 pl-6 pr-3 font-medium">ID</th>
                  <th className="py-2.5 px-3 font-medium">Room</th>
                  <th className="py-2.5 px-3 font-medium">Guest</th>
                  <th className="py-2.5 px-3 font-medium">Stay Dates</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-3 font-medium text-right">Services</th>
                  <th className="py-2.5 px-3 font-medium text-right">Billed</th>
                  <th className="py-2.5 pl-3 pr-6 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((b) => {
                  const expectedOut = addDays(b.checkInDate, b.nights);
                  const isOverdue =
                    b.status === BookingStatus.CheckedIn && expectedOut < td;
                  const isLateArr =
                    b.status === BookingStatus.Reserved && b.checkInDate < td;
                  const daysLate = isOverdue ? dateDiffDays(expectedOut, td) : 0;

                  return (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="py-3 pl-6 pr-3 font-mono text-slate-500 tabular-nums">
                        #{b.id}
                      </td>
                      <td className="py-3 px-3 font-mono whitespace-nowrap">
                        <span className="font-semibold text-slate-900">{b.roomNumber}</span>
                        <span className="text-slate-400 ml-1.5">
                          (${b.rate}/nt)
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-800 whitespace-nowrap">
                        {b.guest}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {b.checkInDate} → {b.checkOutDate || expectedOut} ({b.nights}n)
                        {isOverdue && (
                          <span className="ml-2 text-red-700 font-sans font-medium">
                            · {daysLate}d overdue
                          </span>
                        )}
                        {isLateArr && (
                          <span className="ml-2 text-amber-700 font-sans font-medium">
                            · late arrival
                          </span>
                        )}
                      </td>
                      <td className={`py-3 px-3 whitespace-nowrap ${STATUS_STYLE[b.status]}`}>
                        {bookingStatusName(b.status)}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-700 text-right tabular-nums">
                        {formatUsd(b.serviceCharge)}
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold text-slate-900 text-right tabular-nums">
                        {b.status === BookingStatus.CheckedOut
                          ? formatUsd(b.totalBilled)
                          : '—'}
                      </td>
                      <td className="py-3 pl-3 pr-6 text-right whitespace-nowrap space-x-2.5">
                        {b.status === BookingStatus.Reserved && canOperateDesk && (
                          <button
                            type="button"
                            onClick={() => onCheckInReservation(b.id)}
                            className="text-teal-700 font-medium hover:underline"
                          >
                            Check In
                          </button>
                        )}
                        {b.status === BookingStatus.Reserved &&
                          (canOperateDesk || b.guest === currentUser.username) && (
                            <button
                              type="button"
                              onClick={() => onCancelReservation(b.id)}
                              className="text-red-700 hover:underline"
                            >
                              Cancel
                            </button>
                          )}
                        {b.status === BookingStatus.CheckedIn && (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenInvoice(b.id)}
                              className="text-teal-700 font-medium hover:underline"
                            >
                              {isGuest ? 'Bill / Order' : 'Bill / Out'}
                            </button>
                            {canOperateDesk && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setExtendTarget(b);
                                    setExtraNights(1);
                                  }}
                                  className="text-slate-700 hover:underline"
                                >
                                  Extend
                                </button>
                                <button
                                  type="button"
                                  disabled={availableRooms.length === 0}
                                  onClick={() => {
                                    setTransferTarget(b);
                                    setTransferRoomNo(availableRooms[0]?.number ?? 0);
                                  }}
                                  className="text-slate-700 hover:underline disabled:opacity-40"
                                >
                                  Transfer
                                </button>
                              </>
                            )}
                          </>
                        )}
                        {b.status === BookingStatus.CheckedOut && (
                          <button
                            type="button"
                            onClick={() => onOpenInvoice(b.id)}
                            className="text-slate-700 font-medium hover:underline"
                          >
                            Reprint Invoice
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Booking / Walk-In Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSubmitNew}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {walkIn ? 'Walk-In Check-In' : 'New Room Reservation'}
                </h3>
                <p className="text-slate-500 font-mono">
                  makeBooking(guest, {walkIn ? 'true' : 'false'}, actor)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!isGuest && (
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setWalkIn(false)}
                  className={`py-1.5 rounded-md font-medium ${
                    !walkIn ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Reservation (RS_RESERVED)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWalkIn(true);
                    setCheckInDate(td);
                  }}
                  className={`py-1.5 rounded-md font-medium ${
                    walkIn ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Walk-In Check-In (RS_OCCUPIED)
                </button>
              </div>
            )}

            <div className="space-y-3">
              {!isGuest && (
                <div>
                  <label className="block text-slate-600 mb-1">
                    Active Guest Account ({activeCountForGuest}/{MAX_ACTIVE_BOOKINGS_PER_GUEST} active)
                  </label>
                  <select
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                  >
                    {activeGuests.map((g) => (
                      <option key={g.username} value={g.username}>
                        {g.username} ({g.loyaltyPoints} pts · {g.phone})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-slate-600 mb-1">Available Room</label>
                <select
                  required
                  value={roomNo}
                  onChange={(e) => setRoomNo(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {availableRooms.map((r) => (
                    <option key={r.number} value={r.number}>
                      Room {r.number} — {r.type} ({r.capacity} beds) · {formatUsd(r.price)}/night
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">Check-in Date</label>
                  <input
                    type="date"
                    min={td}
                    disabled={walkIn}
                    value={walkIn ? td : checkInDate}
                    onChange={(e) => setCheckInDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Nights (1–30)</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    required
                    value={nights}
                    onChange={(e) =>
                      setNights(Math.max(1, Math.min(30, Number(e.target.value) || 1)))
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {chosenRoom && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1 font-mono tabular-nums">
                  <p className="text-slate-800">
                    Room {chosenRoom.number} ({chosenRoom.type}) |{' '}
                    {walkIn ? td : checkInDate} →{' '}
                    {addDays(walkIn ? td : checkInDate, nights)} | {nights} night(s)
                  </p>
                  <p className="text-slate-600">
                    Estimated: {formatUsd(estBase)} + 15% VAT ={' '}
                    <span className="font-semibold text-slate-900">
                      {formatUsd(estWithVat)}
                    </span>
                  </p>
                </div>
              )}
            </div>

            {formErr && <p className="text-red-700 font-medium">{formErr}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-slate-700 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-white bg-slate-900 rounded-lg hover:bg-slate-800 font-medium"
              >
                {walkIn ? 'Confirm Walk-In Check-In' : 'Confirm Reservation'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Extend Stay Modal (extendStay(): 1-14 nights, max 60 total) */}
      {extendTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setExtendTarget(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onExtendStay(extendTarget.id, extraNights);
              setExtendTarget(null);
            }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-sm p-6 space-y-4 text-xs"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Extend Stay — Booking #{extendTarget.id}
            </h3>
            <p className="text-slate-600">
              Guest <span className="font-mono">{extendTarget.guest}</span> in Room{' '}
              <span className="font-mono">{extendTarget.roomNumber}</span> (currently{' '}
              {extendTarget.nights} nights, max 60 total).
            </p>
            <div>
              <label className="block text-slate-600 mb-1">Extra nights (1–14)</label>
              <input
                type="number"
                min={1}
                max={Math.min(14, 60 - extendTarget.nights)}
                value={extraNights}
                onChange={(e) =>
                  setExtraNights(Math.max(1, Math.min(14, Number(e.target.value) || 1)))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </div>
            <p className="font-mono text-slate-700">
              New check-out:{' '}
              {addDays(extendTarget.checkInDate, extendTarget.nights + extraNights)} (
              {extendTarget.nights + extraNights} nights)
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setExtendTarget(null)}
                className="px-3.5 py-2 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-white bg-slate-900 rounded-lg font-medium"
              >
                Extend Stay
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Change Room / Transfer Modal (changeRoom()) */}
      {transferTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setTransferTarget(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onTransferRoom(transferTarget.id, transferRoomNo);
              setTransferTarget(null);
            }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4 text-xs"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Transfer Room — Booking #{transferTarget.id}
            </h3>
            <p className="text-slate-600">
              Move <span className="font-mono">{transferTarget.guest}</span> from Room{' '}
              <span className="font-mono">{transferTarget.roomNumber}</span>. Per{' '}
              <span className="font-mono">changeRoom()</span>, the new nightly rate applies to the full stay.
            </p>
            <div>
              <label className="block text-slate-600 mb-1">New Available Room</label>
              <select
                value={transferRoomNo}
                onChange={(e) => setTransferRoomNo(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {availableRooms.map((r) => (
                  <option key={r.number} value={r.number}>
                    Room {r.number} ({r.type}) — {formatUsd(r.price)}/night
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTransferTarget(null)}
                className="px-3.5 py-2 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-white bg-slate-900 rounded-lg font-medium"
              >
                Confirm Transfer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
