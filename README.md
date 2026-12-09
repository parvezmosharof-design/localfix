# LocalFix — Local Service Booking Platform

A complete, runnable service-booking application built with plain PHP 8, MySQL,
Bootstrap 5 and a small amount of vanilla JavaScript. No Composer, no build step,
no framework: clone it, import one SQL file and open it in a browser.

Customers find and book local pros (electricians, plumbers, AC technicians, …),
providers manage their jobs, pricing and earnings, and admins verify providers,
moderate complaints and keep an eye on the platform.

---

## Quick start

### Option A — XAMPP (recommended)

1. Install XAMPP and start **Apache** and **MySQL**.
2. Copy the `LocalFix` folder into `C:\xampp\htdocs\`.
3. Configure the MySQL `root` account with password `LocalFix!2026`.
4. Import `database/localfix.sql` through phpMyAdmin
   (`http://localhost/phpmyadmin`); the script creates the `localfix` database.
5. Apply `database/migrations/20261111_add_location_support.sql` and
   `database/migrations/20261118_add_provider_location.sql` through phpMyAdmin
   before using location features.
6. Open <http://localhost/LocalFix>.

The app detects whether it is served from the web root or from a sub-folder, so
both URLs work without editing anything.

### Option B — PHP built-in server (optional)

The built-in server is not required when using XAMPP. If preferred, start it after
importing the database and migration:

```bash
php -S 127.0.0.1:8000 -t .
```

Open <http://127.0.0.1:8000/>.

### Configuration

The XAMPP database defaults live in `config/database.php`; the app runs without
manually setting environment variables. They can still be overridden for other
deployments:

| Variable | Default |
| --- | --- |
| `LOCALFIX_DB_HOST` | `localhost` |
| `LOCALFIX_DB_PORT` | `3306` |
| `LOCALFIX_DB_NAME` | `localfix` |
| `LOCALFIX_DB_USER` | `root` |
| `LOCALFIX_DB_PASS` | `LocalFix!2026` |
| `LOCALFIX_NOMINATIM_CONTACT` | *(required for uncached address searches; support email)* |
| `LOCALFIX_PUBLIC_URL` | `http://localhost/LocalFix` |
| `LOCALFIX_OSM_TILE_URL` | `https://tile.openstreetmap.org/{z}/{x}/{y}.png` |

> **Note:** `database/localfix.sql` is destructive. It drops and recreates every
> table, so re-importing it wipes any data you have added.

### Location maps (free/open source)

After importing the existing database, apply the additive location migration once
(it is safe to rerun and does not change existing booking or payment records):

```powershell
C:\xampp\mysql\bin\mysql.exe --user=root --database=localfix `
  --execute="SOURCE C:/xampp/htdocs/LocalFix/database/migrations/20261111_add_location_support.sql"
```

For existing databases, also apply
`database/migrations/20261118_add_provider_location.sql` to add provider address
and coordinate fields. New imports already include these fields.

Set `LOCALFIX_NOMINATIM_CONTACT` to a monitored support email in the PHP/Apache
environment and restart Apache. Address lookup is sent to the public Nominatim
service only after a user submits a search; results are cached and uncached requests
are serialized and limited to one per second across this LocalFix database. The
application identifies itself with `LocalFix/1.0`, its public URL, and this contact.
Do not include names, phone numbers, access codes, or other confidential data in
search text. Browser geolocation is optional and requires user permission.
Provider signup stores optional coordinates in `provider_profiles`. Existing
providers can add or update their service address, city, and coordinates from
**Profile → Business details**; they can use browser geolocation or enter
coordinates manually. The indexed Nearby Providers search filters by 5, 10, 20,
or 50 km and sorts results by Haversine distance. Providers without coordinates
are omitted from radius-based results.

Interactive maps use Leaflet and the standard OpenStreetMap tile server with visible
attribution. Do not bulk-download tiles. Exact booking coordinates are visible only
to the booking customer, admins, and the assigned provider after accepting; provider
profile coordinates remain private. Nearby provider cards use the customer's saved
location (or selected map point) and provider profile coordinates, with indexed
coordinate bounds followed by an exact Haversine distance check. Map pins continue
to show provider-selected service areas, not profile coordinates. The Google Maps
link opens external directions only; it is not used as a map service or API.

---

## Demo accounts

The accounts below are seeded by `database/localfix.sql` and use the password **`password`**. Providers added by `database/seed_demo_providers.php` use the password supplied through `LOCALFIX_DEMO_PASSWORD`; see the local-only, Git-ignored `DEMO_CREDENTIALS.local.md` for the current local demo logins.

| Role | Email | Notes |
| --- | --- | --- |
| Admin | `admin@localfix.test` | Full platform control |
| Provider | `provider@localfix.test` | Rahim Uddin, verified, 3 services |
| Customer | `customer@localfix.test` | Demo Customer, 6 bookings |
| Provider | `karim@localfix.test`, `nusrat@localfix.test` | Verified |
| Provider | `tanvir@localfix.test` | **Pending** — use to try the admin verification flow |
| Customer | `sadia@localfix.test`, `imran@localfix.test` | Have reviews and complaints |
| Customer | `blocked@localfix.test` | Blocked — demonstrates the sign-in guard |

---

## Features

### Everyone
- Password hashing, session hardening, CSRF protection on every POST, security headers
- Flash messages, styled error pages (403/404/419/500), role-aware navigation
- Unread notification badge in the navbar, deep-linked notifications
- Responsive layout built on Bootstrap 5 with a custom design layer

### Customers
- Browse and filter services by category, price, rating and search terms
- Compare verified providers, read reviews and see each pro's own pricing
- Booking form with a 60-day horizon, business hours, address pre-fill and **slot clash detection**
- Booking history with filters, full detail page and status timeline
- Cancel an upcoming booking (with a reason), pay a bill, download a printable receipt
- Leave one review per completed booking, and raise a complaint against a booking
- Profile with service address and password change

### Providers
- Dashboard with this month's earnings, today's schedule, new requests and profile checklist
- Accept / decline / start / complete / cancel bookings, with notes visible to the customer
- Manage own service list and pricing (blocked from removing a service with a live job)
- Issue refunds for paid bookings
- Public profile with services, review summary and ratings

### Admins
- Dashboard with revenue, workload, alerts and latest activity
- Verify, reject or suspend provider verification (with a reason the provider can read)
- Search, filter, block and reactivate users; change roles
- Every booking on the platform, with a support note and status override
- Complaint inbox: reply to customers, mark investigating, resolve
- Payment report with per-provider earnings and refund totals
- Full service catalogue and category management
- Review moderation

---

## Project layout

```
config/      auth.php (sessions, CSRF, guards), helpers.php, database.php
includes/    header.php (nav, flashes, breadcrumbs), footer.php
assets/      css/style.css, js/app.js
customer/    dashboard, bookings, payments, receipt
provider/    dashboard, bookings, services
admin/       dashboard, users, providers, bookings, payments, services, categories,
             reviews, complaints
database/    localfix.sql (schema + demo data), seed_demo_providers.php (safe local CLI seeder)
*.php        public pages: index, services, providers, provider, book, booking,
             payment, review, complaint, notifications, profile, auth pages
```

## Database

`database/localfix.sql` seeds 9 users, 7 categories, 15 services, 12 provider listings,
12 bookings, 5 payments, 5 reviews and 3 complaints, with dates relative to the import
date so the demo always looks current. The local CLI seeder adds up to 10 demo provider
accounts and their service listings without changing existing records.

## Testing

```bash
# lint every PHP file
for f in $(find . -name "*.php"); do php -l "$f"; done
```

Then walk the demo flow: sign in as the provider and accept booking #10, pay it as
the customer, complete it as the provider, refund it, review it, and reply to the
open complaint as the admin.
