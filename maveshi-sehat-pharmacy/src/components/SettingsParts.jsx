import { AlertCircle, CheckCircle2 } from 'lucide-react';

/** Tab list on the left of the settings page. */
export function SettingsNav({ tabs, active, onSelect }) {
  return (
    <div className="settings-nav">
      {tabs.map(({ id, label, icon: Icon }) => (
        <button key={id} onClick={() => onSelect(id)} className={`settings-nav-item ${active === id ? 'active' : ''}`}>
          <Icon size={18} />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}

/** Result of the last save. */
export function SettingsAlert({ feedback }) {
  if (!feedback.message) return null;
  const isSuccess = feedback.type === 'success';
  const Icon = isSuccess ? CheckCircle2 : AlertCircle;
  return (
    <div className={`settings-alert ${isSuccess ? 'alert-success' : 'alert-error'}`}>
      <Icon size={16} />
      <span>{feedback.message}</span>
    </div>
  );
}

/** One setting with a title, a description and an on/off switch. */
export function SettingToggle({ label, desc, checked, onChange }) {
  const state = checked ? 'active' : '';
  return (
    <div className="settings-notif-item">
      <div>
        <span className="settings-notif-title">{label}</span>
        <span className="settings-notif-desc">{desc}</span>
      </div>
      <label className="settings-toggle">
        <input
          aria-label={label}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="settings-toggle-checkbox"
        />
        <span className={`settings-toggle-slider ${state}`}>
          <span className={`settings-toggle-knob ${state}`} />
        </span>
      </label>
    </div>
  );
}
