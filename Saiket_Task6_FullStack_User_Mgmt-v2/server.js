const express = require("express");
const path = require("path");
const crypto = require("crypto");
const sqlite3 = require("sqlite3").verbose();

const app = express();
const PORT = process.env.PORT || 3000;
const DB_PATH = path.join(__dirname, "database.sqlite");
const COOKIE_NAME = "saiket_t6_sid";

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) {
    console.error("SQLite connection failed:", err.message);
    process.exit(1);
  }
  console.log(`Connected to SQLite at ${DB_PATH}`);
});

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(":")) return false;
  const [salt, key] = stored.split(":");
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const out = {};
  header.split(";").forEach((part) => {
    const idx = part.indexOf("=");
    if (idx > -1) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  });
  return out;
}

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT DEFAULT 'member',
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  db.get("SELECT COUNT(*) AS count FROM users", (err, row) => {
    if (!err && row && row.count === 0) {
      const seed = [
        ["Akshat Pandey", "admin@saiket.dev", "Admin@123", "admin", "active"],
        ["Riya Verma", "riya@saiket.dev", "Editor@123", "editor", "active"],
        ["Aman Singh", "aman@saiket.dev", "Member@123", "member", "active"],
        ["Neha Gupta", "neha@saiket.dev", "Member@123", "member", "suspended"]
      ];
      const stmt = db.prepare(
        "INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, ?, ?)"
      );
      seed.forEach(([name, email, pass, role, status]) => {
        stmt.run(name, email, hashPassword(pass), role, status);
      });
      stmt.finalize();
    }
  });
});

function attachSession(req, res, next) {
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  if (!token) {
    req.user = null;
    return next();
  }
  const now = Date.now();
  db.get(
    `SELECT u.id, u.name, u.email, u.role, u.status, u.created_at
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND s.expires_at > ?`,
    [token, now],
    (err, user) => {
      if (err || !user) req.user = null;
      else req.user = user;
      next();
    }
  );
}

app.use(attachSession);

function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ success: false, message: "Authentication required" });
  }
  if (req.user.status === "suspended") {
    return res.status(403).json({ success: false, message: "Account is suspended" });
  }
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: "Insufficient role permissions" });
    }
    next();
  };
}

// POST /api/auth/register
app.post("/api/auth/register", (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password || String(password).length < 6) {
    return res.status(400).json({
      success: false,
      message: "Name, email, and password (min 6 chars) are required"
    });
  }
  const cleanName = String(name).trim();
  const cleanEmail = String(email).trim().toLowerCase();
  const hash = hashPassword(String(password));

  db.run(
    "INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, 'member', 'active')",
    [cleanName, cleanEmail, hash],
    function (err) {
      if (err) {
        if (err.message && err.message.includes("UNIQUE constraint failed")) {
          return res.status(409).json({ success: false, message: "Email already registered" });
        }
        return res.status(500).json({ success: false, message: err.message });
      }
      const token = crypto.randomBytes(32).toString("hex");
      const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
      db.run("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)", [token, this.lastID, expiresAt]);
      res.setHeader("Set-Cookie", `${COOKIE_NAME}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800`);
      res.status(201).json({
        success: true,
        user: { id: this.lastID, name: cleanName, email: cleanEmail, role: "member", status: "active" }
      });
    }
  );
});

// POST /api/auth/login
app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ success: false, message: "Email and password are required" });
  }
  const cleanEmail = String(email).trim().toLowerCase();
  db.get("SELECT * FROM users WHERE email = ?", [cleanEmail], (err, user) => {
    if (err) return res.status(500).json({ success: false, message: err.message });
    if (!user || !verifyPassword(String(password), user.password_hash)) {
      return res.status(401).json({ success: false, message: "Invalid email or password" });
    }
    if (user.status === "suspended") {
      return res.status(403).json({ success: false, message: "Account is suspended" });
    }
    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
    db.run("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)", [token, user.id, expiresAt]);
    res.setHeader("Set-Cookie", `${COOKIE_NAME}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800`);
    res.json({
      success: true,
      user: { id: user.id, name: user.name, email: user.email, role: user.role, status: user.status }
    });
  });
});

// POST /api/auth/logout
app.post("/api/auth/logout", (req, res) => {
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  if (token) {
    db.run("DELETE FROM sessions WHERE token = ?", [token]);
  }
  res.setHeader("Set-Cookie", `${COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`);
  res.json({ success: true, message: "Logged out" });
});

// GET /api/auth/me
app.get("/api/auth/me", (req, res) => {
  if (!req.user) {
    return res.status(401).json({ success: false, authenticated: false, user: null });
  }
  res.json({ success: true, authenticated: true, user: req.user });
});

// GET /api/users (protected)
app.get("/api/users", requireAuth, (req, res) => {
  db.all(
    "SELECT id, name, email, role, status, created_at FROM users ORDER BY id ASC",
    [],
    (err, rows) => {
      if (err) return res.status(500).json({ success: false, message: err.message });
      res.json({ success: true, count: rows.length, data: rows });
    }
  );
});

// POST /api/users (admin/editor)
app.post("/api/users", requireAuth, requireRole("admin", "editor"), (req, res) => {
  const { name, email, password, role, status } = req.body;
  if (!name || !email) {
    return res.status(400).json({ success: false, message: "Name and email are required" });
  }
  const cleanName = String(name).trim();
  const cleanEmail = String(email).trim().toLowerCase();
  const cleanRole = ["admin", "editor", "member"].includes(role) ? role : "member";
  const cleanStatus = ["active", "suspended"].includes(status) ? status : "active";
  const hash = hashPassword(password || "Member@123");

  db.run(
    "INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, ?, ?)",
    [cleanName, cleanEmail, hash, cleanRole, cleanStatus],
    function (err) {
      if (err) {
        if (err.message && err.message.includes("UNIQUE constraint failed")) {
          return res.status(409).json({ success: false, message: "Email already exists" });
        }
        return res.status(500).json({ success: false, message: err.message });
      }
      res.status(201).json({
        success: true,
        data: { id: this.lastID, name: cleanName, email: cleanEmail, role: cleanRole, status: cleanStatus }
      });
    }
  );
});

// PUT /api/users/:id (admin/editor)
app.put("/api/users/:id", requireAuth, requireRole("admin", "editor"), (req, res) => {
  const id = Number(req.params.id);
  const { name, email, role, status } = req.body;
  db.get("SELECT * FROM users WHERE id = ?", [id], (err, existing) => {
    if (err) return res.status(500).json({ success: false, message: err.message });
    if (!existing) return res.status(404).json({ success: false, message: "User not found" });

    const cleanName = name ? String(name).trim() : existing.name;
    const cleanEmail = email ? String(email).trim().toLowerCase() : existing.email;
    const cleanRole = ["admin", "editor", "member"].includes(role) ? role : existing.role;
    const cleanStatus = ["active", "suspended"].includes(status) ? status : existing.status;

    db.run(
      "UPDATE users SET name = ?, email = ?, role = ?, status = ? WHERE id = ?",
      [cleanName, cleanEmail, cleanRole, cleanStatus, id],
      function (updErr) {
        if (updErr) {
          if (updErr.message && updErr.message.includes("UNIQUE constraint failed")) {
            return res.status(409).json({ success: false, message: "Email already in use" });
          }
          return res.status(500).json({ success: false, message: updErr.message });
        }
        res.json({
          success: true,
          data: { id, name: cleanName, email: cleanEmail, role: cleanRole, status: cleanStatus }
        });
      }
    );
  });
});

// DELETE /api/users/:id (admin only)
app.delete("/api/users/:id", requireAuth, requireRole("admin"), (req, res) => {
  const id = Number(req.params.id);
  db.run("DELETE FROM users WHERE id = ?", [id], function (err) {
    if (err) return res.status(500).json({ success: false, message: err.message });
    if (this.changes === 0) return res.status(404).json({ success: false, message: "User not found" });
    res.json({ success: true, message: "User deleted" });
  });
});

app.listen(PORT, "127.0.0.1", () => {
  console.log(`Task 6 Full Stack User Management running at http://127.0.0.1:${PORT}`);
});
