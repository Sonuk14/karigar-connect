# KarigarConnect

A local service marketplace. The customer selects a category and location, and the technicians (karigars) in that area are notified. The technician visits the customer's address and provides the service. The visit fee is paid online at booking time (demo) or in cash after the work is done.

Web app: React, Node.js, MySQL. A mobile app will follow.

## Flow

1. The customer enters the category, city, area and a description of the problem.
2. Payment: demo online checkout, or cash on service.
3. After online payment (or immediately for cash), verified and available technicians in that area are notified. If no technician matches the area, all technicians in that category in the same city are notified.
4. The first technician to accept gets the job. The status then moves through: on the way, work started, completed.
5. For cash bookings, the technician marks the payment as collected.

## Demo Login

| Role | Email | Password |
| --- | --- | --- |
| Customer | ravi@karigar.test | Demo@123 |
| Electrician, Dwarka | suresh@karigar.test | Demo@123 |
| Admin | admin@karigar.test | Admin@123 |

Seed technicians are in Delhi (Dwarka, Rohini, Lajpat Nagar, Saket, Janakpuri, Uttam Nagar), plus one electrician in Mumbai. `neha@karigar.test` / `Demo@123` is unverified; the admin verifies this account.

## How to Run

On this machine, MySQL 8.4 is installed in the user folder. The root password is empty, and `server/.env` is configured accordingly. After a reboot, MySQL must be started again:

```powershell
& "$env:LOCALAPPDATA\mysql-8.4\mysql-8.4.7-winx64\bin\mysqld.exe" --defaults-file="$env:LOCALAPPDATA\mysql-8.4\my.ini" --console
```

Then, in the project folder:

```bash
npm run dev
```

App: http://localhost:5173  
API: http://localhost:4000/api/health

Try it: log in as the customer and book an Electrician in Delhi, Dwarka. Then log in as `suresh@karigar.test` and accept the notification.
