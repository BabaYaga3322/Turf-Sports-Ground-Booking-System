<?php
header('Content-Type: application/json');

$input = json_decode(file_get_contents('php://input'), true);
if (!$input) {
    $input = $_POST;
}

$player_name = trim($input['player_name'] ?? '');
$phone = trim($input['phone'] ?? '');
$turf_id = intval($input['turf_id'] ?? 0);
$slot_id = intval($input['slot_id'] ?? 0);
$booking_date = trim($input['booking_date'] ?? '');

if (!$player_name || !$phone || !$turf_id || !$slot_id || !$booking_date) {
    echo json_encode(["status" => "error", "message" => "All booking fields are required."]);
    exit;
}

$turfsFile = '../data/turfs.json';
$slotsFile = '../data/slots.json';
$bookingsFile = '../data/bookings.json';

$turfs = json_decode(file_get_contents($turfsFile), true) ?: [];
$slots = json_decode(file_get_contents($slotsFile), true) ?: [];
$bookings = file_exists($bookingsFile) ? (json_decode(file_get_contents($bookingsFile), true) ?: []) : [];

$selectedTurf = null;
foreach ($turfs as $t) {
    if ($t['id'] == $turf_id) {
        $selectedTurf = $t;
        break;
    }
}

$selectedSlot = null;
foreach ($slots as $s) {
    if ($s['id'] == $slot_id) {
        $selectedSlot = $s;
        break;
    }
}

if (!$selectedTurf || !$selectedSlot) {
    echo json_encode(["status" => "error", "message" => "Invalid turf or slot selected."]);
    exit;
}

foreach ($bookings as $b) {
    if ($b['turf_id'] == $turf_id && $b['slot_id'] == $slot_id && $b['booking_date'] === $booking_date && $b['status'] === 'Confirmed') {
        echo json_encode(["status" => "error", "message" => "This slot is already booked for the selected date!"]);
        exit;
    }
}

$newBooking = [
    "id" => count($bookings) > 0 ? (max(array_column($bookings, 'id')) + 1) : 101,
    "player_name" => htmlspecialchars($player_name),
    "phone" => htmlspecialchars($phone),
    "turf_id" => $turf_id,
    "turf_name" => $selectedTurf['name'],
    "slot_id" => $slot_id,
    "slot_label" => $selectedSlot['slot_label'],
    "booking_date" => $booking_date,
    "price" => $selectedTurf['price_per_hour'],
    "status" => "Confirmed",
    "created_at" => date('Y-m-d H:i:s')
];

$bookings[] = $newBooking;
file_put_contents($bookingsFile, json_encode($bookings, JSON_PRETTY_PRINT));

echo json_encode([
    "status" => "success",
    "message" => "Slot booked successfully!",
    "booking" => $newBooking
]);
?>
