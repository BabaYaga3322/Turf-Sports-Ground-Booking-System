<?php
session_start();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

const DATA_DIR = __DIR__ . '/../data/';

function respond($payload, $code = 200) {
    http_response_code($code);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

function input_data() {
    $raw = file_get_contents('php://input');
    $v = json_decode($raw, true);
    return is_array($v) ? $v : $_POST;
}

function read_json($file, $default = []) {
    $p = DATA_DIR . $file;
    if (!file_exists($p)) return $default;
    $content = trim((string)file_get_contents($p));
    if ($content === '') return $default;
    $v = json_decode($content, true);
    return is_array($v) ? $v : $default;
}

function write_json($file, $data) {
    $p = DATA_DIR . $file;
    $fp = fopen($p, 'c+');
    if (!$fp) {
        respond(['status' => 'error', 'message' => 'Cannot write data file. Check folder permissions.'], 500);
    }
    flock($fp, LOCK_EX);
    ftruncate($fp, 0);
    rewind($fp);
    fwrite($fp, json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    fflush($fp);
    flock($fp, LOCK_UN);
    fclose($fp);
}

function current_user() {
    return $_SESSION['user'] ?? null;
}

function require_login() {
    $u = current_user();
    if (!$u) respond(['status' => 'error', 'message' => 'Please sign in first.'], 401);
    return $u;
}

function require_admin() {
    $u = require_login();
    if (($u['role'] ?? '') !== 'admin') {
        respond(['status' => 'error', 'message' => 'Admin access required.'], 403);
    }
    return $u;
}

function clean($s) {
    return trim((string)$s);
}

function brevo_is_configured() {
    $cfg = require __DIR__ . '/../config/smtp.php';
    foreach (['host', 'username', 'password', 'from_email'] as $k) {
        if (empty($cfg[$k]) || str_starts_with($cfg[$k], 'YOUR_')) {
            return false;
        }
    }
    return true;
}

function send_brevo_mail($to, $subject, $html) {
    $cfg = require __DIR__ . '/../config/smtp.php';
    foreach (['host', 'username', 'password', 'from_email'] as $k) {
        if (empty($cfg[$k]) || str_starts_with($cfg[$k], 'YOUR_')) {
            return [false, 'Brevo SMTP credentials are not configured yet in config/smtp.php'];
        }
    }

    $host = $cfg['host'];
    $port = (int)($cfg['port'] ?? 587);
    $enc = strtolower((string)($cfg['encryption'] ?? 'tls'));
    $timeout = 20;

    $context = stream_context_create([
        'ssl' => [
            'verify_peer' => false,
            'verify_peer_name' => false,
            'allow_self_signed' => true,
        ],
    ]);

    $remote = ($enc === 'ssl' || $port === 465 ? 'ssl://' : 'tcp://') . $host . ':' . $port;
    $fp = @stream_socket_client($remote, $errno, $errstr, $timeout, STREAM_CLIENT_CONNECT, $context);
    if (!$fp) {
        return [false, "Brevo SMTP connection failed: $errstr ($errno)"];
    }

    stream_set_timeout($fp, $timeout);
    $read = function() use ($fp) {
        $out = '';
        while (($line = fgets($fp, 515)) !== false) {
            $out .= $line;
            if (isset($line[3]) && $line[3] === ' ') break;
        }
        return $out;
    };
    $cmd = function($s, $expected) use ($fp, $read) {
        fwrite($fp, $s . "\r\n");
        $r = $read();
        if (!in_array((int)substr($r, 0, 3), (array)$expected, true)) {
            throw new Exception(trim($r));
        }
        return $r;
    };

    try {
        $r = $read();
        if ((int)substr($r, 0, 3) !== 220) throw new Exception(trim($r));
        $cmd('EHLO localhost', [250]);
        if ($enc === 'tls' && $port !== 465) {
            $cmd('STARTTLS', [220]);
            if (!stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) {
                throw new Exception('Could not enable TLS encryption with Brevo SMTP');
            }
            $cmd('EHLO localhost', [250]);
        }
        $cmd('AUTH LOGIN', [334]);
        $cmd(base64_encode($cfg['username']), [334]);
        $cmd(base64_encode($cfg['password']), [235]);
        $cmd('MAIL FROM:<' . $cfg['from_email'] . '>', [250]);
        $cmd('RCPT TO:<' . $to . '>', [250, 251]);
        $cmd('DATA', [354]);

        $fromName = $cfg['from_name'] ?? 'TurfZone Booking';
        $headers = 'From: ' . mb_encode_mimeheader($fromName) . ' <' . $cfg['from_email'] . '>' . "\r\n"
                 . 'To: <' . $to . '>' . "\r\n"
                 . 'Subject: ' . mb_encode_mimeheader($subject) . "\r\n"
                 . 'MIME-Version: 1.0' . "\r\n"
                 . 'Content-Type: text/html; charset=UTF-8' . "\r\n"
                 . 'Content-Transfer-Encoding: 8bit';

        $body = $headers . "\r\n\r\n" . $html;
        $body = preg_replace('/\r?\n\./', "\r\n..", $body);
        fwrite($fp, $body . "\r\n.\r\n");
        $r = $read();
        if ((int)substr($r, 0, 3) !== 250) throw new Exception(trim($r));
        $cmd('QUIT', [221]);
        fclose($fp);
        return [true, ''];
    } catch (Throwable $e) {
        fclose($fp);
        return [false, $e->getMessage()];
    }
}
