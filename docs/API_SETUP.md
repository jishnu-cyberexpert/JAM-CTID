# 🔌 Threat Intelligence API Setup Guide

This document explains how to connect your application to real threat intelligence APIs.

---

## 🚀 Quick Start

Your application now connects to **3 threat intelligence sources**:

| API | Status | Setup Time | Cost |
|-----|--------|------------|------|
| **CISA KEV** | ✅ Ready (no key needed) | 0 min | FREE |
| **NVD (NIST)** | ⚠️ Requires API Key | 5-60 min | FREE |
| **AlienVault OTX** | ⚠️ Requires API Key | 5 min | FREE |

---

## 1️⃣ CISA Known Exploited Vulnerabilities (KEV)

**Status**: ✅ Works out of the box - No API key needed!

- Provides the latest CVEs actively being exploited
- Updated daily by CISA (Cybersecurity & Infrastructure Security Agency)
- Free public data
- **No setup required**

---

## 2️⃣ NVD - National Vulnerability Database (NIST)

### Get Your Free API Key

1. Visit: **https://nvd.nist.gov/developers/request-an-api-key**
2. Click **"Request API Key"**
3. Fill out the form with:
   - Your name
   - Your email
   - Organization
   - Use case: "Threat intelligence monitoring and asset exposure tracking"
4. **Submit** - You'll receive an email with your API key within 1 hour

### Add to `.env` File

```env
NVD_API_KEY=your_api_key_here_0123456789abcdef
```

### Test Connection

```bash
curl http://localhost:5000/api/threats/nvd
```

**Provides**:
- All CVE vulnerabilities and their details
- CVSS severity scores
- Attack vectors and complexity
- Updated in real-time

---

## 3️⃣ AlienVault OTX - Open Threat Exchange

### Get Your Free API Key

1. Visit: **https://otx.alienvault.com** 
2. Click **"Sign up"** (if you don't have an account)
3. Create account and verify email
4. Go to **Profile → API** (top right menu)
5. Click **"Create New API Key"**
6. Copy your API key

### Add to `.env` File

```env
ALIENVAULT_API_KEY=your_api_key_here_1234567890abcdef
```

### Test Connection

```bash
curl http://localhost:5000/api/threats/otx
```

**Provides**:
- Threat pulses and campaigns
- Indicators of compromise (IOCs)
- Threat actor activity
- Community threat intelligence

---

## 🧪 Test Your Setup

### Check API Connection Status

```bash
curl http://localhost:5000/api/threats/status
```

**Response Example**:
```json
{
  "timestamp": "2026-06-19T10:30:00Z",
  "sources": {
    "CISA KEV": {"status": "connected", "count": 10},
    "NVD (NIST)": {"status": "connected", "count": 8},
    "AlienVault OTX": {"status": "connected", "count": 5}
  },
  "configured": {
    "NVD_API_KEY": true,
    "ALIENVAULT_API_KEY": true
  }
}
```

### Get Live Threats

```bash
# Get all aggregated threats
curl http://localhost:5000/api/threats

# Get CISA threats only
curl http://localhost:5000/api/threats/cisa

# Get NVD vulnerabilities only
curl http://localhost:5000/api/threats/nvd

# Get AlienVault threats only
curl http://localhost:5000/api/threats/otx
```

---

## 📋 Setup Checklist

### For Development

- [ ] **CISA KEV** - Ready to use (test it first)
- [ ] Get **NVD API Key** from NIST (~1 hour)
- [ ] Get **AlienVault API Key** from OTX (~5 minutes)
- [ ] Add keys to `.env` file
- [ ] Run `npm install` in `/backend` folder
- [ ] Run `docker compose up --build`
- [ ] Test with `curl http://localhost:5000/api/threats`

### For Production

- [ ] All 3 APIs configured
- [ ] Set `NODE_ENV=production` in `.env`
- [ ] Configure SSL/HTTPS
- [ ] Set up rate limiting (APIs have quotas)
- [ ] Enable caching with Redis
- [ ] Monitor API response times
- [ ] Set up alerting for API failures

---

## ⚙️ Advanced Configuration

### API Rate Limits

```env
# How often to refresh threat data (minutes)
THREAT_REFRESH_INTERVAL=5

# Cache TTL in seconds (5 minutes)
CACHE_TTL=300
```

### Logging

```env
# Log level: error, warn, info, debug
LOG_LEVEL=info

# Enable detailed API call logging
DEBUG_API_CALLS=true
```

---

## 🔧 Troubleshooting

### "API key not set" warning

**Problem**: You see this in logs:
```
ALIENVAULT_API_KEY not set - skipping OTX integration
```

**Solution**: Add the API key to `.env`:
```env
ALIENVAULT_API_KEY=your_actual_key_here
```

### APIs returning empty results

**Problem**: Status shows "connected" but no results

**Solution**:
1. Check Docker is running: `docker ps`
2. Check backend logs: `docker compose logs -f backend`
3. Restart backend: `docker compose restart backend`
4. Check internet connectivity

### Rate limit exceeded

**Problem**: Seeing 429 or rate limit errors

**Solution**:
- NVD: Max 5 requests per 30 seconds
- OTX: Max 20 requests per minute
- Configure longer `THREAT_REFRESH_INTERVAL` in `.env`

### Network timeout errors

**Problem**: Seeing "ECONNREFUSED" or timeout errors

**Solution**:
1. Verify internet connection
2. Check Docker network: `docker network inspect bridge`
3. Increase timeout in code (currently 10 seconds)

---

## 📊 Data Update Schedule

| Source | Frequency | Typical Latency |
|--------|-----------|-----------------|
| CISA KEV | Daily | Real-time |
| NVD | Real-time | 24-48 hours |
| OTX | Real-time | Variable |

---

## 🔐 Security Best Practices

1. **Never commit `.env` to git** - It contains API keys
2. **Rotate API keys periodically** (every 90 days recommended)
3. **Use separate keys** for development and production
4. **Monitor API usage** for unusual activity
5. **Restrict API keys** to minimum required permissions in source websites
6. **Use HTTPS** for all API communication in production

---

## 📚 Additional Resources

- **CISA KEV Database**: https://www.cisa.gov/known-exploited-vulnerabilities-catalog
- **NVD API Docs**: https://nvd.nist.gov/developers
- **AlienVault OTX**: https://otx.alienvault.com/api
- **REST Client for Testing**: https://www.thunderclient.com

---

## ✅ Next Steps

1. Get your API keys using the steps above
2. Add them to `.env` file
3. Run `docker compose up --build` in the project root
4. Test with the curl commands in the "Test Your Setup" section
5. Your dashboard will now show real threat intelligence!

---

**Last Updated**: 2026-06-19
