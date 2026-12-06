<?php
require __DIR__ . '/common.php';
$u = require_login();
$turfs = read_json('turfs.json');
$slots = read_json('slots.json');
$bookings = read_json('bookings.json');

$turf_id = (int)($_GET['turf_id'] ?? ($turfs[0]['id'] ?? 1));
$date = $_GET['date'] ?? date('Y-m-d');

$mine = array_values(array_filter($bookings, function($b) use ($u) {
    return $u['role'] === 'admin' || ($b['user_id'] ?? null) === $u['id'];
}));

foreach ($slots as &$s) {
    $cap = max(1, (int)($s['max_capacity'] ?? 1));
    $bookedCount = 0;
    foreach ($bookings as $b) {
        if ((int)$b['turf_id'] === $turf_id && (int)$b['slot_id'] === (int)$s['id'] && $b['booking_date'] === $date && $b['status'] === 'Confirmed') {
            $bookedCount++;
        }
    }
    $s['max_capacity'] = $cap;
    $s['booked_count'] = $bookedCount;
    $s['remaining'] = max(0, $cap - $bookedCount);
    $s['is_booked'] = ($bookedCount >= $cap);
}
unset($s);

respond([
    'status' => 'success',
    'turfs' => $turfs,
    'slots' => $slots,
    'bookings' => array_reverse($mine),
    'user' => $u
]);
