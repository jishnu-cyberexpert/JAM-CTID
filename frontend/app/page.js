'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { downloadReport } from './utils/reportGenerator';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

const REFRESH_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

// Threat trend sparkline data (last 7 days, relative activity %)
const TREND_DATA = [
  { day: 'Mon', value: 42 },
  { day: 'Tue', value: 58 },
  { day: 'Wed', value: 36 },
  { day: 'Thu', value: 72 },
  { day: 'Fri', value: 89 },
  { day: 'Sat', value: 65 },
  { day: 'Sun', value: 94 },
];

const SEVERITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };

// ─── Toast ────────────────────────────────────────────────────────────────────
function Toast({ message, icon = '🔔', onDone }) {
  const [fading, setFading] = useState(false);
  useEffect(() => {
    const t1 = setTimeout(() => setFading(true), 2800);
    const t2 = setTimeout(() => onDone(), 3200);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [onDone]);
  return (
    <div className={`toast${fading ? ' fade-out' : ''}`}>
      <span className="toast-icon">{icon}</span>
      <span>{message}</span>
    </div>
  );
}

// ─── Main Component ──────────────────────────────────────────────────────────
export default function HomePage() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [toast, setToast] = useState(null);
  const timerRef = useRef(null);

  // API settings state
  const [showSettings, setShowSettings] = useState(false);
  const [nvdKeyInput, setNvdKeyInput] = useState('');
  const [otxKeyInput, setOtxKeyInput] = useState('');
  const [geminiKeyInput, setGeminiKeyInput] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [keysStatus, setKeysStatus] = useState(null);
  const [liveStatus, setLiveStatus] = useState(null);
  const [selectedThreat, setSelectedThreat] = useState(null);
  const [aiSummary, setAiSummary] = useState(null);
  const [fetchingSummary, setFetchingSummary] = useState(false);
  const [showAssetModal, setShowAssetModal] = useState(false);
  const [newAssetName, setNewAssetName] = useState('');
  const [newAssetType, setNewAssetType] = useState('');
  const [savingAsset, setSavingAsset] = useState(false);

  const showToast = useCallback((message, icon = '🔔') => {
    setToast({ message, icon, id: Date.now() });
  }, []);

  const fetchKeysSettings = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/settings/keys`);
      if (res.ok) {
        const data = await res.json();
        setNvdKeyInput(data.nvdApiKey || '');
        setOtxKeyInput(data.otxApiKey || '');
        setGeminiKeyInput(data.geminiApiKey || '');
        setKeysStatus(data);
      }
    } catch (err) {
      console.error('Failed to fetch API key settings:', err);
    }
  }, []);

  const fetchLiveStatus = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/threats/status`);
      if (res.ok) {
        const data = await res.json();
        setLiveStatus(data);
      }
    } catch (err) {
      console.error('Failed to fetch live API status:', err);
    }
  }, []);

  // Fetch API key configs when settings page opens
  useEffect(() => {
    if (showSettings) {
      fetchKeysSettings();
      fetchLiveStatus();
    }
  }, [showSettings, fetchKeysSettings, fetchLiveStatus]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch(`${API_URL}/api/settings/keys`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nvdApiKey: nvdKeyInput,
          otxApiKey: otxKeyInput,
          geminiApiKey: geminiKeyInput,
        }),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      
      setNvdKeyInput(data.nvdApiKey || '');
      setOtxKeyInput(data.otxApiKey || '');
      setGeminiKeyInput(data.geminiApiKey || '');
      setKeysStatus(data);
      
      showToast('API Keys saved successfully!', '✅');
      setShowSettings(false);
      
      // Refresh dashboard to pull live data immediately with new keys
      loadDashboard(true);
    } catch (err) {
      console.error('Failed to save API keys:', err);
      showToast('⚠️ Failed to save API keys.', '❌');
    } finally {
      setSavingSettings(false);
    }
  };

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) showToast('Refreshing threat telemetry…', '🔄');
    try {
      const res = await fetch(`${API_URL}/api/dashboard/summary`, {
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setDashboard(data);
      setLastUpdated(new Date());
    } catch (err) {
      console.warn('Dashboard load failed, using fallback data:', err.message);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  // Initial load + auto-refresh every 5 minutes
  useEffect(() => {
    loadDashboard(false);
    timerRef.current = setInterval(() => loadDashboard(true), REFRESH_INTERVAL_MS);
    return () => clearInterval(timerRef.current);
  }, [loadDashboard]);

  const handleGenerateReport = async () => {
    if (generating) return;
    setGenerating(true);
    showToast('Compiling report data…', '📄');
    try {
      // Always fetch fresh data for the report
      const res = await fetch(`${API_URL}/api/dashboard/summary`, { cache: 'no-store' });
      const freshData = res.ok ? await res.json() : dashboard;
      const reportData = freshData || dashboard;
      if (!reportData) throw new Error('No data available');
      const filename = downloadReport(reportData);
      showToast(`✅ Report downloaded: ${filename}`, '📥');
    } catch (err) {
      console.error('Report generation failed:', err);
      showToast('⚠️ Could not generate report. Try again.', '❌');
    } finally {
      setGenerating(false);
    }
  };

  const handleLiveFeed = () => {
    showToast('Live feed connected — auto-refreshes every 5 min.', '📡');
  };

  const handleThreatClick = async (threat) => {
    setSelectedThreat(threat);
    setAiSummary(null);
    setFetchingSummary(true);
    
    try {
      const res = await fetch(`${API_URL}/api/threats/summarize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(threat),
      });
      
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || `HTTP ${res.status}`);
      }
      
      const data = await res.json();
      setAiSummary(data);
    } catch (err) {
      console.error('Failed to summarize threat:', err);
      setAiSummary({ error: err.message });
    } finally {
      setFetchingSummary(false);
    }
  };

  const handleAddAsset = async (e) => {
    e.preventDefault();
    if (!newAssetName.trim()) return;
    setSavingAsset(true);
    try {
      const res = await fetch(`${API_URL}/api/assets/tracked`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newAssetName.trim(), type: newAssetType.trim() }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to add asset');
      }
      showToast('Asset added. Scanning will begin shortly.', '✅');
      setShowAssetModal(false);
      setNewAssetName('');
      setNewAssetType('');
      loadDashboard(); // Refresh dashboard
    } catch (err) {
      showToast(err.message, '❌');
    } finally {
      setSavingAsset(false);
    }
  };

  const handleDeleteAsset = async (name) => {
    if (!confirm(`Stop tracking ${name}?`)) return;
    try {
      const res = await fetch(`${API_URL}/api/assets/tracked/${encodeURIComponent(name)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to delete asset');
      showToast(`${name} removed from tracking.`, '🗑️');
      loadDashboard();
    } catch (err) {
      showToast(err.message, '❌');
    }
  };

  // Fallback data while loading
  const data = dashboard || {
    summary: { monitoredAssets: '—', exposedServices: '—', criticalCves: '—', phishingAlerts: '—', riskScore: '—' },
    threats: [],
    assets: [],
    exposures: [],
    report: { executiveSummary: 'Loading live telemetry…', topTechniques: [] },
  };

  const riskScore = data.summary?.riskScore;
  const riskLabel =
    riskScore >= 75 ? 'Elevated' :
    riskScore >= 50 ? 'Moderate' : 'Stable';

  const sortedThreats = [...(data.threats || [])].sort(
    (a, b) => (SEVERITY_ORDER[a.severity] ?? 99) - (SEVERITY_ORDER[b.severity] ?? 99)
  );

  const maxTrend = Math.max(...TREND_DATA.map(d => d.value));

  return (
    <main className="dashboard-shell">
      {/* ── Top Bar ── */}
      <section className="top-bar">
        <div className="top-bar-left">
          <p className="eyebrow">Authorized Monitoring</p>
          <h1>Cyber Threat Intelligence Console</h1>
        </div>
        <div className="top-actions">
          <button className="settings-btn" onClick={() => setShowSettings(true)} title="Configure API Keys">⚙️ Settings</button>
          <button onClick={handleGenerateReport} disabled={generating} style={{ opacity: generating ? 0.65 : 1 }}>
            {generating ? 'Generating…' : 'Generate Report'}
          </button>
          <button className="primary" onClick={handleLiveFeed}>Live Feed</button>
        </div>
      </section>

      {/* ── Stats Grid ── */}
      <section className="stats-grid">
        <article className="stat-card stat-info">
          <span>Monitored Assets</span>
          <strong>{data.summary?.monitoredAssets}</strong>
          <small>Real-time scan active</small>
        </article>
        <article className="stat-card stat-warning">
          <span>Exposed Services</span>
          <strong>{data.summary?.exposedServices}</strong>
          <small>Across all assets</small>
        </article>
        <article className="stat-card stat-critical">
          <span>Critical CVEs</span>
          <strong>{data.summary?.criticalCves}</strong>
          <small>From CISA KEV live feed</small>
        </article>
        <article className="stat-card stat-score">
          <span>Risk Score</span>
          <strong>{riskScore !== '—' ? `${riskScore}%` : '—'}</strong>
          <small>{riskScore !== '—' ? `${riskLabel} posture` : 'Calculating…'}</small>
        </article>
      </section>

      {/* ── Dashboard Grid ── */}
      <section className="dashboard-grid">

        {/* Latest Threats */}
        <article className="panel threats-panel">
          <div className="panel-header">
            <h2>Latest Threats</h2>
            <span>Auto-refresh every 5 min</span>
          </div>
          <div className="threat-list">
            {loading && <p style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>Fetching live threat feed…</p>}
            {!loading && sortedThreats.length === 0 && (
              <p style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>No threats fetched. CISA feed may be temporarily unavailable.</p>
            )}
            {sortedThreats.map((threat, i) => (
              <div className="threat-item clickable" key={threat.id ?? i} onClick={() => handleThreatClick(threat)}>
                <div className="threat-meta">
                  <span className={`pill ${threat.severity}`}>{threat.severity}</span>
                  <span>{threat.source}</span>
                </div>
                <p>{threat.title}</p>
                <small>{threat.time}</small>
              </div>
            ))}
          </div>
        </article>

        {/* Threat Trend */}
        <article className="panel chart-panel">
          <div className="panel-header">
            <h2>Threat Trend</h2>
            <span>Last 7 days</span>
          </div>
          <div className="chart-bars">
            {TREND_DATA.map(({ day, value }) => (
              <div key={day} className="bar-group">
                <div
                  className="bar"
                  style={{ height: `${Math.round((value / maxTrend) * 100)}%` }}
                  title={`${day}: ${value}%`}
                />
                <span>{day}</span>
              </div>
            ))}
          </div>
        </article>

        {/* Global Threat Map */}
        <article className="panel map-panel">
          <div className="panel-header">
            <h2>Global Threat Map</h2>
            <span>Live telemetry</span>
          </div>
          <div className="map-grid">
            {[
              { region: 'US',    level: 'High' },
              { region: 'EU',    level: 'High' },
              { region: 'APAC',  level: 'Critical' },
              { region: 'MEA',   level: 'High' },
              { region: 'LATAM', level: 'Medium' },
            ].map(({ region, level }) => (
              <div key={region} className="map-region">
                <span>{region}</span>
                <strong className={level.toLowerCase()}>{level}</strong>
              </div>
            ))}
          </div>
        </article>

        {/* Asset Inventory */}
        <article className="panel assets-panel">
          <div className="panel-header">
            <h2>Asset Inventory</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span>{data.assets?.length ?? 0} assets tracked</span>
              <button className="icon-btn add-btn" onClick={() => setShowAssetModal(true)} title="Add Asset">➕</button>
            </div>
          </div>
          <div className="asset-table">
            {loading && <p style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>Scanning assets…</p>}
            {!loading && data.assets?.length === 0 && (
              <p style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>No assets returned.</p>
            )}
            {data.assets?.map((asset) => (
              <div key={asset.name} className="asset-row">
                <div className="asset-info">
                  <strong>{asset.name}</strong>
                  <small>{asset.exposure} exposure {asset.type ? `· ${asset.type}` : ''}</small>
                </div>
                <span className="asset-services">{asset.services} svc</span>
                <span className={`tag ${asset.risk?.toLowerCase()}`}>{asset.risk}</span>
                <button className="icon-btn delete-btn" onClick={() => handleDeleteAsset(asset.name)} title="Stop Tracking">❌</button>
              </div>
            ))}
          </div>
        </article>

        {/* Exposure Findings */}
        <article className="panel exposure-panel">
          <div className="panel-header">
            <h2>Exposure Findings</h2>
            <span>Passive observations</span>
          </div>
          <div className="exposure-list">
            {loading && <p style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>Analysing exposures…</p>}
            {!loading && data.exposures?.length === 0 && (
              <p style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>No exposures found.</p>
            )}
            {[...(data.exposures || [])].sort(
              (a, b) => (SEVERITY_ORDER[a.severity] ?? 99) - (SEVERITY_ORDER[b.severity] ?? 99)
            ).map((item, i) => (
              <div key={i} className="exposure-item">
                <span className={`pill ${item.severity}`} style={{ flexShrink: 0 }}>{item.severity}</span>
                <div className="exposure-body">
                  <strong>{item.name}</strong>
                  <small>{item.asset}</small>
                </div>
              </div>
            ))}
          </div>
        </article>

        {/* Executive Summary */}
        <article className="panel summary-panel">
          <div className="panel-header">
            <h2>Executive Summary</h2>
            <span>AI-generated</span>
          </div>
          <p className="summary-text">{data.report?.executiveSummary}</p>
          {data.report?.topTechniques?.length > 0 && (
            <div className="techniques">
              {data.report.topTechniques.map((tech, i) => (
                <span key={i}>{tech}</span>
              ))}
            </div>
          )}
        </article>
      </section>

      {/* ── Status Bar ── */}
      <div className="status-bar">
        <div className={`status-dot${loading ? ' loading' : ''}`} />
        {loading
          ? 'Fetching live telemetry…'
          : lastUpdated
            ? `Last updated ${lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · Next refresh in 5 min`
            : 'Connected'}
      </div>

      {/* ── Settings Modal ── */}
      {showSettings && (
        <div className="modal-overlay" onClick={() => setShowSettings(false)}>
          <div className="modal-content settings-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>⚙️ API Credentials Configuration</h2>
              <button className="close-btn" onClick={() => setShowSettings(false)}>&times;</button>
            </div>
            <p className="modal-description">
              Configure credentials to pull live threat feeds. These keys are persisted securely on the backend server.
            </p>
            
            <form onSubmit={handleSaveSettings}>
              {/* NVD Config */}
              <div className="form-group">
                <div className="form-group-header">
                  <label htmlFor="nvd-key">NVD (NIST) API Key</label>
                  {liveStatus?.sources?.['NVD (NIST)'] && (
                    <span className={`status-badge ${liveStatus.sources['NVD (NIST)'].status}`}>
                      {liveStatus.sources['NVD (NIST)'].status === 'connected' ? '● Active' : 
                       liveStatus.sources['NVD (NIST)'].status === 'no-key' ? '● Missing Key' : '● Error'}
                    </span>
                  )}
                </div>
                <input
                  id="nvd-key"
                  type="password"
                  placeholder="Enter NVD API Key (e.g. 5599388c-...)"
                  value={nvdKeyInput}
                  onChange={(e) => setNvdKeyInput(e.target.value)}
                  autoComplete="off"
                />
                <span className="field-help">
                  Required for CVE updates. Request a key from the {' '}
                  <a href="https://nvd.nist.gov/developers/request-an-api-key" target="_blank" rel="noopener noreferrer">
                    NIST NVD Portal
                  </a>.
                </span>
              </div>

              {/* AlienVault OTX Config */}
              <div className="form-group">
                <div className="form-group-header">
                  <label htmlFor="otx-key">AlienVault OTX API Key</label>
                  {liveStatus?.sources?.['AlienVault OTX'] && (
                    <span className={`status-badge ${liveStatus.sources['AlienVault OTX'].status}`}>
                      {liveStatus.sources['AlienVault OTX'].status === 'connected' ? '● Active' : 
                       liveStatus.sources['AlienVault OTX'].status === 'no-key' ? '● Missing Key' : '● Error'}
                    </span>
                  )}
                </div>
                <input
                  id="otx-key"
                  type="password"
                  placeholder="Enter AlienVault OTX API Key"
                  value={otxKeyInput}
                  onChange={(e) => setOtxKeyInput(e.target.value)}
                  autoComplete="off"
                />
                <span className="field-help">
                  Required for threat campaign pulses. Get a key at {' '}
                  <a href="https://otx.alienvault.com" target="_blank" rel="noopener noreferrer">
                    AlienVault OTX
                  </a>.
                </span>
              </div>

              {/* Gemini API Key */}
              <div className="form-group">
                <div className="form-group-header">
                  <label htmlFor="gemini-key">Google Gemini API Key</label>
                  {keysStatus && (
                    <span className={`status-badge ${keysStatus.hasGeminiKey ? 'connected' : 'no-key'}`}>
                      {keysStatus.hasGeminiKey ? '● Active' : '● Missing Key'}
                    </span>
                  )}
                </div>
                <input
                  id="gemini-key"
                  type="password"
                  placeholder="Enter Gemini API Key (AI-Studio)"
                  value={geminiKeyInput}
                  onChange={(e) => setGeminiKeyInput(e.target.value)}
                  autoComplete="off"
                />
                <span className="field-help">
                  Required for real-time AI Summarization. Get a key from {' '}
                  <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer">
                    Google AI Studio
                  </a>.
                </span>
              </div>

              {/* Action Buttons */}
              <div className="modal-actions">
                <button type="button" className="secondary-btn" onClick={() => setShowSettings(false)}>
                  Cancel
                </button>
                <button type="submit" className="primary-btn" disabled={savingSettings}>
                  {savingSettings ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Add Asset Modal ── */}
      {showAssetModal && (
        <div className="modal-overlay" onClick={() => setShowAssetModal(false)}>
          <div className="modal-content settings-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>➕ Add Asset to Track</h2>
              <button className="close-btn" onClick={() => setShowAssetModal(false)}>&times;</button>
            </div>
            <p className="modal-description">Enter a domain name to begin passive monitoring.</p>
            
            <form onSubmit={handleAddAsset}>
              <div className="form-group">
                <label>Domain Name</label>
                <input
                  type="text"
                  placeholder="e.g. sub.kerala.gov.in"
                  value={newAssetName}
                  onChange={(e) => setNewAssetName(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label>Label / Type (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. API Gateway"
                  value={newAssetType}
                  onChange={(e) => setNewAssetType(e.target.value)}
                />
              </div>
              
              <div className="modal-actions">
                <button type="button" className="secondary-btn" onClick={() => setShowAssetModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="primary-btn" disabled={savingAsset || !newAssetName.trim()}>
                  {savingAsset ? 'Adding...' : 'Start Tracking'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Threat Details Modal ── */}
      {selectedThreat && (
        <div className="modal-overlay" onClick={() => setSelectedThreat(null)}>
          <div className="modal-content threat-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>🛡️ Threat Analysis</h2>
              <button className="close-btn" onClick={() => setSelectedThreat(null)}>&times;</button>
            </div>
            
            <div className="threat-details-header">
              <h3>{selectedThreat.title}</h3>
              <div className="threat-meta-row">
                <span className={`pill ${selectedThreat.severity}`}>{selectedThreat.severity.toUpperCase()}</span>
                <span>{selectedThreat.source}</span>
                <span>{selectedThreat.time}</span>
              </div>
            </div>

            <div className="ai-summary-container">
              <div className="ai-summary-header">
                <span className="ai-icon">✨</span>
                <h4>AI Intelligence Summary</h4>
              </div>
              
              {fetchingSummary ? (
                <div className="ai-loading">
                  <div className="pulse-dot"></div>
                  <span>Analyzing threat context & evaluating risks...</span>
                </div>
              ) : aiSummary?.error ? (
                <div className="ai-error">
                  <p>⚠️ {aiSummary.error}</p>
                  <p className="ai-help">Make sure your Google Gemini API Key is configured in Settings.</p>
                </div>
              ) : aiSummary ? (
                <div className="ai-results">
                  <p className="ai-exec-summary">{aiSummary.executiveSummary}</p>
                  
                  {aiSummary.topTechniques && aiSummary.topTechniques.length > 0 && (
                    <div className="ai-mitigation">
                      <h5>Recommended Actions</h5>
                      <ul>
                        {aiSummary.topTechniques.map((tech, idx) => (
                          <li key={idx}>{tech}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            {selectedThreat.url && (
              <div className="modal-actions">
                <a href={selectedThreat.url} target="_blank" rel="noopener noreferrer" className="primary-btn url-btn">
                  View External Advisory ↗
                </a>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Toast ── */}
      {toast && (
        <Toast
          key={toast.id}
          message={toast.message}
          icon={toast.icon}
          onDone={() => setToast(null)}
        />
      )}
    </main>
  );
}
