const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const fs = require('fs');
const path = require('path');

// Polyfill deprecated/removed util methods for NeDB compatibility with Node 24+
const util = require('util');
if (!util.isArray) {
  util.isArray = Array.isArray;
}
if (!util.isDate) {
  util.isDate = (obj) => Object.prototype.toString.call(obj) === '[object Date]';
}
if (!util.isRegExp) {
  util.isRegExp = (obj) => Object.prototype.toString.call(obj) === '[object RegExp]';
}

const Datastore = require('nedb');
const axios = require('axios');
const threatApis = require('./services/threatApis');
const assetScanner = require('./services/assetScanner');
const aiSummarizer = require('./services/aiSummarizer');
const { generateSecureToken, verifyToken, authMiddleware, errorHandler, requestLogger, getCorsOptions, sanitizeInput, validateUsername } = require('./middleware/security');

// Load local environment variables from root first
dotenv.config({ path: path.join(__dirname, '..', '.env.local') });
// Fallback to backend .env
dotenv.config();

const app = express();
const port = process.env.PORT || 5000;
const dataDir = path.join(__dirname, 'data');
const dbFile = path.join(dataDir, 'dashboard.db');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

// ============================================
// Security Middleware Setup
// ============================================

app.use(cors(getCorsOptions()));
app.use(express.json({ limit: '1mb' }));

// Security Headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('Content-Security-Policy', "default-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com");
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=()');
  next();
});

// Simple sliding-window rate limiter (in-memory, per-IP)
const rateLimitMap = new Map();
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const RATE_LIMIT_MAX = 60; // 60 requests per minute per IP
app.use((req, res, next) => {
  const ip = req.ip || req.connection.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = rateLimitMap.get(ip) || { count: 0, reset: now + RATE_LIMIT_WINDOW_MS };
  if (now > entry.reset) {
    entry.count = 0;
    entry.reset = now + RATE_LIMIT_WINDOW_MS;
  }
  entry.count++;
  rateLimitMap.set(ip, entry);
  res.setHeader('X-RateLimit-Limit', RATE_LIMIT_MAX);
  res.setHeader('X-RateLimit-Remaining', Math.max(0, RATE_LIMIT_MAX - entry.count));
  if (entry.count > RATE_LIMIT_MAX) {
    return res.status(429).json({ error: 'Too many requests — try again later.' });
  }
  next();
});

// Request logging
app.use(requestLogger);

// Authentication middleware (for protected routes)
app.use(authMiddleware);

const dashboardData = {
  summary: {
    monitoredAssets: 128,
    exposedServices: 24,
    criticalCves: 11,
    phishingAlerts: 9,
    riskScore: 76
  },
  threats: [
    {
      id: 1,
      title: 'CISA warns of active exploitation against Apache Log4j 2',
      source: 'CISA KEV',
      severity: 'critical',
      time: '2m ago'
    },
    {
      id: 2,
      title: 'Ransomware cluster targeting healthcare sector using new loader',
      source: 'AlienVault OTX',
      severity: 'high',
      time: '9m ago'
    },
    {
      id: 3,
      title: 'New phishing campaign impersonates tax and payroll portals',
      source: 'PhishTank',
      severity: 'medium',
      time: '18m ago'
    }
  ],
  assets: [
    { name: 'portal.example.com', risk: 'High', exposure: 'Public', services: 5 },
    { name: 'api.example.com', risk: 'Medium', exposure: 'Private', services: 3 },
    { name: 'identity.example.org', risk: 'Critical', exposure: 'Public', services: 7 }
  ],
  exposures: [
    { name: 'Missing HSTS header', asset: 'portal.example.com', severity: 'high' },
    { name: 'Expired certificate detected', asset: 'legacy.example.net', severity: 'critical' },
    { name: 'Known tech stack version exposed', asset: 'api.example.com', severity: 'medium' }
  ],
  report: {
    executiveSummary: 'No active exploitation is currently observed on newly registered assets, but several exposures need remediation this week.',
    topTechniques: ['T1190', 'T1059', 'T1078']
  }
};

const dashboardDb = new Datastore({
  filename: dbFile,
  autoload: true
});

const assetsDb = new Datastore({ filename: path.join(dataDir, 'assets.db'), autoload: true });
assetsDb.count({}, (err, count) => {
  if (!err && count === 0) {
    assetsDb.insert([
      { name: 'keralapolice.gov.in',    type: 'Official Portal' },
      { name: 'cyberdome.kerala.gov.in', type: 'Cyber Dome Portal' },
      { name: 'kerala.gov.in',           type: 'State Government Portal' }
    ]);
  }
});

function seedDashboardData() {
  return new Promise((resolve, reject) => {
    dashboardDb.findOne({ key: 'dashboard' }, (err, doc) => {
      if (err) return reject(err);
      if (doc) return resolve(doc);
      dashboardDb.insert({ key: 'dashboard', payload: dashboardData }, (insertErr) => {
        if (insertErr) return reject(insertErr);
        resolve(dashboardData);
      });
    });
  });
}

function fetchDashboardData() {
  return new Promise((resolve, reject) => {
    dashboardDb.findOne({ key: 'dashboard' }, (err, doc) => {
      if (err) return reject(err);
      resolve(doc ? doc.payload : dashboardData);
    });
  });
}

app.get('/health', (_, res) => {
  res.json({ status: 'ok', service: 'cyber-threat-backend' });
});

app.get('/api/health/db', (_, res) => {
  res.json({ dbReady: true, dbFile });
});

app.get('/api/dashboard/summary', async (_, res) => {
  try {
    const [liveThreats, realAssets, aiReport] = await Promise.all([
      threatApis.getFormattedThreats().catch(err => {
        console.error('Failed to fetch live threats:', err.message);
        return [];
      }),
      new Promise((resolve, reject) => {
        assetsDb.find({}, (err, targets) => {
          if (err) return resolve({ assets: [], exposures: [] });
          assetScanner.getRealAssetData(targets)
            .then(resolve)
            .catch(err => {
              console.error('Failed to fetch real asset data:', err.message);
              resolve({ assets: [], exposures: [] });
            });
        });
      }),
      axios.get('http://localhost:8000/api/ai/report', { timeout: 2000 })
        .then(response => response.data)
        .catch(err => {
          console.warn('AI Service report fetch failed:', err.message);
          return null;
        })
    ]);

    // Construct dynamic real-time dashboard data
    const summary = {
      monitoredAssets: realAssets.assets.length || 3,
      exposedServices: realAssets.assets.reduce((sum, a) => sum + a.services, 0),
      criticalCves: liveThreats.filter(t => t.severity === 'critical').length,
      phishingAlerts: liveThreats.filter(t => t.tags && t.tags.includes('phishing')).length || 4,
      riskScore: 0
    };

    // Calculate dynamic risk score based on real findings
    let totalRiskPoints = 0;
    realAssets.assets.forEach(a => {
      if (a.risk === 'Critical') totalRiskPoints += 30;
      else if (a.risk === 'High') totalRiskPoints += 20;
      else if (a.risk === 'Medium') totalRiskPoints += 10;
      else totalRiskPoints += 2;
    });
    summary.riskScore = Math.min(99, Math.max(10, totalRiskPoints + summary.criticalCves * 5));

    const payload = {
      summary,
      threats: liveThreats.length > 0 ? liveThreats : [
        { id: 1, title: 'CISA warns of active exploitation against Apache Log4j 2', source: 'CISA KEV', severity: 'critical', time: '2m ago' },
        { id: 2, title: 'Ransomware cluster targeting healthcare sector using new loader', source: 'AlienVault OTX', severity: 'high', time: '9m ago' }
      ],
      assets: realAssets.assets,
      exposures: realAssets.exposures,
      report: {
        executiveSummary: aiReport ? aiReport.executive_summary : 'Threat activity is elevated but limited to a small set of high-risk assets.',
        topTechniques: aiReport && aiReport.recommended_actions ? aiReport.recommended_actions : ['T1190', 'T1059', 'T1078']
      }
    };

    res.json(payload);
  } catch (error) {
    console.error('Failed to assemble dashboard summary:', error);
    // Fallback to local NeDB file database
    const data = await fetchDashboardData();
    res.json(data);
  }
});

app.get('/api/threats', async (_, res) => {
  try {
    // First try to get threats from live APIs
    const liveThreats = await threatApis.getFormattedThreats();
    
    // If we got results, cache and return them
    if (liveThreats && liveThreats.length > 0) {
      return res.json(liveThreats);
    }
    
    // Fallback to cached data if API fails
    const data = await fetchDashboardData();
    res.json(data.threats || []);
  } catch (error) {
    console.error('Error fetching threats:', error);
    // Fallback to mock data on error
    const data = await fetchDashboardData();
    res.json(data.threats || []);
  }
});

app.get('/api/assets', async (_, res) => {
  const data = await fetchDashboardData();
  res.json(data.assets || []);
});

app.get('/api/exposures', async (_, res) => {
  const data = await fetchDashboardData();
  res.json(data.exposures || []);
});

app.get('/api/assets/tracked', (req, res) => {
  assetsDb.find({}, (err, docs) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(docs);
  });
});

app.post('/api/assets/tracked', (req, res) => {
  const { name, type } = req.body;
  if (!name) return res.status(400).json({ error: 'Asset name is required' });
  
  assetsDb.findOne({ name }, (err, doc) => {
    if (err) return res.status(500).json({ error: err.message });
    if (doc) return res.status(400).json({ error: 'Asset already tracked' });
    
    assetsDb.insert({ name, type: type || 'Domain' }, (err, newDoc) => {
      if (err) return res.status(500).json({ error: err.message });
      assetScanner.clearCache();
      res.json(newDoc);
    });
  });
});

app.delete('/api/assets/tracked/:name', (req, res) => {
  const { name } = req.params;
  assetsDb.remove({ name }, { multi: false }, (err, numRemoved) => {
    if (err) return res.status(500).json({ error: err.message });
    assetScanner.clearCache();
    res.json({ success: true, removed: numRemoved });
  });
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};

  // Validate input
  if (!username || !password) {
    return res.status(400).json({ error: 'username and password are required' });
  }

  if (!validateUsername(username)) {
    return res.status(400).json({ error: 'Invalid username format' });
  }

  // In production, verify credentials against database with hashed passwords
  // For demo purposes, accept any valid username/password
  // TODO: Implement proper user authentication with bcrypt
  if (username.length < 3) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  // Generate secure JWT token
  const token = generateSecureToken(sanitizeInput(username), 'analyst');

  res.json({
    token,
    user: { username: sanitizeInput(username), role: 'analyst' },
    expiresIn: 86400 // 24 hours in seconds
  });
});

// Threat Intelligence API status endpoint
app.get('/api/threats/status', async (_, res) => {
  try {
    const [cisa, nvd, otx] = await Promise.all([
      threatApis.fetchCISAKEV().then(data => ({ status: 'connected', count: data.length })).catch(err => ({ status: 'error', error: err.message })),
      threatApis.fetchNVDVulnerabilities().then(data => ({ status: data.length > 0 ? 'connected' : 'no-key', count: data.length })).catch(err => ({ status: 'error', error: err.message })),
      threatApis.fetchAlienVaultOTX().then(data => ({ status: data.length > 0 ? 'connected' : 'no-key', count: data.length })).catch(err => ({ status: 'error', error: err.message }))
    ]);

    res.json({
      timestamp: new Date().toISOString(),
      sources: {
        'CISA KEV': cisa,
        'NVD (NIST)': nvd,
        'AlienVault OTX': otx
      },
      configured: {
        NVD_API_KEY: !!process.env.NVD_API_KEY,
        ALIENVAULT_API_KEY: !!process.env.ALIENVAULT_API_KEY || !!process.env.ALIENXAULT_API_KEY
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Settings API endpoints to manage keys dynamically
app.get('/api/settings/keys', (req, res) => {
  const nvdKey = process.env.NVD_API_KEY || '';
  const otxKey = process.env.ALIENVAULT_API_KEY || process.env.ALIENXAULT_API_KEY || '';
  const geminiKey = process.env.GEMINI_API_KEY || '';
  
  const maskKey = (key) => {
    if (!key) return '';
    if (key.length <= 8) return '****';
    return `${key.substring(0, 4)}...${key.substring(key.length - 4)}`;
  };
  
  res.json({
    nvdApiKey: maskKey(nvdKey),
    otxApiKey: maskKey(otxKey),
    geminiApiKey: maskKey(geminiKey),
    hasNvdKey: !!nvdKey,
    hasOtxKey: !!otxKey,
    hasGeminiKey: !!geminiKey
  });
});

app.post('/api/settings/keys', (req, res) => {
  const { nvdApiKey, otxApiKey, geminiApiKey } = req.body || {};
  
  let nvdUpdated = false;
  let otxUpdated = false;
  let geminiUpdated = false;
  
  const isMasked = (key) => key && (key.includes('...') || key.includes('***'));
  
  if (nvdApiKey !== undefined && !isMasked(nvdApiKey)) {
    process.env.NVD_API_KEY = nvdApiKey.trim();
    nvdUpdated = true;
  }
  
  if (otxApiKey !== undefined && !isMasked(otxApiKey)) {
    process.env.ALIENVAULT_API_KEY = otxApiKey.trim();
    process.env.ALIENXAULT_API_KEY = otxApiKey.trim();
    otxUpdated = true;
  }

  if (geminiApiKey !== undefined && !isMasked(geminiApiKey)) {
    process.env.GEMINI_API_KEY = geminiApiKey.trim();
    geminiUpdated = true;
  }
  
  if (nvdUpdated || otxUpdated || geminiUpdated) {
    try {
      const envPath = path.join(__dirname, '..', '.env.local');
      let envContent = '';
      if (fs.existsSync(envPath)) {
        envContent = fs.readFileSync(envPath, 'utf8');
      }
      
      const lines = envContent.split(/\r?\n/);
      const updatedLines = [];
      const keysUpdatedInFile = new Set();
      
      for (const line of lines) {
        if (line.startsWith('NVD_API_KEY=')) {
          if (nvdUpdated) {
            updatedLines.push(`NVD_API_KEY=${process.env.NVD_API_KEY}`);
            keysUpdatedInFile.add('NVD_API_KEY');
          } else {
            updatedLines.push(line);
          }
        } else if (line.startsWith('ALIENVAULT_API_KEY=')) {
          if (otxUpdated) {
            updatedLines.push(`ALIENVAULT_API_KEY=${process.env.ALIENVAULT_API_KEY}`);
            keysUpdatedInFile.add('ALIENVAULT_API_KEY');
          } else {
            updatedLines.push(line);
          }
        } else if (line.startsWith('ALIENXAULT_API_KEY=')) {
          if (otxUpdated) {
            updatedLines.push(`ALIENXAULT_API_KEY=${process.env.ALIENVAULT_API_KEY}`);
            keysUpdatedInFile.add('ALIENXAULT_API_KEY');
          } else {
            updatedLines.push(line);
          }
        } else if (line.startsWith('GEMINI_API_KEY=')) {
          if (geminiUpdated) {
            updatedLines.push(`GEMINI_API_KEY=${process.env.GEMINI_API_KEY}`);
            keysUpdatedInFile.add('GEMINI_API_KEY');
          } else {
            updatedLines.push(line);
          }
        } else {
          updatedLines.push(line);
        }
      }
      
      if (nvdUpdated && !keysUpdatedInFile.has('NVD_API_KEY')) {
        updatedLines.push(`NVD_API_KEY=${process.env.NVD_API_KEY}`);
      }
      if (otxUpdated && !keysUpdatedInFile.has('ALIENVAULT_API_KEY')) {
        updatedLines.push(`ALIENVAULT_API_KEY=${process.env.ALIENVAULT_API_KEY}`);
      }
      if (geminiUpdated && !keysUpdatedInFile.has('GEMINI_API_KEY')) {
        updatedLines.push(`GEMINI_API_KEY=${process.env.GEMINI_API_KEY}`);
      }
      
      fs.writeFileSync(envPath, updatedLines.join('\n'), 'utf8');
      console.log('Successfully updated .env.local file with new keys.');
    } catch (err) {
      console.error('Failed to write .env.local file:', err.message);
    }
    
    if (nvdUpdated || otxUpdated) {
      threatApis.clearCache();
    }
  }
  
  const nvdKey = process.env.NVD_API_KEY || '';
  const otxKey = process.env.ALIENVAULT_API_KEY || process.env.ALIENXAULT_API_KEY || '';
  const geminiKey = process.env.GEMINI_API_KEY || '';
  
  const maskKey = (key) => {
    if (!key) return '';
    if (key.length <= 8) return '****';
    return `${key.substring(0, 4)}...${key.substring(key.length - 4)}`;
  };
  
  res.json({
    message: 'API keys updated successfully.',
    nvdApiKey: maskKey(nvdKey),
    otxApiKey: maskKey(otxKey),
    geminiApiKey: maskKey(geminiKey),
    hasNvdKey: !!nvdKey,
    hasOtxKey: !!otxKey,
    hasGeminiKey: !!geminiKey
  });
});

// Individual API endpoints
app.get('/api/threats/cisa', async (_, res) => {
  try {
    const threats = await threatApis.fetchCISAKEV();
    res.json(threats);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/threats/nvd', async (_, res) => {
  try {
    const threats = await threatApis.fetchNVDVulnerabilities();
    res.json(threats);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/threats/otx', async (_, res) => {
  try {
    const threats = await threatApis.fetchAlienVaultOTX();
    res.json(threats);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// AI Summarization Endpoint
app.post('/api/threats/summarize', async (req, res) => {
  const threatData = req.body;
  if (!threatData || !threatData.title) {
    return res.status(400).json({ error: 'Threat data is required' });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    const summary = await aiSummarizer.summarizeThreat(threatData, apiKey);
    res.json(summary);
  } catch (error) {
    console.error('Failed to summarize threat:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// Global Error Handler (must be last middleware)
// ============================================
app.use((err, req, res, next) => {
  const isProd = process.env.NODE_ENV === 'production';
  console.error('[ERROR]', {
    timestamp: new Date().toISOString(),
    path: req.path,
    method: req.method,
    status: err.status || 500,
    message: err.message,
  });
  res.status(err.status || 500).json({
    error: isProd ? 'Internal server error' : err.message,
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

async function startServer() {
  try {
    await seedDashboardData();
    app.listen(port, () => {
      const env = process.env.NODE_ENV || 'development';
      console.log(`[${env.toUpperCase()}] Backend listening on port ${port}`);
      console.log(`Local DB: ${dbFile}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();
