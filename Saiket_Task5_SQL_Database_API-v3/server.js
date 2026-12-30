const express = require("express");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();

const app = express();
const PORT = process.env.PORT || 3000;
const DB_PATH = path.join(__dirname, "database.sqlite");

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// Initialize SQLite database & users table
const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) {
    console.error("Failed to connect to SQLite database:", err.message);
    process.exit(1);
  }
  console.log(`Connected to SQLite database at ${DB_PATH}`);
});

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      role TEXT DEFAULT 'Member',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Seed initial rows only if table is empty
  db.get("SELECT COUNT(*) AS count FROM users", (err, row) => {
    if (!err && row && row.count === 0) {
      const stmt = db.prepare("INSERT INTO users (name, email, role) VALUES (?, ?, ?)");
      stmt.run("Akshat Pandey", "akshat@saiket.dev", "Full Stack Intern");
      stmt.run("Riya Verma", "riya@saiket.dev", "Database Engineer");
      stmt.run("Aman Singh", "aman@saiket.dev", "Backend Developer");
      stmt.finalize();
    }
  });
});

// GET /users - Fetch all users from SQLite
app.get("/users", (req, res) => {
  const sql = "SELECT id, name, email, role, created_at FROM users ORDER BY id ASC";
  db.all(sql, [], (err, rows) => {
    if (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
    res.status(200).json({
      success: true,
      count: rows.length,
      sql,
      data: rows
    });
  });
});

// GET /users/:id - Fetch single user by ID
app.get("/users/:id", (req, res) => {
  const id = Number(req.params.id);
  const sql = "SELECT id, name, email, role, created_at FROM users WHERE id = ?";
  db.get(sql, [id], (err, row) => {
    if (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
    if (!row) {
      return res.status(404).json({
        success: false,
        sql,
        message: `User with ID ${id} not found`
      });
    }
    res.status(200).json({ success: true, sql, data: row });
  });
});

// POST /users - Insert new user into SQLite
app.post("/users", (req, res) => {
  const { name, email, role } = req.body;
  if (!name || !email) {
    return res.status(400).json({
      success: false,
      message: "Both 'name' and 'email' are required"
    });
  }

  const cleanName = String(name).trim();
  const cleanEmail = String(email).trim().toLowerCase();
  const cleanRole = role ? String(role).trim() : "Member";
  const sql = "INSERT INTO users (name, email, role) VALUES (?, ?, ?)";

  db.run(sql, [cleanName, cleanEmail, cleanRole], function (err) {
    if (err) {
      if (err.message && err.message.includes("UNIQUE constraint failed")) {
        return res.status(409).json({
          success: false,
          error: "SQLITE_CONSTRAINT",
          sql,
          message: `Email '${cleanEmail}' already exists in database`
        });
      }
      return res.status(500).json({ success: false, message: err.message });
    }

    db.get(
      "SELECT id, name, email, role, created_at FROM users WHERE id = ?",
      [this.lastID],
      (getErr, createdRow) => {
        if (getErr) {
          return res.status(500).json({ success: false, message: getErr.message });
        }
        res.status(201).json({
          success: true,
          message: "Row inserted into SQLite",
          sql,
          data: createdRow
        });
      }
    );
  });
});

// PUT /users/:id - Update existing user in SQLite
app.put("/users/:id", (req, res) => {
  const id = Number(req.params.id);
  db.get("SELECT * FROM users WHERE id = ?", [id], (err, existing) => {
    if (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: `User with ID ${id} not found`
      });
    }

    const name = req.body.name !== undefined ? String(req.body.name).trim() : existing.name;
    const email = req.body.email !== undefined ? String(req.body.email).trim().toLowerCase() : existing.email;
    const role = req.body.role !== undefined ? String(req.body.role).trim() : existing.role;
    const sql = "UPDATE users SET name = ?, email = ?, role = ? WHERE id = ?";

    db.run(sql, [name, email, role, id], function (updateErr) {
      if (updateErr) {
        if (updateErr.message && updateErr.message.includes("UNIQUE constraint failed")) {
          return res.status(409).json({
            success: false,
            error: "SQLITE_CONSTRAINT",
            sql,
            message: `Email '${email}' already belongs to another user`
          });
        }
        return res.status(500).json({ success: false, message: updateErr.message });
      }

      db.get(
        "SELECT id, name, email, role, created_at FROM users WHERE id = ?",
        [id],
        (getErr, updatedRow) => {
          if (getErr) {
            return res.status(500).json({ success: false, message: getErr.message });
          }
          res.status(200).json({
            success: true,
            message: "Row updated in SQLite",
            sql,
            data: updatedRow
          });
        }
      );
    });
  });
});

// DELETE /users/:id - Delete user from SQLite
app.delete("/users/:id", (req, res) => {
  const id = Number(req.params.id);
  const sql = "DELETE FROM users WHERE id = ?";

  db.get("SELECT id, name, email, role, created_at FROM users WHERE id = ?", [id], (err, existing) => {
    if (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: `User with ID ${id} not found`
      });
    }

    db.run(sql, [id], function (delErr) {
      if (delErr) {
        return res.status(500).json({ success: false, message: delErr.message });
      }
      res.status(200).json({
        success: true,
        message: "Row deleted from SQLite",
        sql,
        data: existing
      });
    });
  });
});

app.get("/health", (req, res) => {
  res.json({ status: "OK", database: "SQLite3", service: "SaiKet Systems Task 5" });
});

app.listen(PORT, "127.0.0.1", () => {
  console.log(`Task 5 Server running at http://127.0.0.1:${PORT}`);
});
