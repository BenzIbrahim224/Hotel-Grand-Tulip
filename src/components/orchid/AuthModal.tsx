import React, { useState } from 'react';
import { Eye, EyeOff, X } from 'lucide-react';
import {
  COUNTRIES,
  HOTEL_DISPLAY_NAME,
  MAX_LOGIN_ATTEMPTS,
  UserRecord,
  UserRole,
} from '../../types/orchid';
import {
  hashText,
  isReservedUsername,
  isValidEmail,
  isValidPassword,
  isValidUsername,
  roleName,
  tierShort,
  validatePhone,
} from '../../utils/orchidLogic';

interface AuthModalProps {
  open: boolean;
  users: UserRecord[];
  currentUser: UserRecord;
  onClose: () => void;
  onLoginSuccess: (username: string) => void;
  onLogFailedLogin: (username: string, reason?: string) => void;
  onRegisterGuest: (user: Omit<UserRecord, 'createdDate'>) => void;
  onResetPassword: (username: string, newHash: string) => void;
  onLogFailedReset: (username: string) => void;
}

type AuthTab = 'login' | 'register' | 'forgot';

export function AuthModal({
  open,
  users,
  currentUser,
  onClose,
  onLoginSuccess,
  onLogFailedLogin,
  onRegisterGuest,
  onResetPassword,
  onLogFailedReset,
}: AuthModalProps) {
  const [tab, setTab] = useState<AuthTab>('login');

  // Login state
  const [loginUser, setLoginUser] = useState('admin');
  const [loginPass, setLoginPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [loginErr, setLoginErr] = useState<string | null>(null);

  // Register guest state
  const [regUser, setRegUser] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regCode, setRegCode] = useState('+880');
  const [regPhone, setRegPhone] = useState('');
  const [regQuestion, setRegQuestion] = useState("Your first pet's name?");
  const [regAnswer, setRegAnswer] = useState('');
  const [regPass, setRegPass] = useState('');
  const [regPass2, setRegPass2] = useState('');
  const [regErr, setRegErr] = useState<string | null>(null);

  // Forgot password state
  const [fpUser, setFpUser] = useState('');
  const [fpTarget, setFpTarget] = useState<UserRecord | null>(null);
  const [fpAnswer, setFpAnswer] = useState('');
  const [fpPass, setFpPass] = useState('');
  const [fpPass2, setFpPass2] = useState('');
  const [fpErr, setFpErr] = useState<string | null>(null);
  const [fpSuccess, setFpSuccess] = useState<string | null>(null);

  if (!open) return null;

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (attempts >= MAX_LOGIN_ATTEMPTS) {
      setLoginErr('Too many failed attempts (3/3). Reset attempt counter or try another account.');
      return;
    }
    const uname = loginUser.trim();
    const hashed = hashText(loginPass);
    const found = users.find((u) => u.username === uname);
    if (found && found.passwordHash === hashed) {
      if (!found.active) {
        onLogFailedLogin(uname, 'Login blocked (account deactivated)');
        setLoginErr('This account is deactivated. Contact the administrator.');
        return;
      }
      setAttempts(0);
      setLoginErr(null);
      setLoginPass('');
      onLoginSuccess(found.username);
      onClose();
      return;
    }
    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);
    onLogFailedLogin(uname || 'unknown');
    setLoginErr(
      nextAttempts >= MAX_LOGIN_ATTEMPTS
        ? `Too many failed attempts (${nextAttempts}/${MAX_LOGIN_ATTEMPTS}). Locked.`
        : `Invalid username or password. (Attempt ${nextAttempts} of ${MAX_LOGIN_ATTEMPTS})`
    );
  };

  const quickSwitch = (username: string) => {
    const found = users.find((u) => u.username === username);
    if (!found) return;
    if (!found.active) {
      setLoginErr(`Account '${username}' is currently disabled.`);
      return;
    }
    setAttempts(0);
    setLoginErr(null);
    onLoginSuccess(found.username);
    onClose();
  };

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    const u = regUser.trim();
    if (!isValidUsername(u)) {
      setRegErr('Username must be 3–20 letters, digits, or underscores.');
      return;
    }
    if (isReservedUsername(u)) {
      setRegErr('That username is reserved (admin, manager, receptionist).');
      return;
    }
    if (users.some((x) => x.username === u)) {
      setRegErr('Username is already taken.');
      return;
    }
    const em = regEmail.trim();
    if (!isValidEmail(em)) {
      setRegErr('Email must end in @gmail.com or @diu.edu.bd.');
      return;
    }
    if (users.some((x) => x.email.toLowerCase() === em.toLowerCase())) {
      setRegErr('That email is already registered.');
      return;
    }
    const ph = validatePhone(regCode, regPhone);
    if (!ph.valid || !ph.formatted) {
      setRegErr(ph.error ?? 'Invalid phone number.');
      return;
    }
    if (regQuestion.trim().length < 5) {
      setRegErr('Security question must be at least 5 characters.');
      return;
    }
    if (!regAnswer.trim()) {
      setRegErr('Security answer cannot be empty.');
      return;
    }
    if (!isValidPassword(regPass)) {
      setRegErr('Password needs 6+ chars, 1 uppercase, 1 lowercase, and 1 special character.');
      return;
    }
    if (regPass !== regPass2) {
      setRegErr('Passwords do not match.');
      return;
    }

    onRegisterGuest({
      username: u,
      email: em,
      phone: ph.formatted,
      role: UserRole.Guest,
      securityQuestion: regQuestion.trim(),
      securityAnswerHash: hashText(regAnswer.trim().toLowerCase()),
      passwordHash: hashText(regPass),
      active: true,
      loyaltyPoints: 0,
    });
    setRegErr(null);
    onLoginSuccess(u);
    onClose();
  };

  const handleLookupForgot = (e: React.FormEvent) => {
    e.preventDefault();
    setFpSuccess(null);
    const found = users.find((u) => u.username === fpUser.trim());
    if (!found) {
      setFpErr('User not found.');
      setFpTarget(null);
      return;
    }
    setFpErr(null);
    setFpTarget(found);
  };

  const handleCompleteReset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fpTarget) return;
    const ansHash = hashText(fpAnswer.trim().toLowerCase());
    if (ansHash !== fpTarget.securityAnswerHash) {
      onLogFailedReset(fpTarget.username);
      setFpErr('Incorrect security answer. Attempt recorded in audit_log.csv.');
      return;
    }
    if (!isValidPassword(fpPass)) {
      setFpErr('Password needs 6+ chars, 1 uppercase, 1 lowercase, and 1 special character.');
      return;
    }
    if (fpPass !== fpPass2) {
      setFpErr('Passwords do not match.');
      return;
    }
    onResetPassword(fpTarget.username, hashText(fpPass));
    setFpErr(null);
    setFpSuccess(`Password updated for ${fpTarget.username}. You can now log in.`);
    setFpTarget(null);
    setFpAnswer('');
    setFpPass('');
    setFpPass2('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-slate-200 rounded-xl w-full max-w-xl overflow-hidden my-auto"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="auth-modal-title" className="text-base font-semibold text-slate-900">
              {HOTEL_DISPLAY_NAME} — Account Access
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Signed in as <span className="font-mono text-slate-800">{currentUser.username}</span> ({roleName(currentUser.role)})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 pt-4">
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'login', label: 'Login / Switch' },
                { id: 'register', label: 'Register Guest' },
                { id: 'forgot', label: 'Forgot Password' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  tab === t.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-6 max-h-[75vh] overflow-y-auto">
          {tab === 'login' && (
            <div className="space-y-6">
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="auth-user" className="block text-xs text-slate-600 mb-1">
                      Username
                    </label>
                    <input
                      id="auth-user"
                      type="text"
                      required
                      value={loginUser}
                      onChange={(e) => setLoginUser(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="auth-pass" className="block text-xs text-slate-600 mb-1">
                      Password (FNV-1a verified)
                    </label>
                    <div className="relative">
                      <input
                        id="auth-pass"
                        type={showPass ? 'text' : 'password'}
                        required
                        value={loginPass}
                        onChange={(e) => setLoginPass(e.target.value)}
                        placeholder="e.g. Admin@123"
                        className="w-full pl-3 pr-9 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:border-teal-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        aria-label={showPass ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {loginPass && (
                  <p className="text-[11px] font-mono text-slate-500">
                    hashText(input) ={' '}
                    <span className="text-teal-700">{hashText(loginPass)}</span>
                  </p>
                )}

                {loginErr && (
                  <div className="flex items-center justify-between gap-2 text-xs text-red-700">
                    <span>{loginErr}</span>
                    {attempts >= MAX_LOGIN_ATTEMPTS && (
                      <button
                        type="button"
                        onClick={() => {
                          setAttempts(0);
                          setLoginErr(null);
                        }}
                        className="underline font-medium shrink-0"
                      >
                        Unlock
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full px-4 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
                >
                  Login with Password
                </button>
              </form>

              <div className="pt-5 border-t border-slate-200 space-y-3">
                <div>
                  <p className="text-xs font-semibold text-slate-900">
                    Quick Demo Role Switch
                  </p>
                  <p className="text-xs text-slate-500">
                    Switch between all 4 RBAC roles during your presentation, or test default passwords above.
                  </p>
                </div>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden max-h-60 overflow-y-auto">
                  {users.map((u) => {
                    const isCurrent = u.username === currentUser.username;
                    const knownPass = [
                      'Admin@123',
                      'Manager@123',
                      'Reception@123',
                      'Guest@123',
                    ].find((candidate) => hashText(candidate) === u.passwordHash);
                    return (
                      <div
                        key={u.username}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-semibold text-slate-900">
                            {u.username}
                          </span>
                          <span className="text-slate-400 mx-1.5">·</span>
                          <span className="text-slate-700">{roleName(u.role)}</span>
                          {u.role === UserRole.Guest && (
                            <span className="text-slate-500 ml-1.5 tabular-nums">
                              ({u.loyaltyPoints} pts · {tierShort(u.loyaltyPoints)})
                            </span>
                          )}
                          <p className="text-[11px] text-slate-400 font-mono truncate">
                            {knownPass
                              ? `pass: ${knownPass}`
                              : `hash: ${u.passwordHash.slice(0, 10)}…`}{' '}
                            · {u.active ? 'Active' : 'Disabled'}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={isCurrent || !u.active}
                          onClick={() => quickSwitch(u.username)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                            isCurrent
                              ? 'text-teal-700 bg-teal-50 cursor-default'
                              : 'text-slate-700 border border-slate-300 hover:bg-slate-100 disabled:opacity-40'
                          }`}
                        >
                          {isCurrent ? 'Current' : 'Switch'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3.5 text-xs">
              <p className="text-slate-500">
                Public registration creates <strong className="text-slate-800">Guest</strong> accounts only (matches <span className="font-mono">registerUser()</span>). Admin creates staff accounts.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">Username (3–20 chars)</label>
                  <input
                    type="text"
                    required
                    value={regUser}
                    onChange={(e) => setRegUser(e.target.value)}
                    placeholder="e.g. mahmud_diu"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">
                    Email (@gmail.com or @diu.edu.bd)
                  </label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="name@diu.edu.bd"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Country Code</label>
                  <select
                    value={regCode}
                    onChange={(e) => setRegCode(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:border-teal-600 focus:outline-none"
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} {c.country} ({c.digits} digits)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Phone Digits</label>
                  <input
                    type="text"
                    required
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder={regCode === '+880' ? '01712345678' : 'Digits only'}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-slate-600 mb-1">Security Question</label>
                  <input
                    type="text"
                    required
                    value={regQuestion}
                    onChange={(e) => setRegQuestion(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-slate-600 mb-1">
                    Security Answer (lowercased &amp; FNV-1a hashed)
                  </label>
                  <input
                    type="text"
                    required
                    value={regAnswer}
                    onChange={(e) => setRegAnswer(e.target.value)}
                    placeholder="e.g. orchid"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">
                    Password (6+, A-Z, a-z, special)
                  </label>
                  <input
                    type="password"
                    required
                    value={regPass}
                    onChange={(e) => setRegPass(e.target.value)}
                    placeholder="Strong@1"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Confirm Password</label>
                  <input
                    type="password"
                    required
                    value={regPass2}
                    onChange={(e) => setRegPass2(e.target.value)}
                    placeholder="Repeat password"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>
              {regErr && <p className="text-red-700 font-medium">{regErr}</p>}
              <button
                type="submit"
                className="w-full px-4 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
              >
                Register &amp; Save to users.csv
              </button>
            </form>
          )}

          {tab === 'forgot' && (
            <div className="space-y-4 text-xs">
              <p className="text-slate-500">
                Mirrors <span className="font-mono">resetPassword()</span>. For default staff accounts, the security answer is <span className="font-mono text-slate-700">orchid</span>.
              </p>
              <form onSubmit={handleLookupForgot} className="flex gap-2">
                <input
                  type="text"
                  required
                  value={fpUser}
                  onChange={(e) => setFpUser(e.target.value)}
                  placeholder="Enter username (e.g. manager)"
                  className="flex-1 px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:border-teal-600 focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
                >
                  Find Account
                </button>
              </form>

              {fpTarget && (
                <form
                  onSubmit={handleCompleteReset}
                  className="space-y-3 pt-4 border-t border-slate-200"
                >
                  <div>
                    <p className="text-slate-500">Security Question</p>
                    <p className="text-sm font-medium text-slate-900 mt-0.5">
                      {fpTarget.securityQuestion}
                    </p>
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">Your Answer</label>
                    <input
                      type="text"
                      required
                      value={fpAnswer}
                      onChange={(e) => setFpAnswer(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-600 mb-1">New Password</label>
                      <input
                        type="password"
                        required
                        value={fpPass}
                        onChange={(e) => setFpPass(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:border-teal-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">Confirm Password</label>
                      <input
                        type="password"
                        required
                        value={fpPass2}
                        onChange={(e) => setFpPass2(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:border-teal-600 focus:outline-none"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800"
                  >
                    Verify Answer &amp; Update Password
                  </button>
                </form>
              )}

              {fpErr && <p className="text-red-700 font-medium">{fpErr}</p>}
              {fpSuccess && <p className="text-emerald-700 font-medium">{fpSuccess}</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
