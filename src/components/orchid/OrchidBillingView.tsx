import React, { useMemo, useState } from 'react';
import { Check, Copy, Plus, Printer } from 'lucide-react';
import {
  BookingRecord,
  BookingStatus,
  HOTEL_DISPLAY_NAME,
  HOTEL_NAME,
  OrderRecord,
  PAYMENT_METHODS,
  PaymentMethodName,
  SERVICE_MENU,
  UserRecord,
  UserRole,
} from '../../types/orchid';
import {
  computeBill,
  discountForPoints,
  formatCInvoice,
  formatUsd,
  tierShort,
} from '../../utils/orchidLogic';

interface OrchidBillingViewProps {
  bookings: BookingRecord[];
  orders: OrderRecord[];
  users: UserRecord[];
  currentUser: UserRecord;
  selectedBookingId: number | null;
  onSelectBooking: (id: number) => void;
  onAddOrder: (bookingId: number, itemName: string, unitPrice: number, qty: number) => void;
  onCheckOut: (bookingId: number, paymentMethod: PaymentMethodName) => void;
  onNotify: (msg: string) => void;
}

export function OrchidBillingView({
  bookings,
  orders,
  users,
  currentUser,
  selectedBookingId,
  onSelectBooking,
  onAddOrder,
  onCheckOut,
  onNotify,
}: OrchidBillingViewProps) {
  const isGuest = currentUser.role === UserRole.Guest;
  const canCheckout =
    currentUser.role === UserRole.Admin || currentUser.role === UserRole.Receptionist;

  const [listTab, setListTab] = useState<'active' | 'paid'>('active');
  const [viewFormat, setViewFormat] = useState<'folio' | 'ascii'>('folio');
  const [selectedItemIdx, setSelectedItemIdx] = useState(0);
  const [qty, setQty] = useState(1);
  const [payMethod, setPayMethod] = useState<PaymentMethodName>('Card');
  const [copied, setCopied] = useState(false);

  const scopedBookings = useMemo(() => {
    const base = isGuest
      ? bookings.filter((b) => b.guest === currentUser.username)
      : bookings;
    return base.filter(
      (b) => b.status === BookingStatus.CheckedIn || b.status === BookingStatus.CheckedOut
    );
  }, [bookings, isGuest, currentUser.username]);

  const activeList = useMemo(
    () =>
      scopedBookings
        .filter((b) => b.status === BookingStatus.CheckedIn)
        .sort((a, b) => b.id - a.id),
    [scopedBookings]
  );
  const paidList = useMemo(
    () =>
      scopedBookings
        .filter((b) => b.status === BookingStatus.CheckedOut)
        .sort((a, b) => b.id - a.id),
    [scopedBookings]
  );

  const visibleList = listTab === 'active' ? activeList : paidList;

  const current = useMemo(() => {
    if (selectedBookingId) {
      const hit = scopedBookings.find((b) => b.id === selectedBookingId);
      if (hit) return hit;
    }
    return activeList[0] ?? paidList[0] ?? null;
  }, [scopedBookings, selectedBookingId, activeList, paidList]);

  const guestUser = current ? users.find((u) => u.username === current.guest) : undefined;
  const isFinal = current?.status === BookingStatus.CheckedOut;
  const discountPct = current
    ? isFinal
      ? current.discountApplied
      : guestUser
        ? discountForPoints(guestUser.loyaltyPoints)
        : 0
    : 0;

  const bill = current ? computeBill(current, discountPct) : null;
  const bookingOrders = useMemo(
    () => (current ? orders.filter((o) => o.bookingId === current.id) : []),
    [orders, current]
  );
  const earnedPreview = bill ? Math.floor(bill.total / 10) : 0;

  const asciiText = useMemo(
    () => (current && bill ? formatCInvoice(current, bill, orders, Boolean(isFinal)) : ''),
    [current, bill, orders, isFinal]
  );

  const handleOrderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!current || current.status !== BookingStatus.CheckedIn) return;
    const item = SERVICE_MENU[selectedItemIdx];
    if (!item) return;
    onAddOrder(current.id, item.name, item.price, Math.max(1, Math.min(20, qty)));
    setQty(1);
  };

  const handleCopyAscii = async () => {
    try {
      await navigator.clipboard.writeText(asciiText);
      setCopied(true);
      onNotify('Copied C console invoice output.');
      setTimeout(() => setCopied(false), 1600);
    } catch {
      onNotify('Clipboard unavailable.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left List */}
      <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
        <div className="p-4 border-b border-slate-200 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">
            {isGuest ? 'My Bills & Receipts' : 'Stays & Invoices'}
          </h2>
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setListTab('active')}
              className={`py-1.5 text-xs font-medium rounded-md tabular-nums ${
                listTab === 'active'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              Checked-In ({activeList.length})
            </button>
            <button
              type="button"
              onClick={() => setListTab('paid')}
              className={`py-1.5 text-xs font-medium rounded-md tabular-nums ${
                listTab === 'paid'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              Final Paid ({paidList.length})
            </button>
          </div>
        </div>

        {visibleList.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-500">
            No {listTab === 'active' ? 'active stays' : 'completed invoices'} yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
            {visibleList.map((b) => {
              const u = users.find((x) => x.username === b.guest);
              const pct =
                b.status === BookingStatus.CheckedOut
                  ? b.discountApplied
                  : u
                    ? discountForPoints(u.loyaltyPoints)
                    : 0;
              const amt =
                b.status === BookingStatus.CheckedOut
                  ? b.totalBilled
                  : computeBill(b, pct).total;
              const selected = current?.id === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onSelectBooking(b.id)}
                  className={`w-full text-left px-4 py-3.5 transition-colors ${
                    selected ? 'bg-slate-900 text-white' : 'hover:bg-slate-50 text-slate-900'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold truncate">{b.guest}</span>
                    <span className="font-mono font-semibold tabular-nums shrink-0">
                      {formatUsd(amt)}
                    </span>
                  </div>
                  <p
                    className={`text-[11px] font-mono mt-0.5 tabular-nums ${
                      selected ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    #{b.id} · Room {b.roomNumber} · {b.nights}n
                    {pct > 0 ? ` · ${pct}% disc.` : ''}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </aside>

      {/* Right Invoice Workspace */}
      <div className="lg:col-span-8 space-y-5">
        {!current || !bill ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-xs text-slate-500">
            Select a checked-in or completed booking to view its bill.
          </div>
        ) : (
          <>
            {/* Top Format & Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 no-print">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                <button
                  type="button"
                  onClick={() => setViewFormat('folio')}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    viewFormat === 'folio'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Formatted Invoice
                </button>
                <button
                  type="button"
                  onClick={() => setViewFormat('ascii')}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    viewFormat === 'ascii'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  C printInvoice() Output
                </button>
              </div>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Invoice
              </button>
            </div>

            {viewFormat === 'folio' ? (
              <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6 print-only-panel">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200">
                  <div>
                    <h2 className="text-xl font-semibold text-slate-900 tracking-tight">
                      {HOTEL_DISPLAY_NAME}
                    </h2>
                    <p className="text-xs text-slate-500 font-mono mt-1">{HOTEL_NAME}</p>
                  </div>
                  <div className="sm:text-right">
                    <p className="text-sm font-semibold font-mono text-slate-900 tabular-nums">
                      Booking #{current.id}
                    </p>
                    <p
                      className={`text-xs font-medium mt-0.5 ${
                        isFinal ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {isFinal
                        ? `FINAL INVOICE · Paid via ${current.paymentMethod}`
                        : 'CURRENT BILL (ESTIMATE)'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1">
                    <p className="text-slate-500">Guest Account</p>
                    <p className="text-sm font-semibold font-mono text-slate-900">
                      {current.guest}
                    </p>
                    {guestUser && (
                      <>
                        <p className="text-slate-600">
                          {guestUser.email} · {guestUser.phone}
                        </p>
                        <p className="text-teal-700 font-medium tabular-nums">
                          {guestUser.loyaltyPoints} pts · {tierShort(guestUser.loyaltyPoints)} tier ({discountPct}% room discount)
                        </p>
                      </>
                    )}
                  </div>
                  <div className="space-y-1 sm:text-right font-mono tabular-nums">
                    <p className="text-slate-500 font-sans">Stay Details</p>
                    <p className="text-sm font-semibold text-slate-900">
                      Room {current.roomNumber} · {current.nights} night(s)
                    </p>
                    <p className="text-slate-600">Check-in: {current.checkInDate}</p>
                    {isFinal && (
                      <p className="text-slate-600">Check-out: {current.checkOutDate}</p>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="border-y border-slate-200 bg-slate-50/70 text-left text-xs text-slate-500">
                        <th className="py-2.5 px-2 font-medium">Item</th>
                        <th className="py-2.5 px-2 font-medium text-right">Qty</th>
                        <th className="py-2.5 px-2 font-medium text-right">Unit Price</th>
                        <th className="py-2.5 px-2 font-medium text-right">Line Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      <tr>
                        <td className="py-3 px-2 font-medium text-slate-900">
                          Room {current.roomNumber} Accommodation
                        </td>
                        <td className="py-3 px-2 font-mono text-slate-600 text-right tabular-nums">
                          {current.nights} nt
                        </td>
                        <td className="py-3 px-2 font-mono text-slate-600 text-right tabular-nums">
                          {formatUsd(current.rate)}
                        </td>
                        <td className="py-3 px-2 font-mono font-medium text-slate-900 text-right tabular-nums">
                          {formatUsd(bill.room)}
                        </td>
                      </tr>
                      {bookingOrders.map((o) => (
                        <tr key={o.id}>
                          <td className="py-2.5 px-2 text-slate-800">{o.item}</td>
                          <td className="py-2.5 px-2 font-mono text-slate-600 text-right tabular-nums">
                            x{o.qty}
                          </td>
                          <td className="py-2.5 px-2 font-mono text-slate-600 text-right tabular-nums">
                            {formatUsd(o.unitPrice)}
                          </td>
                          <td className="py-2.5 px-2 font-mono text-slate-800 text-right tabular-nums">
                            {formatUsd(o.qty * o.unitPrice)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row justify-between gap-6">
                  <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
                    Matches <span className="font-mono text-slate-700">computeBill()</span>: loyalty discount applies to room tariff only; 15% VAT is calculated on <span className="font-mono">(room - discount + services)</span>.
                  </p>
                  <div className="sm:w-72 space-y-2 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>Room subtotal</span>
                      <span className="font-mono tabular-nums">{formatUsd(bill.room)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Services subtotal ({bookingOrders.length} orders)</span>
                      <span className="font-mono tabular-nums">{formatUsd(bill.services)}</span>
                    </div>
                    {bill.discount > 0 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>Loyalty discount ({bill.discountPct}% of room)</span>
                        <span className="font-mono tabular-nums">
                          -{formatUsd(bill.discount)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between text-slate-600">
                      <span>VAT (15%)</span>
                      <span className="font-mono tabular-nums">{formatUsd(bill.vat)}</span>
                    </div>
                    <div className="flex justify-between pt-3 border-t border-slate-200 text-base font-semibold text-slate-900">
                      <span>TOTAL</span>
                      <span className="font-mono tabular-nums">{formatUsd(bill.total)}</span>
                    </div>
                    {!isFinal && (
                      <p className="text-[11px] text-teal-700 text-right font-mono tabular-nums">
                        +{earnedPreview} loyalty pts earned on checkout
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden print-only-panel">
                <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs font-mono no-print">
                  <span className="text-slate-200">
                    printInvoice(&amp;bookings[bi], &amp;bill, {isFinal ? 'true' : 'false'})
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyAscii}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-slate-200 border border-slate-700 rounded hover:bg-slate-800"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="p-6 font-mono text-xs text-emerald-200 leading-6 overflow-x-auto terminal-scroll">
                  {asciiText}
                </pre>
              </div>
            )}

            {/* 9-Item Room Service Menu (orders.csv) */}
            {!isFinal && (canCheckout || current.guest === currentUser.username) && (
              <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 no-print">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Order Room Service &amp; Extras (serviceMenu[9])
                  </h3>
                  <span className="text-xs font-mono text-slate-500">
                    Appends to orders.csv
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {SERVICE_MENU.map((item) => (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => onAddOrder(current.id, item.name, item.price, 1)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 tabular-nums whitespace-nowrap"
                    >
                      <Plus className="h-3 w-3 text-teal-700" />
                      {item.name} (${item.price.toFixed(2)})
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={handleOrderSubmit}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-3 border-t border-slate-100 text-xs"
                >
                  <select
                    value={selectedItemIdx}
                    onChange={(e) => setSelectedItemIdx(Number(e.target.value))}
                    aria-label="Service item"
                    className="sm:col-span-7 px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {SERVICE_MENU.map((item, idx) => (
                      <option key={item.name} value={idx}>
                        {idx + 1}. {item.name} — ${item.price.toFixed(2)}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={qty}
                    onChange={(e) =>
                      setQty(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
                    }
                    aria-label="Quantity"
                    className="sm:col-span-2 px-3 py-2 font-mono tabular-nums border border-slate-300 rounded-lg text-center"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-3 px-3 py-2 font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap"
                  >
                    Add Qty ({formatUsd(SERVICE_MENU[selectedItemIdx].price * qty)})
                  </button>
                </form>
              </section>
            )}

            {/* Check-Out Payment Settlement Box */}
            {!isFinal && canCheckout && (
              <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Check-Out &amp; Payment Settlement
                  </h3>
                  <p className="text-xs text-slate-500">
                    Frees Room {current.roomNumber}, archives total ({formatUsd(bill.total)}), and awards{' '}
                    <span className="font-mono text-teal-700 font-medium">
                      +{earnedPreview} loyalty pts
                    </span>
                    .
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <select
                    aria-label="Payment method"
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as PaymentMethodName)}
                    className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white"
                  >
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm} value={pm}>
                        {pm}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => onCheckOut(current.id, payMethod)}
                    className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
                  >
                    Complete Check-Out
                  </button>
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
