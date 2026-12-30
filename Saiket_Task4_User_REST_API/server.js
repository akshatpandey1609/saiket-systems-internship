const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// In-memory user store (Task 5 will integrate SQL database)
let users = [
  { id: 1, name: "Akshat Pandey", email: "akshat@saiket.dev", role: "Full Stack Intern" },
  { id: 2, name: "Riya Verma", email: "riya@saiket.dev", role: "Backend Engineer" },
  { id: 3, name: "Aman Singh", email: "aman@saiket.dev", role: "Frontend Developer" }
];
let nextId = 4;

// GET /users - Fetch all users
app.get("/users", (req, res) => {
  res.status(200).json({
    success: true,
    count: users.length,
    data: users
  });
});

// GET /users/:id - Fetch single user by ID
app.get("/users/:id", (req, res) => {
  const id = Number(req.params.id);
  const user = users.find((u) => u.id === id);

  if (!user) {
    return res.status(404).json({
      success: false,
      message: `User with ID ${id} not found`
    });
  }

  res.status(200).json({
    success: true,
    data: user
  });
});

// POST /users - Create a new user
app.post("/users", (req, res) => {
  const { name, email, role } = req.body;

  if (!name || !email) {
    return res.status(400).json({
      success: false,
      message: "Both 'name' and 'email' are required"
    });
  }

  const newUser = {
    id: nextId++,
    name: String(name).trim(),
    email: String(email).trim().toLowerCase(),
    role: role ? String(role).trim() : "Member"
  };

  users.push(newUser);
  res.status(201).json({
    success: true,
    message: "User created successfully",
    data: newUser
  });
});

// PUT /users/:id - Update an existing user
app.put("/users/:id", (req, res) => {
  const id = Number(req.params.id);
  const index = users.findIndex((u) => u.id === id);

  if (index === -1) {
    return res.status(404).json({
      success: false,
      message: `User with ID ${id} not found`
    });
  }

  const { name, email, role } = req.body;
  if (name !== undefined) users[index].name = String(name).trim();
  if (email !== undefined) users[index].email = String(email).trim().toLowerCase();
  if (role !== undefined) users[index].role = String(role).trim();

  res.status(200).json({
    success: true,
    message: "User updated successfully",
    data: users[index]
  });
});

// DELETE /users/:id - Delete a user
app.delete("/users/:id", (req, res) => {
  const id = Number(req.params.id);
  const index = users.findIndex((u) => u.id === id);

  if (index === -1) {
    return res.status(404).json({
      success: false,
      message: `User with ID ${id} not found`
    });
  }

  const removed = users.splice(index, 1)[0];
  res.status(200).json({
    success: true,
    message: "User deleted successfully",
    data: removed
  });
});

// Health check
app.get("/health", (req, res) => {
  res.json({ status: "OK", service: "SaiKet Systems Task 4 REST API" });
});

app.listen(PORT, "127.0.0.1", () => {
  console.log(`Server running at http://127.0.0.1:${PORT}`);
});
