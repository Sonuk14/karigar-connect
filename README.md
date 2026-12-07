# KarigarConnect

Local service marketplace. Customer category aur location select karta hai, us area ke karigar ko notification jati hai, karigar customer ke address par jaakar service deta hai. Visit fee booking ke time online (demo) ya kaam ke baad cash.

Web app: React, Node.js, MySQL. Mobile app iske baad.

## Flow

1. Customer category, city, area aur problem likhta hai.
2. Payment: demo online checkout, ya cash on service.
3. Online payment ke baad — cash mein turant — us area ke verified available karigar ko notification jati hai. Area match na ho to usi city ki category ke sab karigar ko.
4. Pehla karigar accept karta hai. Phir status: nikal gaya → kaam shuru → complete.
5. Cash booking par karigar payment collect mark karta hai.

## Demo login

| Role | Email | Password |
| --- | --- | --- |
| Customer | ravi@karigar.test | Demo@123 |
| Electrician, Dwarka | suresh@karigar.test | Demo@123 |
| Admin | admin@karigar.test | Admin@123 |

Seed karigar Delhi mein hain (Dwarka, Rohini, Lajpat Nagar, Saket, Janakpuri, Uttam Nagar) aur ek Mumbai electrician. `neha@karigar.test` / `Demo@123` unverified hai — admin verify karta hai.

## Chalane ka tarika

Is machine par MySQL 8.4 user folder mein hai. Root password khali hai, `server/.env` isi ke hisaab se set hai. Server reboot ke baad MySQL dubara start karna padta hai:

```powershell
& "$env:LOCALAPPDATA\mysql-8.4\mysql-8.4.7-winx64\bin\mysqld.exe" --defaults-file="$env:LOCALAPPDATA\mysql-8.4\my.ini" --console
```

Phir project folder mein:

```bash
npm run dev
```

App: http://localhost:5173  
API: http://localhost:4000/api/health

Try: customer se Electrician + Delhi + Dwarka book karo, phir `suresh@karigar.test` se notification accept karo.
