/**
 * Security Middleware & Utilities
 * Handles authentication, validation, rate limiting, and security headers
 */

const crypto = require('crypto');

// ============================================
// JWT Token Management
// ============================================

/**
 * Generate a secure JWT token
 * In production, use jsonwebtoken library
 */
function generateSecureToken(username, role = 'analyst') {
  // Simple JWT-like token (use 'jsonwebtoken' npm package in production)
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64');
  const payload = Buffer.from(JSON.stringify({
    username,
    role,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + (24 * 60 * 60) // 24 hours
  })).toString('base64');
  
  const signature = crypto
    .createHmac('sha256', process.env.JWT_SECRET || 'change-me-in-production')
    .update(`${header}.${payload}`)
    .digest('base64');
  
  return `${header}.${payload}.${signature}`;
}

/**
 * Verify JWT token
 */
function verifyToken(token) {
  try {
    if (!token) return null;
    
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    
    const [header, payload, signature] = parts;
    
    // Verify signature
    const expectedSignature = crypto
      .createHmac('sha256', process.env.JWT_SECRET || 'change-me-in-production')
      .update(`${header}.${payload}`)
      .digest('base64');
    
    if (signature !== expectedSignature) return null;
    
    // Decode and verify expiration
    const decoded = JSON.parse(Buffer.from(payload, 'base64').toString());
    if (decoded.exp < Math.floor(Date.now() / 1000)) return null;
    
    return decoded;
  } catch (error) {
    return null;
  }
}

// ============================================
// Input Validation & Sanitization
// ============================================

/**
 * Validate username format
 */
function validateUsername(username) {
  if (!username || typeof username !== 'string') return false;
  if (username.length < 3 || username.length > 50) return false;
  // Allow alphanumeric, dots, dashes, underscores
  return /^[a-zA-Z0-9._-]+$/.test(username);
}

/**
 * Validate password strength
 */
function validatePassword(password) {
  if (!password || typeof password !== 'string') return false;
  if (password.length < 12) return false;
  if (!/[A-Z]/.test(password)) return false; // Uppercase
  if (!/[a-z]/.test(password)) return false; // Lowercase
  if (!/[0-9]/.test(password)) return false; // Numbers
  if (!/[!@#$%^&*]/.test(password)) return false; // Special chars
  return true;
}

/**
 * Sanitize user input to prevent XSS/injection
 */
function sanitizeInput(input) {
  if (typeof input !== 'string') return input;
  return input
    .replace(/[<>\"']/g, '') // Remove HTML special chars
    .trim()
    .substring(0, 1000); // Limit length
}

/**
 * Validate JSON payload size
 */
function validatePayloadSize(req, res, next) {
  const maxSize = 1 * 1024 * 1024; // 1MB limit
  let size = 0;
  
  req.on('data', chunk => {
    size += chunk.length;
    if (size > maxSize) {
      res.status(413).json({ error: 'Payload too large' });
      req.destroy();
    }
  });
  
  next();
}

// ============================================
// Authentication Middleware
// ============================================

/**
 * Authentication middleware - checks JWT token
 */
function authMiddleware(req, res, next) {
  // Skip authentication for public endpoints
  const publicEndpoints = ['/health', '/api/health/db', '/api/auth/login', '/api/dashboard/summary', '/api/settings/keys', '/api/threats/summarize', '/api/assets/tracked'];
  if (publicEndpoints.some(ep => req.path.startsWith(ep))) {
    return next();
  }
  
  const token = req.headers.authorization?.replace('Bearer ', '');
  
  if (!token) {
    return res.status(401).json({ error: 'Authentication required - provide Bearer token' });
  }
  
  const decoded = verifyToken(token);
  if (!decoded) {
    return res.status(403).json({ error: 'Invalid or expired token' });
  }
  
  req.user = decoded;
  next();
}

/**
 * RBAC (Role-Based Access Control) middleware
 */
function requireRole(allowedRoles = []) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    
    next();
  };
}

// ============================================
// Error Handling
// ============================================

/**
 * Global error handler - prevents stack trace exposure
 */
function errorHandler(err, req, res, next) {
  console.error('[ERROR]', {
    timestamp: new Date().toISOString(),
    path: req.path,
    method: req.method,
    status: err.status || 500,
    message: err.message
  });
  
  // Don't expose internal errors in production
  const isProduction = process.env.NODE_ENV === 'production';
  const statusCode = err.status || 500;
  
  res.status(statusCode).json({
    error: isProduction ? 'Internal server error' : err.message,
    ...(process.env.DEBUG_API_CALLS === 'true' && { details: err.message })
  });
}

/**
 * Request logging middleware
 */
function requestLogger(req, res, next) {
  const start = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - start;
    
    // Don't log sensitive endpoints
    const sensitiveEndpoints = ['/api/auth/login', '/api/auth/refresh'];
    if (sensitiveEndpoints.includes(req.path)) {
      console.log(`[${req.method}] ${req.path} - ${res.statusCode} - ${duration}ms`);
    } else {
      console.log(`[${req.method}] ${req.path} - ${res.statusCode} - ${duration}ms - ${req.ip}`);
    }
  });
  
  next();
}

/**
 * Mask API keys in logs
 */
function maskApiKey(key) {
  if (!key || key.length < 8) return '***';
  return key.substring(0, 4) + '***' + key.substring(key.length - 4);
}

// ============================================
// CORS Configuration
// ============================================

/**
 * Get CORS options (restrict by origin in production)
 */
function getCorsOptions() {
  const allowedOrigins = [
    'http://localhost:3000',
    'http://localhost:5000',
    'http://localhost:8000',
    process.env.FRONTEND_URL || 'http://localhost:3000'
  ];
  
  // In production, only allow specific origins
  if (process.env.NODE_ENV === 'production') {
    return {
      origin: allowedOrigins,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      maxAge: 3600
    };
  }
  
  // In development, allow any origin (not recommended for production)
  return {
    origin: true,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  };
}

module.exports = {
  generateSecureToken,
  verifyToken,
  validateUsername,
  validatePassword,
  sanitizeInput,
  validatePayloadSize,
  authMiddleware,
  requireRole,
  errorHandler,
  requestLogger,
  maskApiKey,
  getCorsOptions
};
