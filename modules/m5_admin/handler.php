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

function m5_category_exists(PDO $pdo, int $id): bool
{
    $stmt = $pdo->prepare('SELECT 1 FROM categories WHERE id = ?');
    $stmt->execute([$id]);
    return (bool) $stmt->fetch();
}

function m5_log(PDO $pdo, int $adminId, string $action): void
{
    $stmt = $pdo->prepare(
        'INSERT INTO admin_log (admin_id, action, created_at) VALUES (?, ?, ?)'
    );
    $stmt->execute([$adminId, $action, gmdate('Y-m-d\TH:i:s\Z')]);
}

function m5_validate_product(array $b): array
{
    $fields = [];

    if (trim((string) ($b['name'] ?? '')) === '') {
        $fields['name'] = 'required';
    }
    if (empty($b['category_id']) || !is_numeric($b['category_id'])) {
        $fields['category_id'] = 'required';
    }
    if (!isset($b['price']) || !is_numeric($b['price']) || (float) $b['price'] < 0) {
        $fields['price'] = 'must be >= 0';
    }
    if (isset($b['stock']) && (!is_numeric($b['stock']) || (int) $b['stock'] < 0)) {
        $fields['stock'] = 'must be >= 0';
    }

    return $fields;
}

switch (true) {
    case $method === 'POST' && $rest === '/products': {
        $adminId = m5_require_admin($pdo);
        $b = json_body();

        $fields = m5_validate_product($b);
        if (!$fields && !m5_category_exists($pdo, (int) $b['category_id'])) {
            $fields['category_id'] = 'not found';
        }
        if ($fields) {
            send_error(422, 'VALIDATION', ['fields' => $fields]);
        }

        $product = [
            'category_id' => (int) $b['category_id'],
            'name'        => trim((string) $b['name']),
            'price'       => (float) $b['price'],
            'stock'       => isset($b['stock']) ? (int) $b['stock'] : 0,
        ];
        $id = db_insert_and_get_id($pdo, 'products', $product);
        m5_log($pdo, $adminId, 'create_product:' . $id);

        send_json(201, ['id' => $id] + $product);
    }

    default:
        send_error(404, 'NOT_FOUND');
}