# TurfZone – Turf Booking & Management System (Brevo SMTP + XAMPP Ready)

## Project Structure
```text
turf_booking/
├── index.html                   # 1st: Admin & User Login + Brevo Email Verification; Inside: Admin Control & User Booking
├── verify.php                   # Brevo SMTP verification link landing page
├── config/
│   └── smtp.php                 # Brevo SMTP configuration (smtp-relay.brevo.com)
├── api/
│   ├── common.php               # Session, JSON helper & Brevo SMTP socket mailer
│   ├── auth.php                 # Login, Register, Brevo Email Link + 6-digit OTP verification
│   ├── get_data.php             # Live turf, slot capacity & booking loader
│   ├── book_slot.php            # Slot booking + Brevo confirmation email
│   ├── cancel_booking.php       # Booking cancellation
│   └── admin.php                # Admin slot/capacity, turf, booking, expense, P&L & Brevo test API
├── assets/
│   ├── css/style.css            # Clean responsive dark-emerald & cyan UI stylesheet
│   └── js/app.js                # Frontend AJAX controller
└── data/
    ├── turfs.json
    ├── slots.json
    ├── bookings.json
    ├── expenses.json
    ├── users.json
    └── verification_tokens.json
```

## Setup on Localhost (XAMPP)
1. Extract and copy the `turf_booking` folder into `C:\xampp_new\htdocs\` (or `C:\xampp\htdocs\`).
2. Open `turf_booking/config/smtp.php` and set your **Brevo SMTP Login**, **Brevo SMTP Key**, and **Verified Sender Email**.
3. Start **Apache** in XAMPP Control Panel and open `http://localhost/turf_booking/`.
4. **Default Admin Login:** `admin@turfzone.local` / `Admin@12345`
