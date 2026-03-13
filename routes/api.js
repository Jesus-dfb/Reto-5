const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const router = express.Router();
const DB_PATH = path.join(__dirname, '..', 'data', 'users.json');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 30;

function ensureDb() {
  if (!fs.existsSync(DB_PATH)) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    fs.writeFileSync(DB_PATH, JSON.stringify({ users: [] }, null, 2));
  }
}

function readDb() {
  ensureDb();
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
}

function writeDb(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

function createToken() {
  return crypto.randomBytes(24).toString('hex');
}

function sanitizeUser(user) {
  return {
    username: user.username,
    activeParking: user.activeParking || null,
    history: Array.isArray(user.history) ? user.history : []
  };
}

function getSession(req) {
  const token = req.signedCookies.auth_token;
  if (!token) return null;
  const db = readDb();
  const user = db.users.find((entry) => entry.sessionToken === token && entry.sessionExpiresAt > Date.now());
  return user ? { db, user } : null;
}

function requireAuth(req, res, next) {
  const session = getSession(req);
  if (!session) {
    return res.status(401).json({ error: 'No autenticado.' });
  }
  req.db = session.db;
  req.user = session.user;
  next();
}

router.get('/session', (req, res) => {
  const session = getSession(req);
  if (!session) {
    return res.json({ authenticated: false, user: null });
  }

  res.json({
    authenticated: true,
    user: sanitizeUser(session.user)
  });
});

router.post('/auth/register', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Usuario y contraseña son obligatorios.' });
  }

  const normalized = String(username).trim().toLowerCase();
  if (normalized.length < 3 || password.length < 4) {
    return res.status(400).json({ error: 'Usuario mínimo 3 caracteres y contraseña mínimo 4.' });
  }

  const db = readDb();
  if (db.users.some((entry) => entry.username === normalized)) {
    return res.status(409).json({ error: 'Ese usuario ya existe.' });
  }

  const token = createToken();
  const user = {
    username: normalized,
    passwordHash: hashPassword(password),
    createdAt: Date.now(),
    sessionToken: token,
    sessionExpiresAt: Date.now() + TOKEN_TTL_MS,
    activeParking: null,
    history: []
  };

  db.users.push(user);
  writeDb(db);
  res.cookie('auth_token', token, { signed: true, httpOnly: true, sameSite: 'lax', maxAge: TOKEN_TTL_MS });
  res.status(201).json({ message: 'Usuario creado correctamente.', user: sanitizeUser(user) });
});

router.post('/auth/login', (req, res) => {
  const { username, password } = req.body;
  const normalized = String(username || '').trim().toLowerCase();
  const db = readDb();
  const user = db.users.find((entry) => entry.username === normalized);

  if (!user || user.passwordHash !== hashPassword(String(password || ''))) {
    return res.status(401).json({ error: 'Credenciales incorrectas.' });
  }

  user.sessionToken = createToken();
  user.sessionExpiresAt = Date.now() + TOKEN_TTL_MS;
  writeDb(db);
  res.cookie('auth_token', user.sessionToken, { signed: true, httpOnly: true, sameSite: 'lax', maxAge: TOKEN_TTL_MS });
  res.json({ message: 'Inicio de sesión correcto.', user: sanitizeUser(user) });
});

router.post('/auth/logout', (req, res) => {
  const session = getSession(req);
  if (session) {
    session.user.sessionToken = null;
    session.user.sessionExpiresAt = 0;
    writeDb(session.db);
  }
  res.clearCookie('auth_token');
  res.json({ message: 'Sesión cerrada.' });
});

router.get('/parking', requireAuth, (req, res) => {
  res.json({ activeParking: req.user.activeParking || null, history: req.user.history || [] });
});

router.post('/parking', requireAuth, (req, res) => {
  const parking = req.body;
  if (!parking || typeof parking.lat !== 'number' || typeof parking.lng !== 'number' || !parking.timestamp) {
    return res.status(400).json({ error: 'Datos de aparcamiento no válidos.' });
  }

  req.user.activeParking = parking;
  req.user.history = Array.isArray(req.user.history) ? req.user.history : [];
  req.user.history.unshift(parking);
  req.user.history = req.user.history.slice(0, 50);
  writeDb(req.db);

  res.status(201).json({ message: 'Aparcamiento sincronizado.', activeParking: req.user.activeParking, history: req.user.history });
});

router.delete('/parking', requireAuth, (req, res) => {
  req.user.activeParking = null;
  writeDb(req.db);
  res.json({ message: 'Aparcamiento finalizado.' });
});

router.get('/history', requireAuth, (req, res) => {
  res.json({ history: Array.isArray(req.user.history) ? req.user.history : [] });
});

module.exports = router;
