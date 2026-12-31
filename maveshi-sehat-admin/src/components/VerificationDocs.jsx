import { Award, Download, ShieldCheck, UserCheck } from 'lucide-react';
import { resolveImageUrl } from '../config';
import { clickOnEnter } from '../utils/a11y';

const VARIANTS = {
  license: { icon: Award, color: '#135431', text: 'text-[#135431]', theme: 'green', noun: 'license' },
  cnic: { icon: UserCheck, color: '#007aff', text: 'text-[#007aff]', theme: 'blue', noun: 'CNIC' }
};

const isImageFile = (url) =>
  url.startsWith('data:image/') || /\.(?:jpg|jpeg|png|webp)$/.test(url.split('?')[0].toLowerCase());

/** One uploaded document: title, detail lines, preview and download button. */
export function VerificationDocCard({ variant, title, url, details, buttonLabel }) {
  const { icon: Icon, color, text, theme, noun } = VARIANTS[variant];
  const openDocument = () => window.open(resolveImageUrl(url), '_blank');

  return (
    <div className="verification-doc-card">
      <div>
        <div className="verification-doc-title-row">
          <div className="flex items-center gap-1.5">
            <Icon size={16} color={color} />
            <strong className={`text-[13px] ${text}`}>{title}</strong>
          </div>
          {url && <span className={`verification-doc-badge-${theme}`}>Uploaded</span>}
        </div>
        {details.map(({ label, value, mono }, index) => (
          <p key={label} className={`${index === 0 ? 'mb-1' : 'm-0'} text-[11px] text-slate-500`}>
            {label}: <strong className={`text-slate-900 ${mono ? 'font-mono' : ''}`}>{value}</strong>
          </p>
        ))}
        {url && isImageFile(url) && (
          <div
            role="button"
            tabIndex={0}
            onKeyDown={clickOnEnter}
            onClick={openDocument}
            className="verification-doc-preview-box"
            title={`Click to view full ${noun} image`}
          >
            <img src={resolveImageUrl(url)} alt={title} className="verification-doc-img" />
          </div>
        )}
      </div>

      <div className="mt-2.5">
        {url ? (
          <button type="button" onClick={openDocument} className={`verification-doc-btn-${theme}`}>
            <Download size={13} />
            <span>{buttonLabel} ↗</span>
          </button>
        ) : (
          <span className="verification-doc-empty-hint">No {noun} document uploaded</span>
        )}
      </div>
    </div>
  );
}

/** Heading above the document cards. */
export function VerificationDocsHeader() {
  return (
    <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-slate-200">
      <div className="flex items-center gap-2">
        <ShieldCheck size={18} color="#135431" />
        <strong className="text-sm text-slate-900 font-bold">Official Regulatory Documents & CNIC Cross-Check</strong>
      </div>
      <span className="text-[11px] bg-sky-100 text-sky-700 font-bold px-2 py-0.5 rounded-md">Regulatory Review</span>
    </div>
  );
}
