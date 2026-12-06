<?php
require __DIR__ . '/common.php';
require_admin();

$in = input_data();
$action = $_GET['action'] ?? ($in['action'] ?? 'summary');
$bookings = read_json('bookings.json');
$expenses = read_json('expenses.json');
$turfs = read_json('turfs.json');
$slots = read_json('slots.json');

if ($action === 'summary') {
    $confirmed = array_values(array_filter($bookings, fn($b) => $b['status'] === 'Confirmed'));
    $revenue = (float)array_sum(array_column($confirmed, 'price'));
    $expenseTotal = (float)array_sum(array_column($expenses, 'amount'));
    $profit = $revenue - $expenseTotal;
    $margin = $revenue > 0 ? round(($profit / $revenue) * 100, 1) : ($expenseTotal > 0 ? -100.0 : 0.0);

    $totalDailySlots = 0;
    foreach ($slots as $sl) {
        $totalDailySlots += max(1, (int)($sl['max_capacity'] ?? 1));
    }

    $turfMap = [];
    foreach ($confirmed as $b) {
        $tName = $b['turf_name'] ?? 'Unknown Turf';
        if (!isset($turfMap[$tName])) {
            $turfMap[$tName] = ['turf_name' => $tName, 'count' => 0, 'income' => 0.0];
        }
        $turfMap[$tName]['count']++;
        $turfMap[$tName]['income'] += (float)$b['price'];
    }

    $catMap = [];
    foreach ($expenses as $e) {
        $cat = $e['category'] ?? 'Other';
        if (!isset($catMap[$cat])) {
            $catMap[$cat] = ['category' => $cat, 'count' => 0, 'amount' => 0.0];
        }
        $catMap[$cat]['count']++;
        $catMap[$cat]['amount'] += (float)$e['amount'];
    }

    $smtpCfg = require __DIR__ . '/../config/smtp.php';

    respond([
        'status' => 'success',
        'turfs' => $turfs,
        'slots' => $slots,
        'bookings' => array_reverse($bookings),
        'expenses' => array_reverse($expenses),
        'users' => array_values(array_filter(read_json('users.json'), fn($u) => $u['role'] === 'user')),
        'turf_breakdown' => array_values($turfMap),
        'expense_breakdown' => array_values($catMap),
        'smtp' => [
            'configured' => brevo_is_configured(),
            'host' => $smtpCfg['host'] ?? 'smtp-relay.brevo.com',
            'port' => $smtpCfg['port'] ?? 587,
            'from_email' => $smtpCfg['from_email'] ?? '',
        ],
        'stats' => [
            'bookings' => count($bookings),
            'confirmed' => count($confirmed),
            'daily_capacity' => $totalDailySlots,
            'expense_count' => count($expenses),
            'revenue' => $revenue,
            'expenses' => $expenseTotal,
            'profit' => $profit,
            'margin' => $margin
        ]
    ]);
}

if ($action === 'test_smtp') {
    $to = clean($in['to_email'] ?? '');
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) {
        respond(['status' => 'error', 'message' => 'Enter a valid recipient email address for Brevo SMTP test.'], 422);
    }
    [$ok, $err] = send_brevo_mail(
        $to,
        'TurfZone Brevo SMTP Test Email',
        '<div style="font-family:Segoe UI,Arial,sans-serif;padding:20px;background:#0a1220;color:#f1f5f9;border-radius:12px">'
        . '<h3 style="color:#34d399;margin-top:0">✅ Brevo SMTP Is Working!</h3>'
        . '<p>This test email was delivered via <b>smtp-relay.brevo.com</b> from your TurfZone project.</p>'
        . '</div>'
    );
    if (!$ok) {
        respond(['status' => 'error', 'message' => 'Brevo SMTP Test Failed: ' . $err], 500);
    }
    respond(['status' => 'success', 'message' => 'Test email sent to ' . $to . ' via Brevo SMTP!']);
}

if ($action === 'add_slot') {
    $label = clean($in['slot_label'] ?? '');
    $cap = max(1, (int)($in['max_capacity'] ?? 1));
    if (!$label) {
        respond(['status' => 'error', 'message' => 'Enter a time slot label (e.g. 10:00 PM - 11:00 PM).'], 422);
    }
    $id = count($slots) ? max(array_column($slots, 'id')) + 1 : 1;
    $slots[] = [
        'id' => $id,
        'slot_label' => $label,
        'max_capacity' => $cap
    ];
    write_json('slots.json', $slots);
    respond(['status' => 'success', 'message' => 'New time slot added!']);
}

if ($action === 'update_slot_capacity') {
    $id = (int)($in['id'] ?? 0);
    $cap = max(1, (int)($in['max_capacity'] ?? 1));
    $found = false;
    foreach ($slots as &$sl) {
        if ((int)$sl['id'] === $id) {
            $sl['max_capacity'] = $cap;
            $found = true;
            break;
        }
    }
    unset($sl);
    if (!$found) respond(['status' => 'error', 'message' => 'Time slot not found.'], 404);
    write_json('slots.json', $slots);
    respond(['status' => 'success', 'message' => 'Slot booking capacity updated to ' . $cap . '!']);
}

if ($action === 'delete_slot') {
    $id = (int)($in['id'] ?? 0);
    $slots = array_values(array_filter($slots, fn($s) => (int)$s['id'] !== $id));
    write_json('slots.json', $slots);
    respond(['status' => 'success', 'message' => 'Time slot removed.']);
}

if ($action === 'toggle_booking_status') {
    $id = (int)($in['id'] ?? 0);
    $status = clean($in['status'] ?? '');
    if (!in_array($status, ['Confirmed', 'Cancelled'], true)) {
        respond(['status' => 'error', 'message' => 'Invalid status.'], 422);
    }
    $found = false;
    foreach ($bookings as &$b) {
        if ((int)$b['id'] === $id) {
            $b['status'] = $status;
            $found = true;
            break;
        }
    }
    unset($b);
    if (!$found) respond(['status' => 'error', 'message' => 'Booking not found.'], 404);
    write_json('bookings.json', $bookings);
    respond(['status' => 'success', 'message' => 'Booking status changed to ' . $status . '.']);
}

if ($action === 'delete_booking') {
    $id = (int)($in['id'] ?? 0);
    $bookings = array_values(array_filter($bookings, fn($b) => (int)$b['id'] !== $id));
    write_json('bookings.json', $bookings);
    respond(['status' => 'success', 'message' => 'Booking record deleted.']);
}

if ($action === 'add_turf') {
    $name = clean($in['name'] ?? '');
    $location = clean($in['location'] ?? '');
    $sport = clean($in['sport_type'] ?? '');
    $price = (float)($in['price_per_hour'] ?? 0);
    $desc = clean($in['description'] ?? 'Standard turf arena with floodlights.');

    if (!$name || !$location || !$sport || $price <= 0) {
        respond(['status' => 'error', 'message' => 'Enter turf name, location, sport type, and hourly rate.'], 422);
    }

    $id = count($turfs) ? max(array_column($turfs, 'id')) + 1 : 1;
    $turfs[] = [
        'id' => $id,
        'name' => $name,
        'location' => $location,
        'sport_type' => $sport,
        'price_per_hour' => $price,
        'description' => $desc
    ];
    write_json('turfs.json', $turfs);
    respond(['status' => 'success', 'message' => 'New turf arena added!']);
}

if ($action === 'update_turf_price') {
    $id = (int)($in['id'] ?? 0);
    $price = (float)($in['price_per_hour'] ?? 0);
    if ($price <= 0) {
        respond(['status' => 'error', 'message' => 'Hourly rate must be greater than zero.'], 422);
    }
    foreach ($turfs as &$t) {
        if ((int)$t['id'] === $id) {
            $t['price_per_hour'] = $price;
            break;
        }
    }
    unset($t);
    write_json('turfs.json', $turfs);
    respond(['status' => 'success', 'message' => 'Turf hourly rate updated!']);
}

if ($action === 'delete_turf') {
    $id = (int)($in['id'] ?? 0);
    $turfs = array_values(array_filter($turfs, fn($t) => (int)$t['id'] !== $id));
    write_json('turfs.json', $turfs);
    respond(['status' => 'success', 'message' => 'Turf venue removed.']);
}

if ($action === 'add_expense') {
    $title = clean($in['title'] ?? '');
    $amount = (float)($in['amount'] ?? 0);
    $date = clean($in['date'] ?? date('Y-m-d'));
    $category = clean($in['category'] ?? 'Other');

    if (!$title || $amount <= 0) {
        respond(['status' => 'error', 'message' => 'Enter an expense title and amount greater than zero.'], 422);
    }

    $id = count($expenses) ? max(array_column($expenses, 'id')) + 1 : 1;
    $expenses[] = [
        'id' => $id,
        'title' => $title,
        'category' => $category,
        'amount' => $amount,
        'date' => $date,
        'created_at' => date('Y-m-d H:i:s')
    ];
    write_json('expenses.json', $expenses);
    respond(['status' => 'success', 'message' => 'Expense added to Profit & Loss ledger.']);
}

if ($action === 'delete_expense') {
    $id = (int)($in['id'] ?? 0);
    $expenses = array_values(array_filter($expenses, fn($e) => (int)$e['id'] !== $id));
    write_json('expenses.json', $expenses);
    respond(['status' => 'success', 'message' => 'Expense removed.']);
}

respond(['status' => 'error', 'message' => 'Unknown action.'], 400);
