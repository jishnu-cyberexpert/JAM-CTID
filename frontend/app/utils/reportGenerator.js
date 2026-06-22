/**
 * Generates a complete, self-contained HTML report from dashboard data.
 * Downloads it as a .html file the user can open and print-to-PDF.
 */

const SEVERITY_COLOR = {
  critical: { bg: '#2a1219', border: '#ff5a5f', text: '#ff5a5f', badge: '#ff5a5f22' },
  high:     { bg: '#1f1a10', border: '#ff9f43', text: '#ff9f43', badge: '#ff9f4322' },
  medium:   { bg: '#1e1b10', border: '#f7c948', text: '#f7c948', badge: '#f7c94822' },
  low:      { bg: '#0d1f16', border: '#2ed573', text: '#2ed573', badge: '#2ed57322' },
};

function severityBadge(sev = 'low') {
  const s = sev.toLowerCase();
  const c = SEVERITY_COLOR[s] || SEVERITY_COLOR.low;
  return `<span style="display:inline-block;padding:2px 10px;border-radius:999px;background:${c.badge};color:${c.text};border:1px solid ${c.border};font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;">${sev}</span>`;
}

function buildThreatRows(threats = []) {
  if (!threats.length) return '<tr><td colspan="3" style="color:#7d8fb5;text-align:center;padding:16px;">No threat data available</td></tr>';
  return threats.map((t, i) => `
    <tr style="border-bottom:1px solid #1e2d4a;">
      <td style="padding:10px 12px;font-size:13px;color:#e6eefc;">${t.title || '—'}</td>
      <td style="padding:10px 12px;font-size:12px;color:#7d8fb5;">${t.source || '—'}</td>
      <td style="padding:10px 12px;">${severityBadge(t.severity)}</td>
      <td style="padding:10px 12px;font-size:12px;color:#7d8fb5;">${t.time || '—'}</td>
    </tr>
  `).join('');
}

function buildAssetRows(assets = []) {
  if (!assets.length) return '<tr><td colspan="4" style="color:#7d8fb5;text-align:center;padding:16px;">No asset data available</td></tr>';
  return assets.map((a) => `
    <tr style="border-bottom:1px solid #1e2d4a;">
      <td style="padding:10px 12px;font-size:13px;color:#e6eefc;font-weight:600;">${a.name || '—'}</td>
      <td style="padding:10px 12px;font-size:12px;color:#7d8fb5;">${a.type || 'Asset'}</td>
      <td style="padding:10px 12px;font-size:12px;color:#7d8fb5;">${a.exposure || '—'}</td>
      <td style="padding:10px 12px;font-size:12px;color:#7d8fb5;">${a.services ?? '—'}</td>
      <td style="padding:10px 12px;">${severityBadge(a.risk)}</td>
    </tr>
  `).join('');
}

function buildExposureRows(exposures = []) {
  if (!exposures.length) return '<tr><td colspan="3" style="color:#7d8fb5;text-align:center;padding:16px;">No exposure data available</td></tr>';
  return exposures.map((e) => `
    <tr style="border-bottom:1px solid #1e2d4a;">
      <td style="padding:10px 12px;font-size:13px;color:#e6eefc;">${e.name || '—'}</td>
      <td style="padding:10px 12px;font-size:12px;color:#7d8fb5;">${e.asset || '—'}</td>
      <td style="padding:10px 12px;">${severityBadge(e.severity)}</td>
    </tr>
  `).join('');
}

function buildTechniquesList(techniques = []) {
  if (!techniques.length) return '<p style="color:#7d8fb5;font-size:13px;">No recommendations available.</p>';
  return techniques.map((t, i) => `
    <div style="display:flex;align-items:flex-start;gap:12px;margin-bottom:10px;">
      <span style="flex-shrink:0;width:22px;height:22px;border-radius:50%;background:#1d9bf022;color:#1d9bf0;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;border:1px solid #1d9bf040;">${i + 1}</span>
      <span style="font-size:13px;color:#e6eefc;line-height:1.5;">${t}</span>
    </div>
  `).join('');
}

function riskScoreColor(score) {
  if (score >= 80) return '#ff5a5f';
  if (score >= 60) return '#ff9f43';
  if (score >= 40) return '#f7c948';
  return '#2ed573';
}

export function generateHTMLReport(data) {
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });

  const { summary = {}, threats = [], assets = [], exposures = [], report = {} } = data;
  const riskScore = summary.riskScore ?? '—';
  const riskColor = typeof riskScore === 'number' ? riskScoreColor(riskScore) : '#7d8fb5';
  const riskLabel = riskScore >= 75 ? 'Elevated' : riskScore >= 50 ? 'Moderate' : riskScore >= 25 ? 'Guarded' : 'Stable';

  const criticalCount = (threats.filter(t => t.severity === 'critical').length) + (exposures.filter(e => e.severity === 'critical').length);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Cyber Threat Intelligence Report — Kerala Police Cyberdome</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Inter', 'Segoe UI', system-ui, sans-serif;
      background: #08111f;
      color: #e6eefc;
      min-height: 100vh;
      -webkit-font-smoothing: antialiased;
    }
    table { border-collapse: collapse; width: 100%; }
    th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #7d8fb5; font-weight: 600; padding: 8px 12px; background: #0f172a; border-bottom: 1px solid #1e2d4a; }
    tr:hover td { background: rgba(255,255,255,0.02); }
    @media print {
      body { background: white !important; color: #1a1a2e !important; }
      .no-print { display: none !important; }
      .page-break { page-break-before: always; }
    }
  </style>
</head>
<body>

<!-- ═══════════════════════════════════════════════════════════════════
     HEADER
════════════════════════════════════════════════════════════════════ -->
<div style="background:linear-gradient(135deg,#0f172a 0%,#111c36 100%);border-bottom:1px solid rgba(148,163,184,0.15);padding:32px 48px 28px;">
  <div style="display:flex;align-items:flex-start;justify-content:space-between;max-width:960px;margin:0 auto;">
    <div>
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px;">
        <div style="width:40px;height:40px;background:linear-gradient(135deg,#1d9bf0,#7a5cff);border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:20px;">🛡️</div>
        <div>
          <p style="font-size:10px;text-transform:uppercase;letter-spacing:0.18em;color:#1d9bf0;font-weight:700;">Kerala Police</p>
          <p style="font-size:16px;font-weight:700;color:#e6eefc;letter-spacing:-0.01em;">Cyber Dome</p>
        </div>
      </div>
      <h1 style="font-size:26px;font-weight:700;letter-spacing:-0.02em;color:#e6eefc;margin-top:12px;">Cyber Threat Intelligence Report</h1>
      <p style="font-size:13px;color:#7d8fb5;margin-top:4px;">Authorized monitoring — passive observations only</p>
    </div>
    <div style="text-align:right;">
      <p style="font-size:12px;color:#7d8fb5;">Generated on</p>
      <p style="font-size:14px;font-weight:600;color:#e6eefc;">${dateStr}</p>
      <p style="font-size:13px;color:#7d8fb5;margin-top:2px;">${timeStr} IST</p>
      <div style="margin-top:12px;display:inline-block;padding:4px 14px;border-radius:999px;background:rgba(29,155,240,0.12);border:1px solid rgba(29,155,240,0.3);font-size:11px;color:#1d9bf0;font-weight:600;">CONFIDENTIAL</div>
    </div>
  </div>
</div>

<!-- ═══════════════════════════════════════════════════════════════════
     RISK OVERVIEW
════════════════════════════════════════════════════════════════════ -->
<div style="max-width:960px;margin:32px auto;padding:0 48px;">

  <h2 style="font-size:13px;text-transform:uppercase;letter-spacing:0.1em;color:#7d8fb5;font-weight:600;margin-bottom:16px;">Risk Overview</h2>

  <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:32px;">
    ${[
      { label: 'Monitored Assets',  value: summary.monitoredAssets ?? '—', color: '#1d9bf0' },
      { label: 'Exposed Services',  value: summary.exposedServices  ?? '—', color: '#ff9f43' },
      { label: 'Critical CVEs',     value: summary.criticalCves     ?? '—', color: '#ff5a5f' },
      { label: 'Risk Score',        value: typeof riskScore === 'number' ? `${riskScore}%` : '—', color: riskColor },
    ].map(({ label, value, color }) => `
      <div style="background:linear-gradient(160deg,#0f172a,#111c36);border:1px solid rgba(148,163,184,0.15);border-radius:14px;padding:18px 16px;">
        <p style="font-size:10px;text-transform:uppercase;letter-spacing:0.08em;color:#7d8fb5;font-weight:600;">${label}</p>
        <p style="font-size:28px;font-weight:700;color:${color};margin:6px 0 4px;letter-spacing:-0.03em;">${value}</p>
      </div>
    `).join('')}
  </div>

  <!-- Risk Bar -->
  ${typeof riskScore === 'number' ? `
  <div style="background:#0f172a;border:1px solid rgba(148,163,184,0.12);border-radius:14px;padding:20px;margin-bottom:32px;">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
      <span style="font-size:13px;font-weight:600;color:#e6eefc;">Overall Risk Posture</span>
      <span style="font-size:22px;font-weight:700;color:${riskColor};">${riskScore}% — ${riskLabel}</span>
    </div>
    <div style="height:10px;background:#162544;border-radius:999px;overflow:hidden;">
      <div style="height:100%;width:${riskScore}%;background:linear-gradient(90deg,${riskColor}99,${riskColor});border-radius:999px;transition:width 0.3s;"></div>
    </div>
    <div style="display:flex;justify-content:space-between;margin-top:6px;">
      <span style="font-size:10px;color:#7d8fb5;">Stable (0–25)</span>
      <span style="font-size:10px;color:#7d8fb5;">Guarded (26–50)</span>
      <span style="font-size:10px;color:#7d8fb5;">Moderate (51–75)</span>
      <span style="font-size:10px;color:#7d8fb5;">Elevated (76+)</span>
    </div>
  </div>` : ''}

  <!-- ── Executive Summary ── -->
  <div style="background:#0f172a;border:1px solid rgba(148,163,184,0.12);border-left:3px solid #1d9bf0;border-radius:14px;padding:22px;margin-bottom:32px;">
    <h2 style="font-size:15px;font-weight:700;color:#e6eefc;margin-bottom:12px;">Executive Summary</h2>
    <p style="font-size:14px;line-height:1.75;color:rgba(230,238,252,0.85);">${report.executiveSummary || 'No executive summary available.'}</p>
    ${report.topTechniques?.length ? `
    <div style="margin-top:18px;padding-top:16px;border-top:1px solid rgba(148,163,184,0.1);">
      <p style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#7d8fb5;font-weight:600;margin-bottom:12px;">Recommended Actions</p>
      ${buildTechniquesList(report.topTechniques)}
    </div>` : ''}
  </div>

  <!-- ── Asset Inventory ── -->
  <h2 style="font-size:13px;text-transform:uppercase;letter-spacing:0.1em;color:#7d8fb5;font-weight:600;margin-bottom:12px;">Asset Inventory</h2>
  <div style="background:#0f172a;border:1px solid rgba(148,163,184,0.12);border-radius:14px;overflow:hidden;margin-bottom:32px;">
    <table>
      <thead>
        <tr>
          <th>Domain / Asset</th>
          <th>Type</th>
          <th>Exposure</th>
          <th>Services</th>
          <th>Risk Level</th>
        </tr>
      </thead>
      <tbody>${buildAssetRows(assets)}</tbody>
    </table>
  </div>

  <!-- ── Threat Intelligence ── -->
  <h2 style="font-size:13px;text-transform:uppercase;letter-spacing:0.1em;color:#7d8fb5;font-weight:600;margin-bottom:12px;">Latest Threat Intelligence <span style="font-weight:400;">(CISA KEV Feed)</span></h2>
  <div style="background:#0f172a;border:1px solid rgba(148,163,184,0.12);border-radius:14px;overflow:hidden;margin-bottom:32px;">
    <table>
      <thead>
        <tr>
          <th style="width:50%">Title</th>
          <th>Source</th>
          <th>Severity</th>
          <th>Time</th>
        </tr>
      </thead>
      <tbody>${buildThreatRows(threats)}</tbody>
    </table>
  </div>

  <!-- ── Exposure Findings ── -->
  <h2 style="font-size:13px;text-transform:uppercase;letter-spacing:0.1em;color:#7d8fb5;font-weight:600;margin-bottom:12px;">Exposure Findings <span style="font-weight:400;">(Passive Scan)</span></h2>
  <div style="background:#0f172a;border:1px solid rgba(148,163,184,0.12);border-radius:14px;overflow:hidden;margin-bottom:40px;">
    <table>
      <thead>
        <tr>
          <th style="width:50%">Finding</th>
          <th>Affected Asset</th>
          <th>Severity</th>
        </tr>
      </thead>
      <tbody>${buildExposureRows(exposures)}</tbody>
    </table>
  </div>

  <!-- ── Footer ── -->
  <div style="border-top:1px solid rgba(148,163,184,0.12);padding:20px 0;display:flex;justify-content:space-between;align-items:center;">
    <div>
      <p style="font-size:11px;color:#7d8fb5;">Kerala Police Cyberdome — Authorized Cyber Threat Monitoring</p>
      <p style="font-size:11px;color:#4a5568;margin-top:2px;">This report is for internal use only. Do not distribute.</p>
    </div>
    <div style="text-align:right;">
      <p style="font-size:11px;color:#7d8fb5;">Report ID: CTI-${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}-${Math.random().toString(36).slice(2,7).toUpperCase()}</p>
      <p style="font-size:11px;color:#4a5568;margin-top:2px;">Generated by AI-assisted Threat Intelligence Engine</p>
    </div>
  </div>

  <!-- Print button (hidden in print) -->
  <div class="no-print" style="text-align:center;margin:24px 0;">
    <button onclick="window.print()" style="background:linear-gradient(90deg,#1d9bf0,#7a5cff);color:white;border:none;border-radius:999px;padding:12px 32px;font-size:14px;font-weight:600;cursor:pointer;font-family:inherit;">🖨️ Print / Save as PDF</button>
  </div>

</div>
</body>
</html>`;
}

/**
 * Trigger a browser download of the HTML report
 */
export function downloadReport(data) {
  const html = generateHTMLReport(data);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const now = new Date();
  const datePart = `${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}`;
  const filename = `CTI-Report-KeralaPolice-${datePart}.html`;

  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return filename;
}
