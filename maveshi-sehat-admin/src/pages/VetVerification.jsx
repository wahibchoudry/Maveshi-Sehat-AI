import { API_BASE_URL, apiFetch, resolveImageUrl } from '../config';
import { useState, useEffect } from 'react';
import {
  Check,
  X,
  Copy,
  Download,
  Award,
  UserCheck,
  FileText,
  ShieldCheck,
  AlertCircle,
  CheckCircle2
} from 'lucide-react';
import '../styles/VetVerification.css';
import { isOwner } from '../utils/accountSides';
import { VerificationDocCard, VerificationDocsHeader } from '../components/VerificationDocs';

/** Vets and farmers who applied to be one, with the state of their vet side as `status`. */
const listVets = (users) => users
  .filter((user) => user.role === 'vet' || user.vet_status)
  .map((user) => (user.role === 'vet' ? user : { ...user, isApplicant: true, status: user.vet_status }));

const RESULTS = {
  approve: 'The vet is verified and can now see patients.',
  reject: 'The application was rejected.',
  request_info: 'Your question was sent.',
  remove: 'The vet access was removed. The person can still use the farmer side.'
};

export default function VetVerification() {
  const [vets, setVets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('pending'); 
  const [selectedVetForInfo, setSelectedVetForInfo] = useState(null);
  const [selectedVetForProfile, setSelectedVetForProfile] = useState(null);
  const [messageAction, setMessageAction] = useState('request_info'); // or 'reject'
  const [infoRequestMessage, setInfoRequestMessage] = useState('');

  const fetchVets = async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`${API_BASE_URL}/api/admin/users`);
      if (res.ok) {
        const users = await res.json();
        setVets(listVets(users));
      }
    } catch (err) {
      console.error('Error fetching vets:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchVets();
  }, []);

  /** Returns whether it worked. The vet side of a farmer's account is decided separately from the account. */
  const handleAction = async (vet, action, message) => {
    try {
      const onlyVetSide = vet.isApplicant || action === 'remove';
      const res = await apiFetch(`${API_BASE_URL}/api/admin/users/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: vet.id, action: onlyVetSide ? `${action}_vet` : action, message })
      });
      const data = await res.json().catch(() => ({}));
      alert(res.ok ? RESULTS[action] : data.error || 'Failed to update doctor verification status.');
      if (!res.ok) return false;
      setSelectedVetForProfile(null);
      void fetchVets();
      return true;
    } catch (err) {
      console.error(err);
      alert('Could not reach the server. Please try again.');
      return false;
    }
  };

  const askFor = (vet, action) => {
    setSelectedVetForProfile(null);
    setInfoRequestMessage('');
    setMessageAction(action);
    setSelectedVetForInfo(vet);
  };

  // An applicant sees in the app why the application was rejected
  const handleReject = (vet) => (vet.isApplicant ? askFor(vet, 'reject') : handleAction(vet, 'reject'));

  const handleRemove = (vet) => {
    if (window.confirm(`Remove the vet access of ${vet.full_name}? They can still use the farmer side, and you can give the access back later.`)) {
      void handleAction(vet, 'remove');
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text).catch((err) => console.error('writeText failed:', err));
    alert(`Copied PVMC License: ${text}`);
  };

  const getInitials = (name) => {
    if (!name) return 'V';
    return name
      .replace('Dr.', '')
      .trim()
      .split(' ')
      .slice(0, 2)
      .map(part => part[0])
      .join('')
      .toUpperCase();
  };

  const submitInfoRequest = async () => {
    if (await handleAction(selectedVetForInfo, messageAction, infoRequestMessage)) setSelectedVetForInfo(null);
  };

  const filteredVets = vets.filter(v => {
    if (activeTab === 'pending') {
      return v.status === 'pending' || v.status === 'info_requested';
    }
    if (activeTab === 'approved') {
      return v.status === 'approved' || v.status === 'verified' || v.status === 'active';
    }
    if (activeTab === 'rejected') {
      return v.status === 'rejected' || v.status === 'removed';
    }
    return v.status === activeTab;
  });

  return (
    <div className="vet-verification-view">
      
      {/* Tabs */}
      <div className="vet-tabs-container">
        <button 
          className={`vet-tab-btn ${activeTab === 'pending' ? 'active' : ''}`}
          onClick={() => setActiveTab('pending')}
        >
          Pending Verification ({vets.filter(v => v.status === 'pending' || v.status === 'info_requested').length})
        </button>
        <button 
          className={`vet-tab-btn ${activeTab === 'approved' ? 'active' : ''}`}
          onClick={() => setActiveTab('approved')}
        >
          Approved Doctors ({vets.filter(v => v.status === 'approved' || v.status === 'verified' || v.status === 'active').length})
        </button>
        <button 
          className={`vet-tab-btn ${activeTab === 'rejected' ? 'active' : ''}`}
          onClick={() => setActiveTab('rejected')}
        >
          Rejected & Removed ({vets.filter(v => v.status === 'rejected' || v.status === 'removed').length})
        </button>
      </div>

      {loading ? (
        <div className="vet-loading-msg">Loading verification records...</div>
      ) : (
        <div className="vet-cards-container">
          {filteredVets.map(vet => (
            <div className={`vet-card-item card status-${vet.status}`} key={vet.id}>
              
              <div className="vet-card-body">
                  <div className="vet-avatar-box">
                    {getInitials(vet.full_name)}
                  </div>

                  <div className="vet-card-info">
                    <div className="vet-title-row">
                      <h3 className="vet-title">{vet.full_name}</h3>
                      <span className="vet-spec-pill">
                        {vet.specialization || 'General Practitioner'}
                      </span>
                      {isOwner(vet) && <span className="vet-spec-pill">Also a farmer</span>}
                    </div>

                    <div className="vet-meta-grid">
                      <div>
                        <strong className="vet-meta-label">License No:</strong>
                        <span className="font-mono vet-meta-val ml-1">
                          {vet.pvmc_number || 'N/A'}
                        </span>
                        {vet.pvmc_number && (
                          <button 
                            className="vet-inline-copy-btn" 
                            onClick={() => copyToClipboard(vet.pvmc_number)}
                            title="Copy license number"
                          >
                            <Copy size={11} />
                          </button>
                        )}
                      </div>

                      <div>
                        <strong className="vet-meta-label">Phone:</strong>
                        <span className="vet-meta-val ml-1">
                          {vet.phone_number || 'N/A'}
                        </span>
                      </div>

                      <div>
                        <strong className="vet-meta-label">City / District:</strong>
                        <span className="vet-meta-val ml-1">
                          {vet.district || 'N/A'}
                        </span>
                      </div>

                      <div>
                        <strong className="vet-meta-label">Experience:</strong>
                        <span className="vet-meta-val ml-1">
                          {vet.experience_years ? `${vet.experience_years} years` : 'Clinical practice'}
                        </span>
                      </div>

                      <div>
                        <strong className="vet-meta-label">Joined:</strong>
                        <span className="vet-meta-val ml-1">
                          {vet.created_at ? new Date(vet.created_at).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : 'Recent'}
                        </span>
                      </div>

                      <div>
                        <strong className="vet-meta-label">Consultations:</strong>
                        <span className="vet-meta-val ml-1 text-[#135431]">
                          {vet.vet_consultations_count || 0} cases handled
                        </span>
                      </div>
                    </div>

                    {/* Registration Verification Documents Strip (PVMC & CNIC) */}
                    <div className="vet-docs-verification-strip">
                      <div className="vet-docs-strip-header">
                        <div className="vet-docs-strip-title">
                          <FileText size={14} color="#135431" />
                          <span>Verification Documents (PVMC & CNIC)</span>
                        </div>
                        {vet.license_document_url && vet.cnic_document_url ? (
                          <span className="vet-doc-count-badge success">
                            <CheckCircle2 size={12} />
                            <span>Both Documents Attached</span>
                          </span>
                        ) : vet.license_document_url || vet.cnic_document_url ? (
                          <span className="vet-doc-count-badge warning">
                            <AlertCircle size={12} />
                            <span>1 of 2 Documents Attached</span>
                          </span>
                        ) : (
                          <span className="vet-doc-count-badge empty">
                            <AlertCircle size={12} />
                            <span>No Documents Uploaded</span>
                          </span>
                        )}
                      </div>

                      <div className="vet-docs-grid">
                        {/* Document 1: PVMC License Document */}
                        <div className={`vet-doc-card-tile ${vet.license_document_url ? 'attached' : 'empty'}`}>
                          <div className="vet-doc-tile-left">
                            <div className="vet-doc-type-icon pvmc">
                              <Award size={15} />
                            </div>
                            <div className="vet-doc-text-block">
                              <span className="vet-doc-type-title">PVMC License</span>
                              <span className="vet-doc-type-val font-mono">{vet.pvmc_number || 'N/A'}</span>
                            </div>
                          </div>
                          {vet.license_document_url ? (
                            <a
                              href={resolveImageUrl(vet.license_document_url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="vet-doc-view-btn license-btn"
                              onClick={(e) => e.stopPropagation()}
                              title="Open official PVMC License document in new window"
                            >
                              <Download size={13} />
                              <span>View License ↗</span>
                            </a>
                          ) : (
                            <span className="vet-doc-missing-chip">Not Attached</span>
                          )}
                        </div>

                        {/* Document 2: Doctor CNIC Document */}
                        <div className={`vet-doc-card-tile ${vet.cnic_document_url ? 'attached' : 'empty'}`}>
                          <div className="vet-doc-tile-left">
                            <div className="vet-doc-type-icon cnic">
                              <UserCheck size={15} />
                            </div>
                            <div className="vet-doc-text-block">
                              <span className="vet-doc-type-title">Doctor National CNIC</span>
                              <span className="vet-doc-type-val font-mono">{vet.cnic || 'CNIC Pending'}</span>
                            </div>
                          </div>
                          {vet.cnic_document_url ? (
                            <a
                              href={resolveImageUrl(vet.cnic_document_url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="vet-doc-view-btn cnic-btn"
                              onClick={(e) => e.stopPropagation()}
                              title="Open Doctor CNIC document in new window"
                            >
                              <Download size={13} />
                              <span>View CNIC ↗</span>
                            </a>
                          ) : (
                            <span className="vet-doc-missing-chip">Not Attached</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
              </div>

              {/* Card Footer: Status on one end, View Full Profile on opposite end */}
              <div className="vet-card-footer">
                <span className={`badge ${
                  vet.status === 'verified' || vet.status === 'approved' || vet.status === 'active'
                    ? 'badge-green' 
                    : vet.status === 'info_requested' 
                    ? 'badge-orange' 
                    : vet.status === 'rejected'
                    ? 'badge-red'
                    : 'badge-orange'
                }`}>
                  {vet.status === 'verified' || vet.status === 'approved' || vet.status === 'active'
                    ? 'VERIFIED DOCTOR' 
                    : vet.status === 'info_requested' 
                    ? 'INFO REQUESTED' 
                    : vet.status.toUpperCase()}
                </span>

                <div className="vet-card-footer-actions">
                  {activeTab === 'pending' && (
                    <div className="vet-action-btns">
                      <button 
                        className="vet-btn-inspect-quick" 
                        onClick={() => setSelectedVetForProfile(vet)}
                        title="Compare PVMC license against Doctor CNIC before deciding"
                      >
                        <ShieldCheck size={13} />
                        <span>Compare Docs</span>
                      </button>
                      {vet.status === 'pending' && (
                        <button className="vet-req-info-btn" onClick={() => askFor(vet, 'request_info')} title="Ask for missing information">
                          <AlertCircle size={14} />
                          <span>Ask for Info</span>
                        </button>
                      )}
                      <button 
                        className="vet-approve-btn" 
                        onClick={() => handleAction(vet, 'approve')}
                        title="Approve and verify doctor"
                      >
                        <Check size={14} />
                        <span>Approve</span>
                      </button>
                      <button 
                        className="vet-reject-btn" 
                        onClick={() => handleReject(vet)}
                        title="Reject application"
                      >
                        <X size={14} />
                        <span>Reject</span>
                      </button>
                    </div>
                  )}

                  {activeTab === 'approved' && (
                    <button className="vet-reject-btn" onClick={() => handleRemove(vet)} title="Remove only the vet side of this account">
                      <X size={14} />
                      <span>Remove Vet Access</span>
                    </button>
                  )}
                  {activeTab === 'rejected' && vet.isApplicant && (
                    <button className="vet-approve-btn" onClick={() => handleAction(vet, 'approve')} title="Verify this doctor after all">
                      <Check size={14} />
                      <span>Approve</span>
                    </button>
                  )}

                  <button 
                    className="vet-view-profile-btn" 
                    onClick={() => setSelectedVetForProfile(vet)}
                    title="Inspect licensing credentials and owner CNIC side-by-side"
                  >
                    <ShieldCheck size={13} />
                    <span>Inspect & Verify Docs</span>
                  </button>
                </div>
              </div>

            </div>
          ))}

          {filteredVets.length === 0 && (
            <div className="card vet-empty-card">
              No veterinarians found in this status category.
            </div>
          )}
        </div>
      )}

      {/* FULL DOCTOR PROFILE MODAL */}
      {selectedVetForProfile && (
        <div 
          className="vet-modal-backdrop" 
          role="presentation" onClick={() => setSelectedVetForProfile(null)}
        >
          <div 
            className="vet-modal-content card verification-modal-card" 
            role="presentation" onClick={(e) => e.stopPropagation()}
          >
            <div className="vet-profile-modal-header verification-modal-sticky-header">
              <div className="flex items-center gap-3.5">
                <div className="vet-modal-avatar-box">
                  {getInitials(selectedVetForProfile.full_name)}
                </div>
                <div>
                  <h3 className="vet-modal-title">{selectedVetForProfile.full_name}</h3>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="vet-spec-pill m-0">
                      {selectedVetForProfile.specialization || 'Veterinary Doctor'}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      PVMC #{selectedVetForProfile.pvmc_number || 'N/A'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className={`badge ${
                  selectedVetForProfile.status === 'verified' || selectedVetForProfile.status === 'approved' 
                    ? 'badge-green' 
                    : selectedVetForProfile.status === 'rejected'
                    ? 'badge-red'
                    : 'badge-orange'
                }`}>
                  {selectedVetForProfile.status === 'verified' || selectedVetForProfile.status === 'approved' 
                    ? 'VERIFIED' 
                    : selectedVetForProfile.status.toUpperCase()}
                </span>
                <button 
                  onClick={() => setSelectedVetForProfile(null)}
                  className="vet-modal-close-icon"
                  title="Close"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Profile Info Grid */}
            <div className="vet-modal-grid">
              <div className="vet-modal-box">
                <span className="vet-modal-label">Registered Email</span>
                <strong className="vet-modal-val">{selectedVetForProfile.email || 'N/A'}</strong>
              </div>

              <div className="vet-modal-box">
                <span className="vet-modal-label">Phone Number</span>
                <strong className="vet-modal-val">{selectedVetForProfile.phone_number || 'N/A'}</strong>
              </div>

              <div className="vet-modal-box">
                <span className="vet-modal-label">Doctor National CNIC</span>
                <strong className="vet-modal-val font-mono">{selectedVetForProfile.cnic || 'N/A'}</strong>
              </div>

              <div className="vet-modal-box">
                <span className="vet-modal-label">PVMC Registration Number</span>
                <div className="flex items-center gap-1.5">
                  <strong className="vet-modal-val font-mono">{selectedVetForProfile.pvmc_number || 'N/A'}</strong>
                  {selectedVetForProfile.pvmc_number && (
                    <button 
                      className="vet-inline-copy-btn" 
                      onClick={() => copyToClipboard(selectedVetForProfile.pvmc_number)}
                    >
                      <Copy size={11} />
                    </button>
                  )}
                </div>
              </div>

              <div className="vet-modal-box">
                <span className="vet-modal-label">Clinical Experience</span>
                <strong className="vet-modal-val">
                  {selectedVetForProfile.experience_years ? `${selectedVetForProfile.experience_years} years practice` : 'General Clinical Practice'}
                </strong>
              </div>

              <div className="vet-modal-box">
                <span className="vet-modal-label">Clinic / District Location</span>
                <strong className="vet-modal-val">{selectedVetForProfile.district || 'N/A'}</strong>
              </div>

              <div className="vet-modal-box col-span-2">
                <span className="vet-modal-label">Registration Date</span>
                <strong className="vet-modal-val">
                  {selectedVetForProfile.created_at ? new Date(selectedVetForProfile.created_at).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : 'Recent'}
                </strong>
              </div>
            </div>

            {/* Official Regulatory Documents & CNIC Cross-Check */}
            <div className="verification-docs-container">
              <VerificationDocsHeader />

              <div className="verification-docs-grid">
                <VerificationDocCard
                  variant="license"
                  title="PVMC Official License"
                  url={selectedVetForProfile.license_document_url}
                  details={[
                    { label: 'License No', value: selectedVetForProfile.pvmc_number || 'N/A', mono: true },
                    { label: 'Specialty', value: selectedVetForProfile.specialization || 'N/A' }
                  ]}
                  buttonLabel="View / Download License"
                />
                <VerificationDocCard
                  variant="cnic"
                  title="Doctor National CNIC"
                  url={selectedVetForProfile.cnic_document_url}
                  details={[
                    { label: 'Doctor', value: selectedVetForProfile.full_name },
                    { label: 'CNIC No', value: selectedVetForProfile.cnic || 'N/A', mono: true }
                  ]}
                  buttonLabel="View / Download CNIC"
                />
              </div>

              {/* Match Verification Helper Checklist */}
              <div className="verification-checklist-box">
                <span className="verification-checklist-title">
                  Verification Cross-Check Checklist:
                </span>
                <div className="verification-checklist-chips">
                  <span className="verification-checklist-chip">
                    <CheckCircle2 size={13} color="#16a34a" /> Doctor: <strong>{selectedVetForProfile.full_name}</strong>
                  </span>
                  <span className="verification-checklist-chip">
                    <CheckCircle2 size={13} color="#16a34a" /> CNIC: <strong>{selectedVetForProfile.cnic || 'N/A'}</strong>
                  </span>
                  <span className="verification-checklist-chip">
                    <CheckCircle2 size={13} color="#16a34a" /> PVMC License: <strong>{selectedVetForProfile.pvmc_number || 'N/A'}</strong>
                  </span>
                </div>

                {/* Direct Verification Action inside Modal if Pending */}
                {(selectedVetForProfile.status === 'pending' || selectedVetForProfile.status === 'info_requested') && (
                  <div className="verification-quick-actions-row">
                    <button
                      type="button"
                      onClick={() => handleAction(selectedVetForProfile, 'approve')}
                      className="verification-btn-approve-quick"
                    >
                      <Check size={16} />
                      <span>Verify Doctor & Grant Platform Access</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReject(selectedVetForProfile)}
                      className="verification-btn-reject-quick"
                    >
                      <X size={16} />
                      <span>Reject Application</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Platform Activity Stats */}
            <div className="verification-stats-summary-grid">
              <div className="verification-stat-box green">
                <span className="verification-stat-number">
                  {selectedVetForProfile.vet_consultations_count || 0}
                </span>
                <span className="verification-stat-label">Cases Handled</span>
              </div>

              <div className="verification-stat-box blue">
                <span className="verification-stat-number">
                  {selectedVetForProfile.vet_completed_consultations || 0}
                </span>
                <span className="verification-stat-label">Completed Cases</span>
              </div>

              <div className="verification-stat-box gray">
                <span className="verification-stat-number">
                  {selectedVetForProfile.vet_reviewed_cases || 0}
                </span>
                <span className="verification-stat-label">Reviewed Scans</span>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="vet-modal-actions justify-between border-t border-slate-100 pt-4">
              <div>
                {(selectedVetForProfile.status === 'pending' || selectedVetForProfile.status === 'info_requested') && (
                  <div className="flex gap-2">
                    <button 
                      onClick={() => handleAction(selectedVetForProfile, 'approve')}
                      className="vet-modal-approve-btn"
                    >
                      Verify Doctor
                    </button>
                    <button 
                      onClick={() => handleReject(selectedVetForProfile)}
                      className="vet-modal-reject-btn"
                    >
                      Reject Application
                    </button>
                  </div>
                )}
              </div>

              <button 
                onClick={() => setSelectedVetForProfile(null)}
                className="vet-close-btn-main"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Request Info Modal */}
      {selectedVetForInfo && (
        <div 
          className="vet-modal-backdrop" 
          role="presentation" onClick={() => setSelectedVetForInfo(null)}
        >
          <div 
            className="vet-modal-content card" 
            role="presentation" onClick={(e) => e.stopPropagation()}
          >
            <h3 className="vet-modal-title">
              {messageAction === 'reject' ? 'Reject Application' : 'Request Additional Information'}
            </h3>
            <p className="vet-modal-subtitle">
              {messageAction === 'reject' ? 'Tell ' : 'Ask '}
              <strong>{selectedVetForInfo.full_name}</strong>
              {messageAction === 'reject' ? ' why the application is not approved.' : ' for the information or documents that are missing.'}
              {selectedVetForInfo.isApplicant ? ' They read it in the app and can apply again.' : ' They get it by email.'}
            </p>

            <textarea 
              className="vet-modal-textarea"
              placeholder="e.g. Please upload a clearer copy of your PVMC certificate showing the issue and expiry dates..."
              value={infoRequestMessage}
              onChange={(e) => setInfoRequestMessage(e.target.value)}
            />

            <div className="vet-modal-actions">
              <button 
                className="vet-cancel-btn"
                onClick={() => {
                  setSelectedVetForInfo(null);
                  setInfoRequestMessage('');
                }}
              >
                Cancel
              </button>
              <button 
                className="vet-submit-req-btn" 
                onClick={submitInfoRequest}
                disabled={!infoRequestMessage.trim()}
              >
                {messageAction === 'reject' ? 'Reject Application' : 'Send Request'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
