<?php
header('Content-Type: application/json');

$turfsFile = '../data/turfs.json';
$slotsFile = '../data/slots.json';
$bookingsFile = '../data/bookings.json';

$turfs = file_exists($turfsFile) ? json_decode(file_get_contents($turfsFile), true) : [];
$slots = file_exists($slotsFile) ? json_decode(file_get_contents($slotsFile), true) : [];
$bookings = file_exists($bookingsFile) ? json_decode(file_get_contents($bookingsFile), true) : [];

$turf_id = intval($_GET['turf_id'] ?? ($turfs[0]['id'] ?? 1));
$date = $_GET['date'] ?? date('Y-m-d');

$bookedSlotIds = [];
foreach ($bookings as $b) {
    if ($b['turf_id'] == $turf_id && $b['booking_date'] === $date && $b['status'] === 'Confirmed') {
        $bookedSlotIds[] = intval($b['slot_id']);
    }
}

$slotStatusList = [];
foreach ($slots as $s) {
    $s['is_booked'] = in_array(intval($s['id']), $bookedSlotIds);
    $slotStatusList[] = $s;
}

echo json_encode([
    "status" => "success",
    "turfs" => $turfs,
    "slots" => $slotStatusList,
    "bookings" => array_reverse($bookings)
]);
?>
