import fs from 'fs';
import bcrypt from 'bcryptjs';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import { pool } from './db.js';

dotenv.config();

const karigars = [
  ['Suresh Kumar', 'suresh@karigar.test', '9810010001', 'electrician', 'Delhi', 'Dwarka', 'Sector 10, Dwarka', 28.5921, 77.046, 12, 4.8, 126, 'Ghar ki wiring, fan, light aur MCB. Dwarka aur aas-paas.'],
  ['Imran Ali', 'imran@karigar.test', '9810010002', 'plumber', 'Delhi', 'Rohini', 'Sector 9, Rohini', 28.7495, 77.0565, 9, 4.6, 88, 'Leak, tap, pipe aur tanki ka kaam.'],
  ['Anita Sharma', 'anita@karigar.test', '9810010003', 'carpenter', 'Delhi', 'Lajpat Nagar', 'Central Market, Lajpat Nagar', 28.569, 77.243, 11, 4.7, 74, 'Furniture, darwaza aur lock repair.'],
  ['Farhan Qureshi', 'farhan@karigar.test', '9810010004', 'painter', 'Delhi', 'Saket', 'Saket, New Delhi', 28.5245, 77.2066, 8, 4.5, 51, 'Room paint aur damp wall.'],
  ['Mohan Lal', 'mohan@karigar.test', '9810010005', 'ac-repair', 'Delhi', 'Janakpuri', 'C Block, Janakpuri', 28.6219, 77.0878, 10, 4.9, 143, 'AC service, gas aur cooling.'],
  ['Priya Nair', 'priya@karigar.test', '9810010006', 'appliance-repair', 'Delhi', 'Dwarka', 'Sector 6, Dwarka', 28.598, 77.058, 7, 4.4, 63, 'Washing machine, fridge aur RO.'],
  ['Raju Yadav', 'raju@karigar.test', '9810010007', 'mason', 'Delhi', 'Uttam Nagar', 'Uttam Nagar East', 28.6186, 77.053, 15, 4.3, 40, 'Tile, plaster aur chhoti mistri.'],
  ['Kavita Singh', 'kavita@karigar.test', '9810010008', 'cleaning', 'Delhi', 'Rohini', 'Sector 3, Rohini', 28.738, 77.082, 6, 4.8, 97, 'Ghar, kitchen aur bathroom deep clean.'],
  ['Arjun Mehta', 'arjun@karigar.test', '9810010009', 'electrician', 'Mumbai', 'Andheri', 'Andheri West', 19.1197, 72.8464, 9, 4.6, 70, 'Mumbai electrician. Delhi requests nahi milengi.'],
];

async function main() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
  });

  const schema = fs.readFileSync(new URL('../sql/schema.sql', import.meta.url), 'utf8');
  await connection.query(schema);
  await connection.end();

  const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', ['admin@karigar.test']);
  if (existing.length) {
    console.log('Database ready. Demo users pehle se maujood hain.');
    await pool.end();
    return;
  }

  const demoHash = await bcrypt.hash('Demo@123', 10);
  const adminHash = await bcrypt.hash('Admin@123', 10);
  const [categories] = await pool.query('SELECT id, slug FROM categories');
  const categoryId = Object.fromEntries(categories.map((row) => [row.slug, row.id]));

  await pool.query(
    'INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)',
    ['Admin', 'admin@karigar.test', '9810010099', adminHash, 'admin'],
  );
  await pool.query(
    'INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)',
    ['Ravi Verma', 'ravi@karigar.test', '9810010000', demoHash, 'customer'],
  );

  for (const person of karigars) {
    const [name, email, phone, slug, city, area, address, latitude, longitude, experience, rating, jobs, bio] = person;
    const [created] = await pool.query(
      'INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)',
      [name, email, phone, demoHash, 'karigar'],
    );
    await pool.query(
      `INSERT INTO karigar_profiles
        (user_id, category_id, city, area, address, latitude, longitude, service_radius_km,
         experience_years, bio, is_available, is_verified, rating_avg, jobs_completed)
       VALUES (?, ?, ?, ?, ?, ?, ?, 30, ?, ?, 1, 1, ?, ?)`,
      [created.insertId, categoryId[slug], city, area, address, latitude, longitude, experience, bio, rating, jobs],
    );
  }

  const [neha] = await pool.query(
    'INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)',
    ['Neha Gupta', 'neha@karigar.test', '9810010010', demoHash, 'karigar'],
  );
  await pool.query(
    `INSERT INTO karigar_profiles
      (user_id, category_id, city, area, address, experience_years, bio, is_available, is_verified)
     VALUES (?, ?, 'Delhi', 'Dwarka', 'Sector 12, Dwarka', 3, 'Nayi electrician. Admin verify karega.', 1, 0)`,
    [neha.insertId, categoryId.electrician],
  );

  console.log('Database ready.');
  console.log('Customer  ravi@karigar.test   / Demo@123');
  console.log('Karigar   suresh@karigar.test / Demo@123');
  console.log('Admin     admin@karigar.test  / Admin@123');
  await pool.end();
}

main().catch((error) => {
  console.error('MySQL setup fail ho gaya.');
  console.error(error.message);
  process.exit(1);
});
