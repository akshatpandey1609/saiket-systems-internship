# Basic REST API (User CRUD) — SaiKet Systems Internship (Task 4)

A clean **Node.js + Express REST API** implementing full **CRUD operations** for managing users, paired with a built-in dark-mode browser **API Tester UI** for live demos.

## Author
- **Name:** Akshat Pandey
- **LinkedIn:** https://www.linkedin.com/in/akshat-pandey-ab2093457

## Endpoints
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/users` | Fetch all users |
| `GET` | `/users/:id` | Fetch a single user by ID |
| `POST` | `/users` | Create a new user (`name`, `email`, `role`) |
| `PUT` | `/users/:id` | Update an existing user by ID |
| `DELETE` | `/users/:id` | Delete a user by ID |
| `GET` | `/health` | Server health check |

## How to Run (VS Code Terminal)
```bash
cd Saiket_Task4_User_REST_API
npm install
node server.js
```
Open **`http://127.0.0.1:3000`** in Chrome to use the live API Tester UI.
