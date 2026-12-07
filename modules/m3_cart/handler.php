<?php
declare(strict_types=1);

// m3_cart — Cart module (Alia). Contract: contracts/cart.md
// Every cart endpoint needs a logged-in user (the session is set by m1_auth).

$rest = $GLOBALS['__route']['rest'] ?? '';   // "" for /api/cart, "/5" for /api/cart/5
$method = http_method();
$pdo = db();

if (empty($_SESSION['user_id'])) {
    send_error(401, 'AUTH_REQUIRED');
}
$user_id = (int) $_SESSION['user_id'];

// GET /api/cart — the user's cart lines with subtotals and the total
if ($method === 'GET' && $rest === '') {
    $stmt = $pdo->prepare(
        'SELECT cart_items.id, cart_items.product_id, cart_items.qty, products.price
         FROM cart_items
         JOIN products ON cart_items.product_id = products.id
         WHERE cart_items.user_id = ?
         ORDER BY cart_items.id'
    );
    $stmt->execute([$user_id]);

    $data = [];
    $total = 0;
    foreach ($stmt->fetchAll() as $item) {
        $price = (float) $item['price'];
        $qty = (int) $item['qty'];
        $subtotal = round($price * $qty, 2); // money: 2 decimals (19.90 x 3 = 59.7, not 59.6999...)

        $data[] = [
            'id'         => (int) $item['id'],
            'product_id' => (int) $item['product_id'],
            'qty'        => $qty,
            'unit_price' => $price,
            'subtotal'   => $subtotal,
        ];
        $total += $subtotal;
    }
    send_json(200, ['data' => $data, 'total' => round($total, 2)]);
}

// POST /api/cart — add a product to the cart
if ($method === 'POST' && $rest === '') {
    $body = json_body();
    // Only whole numbers are accepted (a list, text like "abc" or 2.5 gives false)
    $product_id = filter_var($body['product_id'] ?? null, FILTER_VALIDATE_INT);
    $qty = filter_var($body['qty'] ?? null, FILTER_VALIDATE_INT);

    if ($qty === false || $qty < 1) {
        send_error(422, 'VALIDATION', ['fields' => ['qty' => 'must be >= 1']]);
    }
    if ($product_id === false) {
        send_error(422, 'VALIDATION', ['fields' => ['product_id' => 'required']]);
    }

    $stmt = $pdo->prepare('SELECT id, price FROM products WHERE id = ?');
    $stmt->execute([$product_id]);
    $product = $stmt->fetch();
    if (!$product) {
        send_error(404, 'PRODUCT_NOT_FOUND');
    }

    $id = db_insert_and_get_id($pdo, 'cart_items', [
        'user_id'    => $user_id,
        'product_id' => $product_id,
        'qty'        => $qty,
    ]);

    $price = (float) $product['price'];
    send_json(201, [
        'id'         => $id,
        'product_id' => $product_id,
        'qty'        => $qty,
        'unit_price' => $price,
        'subtotal'   => round($price * $qty, 2),
    ]);
}

// PATCH /api/cart/{id} — change the quantity of one of the user's lines
if ($method === 'PATCH' && preg_match('#^/([0-9]+)$#', $rest, $matches)) {
    $id = (int) $matches[1];
    $body = json_body();
    $qty = filter_var($body['qty'] ?? null, FILTER_VALIDATE_INT); // whole numbers only

    if ($qty === false || $qty < 1) {
        send_error(422, 'VALIDATION', ['fields' => ['qty' => 'must be >= 1']]);
    }

    $stmt = $pdo->prepare(
        'SELECT cart_items.id, cart_items.product_id, products.price
         FROM cart_items
         JOIN products ON cart_items.product_id = products.id
         WHERE cart_items.id = ? AND cart_items.user_id = ?'
    );
    $stmt->execute([$id, $user_id]);
    $item = $stmt->fetch();
    if (!$item) {
        send_error(404, 'NOT_FOUND');
    }

    $stmt = $pdo->prepare('UPDATE cart_items SET qty = ? WHERE id = ? AND user_id = ?');
    $stmt->execute([$qty, $id, $user_id]);

    $price = (float) $item['price'];
    send_json(200, [
        'id'         => $id,
        'product_id' => (int) $item['product_id'],
        'qty'        => $qty,
        'unit_price' => $price,
        'subtotal'   => round($price * $qty, 2),
    ]);
}

// DELETE /api/cart/{id} — remove one of the user's lines
if ($method === 'DELETE' && preg_match('#^/([0-9]+)$#', $rest, $matches)) {
    $id = (int) $matches[1];
    $stmt = $pdo->prepare('DELETE FROM cart_items WHERE id = ? AND user_id = ?');
    $stmt->execute([$id, $user_id]);

    if ($stmt->rowCount() === 0) {
        send_error(404, 'NOT_FOUND');
    }
    send_json(200, ['deleted' => true]);
}

// Any other URL under /api/cart
send_error(404, 'NOT_FOUND');
