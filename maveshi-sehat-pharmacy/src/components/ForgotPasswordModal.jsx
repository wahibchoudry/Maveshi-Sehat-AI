import { useState } from 'react';
import { CheckCircle, ShieldAlert, X } from 'lucide-react';
import { API_BASE_URL } from '../config';

const post = async (path, body) => {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
};

export default function ForgotPasswordModal({ initialLogin, onClose }) {
  const [step, setStep] = useState('request');
  const [emailOrPhone, setEmailOrPhone] = useState(initialLogin);
  const [sentTo, setSentTo] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const run = async (action) => {
    setError('');
    setLoading(true);
    try {
      await action();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const sendCode = (e) => {
    e.preventDefault();
    void run(async () => {
      const data = await post('/api/pharmacy/forgot-password', { emailOrPhone: emailOrPhone.trim() });
      setSentTo(data.email);
      setOtp('');
      setStep('reset');
    });
  };

  const resetPassword = (e) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    void run(async () => {
      await post('/api/pharmacy/reset-password', { emailOrPhone: emailOrPhone.trim(), otp, newPassword });
      setStep('done');
    });
  };

  return (
    <div className="pharmacy-reset-backdrop">
      <div className="pharmacy-reset-card" role="dialog" aria-modal="true" aria-labelledby="pharmacy-reset-title">
        <div className="pharmacy-reset-header">
          <h3 id="pharmacy-reset-title">Reset Pharmacy Password</h3>
          <button type="button" className="pharmacy-reset-close" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="pharmacy-reset-body">
          {error && (
            <div className="pharmacy-login-alert" role="alert">
              <ShieldAlert size={18} />
              <span>{error}</span>
            </div>
          )}

          {step === 'request' && (
            <form onSubmit={sendCode}>
              <p>Enter your registered email or phone number. We will email you a 4-digit code.</p>
              <label htmlFor="reset_login">Email or Phone Number</label>
              <input
                id="reset_login"
                className="pharmacy-reset-input"
                required
                autoFocus
                value={emailOrPhone}
                onChange={(e) => setEmailOrPhone(e.target.value)}
              />
              <button type="submit" className="pharmacy-login-submit-btn" disabled={loading}>
                {loading ? 'Sending code...' : 'Send Code'}
              </button>
            </form>
          )}

          {step === 'reset' && (
            <form onSubmit={resetPassword}>
              <p>We sent a code to <strong>{sentTo}</strong>. It expires in 10 minutes.</p>
              <label htmlFor="reset_code">4-Digit Code</label>
              <input
                id="reset_code"
                className="pharmacy-reset-input"
                required
                autoFocus
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{4}"
                title="Enter the 4-digit code"
                maxLength={4}
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
              />
              <label htmlFor="reset_new">New Password</label>
              <input
                id="reset_new"
                className="pharmacy-reset-input"
                type="password"
                autoComplete="new-password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <label htmlFor="reset_confirm">Confirm New Password</label>
              <input
                id="reset_confirm"
                className="pharmacy-reset-input"
                type="password"
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
              <button type="submit" className="pharmacy-login-submit-btn" disabled={loading}>
                {loading ? 'Saving...' : 'Set New Password'}
              </button>
              <button
                type="button"
                className="pharmacy-login-forgot pharmacy-reset-back"
                onClick={() => { setError(''); setStep('request'); }}
              >
                Send a new code
              </button>
            </form>
          )}

          {step === 'done' && (
            <div className="pharmacy-reset-done">
              <CheckCircle size={48} />
              <p>Your password has been changed. You can now log in with it.</p>
              <button type="button" className="pharmacy-login-submit-btn" onClick={onClose}>Back to Login</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
