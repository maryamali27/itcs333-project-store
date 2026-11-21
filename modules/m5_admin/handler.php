<?php
declare(strict_types=1);

$rest   = $GLOBALS['__route']['rest'] ?? '';
$method = http_method();
$pdo    = db();

function m5_require_admin(PDO $pdo): int
{
    if (empty($_SESSION['user_id'])) {
        send_error(401, 'AUTH_REQUIRED');
    }
    $uid = (int) $_SESSION['user_id'];

    $stmt = $pdo->prepare('SELECT is_admin FROM users WHERE id = ?');
    $stmt->execute([$uid]);
    $row = $stmt->fetch();

    if (!$row || (int) $row['is_admin'] !== 1) {
        send_error(403, 'FORBIDDEN');
    }
    return $uid;
}

switch (true) {
    default:
        send_error(404, 'NOT_FOUND');
}
