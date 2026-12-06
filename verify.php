<?php
require __DIR__ . '/api/common.php';
$token = $_GET['token'] ?? '';
$tokens = read_json('verification_tokens.json');
$users = read_json('users.json');
$found = false;

foreach ($tokens as $i => $t) {
    if (hash_equals($t['token_hash'], hash('sha256', $token)) && $t['expires'] >= time()) {
        $email = $t['email'];
        foreach ($users as &$u) {
            if (strtolower($u['email']) === strtolower($email)) {
                $u['verified'] = true;
                $found = true;
                break;
            }
        }
        unset($u);
        if ($found) {
            array_splice($tokens, $i, 1);
            write_json('users.json', $users);
            write_json('verification_tokens.json', $tokens);
        }
        break;
    }
}
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>TurfZone | Brevo SMTP Verification</title>
  <link rel="stylesheet" href="assets/css/style.css?v=10.0">
</head>
<body>
  <div class="bg-glow bg-glow-1"></div>
  <div class="bg-glow bg-glow-2"></div>
  <main class="auth-shell">
    <section class="auth-card auth-card-centered" style="text-align:center">
      <div class="brand" style="justify-content:center;margin-bottom:16px">⚽ Turf<span>Zone</span></div>
      <span class="badge-pill"><?= $found ? '✓ VERIFIED VIA BREVO SMTP' : '⚠ LINK EXPIRED' ?></span>
      <h1><?= $found ? 'Email Verified!' : 'Invalid or Expired Link' ?></h1>
      <p class="muted" style="margin:14px 0 24px">
        <?= $found
          ? 'Your TurfZone account is now active. Return to the login page and sign in to book your turf slot.'
          : 'This verification link is invalid or has expired. Return to login and request a new Brevo verification email.' ?>
      </p>
      <a class="btn primary full" href="index.html">Back to Login</a>
    </section>
  </main>
</body>
</html>
