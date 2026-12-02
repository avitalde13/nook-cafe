# Nook Café – Website and Customer Feedback

The café's website: a landing page, the menu, a feedback form customers reach from a QR code on the table, and a password-protected owner dashboard.

**Live site:** https://nook-cafe.onrender.com · feedback page (QR): https://nook-cafe.onrender.com/feedback · owner dashboard: https://nook-cafe.onrender.com/admin

- **Home:** `/`. Landing page: hero with an animated coffee cup, buttons to the menu and feedback, guest favourites, the latest guest comments, opening hours (with "Open now", Israel time), and an **Owner login** button in the footer (password only, then on to `/admin`).
- **Menu:** `/menu`. Coffee, cold drinks, tea, breakfast, bakery, sandwiches and salads, with prices and V / VG / GF tags. The whole menu is the `MENU` list at the top of the script in `public/menu.html`: edit it to change a dish or price.
- **Feedback:** `/feedback` (the QR code on the tables points here). Rating (required), name (optional), phone (required), comment (optional, 500 chars), photo (optional). Below the form, a public list of reviews showing **only name, date, comment and photo** (no phone, no rating).
- **Owner page:** `/admin`. Locked by a password. After logging in: average, total, rating filter, every review with phone and photo, and **Delete**.

> The menu, prices, opening hours and "good to know" details are placeholders. Confirm them with the owner.

## Admin login

The owner logs in with **email + password**, on `/admin` or with **Owner login** on the home page.

- **Email:** the `ADMIN_EMAIL` environment variable on Render. Only that email can log in. If it's not set, admin access is switched off. A wrong email and a wrong password give the same message, so nobody can find out the admin email.

- **First password:** the `ADMIN_CODE` environment variable on Render. Send it to the owner privately. It's temporary: after logging in with it, the owner sees "Hello <name>, please press Change password to continue" and can't see any reviews until they choose their own password (enforced by the server too, which answers `403`).
- **Name:** set `ADMIN_NAME` on Render to greet the owner by first name (optional).
- **Change password:** after logging in, tap **Change password** (needs the current password). The new password is stored hashed (scrypt) in the `admin_auth` table and replaces `ADMIN_CODE`. Other devices are logged out.
- **Forgot password:** set a **new** `ADMIN_CODE` on Render and send it to the owner. A changed `ADMIN_CODE` overrides the saved password, so they can log in and choose a new one.
- Logging in sets an HttpOnly cookie for 7 days. 5 wrong passwords from one IP blocks it for 15 minutes.
- The admin-only API (`GET /api/feedback`, `DELETE /api/feedback/:id`, `POST /admin/password`) returns `401` without the login cookie.

## Stack

- Node.js + Express (API and static pages)
- PostgreSQL (`pg`), hosted on [Neon](https://neon.tech)
- Plain HTML/CSS/JS frontend (in `public/`)
- Web service hosted on [Render](https://render.com)

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000. Without `DATABASE_URL`, the app uses an in-memory database (pg-mem), so data resets every restart. To use a real Postgres locally, set `DATABASE_URL=postgres://...` first.

## Database

Created automatically on startup:

| Column       | Type          | Notes                     |
|--------------|---------------|---------------------------|
| `id`         | SERIAL PK     |                           |
| `name`       | VARCHAR(50)   | null = "Anonymous"        |
| `rating`     | INTEGER       | required, 1–5 (CHECK)     |
| `comment`    | VARCHAR(500)  | optional                  |
| `phone`      | VARCHAR(20)   | required by the API       |
| `photo`      | TEXT          | optional, base64 image    |
| `photo_type` | VARCHAR(30)   | e.g. `image/jpeg`         |
| `created_at` | TIMESTAMPTZ   | default `NOW()`           |

## API

| Method | Path              | Description |
|--------|-------------------|-------------|
| POST   | `/api/feedback`   | Body `{ name?, phone, rating, comment?, photo? }` (`photo` is a `data:image/...;base64,` URL). Returns `201` with the new row, or `400` with `{ error }`. |
| GET    | `/api/feedback/public` | Public list: `{ items: [{ id, name, comment, created_at, has_photo }] }`, newest 100. |
| POST   | `/admin/login`    | Body `{ email, password }`. Sets the admin cookie. |
| POST   | `/admin/password` (admin) | Body `{ currentPassword, newPassword }`. Changes the password. |
| POST   | `/admin/logout`   | Clears the admin cookie. |
| GET    | `/admin/session`  | `{ loggedIn, configured }`. |
| GET    | `/api/feedback` (admin) | Returns `{ items, stats: { average, count } }`, newest first. Optional `?rating=1..5` filters `items`. |
| GET    | `/api/feedback/:id/photo` | The review's photo. |
| DELETE | `/api/feedback/:id` (admin) | Returns `204`, or `404` if not found. |

**Filter decision:** `stats` (the average and total at the top of `/admin`) always cover **all** reviews, even when a rating filter is active. Filtering to "1 star" would otherwise always show "1.0 ★", which tells the owner nothing. The admin page shows "Showing X of Y reviews" instead.

## Deploy (Render + Neon, free tier)

1. **Database:** on [neon.tech](https://neon.tech), create a project (pick the same region as the Render service, e.g. US West / Oregon). Open **Connect**, turn on **Show password**, and copy the connection string (`postgresql://...`).
2. **Web service:** on [render.com](https://render.com), **New → Web Service → Public Git Repository** → `https://github.com/avitalde13/nook-cafe`.
   - Build command: `npm install` · Start command: `npm start` · Instance type: **Free**
3. **Environment variables** on the Render service:
   - `DATABASE_URL`: the Neon connection string. Stray spaces, line breaks, quotes or a `DATABASE_URL=` prefix from copy-paste are cleaned up on startup.
   - `ADMIN_EMAIL`, `ADMIN_CODE` (the first admin password), `ADMIN_NAME` (optional), as described above.
4. Deploy. The tables are created on first start. Render sets `PORT`.
5. Open `https://<your-service>.onrender.com/` on your phone, and `/admin` for the owner view. The QR code in `print/` points to `/feedback`: regenerate it if the address changes.

The service is connected as a public repository, so new commits are deployed with **Manual Deploy → Deploy latest commit** on Render.

**Free tier notes:** the Render service sleeps after about 15 minutes without visits, so the first visit after that takes up to a minute. The Neon database stays; it pauses when idle and wakes up on the next query.

## Acceptance tests (Maya's checklist)

1. Leave a 5-star review with a comment on a phone → thank-you message, form clears.
2. Submit without stars → "Please choose a rating" error, nothing sent.
3. Paste a very long comment → stops at 500, counter shows `500 / 500`.
4. `/admin` → newest review at the top, correct average.
5. Delete a review → "Are you sure?" → it disappears, average updates.
6. Filter "1 ★" → only 1-star reviews.
