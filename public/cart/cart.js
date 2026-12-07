// m3_cart page: list the cart, change quantities, remove lines.
// Loaded as a module. Uses apiFetch(), showBanner(), hideBanner() and escapeHtml() from ../app.js.

const API = '/api/cart';

const list = document.getElementById('cart-list');
const count = document.getElementById('item-count');
const total = document.getElementById('cart-total');
const checkout = document.getElementById('checkout-btn');
let latestLoad = 0; // used to ignore an older loadCart() that finishes late

function formatPrice(price) {
  return '$' + Number(price).toFixed(2);
}

// Empty summary + disabled checkout button.
function resetSummary() {
  count.textContent = '0';
  total.textContent = formatPrice(0);
  checkout.classList.add('disabled');
  checkout.setAttribute('aria-disabled', 'true');
}

// The cart only stores product ids, so ask the catalog (m2) for the name.
async function getProductName(id) {
  try {
    const res = await apiFetch('/api/catalog/products/' + encodeURIComponent(id));
    if (res && res.ok) {
      const product = await res.json();
      return product.name || 'Product #' + id;
    }
  } catch (error) {
    // The cart still works if the catalog is unavailable.
  }
  return 'Product #' + id;
}

// One cart line as a card with quantity, Update and Remove.
function cartLine(item, name) {
  return `
    <article class="card p-4 mb-3" data-id="${Number(item.id)}">
      <div class="d-flex flex-wrap justify-content-between gap-3">
        <div>
          <h2 class="h5 mb-2">${escapeHtml(name)}</h2>
          <p class="text-body-secondary mb-1">Unit price: ${formatPrice(item.unit_price)}</p>
          <strong>Subtotal: ${formatPrice(item.subtotal)}</strong>
        </div>
        <div class="d-flex align-items-center flex-wrap gap-2">
          <input type="number" class="form-control quantity" min="1" step="1"
                 value="${Number(item.qty)}" aria-label="Quantity" style="width: 80px;">
          <button type="button" class="btn chip update-btn">Update</button>
          <button type="button" class="btn btn-outline-danger remove-btn">Remove</button>
        </div>
      </div>
    </article>`;
}

async function loadCart() {
  hideBanner();
  const loadId = ++latestLoad;
  const res = await apiFetch(API);
  if (loadId !== latestLoad) return; // a newer load has started (e.g. after Update then Remove)

  if (!res) {
    list.innerHTML = '';
    resetSummary();
    return;
  }
  if (res.status === 401) {
    list.innerHTML = '';
    resetSummary();
    showBanner('Please log in to view your cart.');
    return;
  }
  if (!res.ok) {
    list.innerHTML = '';
    resetSummary();
    showBanner('Could not load your cart.');
    return;
  }

  try {
    const body = await res.json();
    if (loadId !== latestLoad) return;
    const items = body.data || [];

    count.textContent = items.reduce((sum, item) => sum + Number(item.qty), 0);
    total.textContent = formatPrice(body.total);
    checkout.classList.toggle('disabled', items.length === 0);
    checkout.setAttribute('aria-disabled', String(items.length === 0));

    if (items.length === 0) {
      list.innerHTML = `
        <div class="card p-5 text-center">
          <h2 class="h4">Your cart is empty</h2>
          <p class="text-body-secondary mb-0">Browse the catalog to find products.</p>
        </div>`;
      return;
    }

    const cards = await Promise.all(items.map(async (item) =>
      cartLine(item, await getProductName(item.product_id))
    ));
    if (loadId !== latestLoad) return;
    list.innerHTML = cards.join('');
  } catch (error) {
    list.innerHTML = '';
    resetSummary();
    showBanner('Could not read cart information.');
  }
}

async function updateQuantity(id, qty) {
  hideBanner();
  if (!Number.isInteger(qty) || qty < 1) {
    showBanner('Quantity must be at least 1.');
    return;
  }

  const res = await apiFetch(API + '/' + id, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ qty }),
  });
  if (!res) return;
  if (!res.ok) {
    showBanner('Could not update the quantity.');
    return;
  }
  await loadCart();
}

async function removeItem(id) {
  hideBanner();
  const res = await apiFetch(API + '/' + id, { method: 'DELETE' });
  if (!res) return;
  if (!res.ok) {
    showBanner('Could not remove the product.');
    return;
  }
  await loadCart();
}

// Update / Remove buttons (one listener for the whole list).
list.addEventListener('click', async (event) => {
  const button = event.target.closest('.update-btn, .remove-btn');
  if (!button) return;

  const card = button.closest('[data-id]');
  const id = Number(card.dataset.id);
  button.disabled = true;
  try {
    if (button.classList.contains('update-btn')) {
      await updateQuantity(id, Number(card.querySelector('.quantity').value));
    }
    if (button.classList.contains('remove-btn')) {
      await removeItem(id);
    }
  } finally {
    button.disabled = false;
  }
});

document.addEventListener('DOMContentLoaded', loadCart);
