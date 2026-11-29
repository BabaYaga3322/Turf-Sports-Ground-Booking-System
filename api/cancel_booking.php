<?php
header('Content-Type: application/json');

$input = json_decode(file_get_contents('php://input'), true);
if (!$input) {
    $input = $_POST;
}

$booking_id = intval($input['booking_id'] ?? 0);
$bookingsFile = '../data/bookings.json';

if (!$booking_id || !file_exists($bookingsFile)) {
    echo json_encode(["status" => "error", "message" => "Invalid booking ID."]);
    exit;
}

$bookings = json_decode(file_get_contents($bookingsFile), true) ?: [];
$found = false;

foreach ($bookings as &$b) {
    if ($b['id'] == $booking_id) {
        $b['status'] = 'Cancelled';
        $found = true;
        break;
    }
}

if (!$found) {
    echo json_encode(["status" => "error", "message" => "Booking not found."]);
    exit;
}

file_put_contents($bookingsFile, json_encode($bookings, JSON_PRETTY_PRINT));
echo json_encode(["status" => "success", "message" => "Booking cancelled."]);
?>
