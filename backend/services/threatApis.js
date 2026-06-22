/**
 * Threat Intelligence API Service
 * Integrates with CISA KEV, NVD, and AlienVault OTX
 */

const axios = require('axios');

// API Configuration
const API_URLS = {
  CISA_KEV: 'https://services.nvd.nist.gov/rest/json/cves/2.0',
  CISA_KEV_CATALOG: 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json',
  NVD: 'https://services.nvd.nist.gov/rest/json/cves/2.0',
  OTX: 'https://otx.alienvault.com/api/v1/pulses'
};

const TIMEOUT = 10000; // 10 seconds

/**
 * Fetch CISA Known Exploited Vulnerabilities (KEV)
 * No API key required - public data
 */
async function fetchCISAKEV() {
  try {
    const response = await axios.get(API_URLS.CISA_KEV_CATALOG, { timeout: TIMEOUT });
    const vulnerabilities = response.data.vulnerabilities || [];
    
    return vulnerabilities.slice(0, 10).map(vuln => ({
      id: vuln.cveID,
      title: `CISA: ${vuln.cveID} - Known Exploitation`,
      source: 'CISA KEV',
      severity: 'critical',
      description: vuln.product,
      dateAdded: vuln.dateAdded,
      url: `https://nvd.nist.gov/vuln/detail/${vuln.cveID}`
    }));
  } catch (error) {
    console.error('CISA KEV fetch error:', error.message);
    return [];
  }
}

/**
 * Fetch CVEs from NVD (National Vulnerability Database)
 * Filters to HIGH/CRITICAL CVEs published in the last 30 days.
 * Uses 5-min cache to stay within NVD rate limits (50 req/30s with key).
 */
let nvdCache = null;
let nvdCacheTime = 0;
const NVD_CACHE_TTL = 5 * 60 * 1000;

async function fetchNVDVulnerabilities() {
  const apiKey = process.env.NVD_API_KEY;
  if (!apiKey) {
    console.warn('NVD_API_KEY not set - skipping NVD integration');
    return [];
  }

  // Return cache if still fresh
  if (nvdCache && Date.now() - nvdCacheTime < NVD_CACHE_TTL) {
    return nvdCache;
  }

  try {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const pubStartDate = thirtyDaysAgo.toISOString().split('.')[0] + '+00:00';
    const pubEndDate   = now.toISOString().split('.')[0] + '+00:00';

    const response = await axios.get(API_URLS.NVD, {
      params: { apiKey, resultsPerPage: 20, startIndex: 0, pubStartDate, pubEndDate },
      timeout: TIMEOUT,
      headers: { 'Accept': 'application/json' }
    });

    const vulns = response.data.vulnerabilities || [];

    const mapped = vulns.map(item => {
      const cve = item.cve;

      // Try CVSS v3.1 → v3.0 → v2 for severity
      const cvssData =
        cve.metrics?.cvssMetricV31?.[0]?.cvssData ||
        cve.metrics?.cvssMetricV30?.[0]?.cvssData ||
        cve.metrics?.cvssMetricV2?.[0]?.cvssData;

      const rawSeverity = cvssData?.baseSeverity || '';
      const baseScore   = cvssData?.baseScore   || 0;

      let severity = rawSeverity.toLowerCase() || (
        baseScore >= 9.0 ? 'critical' :
        baseScore >= 7.0 ? 'high' :
        baseScore >= 4.0 ? 'medium' : 'low'
      );

      const desc = cve.descriptions?.find(d => d.lang === 'en')?.value || '';

      return {
        id: cve.id,
        title: `${cve.id} — ${desc.substring(0, 90)}${desc.length > 90 ? '…' : ''}`,
        source: 'NVD (NIST)',
        severity,
        baseScore,
        description: desc,
        url: `https://nvd.nist.gov/vuln/detail/${cve.id}`,
        published: cve.published,
        lastModified: cve.lastModified,
        tags: []
      };
    })
    .filter(v => v.severity === 'critical' || v.severity === 'high')
    .sort((a, b) => (b.baseScore || 0) - (a.baseScore || 0))
    .slice(0, 10);

    nvdCache = mapped;
    nvdCacheTime = Date.now();
    console.log(`NVD: fetched ${mapped.length} HIGH/CRITICAL CVEs (last 30 days)`);
    return mapped;

  } catch (error) {
    console.error('NVD fetch error:', error.message);
    return nvdCache || [];
  }
}

/**
 * Fetch threat pulses from AlienVault OTX (Open Threat Exchange)
 * Requires API key from https://otx.alienvault.com/api
 */
async function fetchAlienVaultOTX() {
  const apiKey = process.env.ALIENXAULT_API_KEY || process.env.ALIENVAULT_API_KEY;
  
  if (!apiKey) {
    console.warn('ALIENVAULT_API_KEY not set - skipping OTX integration');
    return [];
  }

  try {
    const response = await axios.get(`${API_URLS.OTX}/subscribed`, {
      params: {
        limit: 10,
        sort_by: '-modified'
      },
      timeout: TIMEOUT,
      headers: {
        'X-OTX-API-KEY': apiKey,
        'Accept': 'application/json'
      }
    });

    const pulses = response.data.results || [];
    
    return pulses.map(pulse => ({
      id: pulse.id,
      title: pulse.name,
      source: 'AlienVault OTX',
      severity: pulse.tags?.includes('critical') ? 'critical' : pulse.tags?.includes('high') ? 'high' : 'medium',
      description: pulse.description,
      indicators: pulse.indicators_count,
      modified: pulse.modified,
      url: `https://otx.alienvault.com/pulse/${pulse.id}`,
      tags: pulse.tags || []
    }));
  } catch (error) {
    console.error('AlienVault OTX fetch error:', error.message);
    return [];
  }
}

/**
 * Aggregate threats from all sources
 */
async function aggregateThreats() {
  const threats = [];
  
  // Fetch from all sources in parallel
  const [cisaKEV, nvdVulns, otxThreats] = await Promise.all([
    fetchCISAKEV(),
    fetchNVDVulnerabilities(),
    fetchAlienVaultOTX()
  ]);

  threats.push(...cisaKEV);
  threats.push(...nvdVulns);
  threats.push(...otxThreats);

  // Sort by severity and return top 20
  const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
  return threats
    .sort((a, b) => (severityOrder[a.severity] || 99) - (severityOrder[b.severity] || 99))
    .slice(0, 20);
}

/**
 * Format time ago string
 */
function getTimeAgo(date) {
  if (!date) return 'recently';
  
  const now = new Date();
  const diff = now - new Date(date);
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return `${days}d ago`;
}

/**
 * Format threats for dashboard display
 */
async function getFormattedThreats() {
  const threats = await aggregateThreats();
  
  return threats.map(threat => ({
    id: threat.id,
    title: threat.title,
    source: threat.source,
    severity: threat.severity,
    time: getTimeAgo(threat.published || threat.dateAdded || threat.modified),
    description: threat.description,
    url: threat.url,
    tags: threat.tags || []
  }));
}

function clearCache() {
  nvdCache = null;
  nvdCacheTime = 0;
  console.log('NVD cache cleared due to key change.');
}

module.exports = {
  fetchCISAKEV,
  fetchNVDVulnerabilities,
  fetchAlienVaultOTX,
  aggregateThreats,
  getFormattedThreats,
  clearCache
};
