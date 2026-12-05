import React, { useMemo, useState } from 'react';
import { Star, Trash2 } from 'lucide-react';
import {
  BookingRecord,
  BookingStatus,
  FeedbackRecord,
  NoticeRecord,
  SHIFT_NAMES,
  ShiftRecord,
  UserRecord,
  UserRole,
} from '../../types/orchid';
import { roleName, todayIso } from '../../utils/orchidLogic';

interface OrchidOpsViewProps {
  users: UserRecord[];
  bookings: BookingRecord[];
  shifts: ShiftRecord[];
  notices: NoticeRecord[];
  feedbacks: FeedbackRecord[];
  currentUser: UserRecord;
  onAssignShift: (staff: string, date: string, shift: string) => { ok: boolean; error?: string };
  onCancelShift: (id: string) => void;
  onPostNotice: (text: string) => void;
  onDeleteNotice: (id: string) => void;
  onSubmitFeedback: (rating: number, comment: string) => void;
}

export function OrchidOpsView({
  users,
  bookings,
  shifts,
  notices,
  feedbacks,
  currentUser,
  onAssignShift,
  onCancelShift,
  onPostNotice,
  onDeleteNotice,
  onSubmitFeedback,
}: OrchidOpsViewProps) {
  const td = todayIso();
  const isAdmin = currentUser.role === UserRole.Admin;
  const isManager = currentUser.role === UserRole.Manager;
  const isReception = currentUser.role === UserRole.Receptionist;
  const isGuest = currentUser.role === UserRole.Guest;

  const [tab, setTab] = useState<'shifts' | 'notices' | 'feedback'>(
    isGuest ? 'feedback' : 'shifts'
  );

  // Shifts
  const staffMembers = useMemo(
    () =>
      users.filter(
        (u) => u.role === UserRole.Manager || u.role === UserRole.Receptionist
      ),
    [users]
  );
  const [shiftStaff, setShiftStaff] = useState(staffMembers[0]?.username ?? 'receptionist');
  const [shiftDate, setShiftDate] = useState(td);
  const [shiftName, setShiftName] = useState<string>(SHIFT_NAMES[0]);
  const [shiftErr, setShiftErr] = useState<string | null>(null);

  // Notices
  const [noticeText, setNoticeText] = useState('');

  // Feedback
  const [onlyLowRated, setOnlyLowRated] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const guestHasStayed = useMemo(
    () =>
      bookings.some(
        (b) =>
          b.guest === currentUser.username &&
          (b.status === BookingStatus.CheckedIn || b.status === BookingStatus.CheckedOut)
      ),
    [bookings, currentUser.username]
  );

  const visibleShifts = useMemo(() => {
    const base = isReception
      ? shifts.filter((s) => s.staff === currentUser.username)
      : shifts;
    return [...base].sort((a, b) => a.date.localeCompare(b.date));
  }, [shifts, isReception, currentUser.username]);

  const visibleFeedback = useMemo(
    () => (onlyLowRated ? feedbacks.filter((f) => f.rating <= 2) : feedbacks),
    [feedbacks, onlyLowRated]
  );

  const avgRating =
    feedbacks.length > 0
      ? feedbacks.reduce((s, f) => s + f.rating, 0) / feedbacks.length
      : 0;
  const lowCount = feedbacks.filter((f) => f.rating <= 2).length;

  const handleAssign = (e: React.FormEvent) => {
    e.preventDefault();
    if (shiftDate < td) {
      setShiftErr('Date cannot be in the past.');
      return;
    }
    const res = onAssignShift(shiftStaff, shiftDate, shiftName);
    if (!res.ok) setShiftErr(res.error ?? 'Could not assign shift.');
    else setShiftErr(null);
  };

  const handleNotice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeText.trim()) return;
    onPostNotice(noticeText.trim());
    setNoticeText('');
  };

  const handleFeedback = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitFeedback(rating, comment.trim());
    setComment('');
  };

  return (
    <div className="space-y-6">
      <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
        {!isGuest && (
          <button
            type="button"
            onClick={() => setTab('shifts')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap tabular-nums ${
              tab === 'shifts' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Shift Schedule ({visibleShifts.length})
          </button>
        )}
        {!isGuest && (
          <button
            type="button"
            onClick={() => setTab('notices')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap tabular-nums ${
              tab === 'notices' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Notice Board ({notices.length})
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab('feedback')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap tabular-nums ${
            tab === 'feedback' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Guest Feedback ({feedbacks.length})
        </button>
      </div>

      {/* SHIFTS (shifts.csv) */}
      {tab === 'shifts' && !isGuest && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {(isManager || isAdmin) && (
            <form
              onSubmit={handleAssign}
              className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs"
            >
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Assign Staff Shift</h2>
                <p className="text-slate-500 mt-0.5 font-mono">
                  assignShift() → shifts.csv
                </p>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Staff Member</label>
                <select
                  value={shiftStaff}
                  onChange={(e) => setShiftStaff(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {staffMembers.map((s) => (
                    <option key={s.username} value={s.username}>
                      {s.username} ({roleName(s.role)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Shift Date</label>
                <input
                  type="date"
                  min={td}
                  required
                  value={shiftDate}
                  onChange={(e) => setShiftDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Shift Window</label>
                <select
                  value={shiftName}
                  onChange={(e) => setShiftName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {SHIFT_NAMES.map((sn) => (
                    <option key={sn} value={sn}>
                      {sn}
                    </option>
                  ))}
                </select>
              </div>
              {shiftErr && <p className="text-red-700 font-medium">{shiftErr}</p>}
              <button
                type="submit"
                className="w-full px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                Assign Shift
              </button>
            </form>
          )}

          <div
            className={`${
              isManager || isAdmin ? 'lg:col-span-8' : 'lg:col-span-12'
            } bg-white border border-slate-200 rounded-xl overflow-hidden`}
          >
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">
                {isReception ? 'My Assigned Shifts' : 'Staff Shift Schedule'}
              </h2>
            </div>
            {visibleShifts.length === 0 ? (
              <p className="p-10 text-center text-xs text-slate-500">
                No shifts scheduled.
              </p>
            ) : (
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs text-slate-500">
                    <th className="py-2.5 pl-6 pr-3 font-medium">Staff</th>
                    <th className="py-2.5 px-3 font-medium">Date</th>
                    <th className="py-2.5 px-3 font-medium">Shift</th>
                    {(isManager || isAdmin) && (
                      <th className="py-2.5 pl-3 pr-6 font-medium text-right">Action</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {visibleShifts.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="py-3 pl-6 pr-3 font-mono font-semibold text-slate-900">
                        {s.staff}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-600 tabular-nums">
                        {s.date}
                      </td>
                      <td className="py-3 px-3 text-slate-800">{s.shift}</td>
                      {(isManager || isAdmin) && (
                        <td className="py-3 pl-3 pr-6 text-right">
                          <button
                            type="button"
                            onClick={() => onCancelShift(s.id)}
                            className="text-red-700 hover:underline"
                          >
                            Cancel
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* NOTICE BOARD (notices.csv) */}
      {tab === 'notices' && !isGuest && (
        <div className="space-y-5">
          {(isAdmin || isManager) && (
            <form
              onSubmit={handleNotice}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs"
            >
              <div className="flex items-baseline justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Post Staff Notice</h2>
                <span className="font-mono text-slate-400">notices.csv (max 199 chars)</span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  maxLength={199}
                  required
                  value={noticeText}
                  onChange={(e) => setNoticeText(e.target.value)}
                  placeholder="Staff see active notices automatically when they log in..."
                  className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-teal-600 focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
                >
                  Post Notice
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {notices.length === 0 ? (
              <p className="p-10 text-center text-xs text-slate-500">
                No notices posted.
              </p>
            ) : (
              [...notices].reverse().map((n, idx) => (
                <div
                  key={n.id}
                  className="px-6 py-4 flex items-start justify-between gap-4"
                >
                  <div className="space-y-1">
                    <p className="text-xs text-slate-500 font-mono">
                      #{notices.length - idx} · [{n.date}] · {n.author}
                    </p>
                    <p className="text-sm text-slate-800">{n.text}</p>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => onDeleteNotice(n.id)}
                      aria-label="Delete notice"
                      className="p-1.5 text-slate-400 hover:text-red-700 rounded-lg shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* GUEST FEEDBACK (feedback.csv) */}
      {tab === 'feedback' && (
        <div className="space-y-5">
          {isGuest && (
            <form
              onSubmit={handleFeedback}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs"
            >
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Submit Stay Feedback</h2>
                <p className="text-slate-500 mt-0.5">
                  Mirrors <span className="font-mono">submitFeedback()</span> — unlocked once your stay has begun.
                </p>
              </div>
              {!guestHasStayed ? (
                <p className="text-amber-700 font-medium">
                  Feedback is available after you have at least one Checked-In or Checked-Out stay.
                </p>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-600 mr-1">Rating:</span>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setRating(n)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border font-mono ${
                          rating === n
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        <Star className="h-3 w-3" />
                        {n}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={2}
                    maxLength={199}
                    required
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Share your stay experience (max 199 chars)..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-teal-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                  >
                    Submit Feedback
                  </button>
                </>
              )}
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Guest Reviews
                </h2>
                <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                  Average rating: <span className="font-mono font-semibold text-slate-900">{avgRating.toFixed(2)} / 5</span> ({feedbacks.length} reviews)
                </p>
              </div>
              {!isGuest && (
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setOnlyLowRated(false)}
                    className={`px-3 py-1 text-xs font-medium rounded-md ${
                      !onlyLowRated ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    All ({feedbacks.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setOnlyLowRated(true)}
                    className={`px-3 py-1 text-xs font-medium rounded-md ${
                      onlyLowRated ? 'bg-white text-red-700 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Low-Rated ≤2★ ({lowCount})
                  </button>
                </div>
              )}
            </div>
            <div className="divide-y divide-slate-100">
              {visibleFeedback.length === 0 ? (
                <p className="p-10 text-center text-xs text-slate-500">
                  {onlyLowRated ? 'No low-rated feedback. Great!' : 'No feedback yet.'}
                </p>
              ) : (
                [...visibleFeedback].reverse().map((fb) => (
                  <div key={fb.id} className="px-6 py-4 space-y-1">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <div>
                        <span className="font-mono font-semibold text-slate-900">
                          {fb.username}
                        </span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span
                          className={`font-mono font-semibold ${
                            fb.rating <= 2
                              ? 'text-red-700'
                              : fb.rating >= 4
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {fb.rating} / 5
                        </span>
                      </div>
                      <span className="font-mono text-slate-400 tabular-nums">{fb.date}</span>
                    </div>
                    <p className="text-sm text-slate-700">{fb.comment}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
