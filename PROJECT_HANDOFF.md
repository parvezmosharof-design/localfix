# LocalFix — Project Context & Developer Handoff Document

> **Currency & Localization Context:** LocalFix is built for the Dhaka, Bangladesh local-services market (currency symbol `৳` / BDT, payment options `bKash`, `Nagad`, `Bank Transfer`, `Cash on delivery`, English + Bangla `bn,en` Nominatim geocoding, default map center `23.8103, 90.4125`).
>
> **Security Note:** This document omits all secret/password literals; only environment variable names are listed.

---

## 1. Project Overview & Purpose

**LocalFix** is a server-rendered, multi-role local service-booking marketplace built in plain PHP 8 and MySQL/MariaDB. It connects households with verified local service technicians (electricians, plumbers, AC technicians, cleaners, mechanics, painters, carpenters) while providing operational workflows for service providers and platform administrators.

### Problem Solved
- Eliminates opaque service pricing by letting verified providers publish per-service rates upfront (`provider_services.price`) alongside platform guide rates (`services.base_price`).
- Prevents double-booked appointments via pessimistic row locking (`SELECT ... FOR UPDATE`) and 30-minute time-slot clash checks (`book.php`).
- Protects customer privacy and booking integrity by withholding exact service addresses and map coordinates from providers until a booking is `confirmed` / `in_progress` / `completed` (`booking.php`, `provider/bookings.php`), while keeping provider profile coordinates private (`providers.php`).
- Restricts reviews to customers with completed bookings (`review.php`) and supports post-job payment capture, printable invoices/receipts, refunds, and admin-moderated complaints.

### Core Features by Role
- **Public / Guests:** Landing page with live DB stats (`index.php`), filterable service catalogue (`services.php`), verified provider directory with Haversine radius search and interactive Leaflet map (`providers.php`), individual provider public profiles (`provider.php`), static support/FAQ page (`contact.php`), and role-aware registration/login (`register.php`, `login.php`).
- **Customers (`role = 'customer'`):** Dashboard with upcoming job, spend, and pending actions (`customer/index.php`); booking wizard with 60-day horizon, 08:00–20:00 business hours, map pin picker, and slot-clash checks (`book.php`); booking history with filter tabs, cancellation with reason, and unpaid closed-booking removal (`customer/bookings.php`); demo payment checkout (`payment.php`), payment history (`customer/payments.php`), printable receipts (`customer/receipt.php`); 1–5 star reviews (`review.php`); booking-linked complaints (`complaint.php`); and profile/map address management (`profile.php`).
- **Providers (`role = 'provider'`):** Dashboard with earnings, today's schedule, pending requests, and verification readiness checklist (`provider/index.php`); service & custom pricing management guarded against removing services with active bookings (`provider/services.php`); booking state transitions (`pending` → `confirmed`/`rejected`/`cancelled` → `in_progress` → `completed`), customer notes, and payment refunds (`provider/bookings.php`); profile coordinates and up to 20 pinned service areas on Leaflet (`profile.php`).
- **Admins (`role = 'admin'`):** Executive dashboard with revenue, monthly totals, refunds, workload, and alert queues (`admin/index.php`); provider verification/rejection/suspension (`admin/providers.php`); user search, blocking/reactivation, and role changes (`admin/users.php`); full booking table with status overrides, support notes, and refunds (`admin/bookings.php`); service catalogue CRUD (`admin/services.php`) and category CRUD (`admin/categories.php`); complaint triage & responses (`admin/complaints.php`); payment ledger & per-provider earnings (`admin/payments.php`); and review moderation (`admin/reviews.php`).
- **Cross-Role:** Session-based auth with login throttling, CSRF tokens on every POST, role guards, in-app notification inbox with deep links (`notifications.php`), and styled `403`/`404`/`419`/`500`/`503` error pages (`abort()`).

---

## 2. Tech Stack & Dependencies

There is **no `package.json`, `composer.json`, bundler, or Node/PHP build pipeline**. Every dependency is either standard PHP 8 / MySQL or loaded directly via CDN in `includes/header.php` and `includes/footer.php`.

| Layer | Technology / Library | Version / Details | Source / Config Reference |
| --- | --- | --- | --- |
| **Backend Language** | PHP (CLI / Apache module) | Verified `8.2.12` (XAMPP ZTS x64); extensions used: `PDO`, `pdo_mysql`, `curl`, `mbstring`, `json`, `session` | `README.md`, `config/*.php`, `location_search.php` |
| **Database** | MySQL / MariaDB | Verified `10.4.32-MariaDB` (`utf8mb4`, `utf8mb4_unicode_ci`, `InnoDB`) | `database/localfix.sql`, `config/database.php` |
| **Web Server / Runtime** | Apache (XAMPP) or PHP built-in server (`php -S`) | Served at web root (`/`) or subfolder (`/LocalFix/`) via dynamic `BASE_PATH` detection | `config/auth.php`, `README.md` |
| **CSS Framework** | Bootstrap CSS + JS Bundle | `5.3.3` via `cdn.jsdelivr.net` | `includes/header.php`, `includes/footer.php` |
| **Icons** | Bootstrap Icons + Unicode Emoji | `1.11.3` via `cdn.jsdelivr.net` | `includes/header.php` |
| **Custom Styling** | Hand-authored CSS | Layered additive design tokens + landing styles + print media rules | `assets/css/style.css` (and inline `<style>` in `index.php`) |
| **Frontend Scripting** | Vanilla ES5-compatible JS | Progressive enhancement (`DOMContentLoaded` listeners, `fetch` for geocoding, Geolocation API) | `assets/js/app.js` (plus inline scripts in `register.php`, `provider/bookings.php`) |
| **Maps & Geocoding** | Leaflet + OpenStreetMap Tiles + Nominatim | Leaflet `1.9.4` via `unpkg.com` (with SRI integrity hashes); OSM tiles & Nominatim REST API | `includes/header.php`, `includes/footer.php`, `config/location.php`, `location_search.php` |

---

## 3. Complete Folder & File Structure

All **50 project files** (excluding `PROJECT_HANDOFF.md`):

```text
LocalFix/
├── .gitignore                                 # Ignores .env, local config/credentials, logs, temp/cache, IDE files
├── README.md                                  # Setup guide (XAMPP & php -S), env vars, demo accounts, test flow
├── DEMO_CREDENTIALS.local.md                  # Git-ignored reference for seeded demo provider accounts & CLI flags
├── LANDING_PAGE_PROMPT.md                     # Prompt/spec used to redesign index.php without altering header/footer/CSS
├── index.php                                  # Public landing page with live DB stats, categories, featured services, reviews, FAQ
├── services.php                               # Filterable/paginated active service catalogue (search, category, max price, sort)
├── providers.php                              # Verified provider search with Haversine nearby radius filter & Leaflet marker map
├── provider.php                               # Public verified provider profile: stats, services/prices, booking CTA, reviews
├── book.php                                   # Customer booking form: date/time slot clash check, map pin, DB transaction insert
├── booking.php                                # Shared booking detail & timeline view (scoped to customer, assigned provider, or admin)
├── payment.php                                # Customer demo payment capture (bKash/Nagad/Bank/Cash) & invoice generation
├── review.php                                 # Customer 1–5 star review create/update (1 review per completed booking)
├── complaint.php                              # Authenticated complaint submission (optional customer booking link) & user inbox
├── notifications.php                          # Notification feed with mark-read/deep-link redirect, delete, and clear-all actions
├── profile.php                                # User profile, password change, customer/provider addresses, coordinates & area pins
├── login.php                                  # Email/password sign-in, per-email+IP login throttling, safe booking return URL
├── register.php                               # Customer/provider sign-up with role toggle and optional provider geolocation
├── logout.php                                 # POST + CSRF-guarded session teardown and redirect to home
├── dashboard.php                              # Authenticated role router redirecting to customer/, provider/, or admin/ index
├── contact.php                                # Static support channels, common Q&A, and contextual CTAs
├── location_search.php                        # POST+CSRF JSON proxy for Nominatim search/reverse with DB cache & global throttle
│
├── config/
│   ├── auth.php                               # Session cookie setup, security headers, BASE_PATH/URL helpers, auth/role guards, CSRF, login throttle, flash, abort/error handler
│   ├── database.php                           # Reads LOCALFIX_DB_* env vars, creates $pdo (PDO MySQL), loads config/helpers.php
│   ├── helpers.php                            # Currency/date/time formatting, status badges, stars, avatars, pagination, notify(), booking state machine
│   └── location.php                           # Coordinate validation, OSM tile URL sanitization, OSM/Google external directions URLs, readonly Leaflet map renderer
│
├── includes/
│   ├── header.php                             # Shared HTML <head>, Bootstrap/Leaflet CSS, role-aware navbar, flash toast stack, breadcrumbs
│   ├── footer.php                             # Shared footer links, Bootstrap/Leaflet/app.js script tags (cache-busted via filemtime)
│   └── section_head.php                       # Reusable eyebrow + heading + subtitle + trailing action button for index.php
│
├── assets/
│   ├── css/
│   │   └── style.css                          # Design system tokens, layout/card/table/form/timeline/map/print styles, legacy landing rules
│   └── js/
│       └── app.js                             # Geolocation capture, confirm dialogs, flash auto-dismiss, star picker, password toggle, char counters, double-submit guard, Leaflet map widgets
│
├── customer/
│   ├── index.php                              # Customer dashboard: stats, unpaid/unreviewed alerts, next appointment, recent bookings
│   ├── bookings.php                           # Customer booking list with status tabs, inline cancel-with-reason, and closed-unpaid delete
│   ├── payments.php                           # Customer payment ledger and aggregate paid/refunded/unpaid totals
│   └── receipt.php                            # Printable payment/refund invoice view accessible to customer, assigned provider, or admin
│
├── provider/
│   ├── index.php                              # Provider dashboard: verification alert, earnings, today's schedule, pending requests, profile checklist
│   ├── bookings.php                           # Provider booking management: status transitions, customer notes, and full refunds
│   └── services.php                           # Provider service offering & custom pricing CRUD (blocks removal if active bookings exist)
│
├── admin/
│   ├── index.php                              # Admin dashboard: platform alerts, revenue/refund metrics, workload, recent bookings & signups
│   ├── bookings.php                           # Platform-wide booking search/filter, status transitions, support notes, and refunds
│   ├── categories.php                         # Service category create/update/delete (blocks deletion if category has services)
│   ├── complaints.php                         # Complaint filter tabs, admin reply form, and status transitions (open/investigating/resolved)
│   ├── payments.php                           # Platform payment log (paid/refunded/all) and per-provider earnings breakdown
│   ├── providers.php                          # Provider verification queue (verify, reject with reason, suspend) and KPI summary
│   ├── reviews.php                            # Paginated review moderation feed with review deletion
│   ├── services.php                           # Platform service catalogue CRUD, active/inactive toggle, safe delete (blocked if booked)
│   └── users.php                              # User search/filter, account block/reactivate, and role reassignment handler
│
└── database/
    ├── localfix.sql                           # Destructive schema creation (14 tables) + baseline relative-dated demo dataset
    ├── seed_demo_providers.php                # CLI-only idempotent seeder for 10 Dhaka demo providers & 29 provider_services rows
    └── migrations/
        ├── 20261111_add_location_support.sql  # Additive migration: booking/customer lat+lng, provider_service_areas, geocode cache & throttle tables
        └── 20261118_add_provider_location.sql # Additive migration: provider_profiles address, city, latitude, longitude & spatial index
```

---

## 4. Architecture & Data Flow

### Page-Controller Pattern
LocalFix uses a **flat PHP page-controller architecture** (no front router, MVC framework, or Composer autoloader). Every PHP entrypoint follows a strict lifecycle:
1. `require __DIR__ . '/config/database.php'` (or `../config/database.php` inside `customer/`, `provider/`, `admin/`), which automatically:
   - Loads `config/auth.php` (starts `LOCALFIX_SESSID` session, emits `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, computes `BASE_PATH`).
   - Connects `$pdo` via PDO MySQL (`PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION`, `PDO::ATTR_EMULATE_PREPARES => false`).
   - Loads `config/helpers.php`.
2. Authorization guard: `require_login()` or `require_role('customer'|'provider'|'admin')`. On every authenticated request, `require_login()` re-queries `users.role` and `users.status` from MySQL so blocked or role-changed accounts take effect immediately.
3. POST handling (PRG — Post/Redirect/Get): checks `is_post()` → `csrf_check()` → validates inputs → executes parameterized queries / transactions → calls `notify()` / `notify_admins()` → `redirect($path, $message, $type)`.
4. Template rendering: sets `$page_title`, `$breadcrumbs`, optional `$main_class` or `$include_location_map = true`, includes `includes/header.php`, outputs HTML with `e(...)` XSS escaping, and ends with `includes/footer.php`.

### Base Path Resolution (`BASE_PATH`)
`localfix_base_path()` in `config/auth.php` compares `__DIR__ . '/..'` (`realpath`) against `$_SERVER['SCRIPT_FILENAME']` and `$_SERVER['SCRIPT_NAME']` (normalizing Windows backslashes to `/`), falling back to `$_SERVER['DOCUMENT_ROOT']`. This allows identical code to run at root (`http://127.0.0.1:8000/`) or in a subfolder (`http://localhost/LocalFix/`) via `base_url()` and `asset()`.

### Authentication & Session Flow
- **Registration (`register.php`):** Creates a row in `users` (`password_hash(..., PASSWORD_DEFAULT)`) plus a matching row in either `customer_profiles` or `provider_profiles` (defaulting `verification_status` to `'pending'` and notifying active admins).
- **Login (`login.php`):** Rate-limited per `strtolower(trim($email)) . "\0" . $_SERVER['REMOTE_ADDR']` using JSON lockfiles in `sys_get_temp_dir()` (`localfix-login-<sha256>.json`, locking out after 5 failures for 900 seconds). On success: upgrades password hash if `password_needs_rehash()`, updates `users.last_login_at`, calls `session_regenerate_id(true)`, stores user row (minus `password`) in `$_SESSION['user']`, rotates `$_SESSION['csrf_token']`, and honors restricted `return` targets matching `\Abook\.php\?provider=\d+&service=\d+\z` (customers only).
- **Logout (`logout.php`):** Requires `POST` + `csrf_check()`, destroys session cookie and server session, redirects to `/`.

### Booking, Payment & Refund Lifecycle
```text
Customer selects service & pro (services.php -> providers.php / provider.php -> book.php)
   └─► POST book.php [FOR UPDATE lock on provider_profiles + provider_services + 30-min clash check]
         └─► Booking created: status = 'pending', payment_status = 'unpaid'
               ├── Provider declines (provider/bookings.php / booking.php) ──► 'rejected'
               ├── Customer or Provider cancels (customer/bookings.php / provider/bookings.php) ──► 'cancelled'
               └── Provider accepts ──► 'confirmed' [payment_open_statuses() unlocks payment.php & exact address/map]
                     ├── Provider starts work ──► 'in_progress'
                     │     └── Provider completes ──► 'completed' (+ completed_at = NOW(), triggers review notification)
                     │           └── Customer leaves/edits 1 review (review.php -> ON DUPLICATE KEY UPDATE)
                     └── Customer pays (payment.php) [FOR UPDATE lock on bookings]
                           └── INSERT payments ('paid', invoice LF-YYMM####) + bookings.payment_status = 'paid'
                                 └── Provider or Admin refunds (provider/bookings.php / admin/bookings.php) [FOR UPDATE lock]
                                       └── payments.status = 'refunded' (+ refund_ref) + bookings.payment_status = 'refunded'
```
Note: Admins (`admin/bookings.php`) also enforce `can_transition()` (`provider_transitions()`).

### Location & Third-Party Geocoding Data Flow
1. **Client UI (`assets/js/app.js`):** Elements with `[data-location-map]` initialize Leaflet (`L.map`) in one of four modes (`booking`, `profile`, `areas`, `nearby`, `readonly`).
2. **Search Proxy (`location_search.php`):** Browser `fetch()` submits `POST` with `csrf_token`, `mode` (`search` or `reverse`), and address query (validated: 4–200 chars, emails/phone numbers rejected) or coordinates.
3. **Cache & Rate Limiting:**
   - First checks `location_geocode_cache` (`cache_key = sha256("$mode\0bn,en\0...")`, 30-day TTL).
   - Cache misses acquire MySQL advisory lock `GET_LOCK('localfix_nominatim_global', 20)`, verify `LOCALFIX_NOMINATIM_CONTACT` is a valid email, enforce ≥ 1 second gap using `location_api_state.last_request_at` (`DATETIME(6)` + `usleep`), and call `https://nominatim.openstreetmap.org/search|reverse` via PHP cURL with header `User-Agent: LocalFix/1.0 (<LOCALFIX_PUBLIC_URL>; contact: <LOCALFIX_NOMINATIM_CONTACT>)`.
4. **Nearby Provider Matching (`providers.php`):** Uses either the session search override (`$_SESSION['provider_nearby_search']`) or the logged-in customer's `customer_profiles.(latitude, longitude)` (default radius `10` km unless cleared into `$_SESSION['provider_nearby_disabled_for_user']`). Runs a bounding-box filter (`idx_provider_coordinates`) + Haversine formula against `provider_profiles.(latitude, longitude)` for sorting/filtering, and separately plots map markers from `provider_service_areas` within the same radius so private profile coordinates are never exposed in DOM/JS.

---

## 5. Database Schema, Models & API Endpoints

### Database Schema (`localfix`, 14 Tables)
No TypeScript/ORM models exist; data rows are associative arrays fetched via PDO (`PDO::FETCH_ASSOC`).

#### 1. `users`
| Column | Type / Constraints | Notes |
| --- | --- | --- |
| `id` | `INT AUTO_INCREMENT PK` | User ID |
| `name` | `VARCHAR(120) NOT NULL` | Display name |
| `email` | `VARCHAR(150) NOT NULL UNIQUE` | `uq_users_email` |
| `phone` | `VARCHAR(30) NULL` | Optional phone |
| `password` | `VARCHAR(255) NOT NULL` | `password_hash()` bcrypt |
| `role` | `ENUM('customer','provider','admin') DEFAULT 'customer'` | `idx_users_role` |
| `status` | `ENUM('active','blocked') DEFAULT 'active'` | `idx_users_status` |
| `last_login_at` | `DATETIME NULL` | Updated in `login.php` |
| `created_at` | `TIMESTAMP DEFAULT CURRENT_TIMESTAMP` | Signup timestamp |

#### 2. `customer_profiles`
| Column | Type / Constraints | Notes |
| --- | --- | --- |
| `id` | `INT AUTO_INCREMENT PK` | Profile ID |
| `user_id` | `INT NOT NULL UNIQUE` | FK `fk_customer_user` -> `users(id)` `ON DELETE CASCADE` |
| `address` | `TEXT NULL` | Saved service address |
| `city` | `VARCHAR(100) NULL` | City / area |
| `latitude` | `DECIMAL(10,7) NULL` | Added in migration `20261111` (and included in `localfix.sql`? Note: `localfix.sql` omits `customer_profiles.latitude/longitude` and `bookings.latitude/longitude`, see Section 9!) |
| `longitude` | `DECIMAL(10,7) NULL` | Added in migration `20261111` |
| `created_at` | `TIMESTAMP DEFAULT CURRENT_TIMESTAMP` | |

#### 3. `provider_profiles`
| Column | Type / Constraints | Notes |
| --- | --- | --- |
| `id` | `INT AUTO_INCREMENT PK` | Provider ID (referenced by `bookings.provider_id` and `provider_services.provider_id`) |
| `user_id` | `INT NOT NULL UNIQUE` | FK `fk_provider_user` -> `users(id)` `ON DELETE CASCADE` |
| `bio` | `TEXT NULL` | Public bio |
| `experience_years` | `INT NOT NULL DEFAULT 0` | Years of experience |
| `service_area` | `VARCHAR(255) NULL` | Comma-separated covered areas |
| `address` | `TEXT NULL` | Added in `localfix.sql` & migration `20261118` |
| `city` | `VARCHAR(100) NULL` | Added in `localfix.sql` & migration `20261118` |
| `latitude`, `longitude` | `DECIMAL(10,7) NULL` | Indexed via `idx_provider_coordinates (latitude, longitude)` |
| `id_number` | `VARCHAR(60) NULL` | National ID (admin-only visibility) |
| `verification_status` | `ENUM('pending','verified','rejected') DEFAULT 'pending'` | `idx_provider_status` |
| `rejection_reason` | `VARCHAR(255) NULL` | Shown to provider when rejected/suspended |
| `verified_at` | `DATETIME NULL` | Verification timestamp |
| `verified_by` | `INT NULL` | Admin `users.id` |
| `created_at` | `TIMESTAMP DEFAULT CURRENT_TIMESTAMP` | |

#### 4. `provider_service_areas` *(migration `20261111`)*
| Column | Type / Constraints | Notes |
| --- | --- | --- |
| `provider_id` | `INT NOT NULL` | Composite PK `(provider_id, area_name)`, FK -> `provider_profiles(id)` `ON DELETE CASCADE` |
| `area_name` | `VARCHAR(120) NOT NULL` | Area label (up to 20 per provider in `profile.php`) |
| `latitude`, `longitude` | `DECIMAL(10,7) NOT NULL` | Indexed via `idx_provider_area_coordinates` |
| `created_at` | `TIMESTAMP DEFAULT CURRENT_TIMESTAMP` | |

#### 5. `service_categories`
`id` (`INT PK`), `name` (`VARCHAR(100)`), `icon` (`VARCHAR(20)` default `'🔧'`), `description` (`TEXT`), `sort_order` (`INT DEFAULT 0`).

#### 6. `services`
`id` (`INT PK`), `category_id` (`INT FK -> service_categories(id)`), `name` (`VARCHAR(120)`), `description` (`TEXT`), `base_price` (`DECIMAL(10,2)`), `duration_minutes` (`SMALLINT DEFAULT 60`), `status` (`ENUM('active','inactive') DEFAULT 'active'`), `created_at`.

#### 7. `provider_services`
`provider_id` (`INT`), `service_id` (`INT`), `price` (`DECIMAL(10,2)`), `created_at`. Composite PK `(provider_id, service_id)`; both FKs `ON DELETE CASCADE`.

#### 8. `bookings`
| Column | Type / Constraints | Notes |
| --- | --- | --- |
| `id` | `INT AUTO_INCREMENT PK` | Booking ID |
| `customer_id` | `INT NOT NULL` | FK -> `users(id)` |
| `provider_id` | `INT NOT NULL` | FK -> `provider_profiles(id)` |
| `service_id` | `INT NOT NULL` | FK -> `services(id)` |
| `booking_date` | `DATE NOT NULL` | Indexed with `(provider_id, booking_date, booking_time)` (`idx_bookings_slot`) |
| `booking_time` | `TIME NOT NULL` | 08:00–19:59 enforced in `book.php` |
| `address` | `TEXT NOT NULL` | Hidden from pending providers in `booking.php` & `provider/bookings.php` |
| `latitude`, `longitude` | `DECIMAL(10,7) NULL` | Added in migration `20261111` |
| `problem_description` | `TEXT NULL` | Up to 600 chars in `book.php` |
| `estimated_price` | `DECIMAL(10,2) NOT NULL DEFAULT 0` | Snapshot of `provider_services.price` at booking time |
| `status` | `ENUM('pending','confirmed','rejected','in_progress','completed','cancelled')` | Default `'pending'` |
| `payment_status` | `ENUM('unpaid','paid','refunded')` | Default `'unpaid'` |
| `provider_note` | `VARCHAR(255) NULL` | Provider or admin support note |
| `cancel_reason` | `VARCHAR(255) NULL` | Cancellation rationale |
| `completed_at` | `DATETIME NULL` | Set on transition to `completed` |
| `created_at` | `TIMESTAMP DEFAULT CURRENT_TIMESTAMP` | |

#### 9. `payments`
`id` (`INT PK`), `booking_id` (`INT FK -> bookings(id) ON DELETE CASCADE`), `invoice_no` (`VARCHAR(30) UNIQUE`), `method` (`VARCHAR(50)`), `amount` (`DECIMAL(10,2)`), `status` (`VARCHAR(30) DEFAULT 'paid'`), `transaction_ref` (`VARCHAR(100)`), `refund_ref` (`VARCHAR(100)`), `created_at`.

#### 10. `reviews`
`id` (`INT PK`), `booking_id` (`INT UNIQUE FK -> bookings(id) ON DELETE CASCADE`), `customer_id` (`INT FK -> users(id)`), `provider_id` (`INT FK -> provider_profiles(id)`), `rating` (`TINYINT`, `CHECK (rating BETWEEN 1 AND 5)`), `comment` (`TEXT`), `created_at`.

#### 11. `complaints`
`id` (`INT PK`), `user_id` (`INT FK -> users(id)`), `booking_id` (`INT NULL FK -> bookings(id) ON DELETE SET NULL`), `subject` (`VARCHAR(200)`), `message` (`TEXT`), `status` (`ENUM('open','investigating','resolved') DEFAULT 'open'`), `admin_response` (`TEXT`), `handled_by` (`INT NULL`), `resolved_at` (`DATETIME NULL`), `created_at`.

#### 12. `notifications`
`id` (`INT PK`), `user_id` (`INT FK -> users(id) ON DELETE CASCADE`), `title` (`VARCHAR(200)`), `message` (`TEXT`), `link` (`VARCHAR(190)`), `kind` (`VARCHAR(30) DEFAULT 'general'`), `is_read` (`TINYINT DEFAULT 0`), `created_at`. Indexed on `(user_id, is_read, created_at)`.

#### 13. `location_geocode_cache` *(migration `20261111`)*
`cache_key` (`CHAR(64) PK`), `response_json` (`MEDIUMTEXT NOT NULL`), `expires_at` (`DATETIME NOT NULL`).

#### 14. `location_api_state` *(migration `20261111`)*
`id` (`TINYINT PK`), `last_request_at` (`DATETIME(6) NULL`). Seeded with `id = 1`.

---

### Endpoints & Page Routes

#### JSON API Endpoint
| Method & Path | Auth / Guards | Request Format (`application/x-www-form-urlencoded`) | Response Format (`application/json`) |
| --- | --- | --- | --- |
| `POST /location_search.php` | Public + `csrf_check()` | `csrf_token`, `mode` (`"search"` \| `"reverse"`), plus `query` (4–200 chars, no emails/phones) OR `latitude` & `longitude` | `200`: `{"results":[{"latitude":float,"longitude":float,"display_name":string}]}`<br>`400`/`405`/`419`/`422`/`500`/`502`/`503`: `{"error":string}` |

#### HTML Page Routes & Form Actions

| Route | Auth Role | Query (`GET`) Parameters | Form (`POST`) Actions & Inputs |
| --- | --- | --- | --- |
| `GET /index.php` | Public (redirects signed-in users via `dashboard_url_for()`) | `q` (pre-fills search input) | — |
| `GET /services.php` | Public | `q`, `category`, `max_price`, `sort` (`popular\|price_asc\|price_desc\|name`), `page` | — |
| `GET, POST /providers.php` | Public | `service`, `q`, `min_rating`, `sort` (`rating\|experience\|reviews\|name`), `clear_nearby=1`, `page` | `action=nearby`: `latitude`, `longitude`, `radius` (`5\|10\|20\|50`) |
| `GET /provider.php` | Public | `id` (provider profile ID; `404` if not active+verified) | — |
| `GET, POST /login.php` | Guest | `registered=1`, `return` (`book.php?provider=\d+&service=\d+`) | `email`, `password`, optional `return` |
| `GET, POST /register.php` | Guest | `role` (`customer\|provider`) | `role`, `name`, `email`, `phone`, `password`, `password_confirm`, customer `address`/`city` or provider `service_area`/`provider_address`/`provider_city`/`latitude`/`longitude` |
| `GET, POST /logout.php` | Any | — | `csrf_token` (GET redirects cleanly without logging out) |
| `GET /dashboard.php` | Any logged-in | — | Redirects to `admin/index.php`, `provider/index.php`, or `customer/index.php` |
| `GET /contact.php` | Public | — | — |
| `GET, POST /profile.php` | Any logged-in | — | `action=details` (`name`, `phone`, role-specific address/coords/areas/`service_areas_json`/bio/ID); `action=password` (`current_password`, `new_password`, `new_password_confirm`) |
| `GET, POST /notifications.php` | Any logged-in | — | `action=read_one\|delete_one` (`id`), `read_all`, `clear`, `clear_all` |
| `GET, POST /complaint.php` | Any logged-in | `booking` (prefill ID) | `booking_id` (customers only), `subject`, `message` |
| `GET, POST /book.php` | `customer` | `provider`, `service` | `booking_date`, `booking_time`, `address`, `latitude`, `longitude`, `contact_phone`, `problem_description` |
| `GET /booking.php` | `customer` \| assigned `provider` \| `admin` | `id` | Renders provider action forms posting to `provider/bookings.php` (`action=from_detail`) |
| `GET, POST /payment.php` | `customer` (owner) | `booking` | `method` (`bKash\|Nagad\|Bank Transfer\|Cash on delivery`) |
| `GET, POST /review.php` | `customer` (owner, `completed` only) | `booking` | `rating` (`1..5`), `comment` (10–800 chars) |
| `GET /customer/index.php` | `customer` | — | — |
| `GET, POST /customer/bookings.php` | `customer` | `filter` (`all\|pending\|active\|completed\|closed`) | `action=cancel` (`id`, `cancel_reason`), `action=delete` (`id`) |
| `GET /customer/payments.php` | `customer` | — | — |
| `GET /customer/receipt.php` | `customer` \| assigned `provider` \| `admin` | `booking` | — |
| `GET /provider/index.php` | `provider` | — | — |
| `GET, POST /provider/bookings.php` | `provider` | `filter` (`all\|pending\|active\|upcoming\|completed\|unpaid`) | `to_status` (`id`, `provider_note`, optional `action=from_detail`), `action=refund` (`id`) |
| `GET, POST /provider/services.php` | `provider` | — | `action=remove` (`service_id`); default upsert (`service_id`, `price`) |
| `GET /admin/index.php` | `admin` | — | — |
| `GET, POST /admin/bookings.php` | `admin` | `status`, `payment`, `q`, `page` | `action=status` (`id`, `to_status`), `action=note` (`id`, `provider_note`), `action=refund` (`id`) |
| `GET, POST /admin/providers.php` | `admin` | `filter` (`pending\|verified\|rejected\|all`), `page` | `action=verify\|reject\|suspend` (`id`, `reason`) |
| `GET, POST /admin/users.php` | `admin` | `q`, `role`, `status`, `page` | `action=status` (`id`, `status`), `action=role` (`id`, `role`) |
| `GET, POST /admin/services.php` | `admin` | — | `action=create\|update\|delete\|status` (`id`, `name`, `category_id`, `base_price`, `duration_minutes`, `description`, `status`) |
| `GET, POST /admin/categories.php` | `admin` | — | `action=create\|update\|delete` (`id`, `name`, `icon`, `sort_order`, `description`) |
| `GET, POST /admin/complaints.php` | `admin` | `filter` (`open\|investigating\|resolved\|all`), `page` | `action=respond` (`id`, `admin_response`), `action=status` (`id`, `status`) |
| `GET /admin/payments.php` | `admin` | `status` (`paid\|refunded\|all`), `page` | — |
| `GET, POST /admin/reviews.php` | `admin` | `page` | `action=delete` (`id`) |

---

## 6. UI/UX & Styling Conventions

### CSS Architecture & Design Tokens
- **Base Layer (`assets/css/style.css`):** Additive CSS layered on Bootstrap `5.3.3` using CSS custom properties under `:root`:
  - Colors: `--lf-primary: #2563eb`, `--lf-primary-d: #1d4ed8`, `--lf-ink: #0f172a`, `--lf-muted: #64748b`, `--lf-line: #e2e8f0`, `--lf-bg: #f5f7fb`, `--lf-surface: #ffffff`, `--lf-star: #f59e0b`.
  - Geometry & Shadows: `--lf-radius: 14px`, `--lf-shadow`, `--lf-shadow-lg`.
  - Typography: Native OS font stack (`system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`).
- **Landing Page Override (`index.php`):** Uses an inline `<style>` block introducing a deep-navy + teal accent palette (`--lf-ink: #101b2b`, `--lf-teal: #18c6ad`, `--lf-teal-deep: #0e9d8b`, `--lf-gold: #e8c88a`) with 3D-tilted glass/card treatments (`.lf-panel-3d`, `.lf-cat-3d`, `.card-3d`, `.lf-step-3d`), leaving `assets/css/style.css` lines `396–653` (earlier `.lf-landing` styles) partially overridden.
- **Map Markers:** Custom pin markers styled in CSS (`.lf-map-marker` variants: default blue `#2563eb`, provider red `#dc2626`, selected amber `#f59e0b`, area green `#059669`, draft purple `#7c3aed`, current cyan `#0891b2`).
- **Print Styles:** `@media print` hides `.navbar-lf`, `.footer-lf`, `.flash-stack`, `.no-print`, and `.btn` (used by `customer/receipt.php`).

### Layout Structure & Reusable UI Components
- **Shell:** Sticky glass navbar (`.navbar-lf`) switching nav items dynamically by `user_role()` (`admin` 9 links, `provider` 4 links, `customer` 4 links, guest 3 links), unread notification badge (`.nav-badge`), fixed toast container (`.flash-stack`), `<main class="<?= e($main_class ?? 'container py-4') ?>">`, optional `<nav aria-label="Breadcrumb">`, and dark footer (`.footer-lf`, skipped if `$hide_footer` is truthy).
- **PHP Components / Helpers (`config/helpers.php` & `includes/`):**
  - `includes/section_head.php` (landing section headers via `$head_eyebrow`, `$head_title`, `$head_text`, `$head_link`, `$head_link_text`).
  - `avatar($name, $size)` (circular gradient initials badge: default/`sm`/`lg`/`xl`).
  - `stars($rating, $count, $size)` and `rating_summary($rating, $count)`.
  - Status badges (`.status-badge`): `booking_status_badge()`, `payment_status_badge()`, `role_badge()`, `user_status_badge()`, `verification_badge()`, `complaint_status_badge()`.
  - `render_pagination($p, $baseFile)` and `render_location_map($lat, $lng, $label)`.
- **CSS Patterns:** `.stat-card`, `.filter-bar`, `.chip-row`, `.badge-filter`, `.timeline` / `.timeline-item` (`.done`, `.current`, `.failed`), `.kv` / `.kv-compact` definition lists, `.callout` variants (`-warning`, `-danger`, `-success`, `-info`), `.empty-state`, `.receipt`, `.star-input`.
- **JS Progressive Enhancement Hooks (`assets/js/app.js`):**
  - `[data-coordinate-location]`, `[data-location-map]`, `[data-confirm]`, `[data-star-form]`, `[data-toggle-password]`, `[data-counter]`, `[data-booking-date]`/`[data-booking-time]`, `form[data-once]`, `[data-auto-submit]`, `tr[data-href]`, `[data-search-submit-on]`.

---

## 7. Configuration, Scripts & Environment Variables

### Environment Variables
LocalFix reads configuration via PHP `getenv()` — there is **no `.env` parser** in PHP, so variables must be set in the OS shell, Apache `SetEnv`, or PHP-FPM environment.

| Variable | Default / Fallback | Used In | Purpose |
| --- | --- | --- | --- |
| `LOCALFIX_DB_HOST` | `'localhost'` | `config/database.php`, `database/seed_demo_providers.php` | MySQL host (seeder restricts to loopback hosts) |
| `LOCALFIX_DB_PORT` | `'3306'` | `config/database.php` | MySQL port |
| `LOCALFIX_DB_NAME` | `'localfix'` | `config/database.php` | MySQL database name |
| `LOCALFIX_DB_USER` | `'root'` | `config/database.php` | MySQL username |
| `LOCALFIX_DB_PASS` | Non-empty XAMPP default in `config/database.php` | `config/database.php` | MySQL password (fails with 503 if resolved to `''`) |
| `LOCALFIX_NOMINATIM_CONTACT` | *(unset)* | `location_search.php` | Support email required for uncached Nominatim requests |
| `LOCALFIX_PUBLIC_URL` | `'http://localhost/LocalFix'` | `location_search.php` | Public app URL included in Nominatim `User-Agent` |
| `LOCALFIX_OSM_TILE_URL` | `'https://tile.openstreetmap.org/{z}/{x}/{y}.png'` | `config/location.php` | Must begin with `https://` and have no whitespace/`<>` |
| `LOCALFIX_ENV` | *(unset)* | `database/seed_demo_providers.php` | Must equal `'development'` to run the CLI seeder |
| `LOCALFIX_DEMO_PASSWORD` | *(unset)* | `database/seed_demo_providers.php` | Password assigned to newly seeded demo providers (`>= 8` chars) |

### Local Setup & Run Instructions
1. **Start MySQL** (e.g., XAMPP MariaDB on port `3306` with `LOCALFIX_DB_PASS` matching `root` credentials).
2. **Import Schema & Seed Data (fresh setup only — destructive):**
   - Import `database/localfix.sql` into MySQL (drops/recreates core tables and seeds baseline accounts).
   - Apply additive location migrations if missing (`database/migrations/20261111_add_location_support.sql` and `database/migrations/20261118_add_provider_location.sql`).
3. **Optional Demo Provider Seeder (CLI only):**
   ```powershell
   $env:LOCALFIX_ENV = 'development'
   $env:LOCALFIX_DB_USER = 'root'
   $env:LOCALFIX_DB_PASS = '<your-db-password>'
   $env:LOCALFIX_DEMO_PASSWORD = '<demo-password-min-8-chars>'
   php database/seed_demo_providers.php --dry-run
   php database/seed_demo_providers.php
   ```
4. **Serve the Application:**
   - **PHP built-in server:** `php -S 127.0.0.1:8000 -t .` → open `http://127.0.0.1:8000/`
   - **XAMPP Apache:** Deploy/copy folder to `C:\xampp\htdocs\LocalFix` → open `http://localhost/LocalFix`
5. **Lint Verification:** Run `php -l` on every `.php` file (`README.md`).

---

## 8. Key Entry Points & Core Logic

1. **`config/auth.php` (Core Runtime & Security Guard):**
   - Configures cookie parameters (`httponly => true`, `samesite => 'Lax'`, `secure` behind HTTPS/forwarded proto) and names the session `LOCALFIX_SESSID`.
   - Exposes `localfix_base_path()`, `base_url()`, `asset()`, `url_with()`, `redirect()`.
   - Auth & CSRF: `current_user()`, `is_logged_in()`, `user_role()`, `require_login()` (live DB status/role check), `require_role()`, `csrf_token()`, `csrf_field()`, `csrf_check()` (`hash_equals()`), `login_is_throttled()` / `login_throttle_record()`.
   - Input/Error helpers: `e()`, `old()`, `post()`, `query()`, `flash()`, `take_flashes()`, `is_post()`, `abort()`, `handle_exception()`.

2. **`config/database.php` (DB Bootstrap):**
   - Loads `config/auth.php`, validates `LOCALFIX_DB_*` env variables (returning HTTP `503` via `abort()` or `RuntimeException` in CLI on missing/empty config or connection failure), establishes `$pdo`, and loads `config/helpers.php`.

3. **`config/helpers.php` (Domain Logic & Presentation):**
   - `money()` / `money_short()` (`৳`), `nice_date()`, `nice_time()`, `nice_datetime()`, `time_ago()`, `label()`.
   - `paginate($total, $perPage, $page)` and `render_pagination()`.
   - `notify()` and `notify_admins()` (swallow exceptions so in-flight transactions are never broken by notification insert failures) + `unread_notification_count()`.
   - Booking state machine: `BOOKING_STATUSES`, `provider_transitions()`, `can_transition()`, `customer_can_cancel()`, `payment_open_statuses()`, `is_payable()`.
   - Validation & escaping: `is_valid_date()`, `is_valid_time()`, `like_escape()`, `bookings_url_for()`, `dashboard_url_for()`.

4. **`config/location.php` (Geospatial Helpers):**
   - `location_coordinates()` validates numeric ranges (`lat` in `[-90, 90]`, `lng` in `[-180, 180]`, finite).
   - `location_tile_url()` validates HTTPS tile templates.
   - `render_location_map()` outputs readonly Leaflet container + external OpenStreetMap and Google Maps direction links.

5. **Concurrency-Critical Transactional Workflows:**
   - **Booking Creation (`book.php`):** Locks `provider_profiles` (`FOR UPDATE`), re-verifies active `provider_services` offer (`FOR UPDATE`), checks ±30-minute slot clashes (`ABS(TIME_TO_SEC(booking_time) - TIME_TO_SEC(?)) < 1800` for `pending|confirmed|in_progress`), inserts booking, optionally updates `users.phone`, notifies both parties.
   - **Payment & Refund (`payment.php`, `provider/bookings.php`, `admin/bookings.php`):** Locks `bookings` row `FOR UPDATE`, verifies state (`payment_open_statuses()` & `unpaid` for pay; `paid` for refund), updates both `payments` and `bookings` atomically with `rowCount()` assertions.

---

## 9. Current Progress, Incomplete Features & Known Issues

### What Is Fully Working
- End-to-end public discovery (`index.php`, `services.php`, `providers.php`, `provider.php`), authentication (`register.php`, `login.php`, `logout.php`), customer booking/payment/receipt/review/complaint flows, provider job/service/refund management, and all 9 admin moderation/catalogue/reporting pages.
- PHP syntax lint across all `.php` files passes with zero syntax errors.
- Database schema + both location migrations (`20261111` and `20261118`) and demo data are functional against MariaDB 10.4.32.

### Bugs, Inconsistencies & Gaps Detected in Codebase
1. **12-hour AM/PM bug in `nice_time()` (`config/helpers.php`, lines 34–47):**
   - Line 42 uses `$h = (int)date('g', $ts);` (`1..12`) before checking `$suffix = $h >= 12 ? 'PM' : 'AM';`. Afternoon times (`13:00`–`23:59`) evaluate `$h` as `1..11` and render as `AM`, while `00:xx` (`$h = 12`) renders as `PM`. (Should use `date('G', $ts)`.)
2. **Broken character counter selector in `admin/services.php` (`admin/services.php`, lines 219–221 vs. `assets/js/app.js`, lines 138–147):**
   - The "Add a service" description `<textarea>` declares `data-counter="200"` and `data-counter-for="descCount"`, while `app.js` runs `document.querySelector(field.dataset.counter)`. Executing `document.querySelector("200")` throws a `DOMException` (`SyntaxError`) inside `DOMContentLoaded`, halting all subsequent JS setup (`form[data-once]`, `[data-auto-submit]`, `tr[data-href]`, etc.) on `admin/services.php`.
3. **Premature confirmation popup on cancel-reason input (`customer/bookings.php`, lines 231–239 vs. `assets/js/app.js`, lines 76–82):**
   - `app.js` binds `[data-confirm]` to `'click'`, and `customer/bookings.php` puts `data-confirm` on the `<form>` wrapping `<input name="cancel_reason">` and the `Cancel` button. Clicking inside the text box bubbles to `<form data-confirm>` and triggers `window.confirm()` before the customer can type a reason. (`provider/bookings.php` line 320 and `admin/bookings.php` line 303 also put `data-confirm` on `<form>`, bypassing confirmation on keyboard submit.)
4. **Inaccessible user role-toggle UI in `admin/users.php` (`admin/users.php`, lines 243–266):**
   - The `Make customer` / `Make provider` form (lines 255–263) sits inside `elseif ($r['role'] === 'admin' && !$isSelf)` instead of the non-admin branch (`$r['role'] !== 'admin' && !$isSelf`), leaving no UI button to switch a customer to provider or vice versa (only other admin accounts show the button).
5. **Discarded validation `$error` messages across redirects in Admin POST handlers:**
   - `admin/bookings.php` (lines 31–33 → line 70), `admin/complaints.php` (lines 27 → 44; lines 50–52 → 65), and `admin/users.php` (lines 24–29 → 39; lines 44–49 → 90) assign `$error = '...'` and then unconditionally `redirect(...)` without `flash('danger', ...)`, causing validation error messages never to appear.
6. **Incompatible `--empty-db-pass` flag in `database/seed_demo_providers.php` vs. `config/database.php`:**
   - `seed_demo_providers.php` (lines 32–34) sets `putenv('LOCALFIX_DB_PASS=')` when `--empty-db-pass` is passed, then requires `config/database.php` (lines 37–39), which treats `$pass === ''` as a configuration error (`Database configuration is incomplete. Set: LOCALFIX_DB_PASS.`).
7. **`database/localfix.sql` schema vs. migration `20261111_add_location_support.sql`:**
   - `database/localfix.sql` already includes `provider_profiles.(address, city, latitude, longitude)` from migration `20261118`, **but does not include** the tables/columns from migration `20261111` (`bookings.(latitude, longitude)`, `customer_profiles.(latitude, longitude)`, `provider_service_areas`, `location_geocode_cache`, `location_api_state`). Fresh imports MUST still run `20261111_add_location_support.sql` or booking/profile/nearby-map pages will fail with unknown column/table SQL errors.
8. **Nearby-search coordinates vs. map-pin mismatch & unpinned demo data (`providers.php`):**
   - `providers.php` calculates Haversine radius matching against `provider_profiles.(latitude, longitude)` (private profile coords), whereas map markers come from `provider_service_areas` (`area_name`, `latitude`, `longitude`). A verified provider with profile coordinates but zero `provider_service_areas` pins appears in the list without a map marker; conversely, pinning service areas alone without saving profile coordinates excludes the provider from nearby results. (Seeded demo providers in `localfix.sql` and `seed_demo_providers.php` start without profile coordinates.)
9. **Fixed 30-minute slot clash window (`book.php`, lines 97–105):**
   - Slot clash detection checks `ABS(TIME_TO_SEC(booking_time) - TIME_TO_SEC(?)) < 1800` regardless of `services.duration_minutes` (up to `480` min in seed data).
10. **Approximate earnings stat in `provider/services.php` (lines 106–109, 121):**
    - Multiplies each service's *current* `provider_services.price` by `completed_jobs` rather than summing `bookings.estimated_price` or `payments.amount`.
11. **Dead / redundant code paths:**
    - `notifications.php` handles `action === 'clear'` (lines 28–31) with no corresponding button in the template.
    - `provider/bookings.php` (lines 313, 343–350) introduces a separate inline `formdata-confirm` script instead of using `[data-confirm]`.
    - `index.php` inline `<style>` block (lines 129–231) overrides `.lf-landing` CSS rules defined in `assets/css/style.css` (lines 396–653).
    - `location_search.php` requires `LOCALFIX_NOMINATIM_CONTACT` (not configured by default) and returns HTTP `503` on uncached geocoding queries.
12. **Placeholder / demo-only functionality:**
    - `payment.php` records simulated invoices (`bKash`, `Nagad`, `Bank Transfer`, `Cash on delivery`) with no real payment gateway integration.
    - `contact.php` displays static placeholder contact details (`+880 1700-000000`, `support@localfix.test`).
    - No `TODO` / `FIXME` / `XXX` comments exist in `.php` or `.js` files.

---

## 10. Coding Standards & Conventions

New code added to LocalFix must adhere to these established repository conventions:

1. **Zero-Dependency Plain PHP:** No Composer packages, npm build tools, or frameworks. Use PDO prepared statements (`$pdo->prepare(...)->execute([...])`) for all dynamic SQL, and escape `LIKE` wildcards with `like_escape()`.
2. **Page Boilerplate Order:**
   - Start every page with `require __DIR__ . '/config/database.php';` (or `../config/database.php` in subdirs).
   - Apply `require_login()` or `require_role(...)` before any output.
   - Handle `is_post()` with `csrf_check()` and redirect via `redirect()` (PRG pattern) or render inline `$error` / `$errors`.
   - Set `$page_title`, optional `$breadcrumbs`, `$main_class`, `$include_location_map` before `include __DIR__ . '/includes/header.php';`, and close with `include __DIR__ . '/includes/footer.php';`.
3. **Output & URL Escaping:**
   - Escape **all** dynamic HTML output with `e($val)`.
   - Wrap internal links in `base_url('path.php')` and static assets in `asset('...')` (never hardcode `/LocalFix/`).
   - Preserve query filters across pagination/sorting using `url_with()` and `render_pagination()`.
4. **Transactions & Concurrency:**
   - Wrap multi-step state mutations (bookings, payments, refunds, profile updates, role changes) in `$pdo->beginTransaction()` / `$pdo->commit()` with `try/catch (Throwable $ex)` rollback + `handle_exception($ex, 'context')`.
   - Use `SELECT ... FOR UPDATE` or optimistic `WHERE status = ?` predicates + `$stmt->rowCount()` checks when mutating booking or payment state.
   - Always call `notify()` / `notify_admins()` for state transitions affecting customers, providers, or admins.
5. **Naming & Layout Conventions:**
   - **Files:** lowercase `snake_case.php` (e.g., `location_search.php`), organized by role folder (`customer/`, `provider/`, `admin/`) for role-restricted dashboards/CRUD and root `*.php` for public or multi-role shared workflows (`booking.php`, `profile.php`, `complaint.php`, `notifications.php`).
   - **PHP variables/functions:** `camelCase` for local variables (`$providerProfile`, `$nearbyRadius`), `snake_case` for global helpers (`nice_date()`, `can_transition()`, `booking_status_badge()`), `lf_` prefix for internal layout globals (`$lf_user`, `$lf_nav`).
   - **CSS & JS:** `.lf-*` / `--lf-*` namespace for design tokens and landing components; `data-*` attributes for all progressive-enhancement JS hooks in `assets/js/app.js` (keeping every core flow functional without JS).
   - **Database:** `snake_case` plural table names (`provider_profiles`, `service_categories`), explicit constraint prefixes (`uq_*`, `idx_*`, `fk_*`, `chk_*`), `DECIMAL(10,2)` for money, `DECIMAL(10,7)` for coordinates.
