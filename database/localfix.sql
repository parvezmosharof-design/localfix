-- =====================================================================
-- LocalFix - Local Service Provider Management & Booking System
-- Schema + realistic demo dataset.
--
-- Import:  mysql -u root -p < database/localfix.sql
--
-- The script is safe to re-run: it drops and recreates every table,
-- which also resets the demo data back to a known state.
-- =====================================================================

CREATE DATABASE IF NOT EXISTS localfix
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE localfix;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS reviews;
DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS complaints;
DROP TABLE IF EXISTS bookings;
DROP TABLE IF EXISTS provider_services;
DROP TABLE IF EXISTS services;
DROP TABLE IF EXISTS service_categories;
DROP TABLE IF EXISTS provider_profiles;
DROP TABLE IF EXISTS customer_profiles;
DROP TABLE IF EXISTS users;
SET FOREIGN_KEY_CHECKS = 1;

-- ------------------------------------------------------------- accounts --

CREATE TABLE users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(120) NOT NULL,
  email         VARCHAR(150) NOT NULL,
  phone         VARCHAR(30)  NULL,
  password      VARCHAR(255) NOT NULL,
  role          ENUM('customer','provider','admin') NOT NULL DEFAULT 'customer',
  status        ENUM('active','blocked')    NOT NULL DEFAULT 'active',
  last_login_at DATETIME    NULL,
  created_at    TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_role (role),
  KEY idx_users_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE customer_profiles (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT     NOT NULL,
  address    TEXT    NULL,
  city       VARCHAR(100) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_customer_user (user_id),
  CONSTRAINT fk_customer_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE provider_profiles (
  id                  INT AUTO_INCREMENT PRIMARY KEY,
  user_id             INT NOT NULL,
  bio                 TEXT     NULL,
  experience_years    INT      NOT NULL DEFAULT 0,
  service_area        VARCHAR(255) NULL,
  address             TEXT     NULL,
  city                VARCHAR(100) NULL,
  latitude            DECIMAL(10,7) NULL,
  longitude           DECIMAL(10,7) NULL,
  id_number           VARCHAR(60)  NULL,
  verification_status ENUM('pending','verified','rejected') NOT NULL DEFAULT 'pending',
  rejection_reason    VARCHAR(255) NULL,
  verified_at         DATETIME NULL,
  verified_by         INT     NULL,
  created_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_provider_user (user_id),
  KEY idx_provider_status (verification_status),
  KEY idx_provider_coordinates (latitude, longitude),
  CONSTRAINT fk_provider_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------- catalogue --

CREATE TABLE service_categories (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(100) NOT NULL,
  icon        VARCHAR(20)  NOT NULL DEFAULT '🔧',
  description TEXT     NULL,
  sort_order  INT      NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE services (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  category_id      INT   NOT NULL,
  name             VARCHAR(120) NOT NULL,
  description      TEXT     NULL,
  base_price       DECIMAL(10,2) NOT NULL DEFAULT 0,
  duration_minutes SMALLINT NOT NULL DEFAULT 60,
  status           ENUM('active','inactive') NOT NULL DEFAULT 'active',
  created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_services_category (category_id),
  KEY idx_services_status (status),
  CONSTRAINT fk_services_category FOREIGN KEY (category_id) REFERENCES service_categories(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE provider_services (
  provider_id INT NOT NULL,
  service_id  INT NOT NULL,
  price       DECIMAL(10,2) NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (provider_id, service_id),
  KEY idx_ps_service (service_id),
  CONSTRAINT fk_ps_provider FOREIGN KEY (provider_id) REFERENCES provider_profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_ps_service  FOREIGN KEY (service_id)  REFERENCES services(id)         ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------- bookings --

CREATE TABLE bookings (
  id                  INT AUTO_INCREMENT PRIMARY KEY,
  customer_id         INT NOT NULL,
  provider_id         INT NOT NULL,
  service_id          INT NOT NULL,
  booking_date        DATE    NOT NULL,
  booking_time        TIME    NOT NULL,
  address             TEXT    NOT NULL,
  problem_description TEXT     NULL,
  estimated_price     DECIMAL(10,2) NOT NULL DEFAULT 0,
  status              ENUM('pending','confirmed','rejected','in_progress','completed','cancelled')
                      NOT NULL DEFAULT 'pending',
  payment_status      ENUM('unpaid','paid','refunded') NOT NULL DEFAULT 'unpaid',
  provider_note       VARCHAR(255) NULL,
  cancel_reason       VARCHAR(255) NULL,
  completed_at        DATETIME NULL,
  created_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_bookings_customer (customer_id),
  KEY idx_bookings_provider (provider_id),
  KEY idx_bookings_status (status),
  KEY idx_bookings_slot (provider_id, booking_date, booking_time),
  KEY idx_bookings_date (booking_date),
  CONSTRAINT fk_bookings_customer FOREIGN KEY (customer_id) REFERENCES users(id),
  CONSTRAINT fk_bookings_provider FOREIGN KEY (provider_id) REFERENCES provider_profiles(id),
  CONSTRAINT fk_bookings_service  FOREIGN KEY (service_id)  REFERENCES services(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE payments (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  booking_id     INT NOT NULL,
  invoice_no     VARCHAR(30)  NULL,
  method         VARCHAR(50)  NULL,
  amount         DECIMAL(10,2) NOT NULL DEFAULT 0,
  status         VARCHAR(30)  NOT NULL DEFAULT 'paid',
  transaction_ref VARCHAR(100) NULL,
  refund_ref     VARCHAR(100) NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_payment_invoice (invoice_no),
  KEY idx_payments_booking (booking_id),
  KEY idx_payments_status (status),
  CONSTRAINT fk_payments_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE reviews (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  booking_id  INT NOT NULL,
  customer_id INT NOT NULL,
  provider_id INT NOT NULL,
  rating      TINYINT NOT NULL,
  comment     TEXT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_review_booking (booking_id),
  KEY idx_reviews_provider (provider_id),
  CONSTRAINT chk_reviews_rating CHECK (rating BETWEEN 1 AND 5),
  CONSTRAINT fk_reviews_booking  FOREIGN KEY (booking_id)  REFERENCES bookings(id)          ON DELETE CASCADE,
  CONSTRAINT fk_reviews_customer FOREIGN KEY (customer_id) REFERENCES users(id),
  CONSTRAINT fk_reviews_provider FOREIGN KEY (provider_id) REFERENCES provider_profiles(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE complaints (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  user_id       INT NOT NULL,
  booking_id    INT NULL,
  subject       VARCHAR(200) NOT NULL,
  message       TEXT NOT NULL,
  status        ENUM('open','investigating','resolved') NOT NULL DEFAULT 'open',
  admin_response TEXT     NULL,
  handled_by    INT NULL,
  resolved_at   DATETIME NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_complaints_user (user_id),
  KEY idx_complaints_status (status),
  CONSTRAINT fk_complaints_user    FOREIGN KEY (user_id)    REFERENCES users(id),
  CONSTRAINT fk_complaints_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE notifications (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NOT NULL,
  title      VARCHAR(200) NOT NULL,
  message    TEXT NULL,
  link       VARCHAR(190) NULL,
  kind       VARCHAR(30)  NOT NULL DEFAULT 'general',
  is_read    TINYINT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_notifications_user (user_id, is_read, created_at),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- Demo data. Every account below uses the password: password
-- =====================================================================

-- $2y$10$ bcrypt hash of "password"
SET @pw := '$2y$10$Naj4UMUk2fG86vlf5qWAXeX1nopow.6v5A0Z.Msgdydf5SvRH3qCG';

INSERT INTO users (id, name, email, phone, password, role, status, created_at) VALUES
 (1, 'System Admin',  'admin@localfix.test',    '01700000000', @pw, 'admin',    'active', '2025-01-05 09:00:00'),
 (2, 'Rahim Uddin',   'provider@localfix.test', '01800000000', @pw, 'provider', 'active', '2025-01-10 10:15:00'),
 (3, 'Demo Customer', 'customer@localfix.test', '01900000000', @pw, 'customer', 'active', '2025-01-12 11:30:00'),
 (4, 'Karim Hasan',   'karim@localfix.test',    '01811111111', @pw, 'provider', 'active', '2025-02-02 08:45:00'),
 (5, 'Nusrat Jahan',  'nusrat@localfix.test',   '01822222222', @pw, 'provider', 'active', '2025-02-14 14:20:00'),
 (6, 'Tanvir Ahmed',  'tanvir@localfix.test',   '01833333333', @pw, 'provider', 'active', '2025-03-03 17:05:00'),
 (7, 'Sadia Islam',   'sadia@localfix.test',    '01944444444', @pw, 'customer', 'active', '2025-03-08 12:00:00'),
 (8, 'Imran Kabir',   'imran@localfix.test',    '01955555555', @pw, 'customer', 'active', '2025-03-20 09:30:00'),
 (9, 'Blocked User',  'blocked@localfix.test',  '01966666666', @pw, 'customer', 'blocked', '2025-04-01 16:00:00');

INSERT INTO customer_profiles (user_id, address, city) VALUES
 (3, 'House 42, Road 7, Dhanmondi',        'Dhaka'),
 (7, 'Flat 5B, House 12, Mirpur DOHS',     'Dhaka'),
 (8, 'Shop 3, Nilkhet Market, Motijheel', 'Dhaka'),
 (9, 'House 1, Old Dhaka',                'Dhaka');

INSERT INTO provider_profiles (id, user_id, bio, experience_years, service_area, id_number, verification_status, verified_at, verified_by, created_at) VALUES
 (1, 2, 'Licensed electrician with 5 years of hands-on experience in residential and small commercial wiring. Same-day visits across central Dhaka, genuine parts with a written warranty.', 5,  'Dhanmondi, Rajarbagh, Motijheel, Gulshan', '1987123456789', 'verified', '2025-01-11 12:00:00', 1, '2025-01-10 10:15:00'),
 (2, 4, 'Master plumber specialising in blocked drains, water tank cleaning and bathroom fitting. Available 7 days a week, upfront pricing before any work starts.',                                                  9,  'Mirpur, Uttara, Cantonment, Pallabi',       '1990234567890', 'verified', '2025-02-03 09:20:00', 1, '2025-02-02 08:45:00'),
 (3, 5, 'AC technician specialising in split and window units: gas refilling, compressor repair and deep cleaning. Serves 300+ households since 2019.',                                                    7,  'Banani, Gulshan, Baridhara, Bashundhara', '1995345678901', 'verified', '2025-02-15 11:10:00', 1, '2025-02-14 14:20:00'),
 (4, 6, 'Cleaning crew for homes and small offices. Deep cleaning, post-pest-removal cleaning and move-in/move-out packages. Insured and background-checked staff.',                                          3,  'Tejgaon, Farmgate, Mohakhali',           '1998456789012', 'pending',  NULL, NULL, '2025-03-03 17:05:00');

INSERT INTO service_categories (id, name, icon, description, sort_order) VALUES
 (1, 'Electrical', '🔌', 'Wiring, switchboards, fans and lighting', 1),
 (2, 'Plumbing',   '🚰', 'Taps, pipes, drains and water tanks',     2),
 (3, 'AC Repair',  '❄️', 'Servicing, gas refill and installation',  3),
 (4, 'Cleaning',   '🧹', 'Home, office and deep cleaning',          4),
 (5, 'Mechanic',   '🚗', 'Bike, car and generator servicing',      5),
 (6, 'Painting',   '🎨', 'Interior and exterior painting',         6),
 (7, 'Carpentry',  '🪑', 'Furniture, doors and wood work',         7);

INSERT INTO services (id, category_id, name, description, base_price, duration_minutes, status) VALUES
 (1,  1, 'Electrical Repair',    'Diagnose and repair switchboards, sockets, flickering lights and power cuts.', 500, 90, 'active'),
 (2,  1, 'Fan Installation',     'Install or repair ceiling fans, exhaust fans and table fans.',               400, 60, 'active'),
 (3,  1, 'Wiring & Rewiring',    'Full house rewiring, earthing and safety inspection.',                       2500, 240, 'active'),
 (4,  2, 'Plumbing Repair',      'Fix leaking taps, pipes and concealed plumbing.',                            500, 90, 'active'),
 (5,  2, 'Drain Cleaning',       'Unblock kitchen and bathroom drains, remove root intrusion.',              700, 120, 'active'),
 (6,  2, 'Water Tank Cleaning',  'Empty, scrub and disinfect overhead and underground tanks.',                 1200, 150, 'active'),
 (7,  3, 'AC Servicing',         'Split and window AC servicing with coil and filter cleaning.',               800, 90, 'active'),
 (8,  3, 'AC Gas Refilling',     'Refill refrigerant gas and check for leaks.',                                1500, 90, 'active'),
 (9,  3, 'AC Installation',      'Supply and install a new split AC unit.',                                    4500, 300, 'active'),
 (10, 4, 'Home Cleaning',        'Full home cleaning for kitchens, bathrooms, rooms and balconies.',          1000, 180, 'active'),
 (11, 4, 'Deep Cleaning',        'Post-renovation and move-in deep cleaning for the whole property.',          2200, 360, 'active'),
 (12, 5, 'Bike Repair',          'On-site bike servicing, brake, battery and tyre work.',                        500, 75, 'active'),
 (13, 5, 'Car Repair',           'Diagnostics, servicing and minor mechanical repairs at your location.',       1500, 120, 'active'),
 (14, 6, 'Room Painting',        'Interior room painting including primer and two coats.',                      2500, 480, 'active'),
 (15, 7, 'Furniture Repair',     'Repair or re-fix chairs, beds, doors and wardrobes on site.',                  800, 120, 'active');

INSERT INTO provider_services (provider_id, service_id, price) VALUES
 (1, 1, 500), (1, 2, 400), (1, 3, 2400),
 (2, 4, 480), (2, 5, 650), (2, 6, 1100),
 (3, 7, 750), (3, 8, 1400), (3, 9, 4300),
 (3, 10, 950),
 (4, 10, 900), (4, 11, 2000);

-- -------------------------------------------------------------- bookings --
-- Relative dates are anchored to the import date so the demo always looks live.

SET @today := CURDATE();

INSERT INTO bookings (id, customer_id, provider_id, service_id, booking_date, booking_time, address, problem_description, estimated_price, status, payment_status, completed_at, created_at) VALUES
 (1, 3, 1, 1, DATE_SUB(@today, INTERVAL 21 DAY), '10:00:00', 'House 42, Road 7, Dhanmondi',      'Kitchen switchboard keeps tripping the main breaker.',   500,  'completed',  'paid',      DATE_SUB(NOW(), INTERVAL 21 DAY), DATE_SUB(NOW(), INTERVAL 23 DAY)),
 (2, 3, 1, 2, DATE_SUB(@today, INTERVAL 12 DAY), '15:30:00', 'House 42, Road 7, Dhanmondi',      'Bedroom ceiling fan making a grinding noise.',          400,  'completed',  'paid',      DATE_SUB(NOW(), INTERVAL 12 DAY), DATE_SUB(NOW(), INTERVAL 14 DAY)),
 (3, 7, 2, 4, DATE_SUB(@today, INTERVAL 9 DAY),  '09:00:00', 'Flat 5B, House 12, Mirpur DOHS',   'Kitchen sink draining very slowly for a week.',         480,  'completed',  'paid',      DATE_SUB(NOW(), INTERVAL 9 DAY),  DATE_SUB(NOW(), INTERVAL 11 DAY)),
 (4, 7, 2, 5, DATE_SUB(@today, INTERVAL 4 DAY),  '13:00:00', 'Flat 5B, House 12, Mirpur DOHS',   'Bathroom drain fully blocked and starting to overflow.', 650,  'completed', 'unpaid',     NULL,                                 DATE_SUB(NOW(), INTERVAL 6 DAY)),
 (5, 3, 3, 7, DATE_SUB(@today, INTERVAL 2 DAY),  '11:00:00', 'House 42, Road 7, Dhanmondi',      'Split AC not cooling, blowing warm air only.',           750,  'completed',  'paid',      DATE_SUB(NOW(), INTERVAL 2 DAY),  DATE_SUB(NOW(), INTERVAL 4 DAY)),
 (6, 8, 3, 8, DATE_SUB(@today, INTERVAL 1 DAY),  '16:00:00', 'Shop 3, Nilkhet Market, Motijheel','AC cooling dropped after two months, suspected leak.',  1400, 'in_progress','paid',      NULL,                                 DATE_SUB(NOW(), INTERVAL 3 DAY)),
 (7, 3, 1, 1, DATE_ADD(@today, INTERVAL 1 DAY),  '10:00:00', 'House 42, Road 7, Dhanmondi',      'Living room sockets have stopped working.',              500,  'confirmed',  'unpaid',     NULL,                                 DATE_SUB(NOW(), INTERVAL 1 DAY)),
 (8, 7, 2, 4, DATE_ADD(@today, INTERVAL 2 DAY),  '14:00:00', 'Flat 5B, House 12, Mirpur DOHS',   'Hot water stopped in the bathroom.',                    480,  'confirmed',  'unpaid',     NULL,                                 DATE_SUB(NOW(), INTERVAL 1 DAY)),
 (9, 8, 3, 7, DATE_ADD(@today, INTERVAL 3 DAY),  '09:30:00', 'Shop 3, Nilkhet Market, Motijheel','Quarterly AC servicing for the shop unit.',            750,  'pending',    'unpaid',     NULL,                                 NOW()),
 (10, 3, 1, 2, DATE_ADD(@today, INTERVAL 4 DAY), '17:00:00', 'House 42, Road 7, Dhanmondi',      'Need a new exhaust fan fitted in the kitchen.',         400, 'pending',   'unpaid',     NULL,                                 NOW()),
 (11, 8, 2, 5, DATE_ADD(@today, INTERVAL 6 DAY), '12:00:00', 'Shop 3, Nilkhet Market, Motijheel','Blocked drain outside the shop front.',                650, 'rejected',   'unpaid',     NULL,                                 DATE_SUB(NOW(), INTERVAL 1 DAY)),
 (12, 3, 1, 1, DATE_SUB(@today, INTERVAL 30 DAY),'09:00:00', 'House 42, Road 7, Dhanmondi',     'Trailing wires in the balcony needed tidying.',         500,  'cancelled',  'unpaid',     NULL,                                 DATE_SUB(NOW(), INTERVAL 33 DAY));

UPDATE bookings SET cancel_reason = 'Duplicate of an earlier request' WHERE id = 12;

INSERT INTO payments (id, booking_id, invoice_no, method, amount, status, transaction_ref, created_at) VALUES
 (1, 1, 'LF-25001', 'bKash',  500,  'paid', 'BKS8K2M4XPQ1', DATE_SUB(NOW(), INTERVAL 21 DAY)),
 (2, 2, 'LF-25002', 'Nagad',  400,  'paid', 'NGD7T9R3WKL2', DATE_SUB(NOW(), INTERVAL 12 DAY)),
 (3, 3, 'LF-25003', 'Bank',   480,  'paid', 'BNK4P6Y8HJD3', DATE_SUB(NOW(), INTERVAL 9 DAY)),
 (4, 5, 'LF-25005', 'bKash',  750,  'paid', 'BKS2Q5N7VLC4', DATE_SUB(NOW(), INTERVAL 2 DAY)),
 (5, 6, 'LF-25006', 'Cash',   1400, 'paid', 'CASH-6-1400',  DATE_SUB(NOW(), INTERVAL 1 DAY));

INSERT INTO reviews (booking_id, customer_id, provider_id, rating, comment, created_at) VALUES
 (1, 3, 1, 5, 'Came within an hour of calling and fixed the switchboard properly. Explained exactly what had gone wrong and left the place spotless.', DATE_SUB(NOW(), INTERVAL 20 DAY)),
 (2, 3, 1, 4, 'Good work on the fan. Took a little longer than quoted but the price did not change.',                                      DATE_SUB(NOW(), INTERVAL 11 DAY)),
 (3, 7, 2, 5, 'Very professional, arrived on time and fixed the slow drain in under an hour. Fair price for the work.',                        DATE_SUB(NOW(), INTERVAL 8 DAY)),
 (4, 7, 2, 4, 'Drain is working again but there is a slight leak under the sink that I had to tighten myself.',                               DATE_SUB(NOW(), INTERVAL 3 DAY)),
 (5, 3, 3, 5, 'AC is cooling perfectly again. Very polite and careful with the furniture while working.',                                       DATE_SUB(NOW(), INTERVAL 1 DAY));

INSERT INTO complaints (user_id, booking_id, subject, message, status, admin_response, handled_by, resolved_at, created_at) VALUES
 (7, 4, 'Leak left behind after drain unblocking', 'The drain was cleared but water now seeps from the joint underneath the sink. I have photos of the joint before and after the visit.', 'investigating', 'Sorry about this. We have asked the provider to return and reseal the joint at no cost. Please confirm a convenient time.', 1, NULL, DATE_SUB(NOW(), INTERVAL 2 DAY)),
 (3, 12, 'Booking cancelled without notice', 'I cancelled this booking but the provider had already travelled to my address and I was charged a visit fee that was never mentioned.', 'resolved', 'The visit fee was refunded to your bKash wallet on 12 Mar. The visit fee policy has since been added to the booking form.', 1, DATE_SUB(NOW(), INTERVAL 25 DAY), DATE_SUB(NOW(), INTERVAL 31 DAY)),
 (8, NULL, 'Two providers operating without ID checks', 'I have had two different people knock on my door claiming to be from LocalFix. Neither could show a verified ID badge.', 'open', NULL, NULL, NULL, DATE_SUB(NOW(), INTERVAL 5 DAY));

INSERT INTO notifications (user_id, title, message, link, kind, is_read, created_at) VALUES
 (1, 'Provider awaiting verification', 'Tanvir Ahmed has applied as a service provider and needs review.', 'admin/providers.php', 'admin', 0, DATE_SUB(NOW(), INTERVAL 6 HOUR)),
 (1, 'New complaint filed',           'Sadia Islam reported a leak after a drain unblocking job.',         'admin/complaints.php', 'admin', 0, DATE_SUB(NOW(), INTERVAL 2 DAY)),
 (2, 'New booking request',           'Booking #9 has been requested for AC Servicing.',                    'provider/bookings.php', 'booking', 0, DATE_SUB(NOW(), INTERVAL 5 HOUR)),
 (2, 'Booking confirmed',             'Demo Customer confirmed booking #7 for tomorrow.',                    'provider/bookings.php', 'booking', 1, DATE_SUB(NOW(), INTERVAL 1 DAY)),
 (3, 'Provider accepted your booking', 'Rahim Uddin accepted booking #7. It is scheduled for tomorrow at 10:00 AM.', 'customer/bookings.php', 'booking', 0, DATE_SUB(NOW(), INTERVAL 20 HOUR)),
 (3, 'Payment recorded',              'We recorded your bKash payment of ৳750.00 for booking #5.',          'customer/receipt.php?booking=5', 'payment', 1, DATE_SUB(NOW(), INTERVAL 2 DAY)),
 (3, 'Rate your recent service',      'How did the AC servicing on your AC go? Your feedback helps others.',  'customer/bookings.php', 'review',  0, DATE_SUB(NOW(), INTERVAL 1 DAY)),
 (7, 'Admin replied to your complaint','Our team replied about the leak under your sink.',                   'complaint.php', 'complaint', 0, DATE_SUB(NOW(), INTERVAL 1 DAY)),
 (8, 'Booking in progress',           'Nusrat Jahan started work on your AC gas refill booking.',           'customer/bookings.php', 'booking', 0, DATE_SUB(NOW(), INTERVAL 6 HOUR));
