import React, { useMemo, useState } from 'react';
import { KeyRound, Plus, Search, X } from 'lucide-react';
import {
  BookingRecord,
  BookingStatus,
  COUNTRIES,
  UserRecord,
  UserRole,
} from '../../types/orchid';
import {
  bookingStatusName,
  formatUsd,
  hashText,
  isReservedUsername,
  isValidEmail,
  isValidPassword,
  isValidUsername,
  roleName,
  tierName,
  tierShort,
  validatePhone,
} from '../../utils/orchidLogic';

interface OrchidUsersViewProps {
  users: UserRecord[];
  bookings: BookingRecord[];
  currentUser: UserRecord;
  onCreateAccount: (user: Omit<UserRecord, 'createdDate'>) => void;
  onToggleUser: (username: string) => void;
  onDeleteUser: (username: string) => { ok: boolean; error?: string };
  onEditContact: (username: string, email: string, phone: string) => void;
  onResetPassword: (username: string, newHash: string) => void;
  onChangeOwnPassword: (currentPwd: string, newPwd: string) => { ok: boolean; error?: string };
  onNotify: (msg: string) => void;
}

export function OrchidUsersView({
  users,
  bookings,
  currentUser,
  onCreateAccount,
  onToggleUser,
  onDeleteUser,
  onEditContact,
  onResetPassword,
  onChangeOwnPassword,
  onNotify,
}: OrchidUsersViewProps) {
  const isAdmin = currentUser.role === UserRole.Admin;
  const isManager = currentUser.role === UserRole.Manager;
  const isReception = currentUser.role === UserRole.Receptionist;
  const isGuest = currentUser.role === UserRole.Guest;

  const [tab, setTab] = useState<'directory' | 'loyalty' | 'profile'>(
    isGuest ? 'profile' : isManager ? 'loyalty' : 'directory'
  );
  const [roleFilter, setRoleFilter] = useState<number>(0);
  const [query, setQuery] = useState('');

  // Create Staff / Walk-in Guest Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newRole, setNewRole] = useState<UserRole>(
    isAdmin ? UserRole.Receptionist : UserRole.Guest
  );
  const [newUser, setNewUser] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newCode, setNewCode] = useState('+880');
  const [newPhone, setNewPhone] = useState('');
  const [newQ, setNewQ] = useState("Name of the hotel's flower?");
  const [newA, setNewA] = useState('');
  const [newPw, setNewPw] = useState('');
  const [createErr, setCreateErr] = useState<string | null>(null);

  // User Details Drawer
  const [inspectUser, setInspectUser] = useState<UserRecord | null>(null);

  // Admin Edit Contact Modal
  const [editTarget, setEditTarget] = useState<UserRecord | null>(null);
  const [editEmail, setEditEmail] = useState('');
  const [editCode, setEditCode] = useState('+880');
  const [editPhone, setEditPhone] = useState('');
  const [editErr, setEditErr] = useState<string | null>(null);

  // Admin Reset Password Modal
  const [resetTarget, setResetTarget] = useState<UserRecord | null>(null);
  const [resetPw, setResetPw] = useState('');
  const [resetErr, setResetErr] = useState<string | null>(null);

  // Self password change
  const [curPw, setCurPw] = useState('');
  const [nextPw, setNextPw] = useState('');
  const [nextPw2, setNextPw2] = useState('');
  const [pwMsg, setPwMsg] = useState<{ err?: string; ok?: string }>({});

  const activeBookingCount = (uname: string) =>
    bookings.filter(
      (b) =>
        b.guest === uname &&
        (b.status === BookingStatus.Reserved || b.status === BookingStatus.CheckedIn)
    ).length;

  const totalSpentOf = (uname: string) =>
    bookings
      .filter((b) => b.guest === uname && b.status === BookingStatus.CheckedOut)
      .reduce((s, b) => s + b.totalBilled, 0);

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (isReception && u.role !== UserRole.Guest) return false;
      if (roleFilter !== 0 && u.role !== roleFilter) return false;
      if (q && !u.username.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [users, isReception, roleFilter, query]);

  // Exact bubble-sort equivalent: highest loyalty first (guestList())
  const loyaltyGuests = useMemo(
    () =>
      users
        .filter((u) => u.role === UserRole.Guest)
        .sort((a, b) => b.loyaltyPoints - a.loyaltyPoints),
    [users]
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const u = newUser.trim();
    if (!isValidUsername(u)) {
      setCreateErr('Username must be 3–20 letters, digits, or underscores.');
      return;
    }
    if (isReservedUsername(u)) {
      setCreateErr('That username is reserved.');
      return;
    }
    if (users.some((x) => x.username === u)) {
      setCreateErr('Username already taken.');
      return;
    }
    if (!isValidEmail(newEmail)) {
      setCreateErr('Email must end in @gmail.com or @diu.edu.bd.');
      return;
    }
    if (users.some((x) => x.email.toLowerCase() === newEmail.trim().toLowerCase())) {
      setCreateErr('That email is already registered.');
      return;
    }
    const ph = validatePhone(newCode, newPhone);
    if (!ph.valid || !ph.formatted) {
      setCreateErr(ph.error ?? 'Invalid phone.');
      return;
    }
    if (newQ.trim().length < 5 || !newA.trim()) {
      setCreateErr('Provide a security question (5+ chars) and answer.');
      return;
    }
    if (!isValidPassword(newPw)) {
      setCreateErr('Password needs 6+ chars, 1 upper, 1 lower, and 1 special char.');
      return;
    }
    onCreateAccount({
      username: u,
      email: newEmail.trim(),
      phone: ph.formatted,
      role: isAdmin ? newRole : UserRole.Guest,
      securityQuestion: newQ.trim(),
      securityAnswerHash: hashText(newA.trim().toLowerCase()),
      passwordHash: hashText(newPw),
      active: true,
      loyaltyPoints: 0,
    });
    setCreateOpen(false);
    setNewUser('');
    setNewEmail('');
    setNewPhone('');
    setNewA('');
    setNewPw('');
    setCreateErr(null);
  };

  const openEditContact = (u: UserRecord) => {
    setEditTarget(u);
    setEditEmail(u.email);
    const parts = u.phone.split('-');
    setEditCode(parts[0] || '+880');
    setEditPhone(parts[1] || '');
    setEditErr(null);
  };

  const handleSaveContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    if (!isValidEmail(editEmail)) {
      setEditErr('Email must end in @gmail.com or @diu.edu.bd.');
      return;
    }
    if (
      users.some(
        (x) =>
          x.username !== editTarget.username &&
          x.email.toLowerCase() === editEmail.trim().toLowerCase()
      )
    ) {
      setEditErr('That email is already registered.');
      return;
    }
    const ph = validatePhone(editCode, editPhone);
    if (!ph.valid || !ph.formatted) {
      setEditErr(ph.error ?? 'Invalid phone.');
      return;
    }
    onEditContact(editTarget.username, editEmail.trim(), ph.formatted);
    setEditTarget(null);
  };

  const handleResetPwSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    if (!isValidPassword(resetPw)) {
      setResetErr('Password needs 6+ chars, 1 upper, 1 lower, and 1 special char.');
      return;
    }
    onResetPassword(resetTarget.username, hashText(resetPw));
    setResetTarget(null);
    setResetPw('');
    setResetErr(null);
  };

  const handleOwnPw = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidPassword(nextPw)) {
      setPwMsg({ err: 'New password needs 6+ chars, 1 upper, 1 lower, and 1 special char.' });
      return;
    }
    if (nextPw !== nextPw2) {
      setPwMsg({ err: 'New passwords do not match.' });
      return;
    }
    const res = onChangeOwnPassword(curPw, nextPw);
    if (!res.ok) {
      setPwMsg({ err: res.error });
    } else {
      setPwMsg({ ok: 'Password updated in users.csv.' });
      setCurPw('');
      setNextPw('');
      setNextPw2('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {!isGuest && (
            <button
              type="button"
              onClick={() => setTab('directory')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                tab === 'directory' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {isReception ? 'Guest Lookup' : `All Users (${users.length})`}
            </button>
          )}
          {!isGuest && (
            <button
              type="button"
              onClick={() => setTab('loyalty')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                tab === 'loyalty' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Loyalty Leaderboard ({loyaltyGuests.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('profile')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              tab === 'profile' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            My Profile &amp; Password
          </button>
        </div>

        {(isAdmin || isReception) && tab !== 'profile' && (
          <button
            type="button"
            onClick={() => {
              setNewRole(isAdmin ? UserRole.Receptionist : UserRole.Guest);
              setCreateErr(null);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            {isAdmin ? 'Create Staff / Guest' : 'Register Walk-In Guest'}
          </button>
        )}
      </div>

      {/* DIRECTORY TAB */}
      {tab === 'directory' && !isGuest && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            {!isReception ? (
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                {[
                  { id: 0, label: 'All' },
                  { id: UserRole.Admin, label: 'Admin' },
                  { id: UserRole.Manager, label: 'Manager' },
                  { id: UserRole.Receptionist, label: 'Receptionist' },
                  { id: UserRole.Guest, label: 'Guest' },
                ].map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRoleFilter(r.id)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                      roleFilter === r.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            ) : (
              <span className="text-xs text-slate-500">
                Showing registered guest accounts (receptionist lookup)
              </span>
            )}
            <div className="relative w-full sm:w-60">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search username or email..."
                className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs text-slate-500">
                    <th className="py-2.5 pl-6 pr-3 font-medium">Username</th>
                    <th className="py-2.5 px-3 font-medium">Role</th>
                    <th className="py-2.5 px-3 font-medium">Email &amp; Phone</th>
                    <th className="py-2.5 px-3 font-medium">FNV-1a Hash</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 pl-3 pr-6 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredUsers.map((u) => (
                    <tr key={u.username} className="hover:bg-slate-50">
                      <td className="py-3 pl-6 pr-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setInspectUser(u)}
                          className="hover:text-teal-700 hover:underline"
                        >
                          {u.username}
                        </button>
                      </td>
                      <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                        {roleName(u.role)}
                      </td>
                      <td className="py-3 px-3">
                        <p className="text-slate-800">{u.email}</p>
                        <p className="text-slate-500 font-mono text-[11px]">{u.phone}</p>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-400">
                        {u.passwordHash}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={
                            u.active
                              ? 'text-emerald-700 font-medium'
                              : 'text-red-700 font-medium'
                          }
                        >
                          {u.active ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      <td className="py-3 pl-3 pr-6 text-right whitespace-nowrap space-x-2.5">
                        <button
                          type="button"
                          onClick={() => setInspectUser(u)}
                          className="text-teal-700 font-medium hover:underline"
                        >
                          Details
                        </button>
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditContact(u)}
                              className="text-slate-700 hover:underline"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setResetTarget(u);
                                setResetPw('');
                                setResetErr(null);
                              }}
                              className="text-slate-600 hover:underline"
                            >
                              Reset PW
                            </button>
                            {u.role !== UserRole.Admin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onToggleUser(u.username)}
                                  className="text-amber-700 hover:underline"
                                >
                                  {u.active ? 'Disable' : 'Enable'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = onDeleteUser(u.username);
                                    if (!res.ok && res.error) onNotify(res.error);
                                  }}
                                  className="text-red-700 hover:underline"
                                >
                                  Delete
                                </button>
                              </>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* LOYALTY LEADERBOARD TAB (guestList()) */}
      {tab === 'loyalty' && !isGuest && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              Guest List &amp; Loyalty Tiers (Highest First)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Mirrors <span className="font-mono">guestList()</span> · Gold ≥500 pts (10% off room) · Silver ≥200 pts (5% off room) · 1 pt per $10 spent
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs text-slate-500">
                  <th className="py-2.5 pl-6 pr-3 font-medium">Guest</th>
                  <th className="py-2.5 px-3 font-medium">Phone</th>
                  <th className="py-2.5 px-3 font-medium text-right">Points</th>
                  <th className="py-2.5 px-3 font-medium">Tier</th>
                  <th className="py-2.5 px-3 font-medium text-right">Active Stays</th>
                  <th className="py-2.5 px-3 font-medium text-right">Total Spent</th>
                  <th className="py-2.5 pl-3 pr-6 font-medium text-right">Account</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loyaltyGuests.map((u) => {
                  const tier = tierShort(u.loyaltyPoints);
                  return (
                    <tr
                      key={u.username}
                      onClick={() => setInspectUser(u)}
                      className="hover:bg-slate-50 cursor-pointer"
                    >
                      <td className="py-3 pl-6 pr-3 font-mono font-semibold text-slate-900">
                        {u.username}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-600">{u.phone}</td>
                      <td className="py-3 px-3 font-mono font-semibold text-slate-900 text-right tabular-nums">
                        {u.loyaltyPoints}
                      </td>
                      <td
                        className={`py-3 px-3 font-medium ${
                          tier === 'Gold'
                            ? 'text-amber-700'
                            : tier === 'Silver'
                              ? 'text-teal-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {tier}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-600 text-right tabular-nums">
                        {activeBookingCount(u.username)}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-900 text-right tabular-nums">
                        {formatUsd(totalSpentOf(u.username))}
                      </td>
                      <td className="py-3 pl-3 pr-6 text-right">
                        <span className={u.active ? 'text-emerald-700' : 'text-red-700'}>
                          {u.active ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MY PROFILE TAB */}
      {tab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">My Profile</h2>
              <button
                type="button"
                onClick={() => openEditContact(currentUser)}
                className="text-teal-700 font-medium hover:underline"
              >
                Edit email / phone
              </button>
            </div>
            <dl className="grid grid-cols-2 gap-4">
              <div>
                <dt className="text-slate-500">Username</dt>
                <dd className="mt-1 font-mono text-sm font-semibold text-slate-900">
                  {currentUser.username}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Role</dt>
                <dd className="mt-1 text-sm font-medium text-slate-900">
                  {roleName(currentUser.role)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Email</dt>
                <dd className="mt-1 text-slate-800">{currentUser.email}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Phone</dt>
                <dd className="mt-1 font-mono text-slate-800">{currentUser.phone}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Member since</dt>
                <dd className="mt-1 font-mono text-slate-700">{currentUser.createdDate}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Stored FNV-1a Hash</dt>
                <dd className="mt-1 font-mono text-slate-500 break-all">
                  {currentUser.passwordHash}
                </dd>
              </div>
            </dl>
            {currentUser.role === UserRole.Guest && (
              <div className="pt-4 border-t border-slate-200 space-y-1">
                <p className="text-slate-500">Loyalty Tier</p>
                <p className="text-sm font-semibold text-teal-800 tabular-nums">
                  {currentUser.loyaltyPoints} points — {tierName(currentUser.loyaltyPoints)}
                </p>
                <p className="text-slate-500">
                  You earn 1 loyalty point for every $10 spent at checkout.
                </p>
              </div>
            )}
          </section>

          <form
            onSubmit={handleOwnPw}
            className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs"
          >
            <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
              <KeyRound className="h-4 w-4 text-slate-500" />
              <h2 className="text-base font-semibold text-slate-900">Change My Password</h2>
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Current Password</label>
              <input
                type="password"
                required
                value={curPw}
                onChange={(e) => setCurPw(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">
                New Password (min 6, 1 upper, 1 lower, 1 special)
              </label>
              <input
                type="password"
                required
                value={nextPw}
                onChange={(e) => setNextPw(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Confirm New Password</label>
              <input
                type="password"
                required
                value={nextPw2}
                onChange={(e) => setNextPw2(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            {pwMsg.err && <p className="text-red-700 font-medium">{pwMsg.err}</p>}
            {pwMsg.ok && <p className="text-emerald-700 font-medium">{pwMsg.ok}</p>}
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
            >
              Update Password
            </button>
          </form>
        </div>
      )}

      {/* User Details Modal (viewUserDetails()) */}
      {inspectUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setInspectUser(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-xl p-6 space-y-4 text-xs max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-base font-semibold font-mono text-slate-900">
                  {inspectUser.username}
                </h3>
                <p className="text-slate-500">
                  {roleName(inspectUser.role)} · Member since {inspectUser.createdDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectUser(null)}
                className="p-1 text-slate-400 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-slate-500">Email</p>
                <p className="text-slate-900 mt-0.5">{inspectUser.email}</p>
              </div>
              <div>
                <p className="text-slate-500">Phone</p>
                <p className="font-mono text-slate-900 mt-0.5">{inspectUser.phone}</p>
              </div>
              <div>
                <p className="text-slate-500">Security Question</p>
                <p className="text-slate-800 mt-0.5">{inspectUser.securityQuestion}</p>
              </div>
              <div>
                <p className="text-slate-500">Status</p>
                <p
                  className={`mt-0.5 font-medium ${
                    inspectUser.active ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {inspectUser.active ? 'Active' : 'Deactivated'}
                </p>
              </div>
            </div>
            {inspectUser.role === UserRole.Guest && (
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    Loyalty: <strong className="text-slate-900">{inspectUser.loyaltyPoints} pts</strong> ({tierShort(inspectUser.loyaltyPoints)})
                  </span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    Total spent: {formatUsd(totalSpentOf(inspectUser.username))}
                  </span>
                </div>
                <p className="font-medium text-slate-700 pt-2">Booking History</p>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {bookings.filter((b) => b.guest === inspectUser.username).length === 0 ? (
                    <p className="p-4 text-center text-slate-400">No bookings recorded.</p>
                  ) : (
                    bookings
                      .filter((b) => b.guest === inspectUser.username)
                      .map((b) => (
                        <div
                          key={b.id}
                          className="px-3 py-2 flex items-center justify-between font-mono tabular-nums"
                        >
                          <span>
                            #{b.id} · Room {b.roomNumber} · {b.checkInDate} ({b.nights}n)
                          </span>
                          <span>
                            {bookingStatusName(b.status)}
                            {b.status === BookingStatus.CheckedOut
                              ? ` · ${formatUsd(b.totalBilled)}`
                              : ''}
                          </span>
                        </div>
                      ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create Staff / Walk-In Guest Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onSubmit={handleCreate}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 space-y-3.5 text-xs my-auto"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                {isAdmin ? 'Create Account' : 'Register Walk-In Guest'}
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {isAdmin && (
              <div>
                <label className="block text-slate-600 mb-1">Role (Admin cannot be duplicated)</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(Number(e.target.value) as UserRole)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value={UserRole.Manager}>Manager</option>
                  <option value={UserRole.Receptionist}>Receptionist</option>
                  <option value={UserRole.Guest}>Guest</option>
                </select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 mb-1">Username</label>
                <input
                  type="text"
                  required
                  value={newUser}
                  onChange={(e) => setNewUser(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Email (@gmail / @diu.edu.bd)</label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Country</label>
                <select
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} {c.country}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Phone digits</label>
                <input
                  type="text"
                  required
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="01712345678"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-slate-600 mb-1">Security Question</label>
                <input
                  type="text"
                  required
                  value={newQ}
                  onChange={(e) => setNewQ(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Security Answer</label>
                <input
                  type="text"
                  required
                  value={newA}
                  onChange={(e) => setNewA(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  placeholder="Staff@123"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            {createErr && <p className="text-red-700 font-medium">{createErr}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-white bg-slate-900 rounded-lg font-medium"
              >
                Create Account
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Email/Phone Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditTarget(null)}
        >
          <form
            onSubmit={handleSaveContact}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-3.5 text-xs"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Edit Contact — <span className="font-mono">{editTarget.username}</span>
            </h3>
            <div>
              <label className="block text-slate-600 mb-1">Email (@gmail / @diu.edu.bd)</label>
              <input
                type="email"
                required
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 mb-1">Country Code</label>
                <select
                  value={editCode}
                  onChange={(e) => setEditCode(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} {c.country}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Phone digits</label>
                <input
                  type="text"
                  required
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            {editErr && <p className="text-red-700 font-medium">{editErr}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="px-3.5 py-2 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-white bg-slate-900 rounded-lg font-medium"
              >
                Save Contact
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Admin Reset Password Modal */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setResetTarget(null)}
        >
          <form
            onSubmit={handleResetPwSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-sm p-6 space-y-3.5 text-xs"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Reset Password — <span className="font-mono">{resetTarget.username}</span>
            </h3>
            <div>
              <label className="block text-slate-600 mb-1">
                New Password (6+, A-Z, a-z, special)
              </label>
              <input
                type="password"
                required
                value={resetPw}
                onChange={(e) => setResetPw(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            {resetErr && <p className="text-red-700 font-medium">{resetErr}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="px-3.5 py-2 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-white bg-slate-900 rounded-lg font-medium"
              >
                Reset Password
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
