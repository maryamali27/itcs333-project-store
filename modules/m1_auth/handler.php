<?php
declare(strict_types=1);

// m1_auth — Auth module (Fatima). Contract: contracts/auth.md
// Note: nothing may come before "<?php", or it is sent to the browser before the JSON.

$rest = $GLOBALS['__route']['rest'] ?? '';
$method = http_method();

/*
 * REGISTER
 * POST /api/auth/register
 */
if ($rest === '/register' && $method === 'POST') {
    $data = json_body();

    // Only accept text; anything else (e.g. a list) counts as empty -> 422 "required"
    $username = is_string($data['username'] ?? null) ? trim($data['username']) : '';
    $password = is_string($data['password'] ?? null) ? $data['password'] : '';
    $isAdmin = $data['is_admin'] ?? 0;

    $fields = [];

    if ($username === '') {
        $fields['username'] = 'required';
    } elseif (strlen($username) > 50) {
        $fields['username'] = 'max_length';
    }

    if ($password === '') {
        $fields['password'] = 'required';
    }

    if (!in_array($isAdmin, [0, 1, '0', '1'], true)) {
        $fields['is_admin'] = 'invalid';
    }

    if (!empty($fields)) {
        send_error(422, 'VALIDATION', ['fields' => $fields]);
    }

    $isAdmin = (int) $isAdmin;
    $pdo = db();

    $stmt = $pdo->prepare(
        'SELECT id FROM users WHERE username = ?'
    );
    $stmt->execute([$username]);

    if ($stmt->fetch()) {
        send_error(409, 'USERNAME_TAKEN');
    }

    $passwordHash = password_hash($password, PASSWORD_DEFAULT);

    $id = db_insert_and_get_id($pdo, 'users', [
        'username' => $username,
        'password_hash' => $passwordHash,
        'is_admin' => $isAdmin,
    ]);

    send_json(201, [
        'id' => $id,
        'username' => $username,
        'is_admin' => $isAdmin,
    ]);
}


/*
 * LOGIN
 * POST /api/auth/login
 */
if ($rest === '/login' && $method === 'POST') {
    $data = json_body();

    // Only accept text; anything else (e.g. a list) counts as empty -> 401
    $username = is_string($data['username'] ?? null) ? trim($data['username']) : '';
    $password = is_string($data['password'] ?? null) ? $data['password'] : '';

    $pdo = db();

    $stmt = $pdo->prepare(
        'SELECT id, username, password_hash, is_admin
         FROM users
         WHERE username = ?'
    );

    $stmt->execute([$username]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$user || !password_verify($password, $user['password_hash'])) {
        send_error(401, 'INVALID_CREDENTIALS');
    }

    session_regenerate_id(true);

    $_SESSION['user_id'] = (int) $user['id'];
    $_SESSION['username'] = $user['username'];

    send_json(200, [
        'id' => (int) $user['id'],
        'username' => $user['username'],
        'is_admin' => (int) $user['is_admin'],
        'token' => session_id(),
    ]);
}


/*
 * LOGOUT
 * POST /api/auth/logout
 */
if ($rest === '/logout' && $method === 'POST') {
    $_SESSION = [];

    session_destroy();

    send_json(200, [
        'ok' => true,
    ]);
}


/*
 * CURRENT USER
 * GET /api/auth/me
 */
if ($rest === '/me' && $method === 'GET') {

    if (empty($_SESSION['user_id'])) {
        send_error(401, 'AUTH_REQUIRED');
    }

    $pdo = db();

    $stmt = $pdo->prepare(
        'SELECT id, username, is_admin
         FROM users
         WHERE id = ?'
    );

    $stmt->execute([$_SESSION['user_id']]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$user) {
        send_error(401, 'AUTH_REQUIRED');
    }

    send_json(200, [
        'id' => (int) $user['id'],
        'username' => $user['username'],
        'is_admin' => (int) $user['is_admin'],
    ]);
}


/*
 * Unknown endpoint (or wrong method): it does not exist, so 404 like the other modules
 */
send_error(404, 'NOT_FOUND');
