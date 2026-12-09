# Prompt — rebuild the LocalFix landing page

Copy everything inside the block below and paste it into your AI coding tool
(Claude Code, Cursor, Copilot, ChatGPT, etc.). Run it with the project folder as
the working directory so the AI can read the real files.

---

## THE PROMPT

```text
You are a senior front-end engineer who has shipped dozens of production
landing pages for SaaS and marketplace products. Rewrite the landing page of my
existing PHP app so it looks like a premium, conversion-focused marketing site
that a professional designer would have approved — while staying 100% inside my
project's real constraints.

=== 0. FIRST, GROUND YOURSELF IN THE REPO (do this before writing code) ===

Read these files and treat them as the source of truth:
  README.md, index.php, includes/header.php, includes/footer.php,
  assets/css/style.css, assets/js/app.js, config/database.php,
  config/helpers.php, config/auth.php, services.php, providers.php,
  provider.php, database/localfix.sql

Do not invent files, functions, columns or routes. If you are unsure whether a
helper or a column exists, grep for it and use what is actually there.

=== 1. HARD CONSTRAINTS (violating any of these = failure) ===

* Plain PHP 8 served by Apache (XAMPP) or `php -S`. NO Composer, NO npm, NO
  bundler, NO build step, NO framework, NO Tailwind, NO new CDN dependency
  beyond what `includes/header.php` and `includes/footer.php` already load
  (Bootstrap 5.3.3 CSS + `bootstrap.bundle.min.js` + my own `assets/css/style.css`).
* Touch ONLY `index.php`. You may append a small, clearly commented block of new
  CSS at the END of `assets/css/style.css` if you truly need it — reuse existing
  classes first, add new ones only as a last resort.
* Do NOT change `includes/header.php`, `includes/footer.php`, any config file,
  or any other page. The nav, footer, flash messages and auth guard stay as-is.
* Keep the existing page contract:
    - starts with `require __DIR__ . '/config/database.php';`
    - redirects signed-in users: `if (current_user()) { redirect(dashboard_url_for()); }`
    - sets `$page_title`
    - ends with `include __DIR__ . '/includes/footer.php';`
* No new database tables, no migrations, no `ALTER TABLE`. Read-only queries on
  the existing schema only (columns listed in section 3).
* Every dynamic value printed through `e(...)`. Every URL through
  `base_url('...')`; every asset through `asset('...')`. No raw echo of user data.
* All SQL must be parameterised (`$pdo->prepare(...)->execute([...])`) whenever a
  request value is involved, and use `like_escape()` for LIKE searches.
* Page must work with JavaScript disabled (progressive enhancement only — no
  custom `<script>` block unless it is a tiny progressive enhancement; Bootstrap
  components such as the accordion/collapse are fine).
* Must be correct PHP: no undefined variables, no notices, `php -l index.php` clean.

=== 2. THE PRODUCT (this is the copy context — write real, specific copy) ===

LocalFix is a local service-booking marketplace (Bangladesh/Dhaka flavour:
bKash, Nagad). Customers book verified local technicians: electricians,
plumbers, AC technicians, cleaners, painters, carpenters, appliance repair.
Providers list services and prices, accept/decline jobs, complete them and
issue refunds. Admins verify providers and moderate complaints.

The two audiences the landing page must convert:
  A) a visitor with a problem right now who needs a trustworthy, fairly priced
     pro TODAY (primary — make them search/book in under two minutes);
  B) a skilled freelancer who wants more jobs (secondary — a strong
     "Join as a pro" path to `register.php`).

Core trust arguments, in priority order: exact upfront pricing, admin-verified
identity of every pro, only real customers can review, and pay only after the
job is done.

Existing real pages you may link to (use `base_url()`):
  services.php  (+ ?category=ID, ?q=, ?sort=),  providers.php (+ ?service=ID),
  provider.php?id=ID,  book.php?booking=ID,  register.php,  login.php,
  complaint.php,  contact.php,  notifications.php,  index.php#how,
  index.php#faq,  index.php#about
`register.php` already supports choosing the provider role, so the "join as a
pro" CTA can point straight at it.

=== 3. DATA: exact tables/columns you may query ===

users(id, name, email, phone, password, role ENUM customer|provider|admin,
      status ENUM active|blocked, last_login_at, created_at)
customer_profiles(id, user_id, address, city, created_at)
provider_profiles(id, user_id, bio, experience_years, service_area, id_number,
      verification_status ENUM pending|verified|rejected, rejection_reason,
      verified_at, verified_by, created_at)
service_categories(id, name, icon, description, sort_order)
services(id, category_id, name, description, base_price, duration_minutes,
      status ENUM active|inactive, created_at)
provider_services(provider_id, service_id, price, created_at)
bookings(id, customer_id, provider_id, service_id, booking_date, booking_time,
      address, problem_description, estimated_price,
      status ENUM pending|confirmed|rejected|in_progress|completed|cancelled,
      payment_status ENUM unpaid|paid|refunded, provider_note, cancel_reason,
      completed_at, created_at)
payments(id, booking_id, invoice_no, method, amount, status, transaction_ref,
      refund_ref, created_at)
reviews(id, booking_id, customer_id, provider_id, rating TINYINT 1..5, comment, created_at)
complaints(id, ...)   notifications(id, ...)

Seed data (so a fresh import always has content): 9 users, 7 categories,
15 services, 12 provider listings, 12 bookings, 5 payments, 5 reviews,
3 complaints. Demo logins all use password `password`
(admin@localfix.test, provider@localfix.test, customer@localfix.test,
karim@ / nusrat@ / tanvir@ (pending) @localfix.test, sadia@ / imran@ /
blocked@ (blocked) @localfix.test).

Design the page so it still looks complete and intentional if a table is empty —
guard every loop and every stat, and provide a purposeful empty state (never a
blank gap). The seed comments on reviews are real and quotable, e.g. "Came on
time and fixed it in 30 minutes", "Transparent pricing, no surprises".

=== 4. HELPER API (use these, do not re-implement) ===

Page plumbing:      e($v), base_url($path = ''), asset($path), query($k),
                    redirect($url), abort($code, $title, $msg), current_user()
Formatting:         money($n), money_short($n), nice_date($d, $fmt = 'd M Y'),
                    nice_time($t), nice_datetime($v), time_ago($v),
                    excerpt($text, $len = 120), label($value)
Identity & ratings: avatar($name, $size = ''), initials($name),
                    stars($rating, ?int $count, string $size = ''),
                    rating_summary($rating, int $count)
Badges / status:    role_badge(), user_status_badge(), verification_badge(),
                    booking_status_badge(), booking_status_meta(),
                    payment_status_badge(), complaint_status_badge()
Workflow:           customer_can_cancel(), is_payable(), payment_open_statuses(),
                    provider_transitions(), can_transition()
Nav helpers:        dashboard_url_for($role = null), bookings_url_for($role = null)
Request input:      like_escape($value), is_valid_date(), is_valid_time()
Lists:              paginate(), render_pagination(), notify(), take_flashes()

=== 5. VISUAL SYSTEM (match it — do not redesign from scratch) ===

Design tokens already defined in assets/css/style.css — use them via var():
  --lf-primary #2563eb, --lf-primary-d #1d4ed8, --lf-ink #0f172a,
  --lf-muted #64748b, --lf-line #e2e8f0, --lf-bg #f5f7fb,
  --lf-surface #fff, --lf-star #f59e0b, --lf-radius 14px,
  --lf-shadow, --lf-shadow-lg
Brand gradient: linear-gradient(135deg, #2563eb, #7c3aed)

Existing utility/component classes you should be reusing (grep style.css for
the full list): .hero .hero-stats .hero-stat-value .hero-stat-label
.trust-pill .stat-icon .eyebrow .section-title .form-section-title
.card .card-hover .service-card .service-icon .page-subtitle .page-title
.text-muted-2 .text-brand .badge-soft .stars .btn-primary .btn-light
.btn-outline-light .btn-outline-primary .brand-mark .min-w-0

=== 6. PAGE STRUCTURE (this order, all sections required) ===

1. Hero — a strong single-viewport opener.
   - Eyebrow/trust pill, one benefit-driven <h1> (≤ 9 words, primary keyword
     near the front), a plain-language subheadline.
   - Working search form: `action="<?= e(base_url('services.php')) ?>" method="get"`
     with `name="q"`, pre-filled from `query('q')`, plus a visible
     `<label class="visually-hidden">` and `role="search"`.
   - Two CTAs: primary = search/browse (`btn-primary`), secondary = create
     account / join as a pro (`btn-outline-light` on the dark hero).
   - Live trust strip (verified pros / services listed / jobs completed /
     average rating) computed from the DB, formatted with the helpers.
   - A supporting visual on the right at ≥ lg (trust/why-panel, mock booking
     card, or a "why book through LocalFix" list) that disappears cleanly below lg.
2. Category grid from `service_categories` + active service count per category,
   each card linking to `services.php?category=ID`. Use the category `icon`.
3. "How it works" — exactly 4 steps, `id="how"` (the nav and footer link here),
   with the real flow: search & compare → book a slot → track the job →
   pay & review. Mention the 60-day booking horizon, slot-clash protection and
   the payment methods that are actually supported (bKash, Nagad, bank, cash).
4. Featured / popular services — active services that at least one provider
   offers, cheapest first, showing duration and "from {money}" price, linking to
   `providers.php?service=ID`.
5. Top-rated providers — verified only, with `avatar()`, `rating_summary()`,
   experience years, service area and a link to `provider.php?id=ID`.
6. Social proof: latest real reviews (`reviews` joined to `users` and
   `services`) as short quote cards with stars, plus a small "trusted by" stat
   band. Only show reviews that exist; keep the section self-contained.
7. FAQ accordion — 6–8 genuinely useful Q&As (payment timing, verification,
   cancellation, no-show, refunds, becoming a provider, data safety), `id="faq"`,
   built with the Bootstrap accordion and unique collapse IDs.
8. Dual-audience CTA band — `id="about"`: one card for customers, one for
   pros ("Join as a pro"), both pointing at real routes.
9. Final conversion strip + trust signals (secure payments, verified pros,
   support on every booking) then let the existing footer do its job.

=== 7. QUALITY BAR (how it will be judged) ===

* Mobile-first and genuinely responsive: no horizontal scroll at 360px, tap
  targets ≥ 44px, readable type on small screens, sensible Bootstrap
  breakpoints (col-6 / col-md-4 / col-lg-3 style, not a wall of col-lg-4).
* Strong visual hierarchy: at most two font sizes per block, generous
  whitespace, one obvious primary action per viewport, sections separated by
  rhythm rather than heavy borders. Cards align and their footers line up.
* Conversion-focused copy: specific, plain, benefit-first, second person, short
  sentences. Real numbers from the DB instead of invented ones. No lorem ipsum,
  no "Welcome to our platform", no em-dash-heavy AI filler, no emoji spam
  (the DB category icons are fine).
* Accessibility: semantic landmarks, exactly one <h1>, ordered heading levels,
  visible focus states, `alt`/`aria-label` on meaningful icon-only links, no
  text baked into images, contrast ≥ 4.5:1, and `@media (prefers-reduced-motion)`
  respected for any animation you add.
* SEO: one <h1>, a `<title>` of ≤ 60 chars, a 150–160 char meta description,
  and clean internal linking with descriptive anchor text.
* Performance: no new external requests, no web fonts, no heavy images — use
  CSS gradients, the existing avatar initials, and inline SVG icons if needed.
  Lazy-render nothing that the DB already gives you cheaply.
* Resilience: 3–6 SQL queries maximum, each with a LIMIT; wrap anything
  non-essential in a try/catch so a query failure can never 500 the landing page.

=== 8. OUTPUT FORMAT ===

* Reply with the COMPLETE, FINAL `index.php` in one fenced ```php block —
  full file, top to bottom, no `...`, no "rest unchanged", no diffs, no snippets.
* Then a second fenced block titled `assets/css/style.css (appended)` containing
  ONLY the new rules you are adding, if any.
* Then, at most 5 short bullet points listing the new sections/classes you
  introduced and anything a human should verify (copy, links, numbers).
* No long explanations, no restating this brief, no questions back to me — make
  reasonable judgement calls and note them in the bullets.

Before you reply, self-check silently: `php -l index.php` would pass, every
variable is defined, every `<?=` is escaped, every link uses `base_url()`, every
column you reference really exists, and the page renders correctly both when
signed out and for an empty database.
```

---

## Why the prompt is written this way

| Section | Purpose |
| --- | --- |
| 0 | Stops the AI from inventing helpers/columns/routes that don't exist |
| 1 | Locks the no-build-step, no-new-dependency, escape-everything rules |
| 2 | Gives the copy context so the AI writes real marketing copy, not filler |
| 3 | Exact schema + seed counts, so queries are valid and empty states are planned |
| 4 | The real helper API, so output is idiomatic for this codebase |
| 5 | Existing design tokens and classes, so the page matches instead of clashing |
| 6 | Section-by-section spec with required anchor ids (`#how`, `#faq`, `#about`) that nav/footer already link to |
| 7 | The measurable quality bar (responsive, a11y, SEO, perf) used to review the result |
| 8 | Forces one complete, paste-ready file instead of snippets |

**Tip:** if the result is close but not there, follow up with a targeted second
prompt, e.g. *"Rewrite only the hero section of `index.php` — make the H1 more
specific to 'book a verified plumber in Dhaka today', add a 3-step inline
trust row under the search form, and keep everything else byte-identical."*
