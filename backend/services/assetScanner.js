const tls = require('tls');
const dns = require('dns').promises;

// ─── 5-minute TTL cache ───────────────────────────────────────────────────────
const CACHE_TTL_MS = 5 * 60 * 1000;
let cache = null;
let cacheTimestamp = 0;

/**
 * Passive SSL certificate check (no active scanning)
 */
async function getSslDetails(domain) {
  return new Promise((resolve) => {
    const socket = tls.connect(
      { host: domain, port: 443, servername: domain, rejectUnauthorized: false },
      () => {
        const cert = socket.getPeerCertificate();
        const authorized = socket.authorized;
        const authError = socket.authorizationError;
        socket.end();

        if (cert && cert.valid_to) {
          const validTo = new Date(cert.valid_to);
          const daysRemaining = Math.ceil((validTo - new Date()) / 86_400_000);
          resolve({
            valid: authorized,
            authError: authError || null,
            issuer: cert.issuer?.O || cert.issuer?.CN || 'Unknown CA',
            validTo: cert.valid_to,
            daysRemaining,
          });
        } else {
          resolve({ error: 'No certificate found' });
        }
      }
    );

    socket.on('error', (err) => resolve({ error: err.message }));
    socket.setTimeout(4000, () => { socket.end(); resolve({ error: 'Timeout' }); });
  });
}

/**
 * Passive DNS resolution check
 */
async function getDnsDetails(domain) {
  try {
    const addresses = await dns.resolve4(domain);
    return { ipAddress: addresses[0] || 'Unknown', count: addresses.length };
  } catch (err) {
    return { error: err.message };
  }
}

/**
 * Aggregate real passive asset data with 5-min caching
 */
async function getRealAssetData(targets = []) {
  // Return cached data if still fresh
  if (cache && Date.now() - cacheTimestamp < CACHE_TTL_MS) {
    return cache;
  }

  const assets = [];
  const exposures = [];

  await Promise.all(
    targets.map(async ({ name, type }) => {
      const [ssl, dnsInfo] = await Promise.all([
        getSslDetails(name),
        getDnsDetails(name),
      ]);

      let risk = 'Low';
      let servicesCount = dnsInfo.error ? 1 : 2; // HTTP + HTTPS

      if (ssl.error) {
        risk = 'Critical';
        exposures.push({ name: `SSL Error: ${ssl.error}`, asset: name, severity: 'critical' });
      } else {
        if (!ssl.valid) {
          risk = 'High';
          exposures.push({
            name: `Untrusted/Incomplete Certificate Chain (${ssl.authError || 'Verification failed'})`,
            asset: name,
            severity: 'high',
          });
        }
        if (ssl.daysRemaining !== undefined && ssl.daysRemaining < 90) {
          if (risk !== 'High') risk = 'Medium';
          exposures.push({
            name: `Certificate expiring in ${ssl.daysRemaining} days`,
            asset: name,
            severity: ssl.daysRemaining < 30 ? 'high' : 'medium',
          });
        }
      }

      if (dnsInfo.error) {
        exposures.push({
          name: `DNS Resolution Issue: ${dnsInfo.error}`,
          asset: name,
          severity: 'medium',
        });
      }

      assets.push({ name, risk, exposure: 'Public', services: servicesCount, type });
    })
  );

  const result = { assets, exposures };

  // Store in cache
  cache = result;
  cacheTimestamp = Date.now();

  return result;
}

function clearCache() {
  cache = null;
  cacheTimestamp = 0;
}

module.exports = { getRealAssetData, clearCache };
