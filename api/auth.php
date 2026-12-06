<?php
require __DIR__ . '/common.php';

$in = input_data();
$action = $_GET['action'] ?? ($in['action'] ?? '');

if ($action === 'me') {
    $u = current_user();
    respond([
        'status' => 'success',
        'user' => $u,
        'brevo_ready' => brevo_is_configured()
    ]);
}

if ($action === 'logout') {
    session_destroy();
    respond(['status' => 'success', 'message' => 'Logged out successfully.']);
}

function build_brevo_verification_email($name, $url, $otpCode) {
    $safeName = htmlspecialchars($name, ENT_QUOTES, 'UTF-8');
    $safeUrl = htmlspecialchars($url, ENT_QUOTES, 'UTF-8');
    $safeCode = htmlspecialchars($otpCode, ENT_QUOTES, 'UTF-8');
    return '
    <div style="font-family:Segoe UI,Arial,sans-serif;max-width:540px;margin:0 auto;background:#0a1220;color:#f1f5f9;padding:30px;border-radius:16px;border:1px solid #1e3a5f">
      <h2 style="color:#34d399;margin-top:0">⚽ Welcome to TurfZone, ' . $safeName . '!</h2>
      <p style="color:#cbd5e1;line-height:1.6">Verify your email address via <b>Brevo SMTP</b> to activate your TurfZone player account and book turf slots.</p>
      <p style="margin:24px 0">
        <a href="' . $safeUrl . '" style="background:#10b981;color:#04131c;font-weight:bold;padding:13px 24px;text-decoration:none;border-radius:8px;display:inline-block">Verify Email Now</a>
      </p>
      <div style="background:#0f1d33;padding:14px;border-radius:10px;border:1px dashed #38bdf8;margin:18px 0">
        <span style="color:#94a3b8;font-size:12px;display:block">6-Digit Verification Code:</span>
        <strong style="color:#38bdf8;font-size:22px;letter-spacing:4px">' . $safeCode . '</strong>
      </div>
      <p style="color:#94a3b8;font-size:12px">Or open this link:<br><span style="color:#38bdf8">' . $safeUrl . '</span></p>
    </div>';
}

function send_brevo_verification($email, $name) {
    $token = bin2hex(random_bytes(24));
    $otpCode = (string)random_int(100000, 999999);

    $tokens = read_json('verification_tokens.json');
    $tokens = array_values(array_filter($tokens, fn($t) => strtolower($t['email'] ?? '') !== $email));
    $tokens[] = [
        'email' => $email,
        'token_hash' => hash('sha256', $token),
        'otp_code' => $otpCode,
        'expires' => time() + 86400
    ];
    write_json('verification_tokens.json', $tokens);

    $scheme = (isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $basePath = rtrim(dirname(dirname($_SERVER['SCRIPT_NAME'])), '/\\');
    $url = $scheme . '://' . $_SERVER['HTTP_HOST'] . $basePath . '/verify.php?token=' . $token;

    $html = build_brevo_verification_email($name, $url, $otpCode);
    return send_brevo_mail($email, 'Verify your TurfZone account (Code: ' . $otpCode . ')', $html);
}

if ($action === 'register') {
    $name = clean($in['name'] ?? '');
    $email = strtolower(clean($in['email'] ?? ''));
    $phone = clean($in['phone'] ?? '');
    $pass = (string)($in['password'] ?? '');

    if (!$name || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($pass) < 8) {
        respond(['status' => 'error', 'message' => 'Enter a valid name, email, and password (minimum 8 characters).'], 422);
    }

    $users = read_json('users.json');
    foreach ($users as $u) {
        if (strtolower($u['email']) === $email) {
            respond(['status' => 'error', 'message' => 'This email is already registered.'], 409);
        }
    }

    $brevoReady = brevo_is_configured();
    $user = [
        'id' => count($users) ? max(array_column($users, 'id')) + 1 : 1,
        'name' => $name,
        'email' => $email,
        'phone' => $phone,
        'password' => password_hash($pass, PASSWORD_DEFAULT),
        'role' => 'user',
        'verified' => !$brevoReady,
        'created_at' => date('Y-m-d H:i:s')
    ];
    $users[] = $user;
    write_json('users.json', $users);

    if (!$brevoReady) {
        respond([
            'status' => 'success',
            'brevo_sent' => false,
            'message' => 'Account created! (Add Brevo SMTP keys in config/smtp.php to send live verification emails—auto-activated for localhost).'
        ]);
    }

    [$ok, $err] = send_brevo_verification($email, $name);
    if (!$ok) {
        respond([
            'status' => 'error',
            'unverified' => true,
            'message' => 'Account created, but Brevo SMTP failed: ' . $err
        ], 500);
    }

    respond([
        'status' => 'success',
        'brevo_sent' => true,
        'email' => $email,
        'message' => 'Verification email & 6-digit code sent to ' . $email . ' via Brevo SMTP!'
    ]);
}

if ($action === 'verify_code') {
    $email = strtolower(clean($in['email'] ?? ''));
    $code = clean($in['code'] ?? '');
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($code) !== 6) {
        respond(['status' => 'error', 'message' => 'Enter your email and 6-digit Brevo verification code.'], 422);
    }

    $tokens = read_json('verification_tokens.json');
    $users = read_json('users.json');
    $verifiedOk = false;

    foreach ($tokens as $i => $t) {
        if (strtolower($t['email'] ?? '') === $email && ($t['otp_code'] ?? '') === $code && ($t['expires'] ?? 0) >= time()) {
            foreach ($users as &$u) {
                if (strtolower($u['email']) === $email) {
                    $u['verified'] = true;
                    $verifiedOk = true;
                    break;
                }
            }
            unset($u);
            if ($verifiedOk) {
                array_splice($tokens, $i, 1);
                write_json('users.json', $users);
                write_json('verification_tokens.json', $tokens);
            }
            break;
        }
    }

    if (!$verifiedOk) {
        respond(['status' => 'error', 'message' => 'Invalid or expired 6-digit code.'], 400);
    }

    respond(['status' => 'success', 'message' => 'Email verified via Brevo SMTP! You can sign in now.']);
}

if ($action === 'resend_verification') {
    $email = strtolower(clean($in['email'] ?? ''));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        respond(['status' => 'error', 'message' => 'Enter your registered email address first.'], 422);
    }

    $users = read_json('users.json');
    $target = null;
    foreach ($users as $u) {
        if (strtolower($u['email']) === $email) {
            $target = $u;
            break;
        }
    }

    if (!$target) {
        respond(['status' => 'error', 'message' => 'No account found with this email.'], 404);
    }
    if (!empty($target['verified'])) {
        respond(['status' => 'error', 'message' => 'This email is already verified. Sign in directly!'], 400);
    }

    [$ok, $err] = send_brevo_verification($email, $target['name']);
    if (!$ok) {
        respond(['status' => 'error', 'message' => 'Brevo SMTP error: ' . $err], 500);
    }

    respond(['status' => 'success', 'message' => 'New Brevo verification link & 6-digit code sent to ' . $email . '!']);
}

if ($action === 'login') {
    $email = strtolower(clean($in['email'] ?? ''));
    $pass = (string)($in['password'] ?? '');
    $selectedRole = clean($in['login_role'] ?? 'user');

    $users = read_json('users.json');
    $adminEmail = 'admin@turfzone.local';
    $hasAdmin = false;
    foreach ($users as $u) {
        if (strtolower($u['email']) === $adminEmail) {
            $hasAdmin = true;
            break;
        }
    }
    if (!$hasAdmin) {
        $users[] = [
            'id' => 0,
            'name' => 'TurfZone Admin',
            'email' => $adminEmail,
            'phone' => '',
            'password' => password_hash('Admin@12345', PASSWORD_DEFAULT),
            'role' => 'admin',
            'verified' => true,
            'created_at' => date('Y-m-d H:i:s')
        ];
        write_json('users.json', $users);
    }

    foreach ($users as $u) {
        if (strtolower($u['email']) === $email && password_verify($pass, $u['password'])) {
            if ($selectedRole === 'admin' && $u['role'] !== 'admin') {
                respond(['status' => 'error', 'message' => 'This is a Player account. Please use the User Login tab.'], 403);
            }
            if ($selectedRole === 'user' && $u['role'] === 'admin') {
                respond(['status' => 'error', 'message' => 'Admin account detected. Please use the 🛡️ Admin Login tab.'], 403);
            }
            if (empty($u['verified'])) {
                respond([
                    'status' => 'error',
                    'unverified' => true,
                    'message' => 'Your email is not verified yet. Check your inbox for the Brevo SMTP verification link or 6-digit code.'
                ], 403);
            }

            session_regenerate_id(true);
            unset($u['password']);
            $_SESSION['user'] = $u;
            respond(['status' => 'success', 'user' => $u, 'message' => 'Welcome back, ' . $u['name'] . '!']);
        }
    }

    respond(['status' => 'error', 'message' => 'Invalid email or password.'], 401);
}

respond(['status' => 'error', 'message' => 'Unknown action.'], 400);
