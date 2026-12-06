<?php
require __DIR__ . '/common.php';
$u = require_login();
$in = input_data();
$id = (int)($in['booking_id'] ?? 0);
$bookings = read_json('bookings.json');
$found = false;
foreach ($bookings as &$b) {
    if ((int)$b['id'] === $id && ($u['role'] === 'admin' || ($b['user_id'] ?? null) === $u['id'])) {
        $b['status'] = 'Cancelled';
        $found = true;
        break;
    }
}
unset($b);
if (!$found) respond(['status' => 'error', 'message' => 'Booking not found or access denied.'], 404);
write_json('bookings.json', $bookings);
respond(['status' => 'success', 'message' => 'Booking cancelled.']);
