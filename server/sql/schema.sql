CREATE DATABASE IF NOT EXISTS karigar_connect CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE karigar_connect;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  phone VARCHAR(15) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('customer', 'karigar', 'admin') NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  slug VARCHAR(80) NOT NULL UNIQUE,
  description VARCHAR(255) NOT NULL,
  visit_fee INT NOT NULL,
  icon VARCHAR(32) NOT NULL
);

CREATE TABLE IF NOT EXISTS karigar_profiles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  category_id INT NOT NULL,
  city VARCHAR(80) NOT NULL,
  area VARCHAR(120) NOT NULL,
  address VARCHAR(255) NOT NULL,
  latitude DECIMAL(10, 7) NULL,
  longitude DECIMAL(10, 7) NULL,
  service_radius_km INT NOT NULL DEFAULT 25,
  experience_years INT NOT NULL DEFAULT 1,
  bio VARCHAR(400) NULL,
  is_available TINYINT(1) NOT NULL DEFAULT 1,
  is_verified TINYINT(1) NOT NULL DEFAULT 0,
  rating_avg DECIMAL(3, 2) NOT NULL DEFAULT 0.00,
  jobs_completed INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_profile_user FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT fk_profile_category FOREIGN KEY (category_id) REFERENCES categories (id)
);

CREATE TABLE IF NOT EXISTS bookings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NOT NULL,
  category_id INT NOT NULL,
  requested_karigar_id INT NULL,
  karigar_id INT NULL,
  city VARCHAR(80) NOT NULL,
  area VARCHAR(120) NOT NULL,
  address VARCHAR(255) NOT NULL,
  landmark VARCHAR(160) NULL,
  latitude DECIMAL(10, 7) NULL,
  longitude DECIMAL(10, 7) NULL,
  description TEXT NOT NULL,
  scheduled_at DATETIME NOT NULL,
  visit_fee INT NOT NULL,
  payment_method ENUM('online', 'cash') NOT NULL,
  payment_status ENUM('unpaid', 'paid', 'pay_on_service', 'refunded') NOT NULL,
  status ENUM('pending', 'accepted', 'on_the_way', 'in_progress', 'completed', 'cancelled') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_booking_customer FOREIGN KEY (customer_id) REFERENCES users (id),
  CONSTRAINT fk_booking_category FOREIGN KEY (category_id) REFERENCES categories (id),
  CONSTRAINT fk_booking_requested FOREIGN KEY (requested_karigar_id) REFERENCES users (id),
  CONSTRAINT fk_booking_karigar FOREIGN KEY (karigar_id) REFERENCES users (id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  booking_id INT NULL,
  title VARCHAR(160) NOT NULL,
  body VARCHAR(400) NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_note_user FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT fk_note_booking FOREIGN KEY (booking_id) REFERENCES bookings (id)
);

CREATE TABLE IF NOT EXISTS payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  amount INT NOT NULL,
  method ENUM('online', 'cash') NOT NULL,
  status ENUM('pending', 'success', 'failed', 'refunded') NOT NULL,
  transaction_ref VARCHAR(64) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pay_booking FOREIGN KEY (booking_id) REFERENCES bookings (id)
);

CREATE TABLE IF NOT EXISTS reviews (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL UNIQUE,
  customer_id INT NOT NULL,
  karigar_id INT NOT NULL,
  rating INT NOT NULL,
  comment VARCHAR(400) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_review_booking FOREIGN KEY (booking_id) REFERENCES bookings (id),
  CONSTRAINT fk_review_customer FOREIGN KEY (customer_id) REFERENCES users (id),
  CONSTRAINT fk_review_karigar FOREIGN KEY (karigar_id) REFERENCES users (id)
);

INSERT IGNORE INTO categories (name, slug, description, visit_fee, icon) VALUES
('Electrician', 'electrician', 'Wiring, fans, lights, switches, and short circuits', 299, 'bolt'),
('Plumber', 'plumber', 'Leaks, taps, pipes, drains, and water tanks', 249, 'drop'),
('Carpenter', 'carpenter', 'Furniture, doors, locks, and woodwork', 349, 'hammer'),
('Painter', 'painter', 'Interior painting, damp walls, and polishing', 399, 'brush'),
('AC repair', 'ac-repair', 'AC servicing, gas refills, cooling repairs, and installation', 499, 'snow'),
('Appliance repair', 'appliance-repair', 'Repairs for washing machines, refrigerators, mixers, and RO purifiers', 349, 'appliance'),
('Mason', 'mason', 'Tiling, plastering, masonry, and cement work', 399, 'mason'),
('Cleaning', 'cleaning', 'Deep cleaning for homes, bathrooms, and kitchens', 299, 'spark');
