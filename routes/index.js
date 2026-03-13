var express = require('express');
var fs = require('fs');
var path = require('path');
var router = express.Router();

var DATA_FILE = path.join(__dirname, '..', 'data', 'db.json');

function ensureDb() {
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({ users: [] }, null, 2), 'utf8');
  }
}

function readDb() {
  ensureDb();
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function writeDb(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function sanitizeUser(user) {
  return {
    username: user.username,
    history: Array.isArray(user.history) ? user.history : [],
    activeParking: user.activeParking || null
  };
}

router.get('/', function(req, res) {
  res.render('index', {
    title: 'ParkFinder PWA',
    sessionUser: req.session.user || null
  });
});

router.post('/api/auth/login', function(req, res) {
  var username = String(req.body.username || '').trim();
  var password = String(req.body.password || '').trim();

  if (!username || !password) {
    return res.status(400).json({ error: 'Usuario y contraseña obligatorios.' });
  }

  var db = readDb();
  var user = db.users.find(function(item) {
    return item.username === username;
  });

  if (!user) {
    user = {
      username: username,
      password: password,
      history: [],
      activeParking: null,
      updatedAt: new Date().toISOString()
    };
    db.users.push(user);
    writeDb(db);
  }

  if (user.password !== password) {
    return res.status(401).json({ error: 'Credenciales incorrectas.' });
  }

  req.session.user = { username: user.username };
  return res.json({ ok: true, user: sanitizeUser(user) });
});

router.post('/api/auth/logout', function(req, res) {
  req.session.destroy(function() {
    res.json({ ok: true });
  });
});

router.get('/api/session', function(req, res) {
  if (!req.session.user) {
    return res.json({ authenticated: false });
  }
  var db = readDb();
  var user = db.users.find(function(item) {
    return item.username === req.session.user.username;
  });
  if (!user) {
    return res.json({ authenticated: false });
  }
  return res.json({ authenticated: true, user: sanitizeUser(user) });
});

router.post('/api/sync', function(req, res) {
  if (!req.session.user) {
    return res.status(401).json({ error: 'Debes iniciar sesión para sincronizar.' });
  }

  var payload = req.body || {};
  var db = readDb();
  var user = db.users.find(function(item) {
    return item.username === req.session.user.username;
  });

  if (!user) {
    return res.status(404).json({ error: 'Usuario no encontrado.' });
  }

  user.activeParking = payload.activeParking || null;
  user.history = Array.isArray(payload.history) ? payload.history : [];
  user.updatedAt = new Date().toISOString();
  writeDb(db);

  res.json({ ok: true, user: sanitizeUser(user) });
});

module.exports = router;
