<?php
require __DIR__ . '/common.php';
$u = require_login();
if ($u['role'] !== 'user') {
    respond(['status' => 'error', 'message' => 'Only registered player accounts can book slots.'], 403);
}

$in = input_data();
$name = clean($in['player_name'] ?? $u['name']);
$phone = clean($in['phone'] ?? $u['phone']);
$tid = (int)($in['turf_id'] ?? 0);
$sid = (int)($in['slot_id'] ?? 0);
$date = clean($in['booking_date'] ?? '');

if (!$name || !$phone || !$tid || !$sid || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) || $date < date('Y-m-d')) {
    respond(['status' => 'error', 'message' => 'Please provide valid booking details and a valid date.'], 422);
}

$turfs = read_json('turfs.json');
$slots = read_json('slots.json');
$bookings = read_json('bookings.json');

$turf = null;
$slot = null;
foreach ($turfs as $t) if ((int)$t['id'] === $tid) $turf = $t;
foreach ($slots as $s) if ((int)$s['id'] === $sid) $slot = $s;

if (!$turf || !$slot) {
    respond(['status' => 'error', 'message' => 'Invalid turf or time slot.'], 404);
}

$cap = max(1, (int)($slot['max_capacity'] ?? 1));
$bookedCount = 0;
foreach ($bookings as $b) {
    if ((int)$b['turf_id'] === $tid && (int)$b['slot_id'] === $sid && $b['booking_date'] === $date && $b['status'] === 'Confirmed') {
        $bookedCount++;
    }
}

if ($bookedCount >= $cap) {
    respond(['status' => 'error', 'message' => 'All available booking spots for this time slot are full!'], 409);
}

$id = count($bookings) ? max(array_column($bookings, 'id')) + 1 : 101;
$new = [
    'id' => $id,
    'user_id' => $u['id'],
    'player_name' => $name,
    'phone' => $phone,
    'email' => $u['email'],
    'turf_id' => $tid,
    'turf_name' => $turf['name'],
    'slot_id' => $sid,
    'slot_label' => $slot['slot_label'],
    'booking_date' => $date,
    'price' => (float)$turf['price_per_hour'],
    'status' => 'Confirmed',
    'created_at' => date('Y-m-d H:i:s')
];
$bookings[] = $new;
write_json('bookings.json', $bookings);

$mailSent = false;
if (brevo_is_configured()) {
    $html = '<div style="font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:0 auto;background:#0a1220;color:#f1f5f9;padding:24px;border-radius:14px">'
          . '<h2 style="color:#34d399;margin-top:0">⚽ Booking Confirmed #' . $id . '</h2>'
          . '<p><b>Player:</b> ' . htmlspecialchars($name) . ' (' . htmlspecialchars($phone) . ')</p>'
          . '<p><b>Turf:</b> ' . htmlspecialchars($turf['name']) . '</p>'
          . '<p><b>Date &amp; Slot:</b> ' . htmlspecialchars($date) . ' | ' . htmlspecialchars($slot['slot_label']) . '</p>'
          . '<p><b>Fee:</b> ৳' . number_format((float)$turf['price_per_hour']) . '</p>'
          . '</div>';
    [$mailSent] = send_brevo_mail($u['email'], 'TurfZone Booking Confirmation #' . $id, $html);
    $cfg = require __DIR__ . '/../config/smtp.php';
    if (!empty($cfg['admin_notify_email']) && filter_var($cfg['admin_notify_email'], FILTER_VALIDATE_EMAIL)) {
        send_brevo_mail($cfg['admin_notify_email'], 'New Turf Booking #' . $id . ' - ' . $turf['name'], $html);
    }
}

respond([
    'status' => 'success',
    'message' => $mailSent
        ? 'Turf slot booked & Brevo confirmation email sent!'
        : 'Your turf slot is booked successfully!',
    'booking' => $new
]);
