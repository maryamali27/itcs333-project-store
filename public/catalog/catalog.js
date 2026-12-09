// m2_catalog page: browse, filter by category, search, and view one product.
// Loaded as a module (type="module"), so nothing here leaks into the global scope.
// Uses apiFetch(), showBanner(), hideBanner() and escapeHtml() from ../app.js.
import { formatPrice, stockText, productTile, skeletonTile } from './tile.js';

const categoryNames = {}; // id -> name, filled by loadCategories()
let selectedCategory = ''; // '' means all categories
let latestRequest = 0;     // used to ignore old answers that arrive late

// Wrap a tile in a Bootstrap grid column.
function column(html) {
  return `<div class="col-sm-6 col-lg-4 col-xl-3">${html}</div>`;
}

// Mark one chip as selected and remember its category.
function selectChip(chip) {
  selectedCategory = chip.dataset.category;
  document.querySelectorAll('#category-chips [data-category]').forEach((c) => {
    c.setAttribute('aria-pressed', String(c === chip));
  });
}

// Load categories and add one filter chip for each.
async function loadCategories() {
  const res = await apiFetch('/api/catalog/categories');
  if (!res) return;
  if (!res.ok) {
    showBanner('Could not load categories.');
    return;
  }
  const body = await res.json();
  body.data.forEach((c) => { categoryNames[c.id] = c.name; });

  document.getElementById('category-chips').insertAdjacentHTML('beforeend', body.data.map((c) =>
    `<button type="button" class="btn chip" data-category="${c.id}" aria-pressed="false">${escapeHtml(c.name)}</button>`
  ).join(''));
}

// Show products, using the chosen category and search text.
async function loadCatalog() {
  const params = new URLSearchParams();
  const q = document.getElementById('search').value.trim();
  if (selectedCategory) params.set('category_id', selectedCategory);
  if (q) params.set('q', q);

  const list = document.getElementById('catalog-list');
  const count = document.getElementById('result-count');

  const requestId = ++latestRequest;
  list.setAttribute('aria-busy', 'true');
  const res = await apiFetch('/api/catalog/products?' + params);
  if (requestId !== latestRequest) return; // a newer search has started
  list.setAttribute('aria-busy', 'false');

  if (!res || !res.ok) {
    if (res) showBanner('Could not load products.');
    list.innerHTML = '';
    count.textContent = '';
    return;
  }
  hideBanner();
  const body = await res.json();
  if (requestId !== latestRequest) return;

  count.textContent = body.data.length === 1 ? '1 product' : `${body.data.length} products`;
  if (body.data.length === 0) {
    list.innerHTML = '<p class="text-body-secondary">No products found. Try another search.</p>';
    return;
  }
  list.innerHTML = body.data.map((p) => column(productTile(p, categoryNames[p.category_id]))).join('');
}

// "Add to Cart" in the details sheet: send the product to the cart module (m3).
// `stock` is the product's stock from the catalog, so we can stop impossible quantities early.
async function addToCart(productId, stock) {
  const button = document.getElementById('add-to-cart');
  const message = document.getElementById('cart-message');
  const qty = Number(document.getElementById('cart-qty').value);

  if (!Number.isInteger(qty) || qty < 1) {
    message.textContent = 'Quantity must be at least 1.';
    return;
  }
  if (qty > stock) {
    message.textContent = 'Quantity exceeds available stock.';
    return;
  }

  button.disabled = true;
  message.textContent = '';
  try {
    const res = await apiFetch('/api/cart', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id: Number(productId), qty }),
    });
    if (!res) {
      message.textContent = 'Cart is temporarily unavailable.';
    } else if (res.status === 201) {
      message.textContent = 'Product added to cart successfully!';
    } else if (res.status === 401) {
      message.textContent = 'Please log in first.';
    } else if (res.status === 404) {
      message.textContent = 'Product not found.';
    } else if (res.status === 422) {
      message.textContent = 'Invalid quantity.';
    } else {
      message.textContent = 'Could not add product to cart.';
    }
  } catch (error) {
    message.textContent = 'Could not add product to cart.';
  } finally {
    button.disabled = false;
  }
}

// Open the details sheet for one product.
async function showProduct(id) {
  const res = await apiFetch('/api/catalog/products/' + encodeURIComponent(id));
  if (!res) return;

  const sheet = document.getElementById('product-sheet');
  const body = document.getElementById('sheet-body');

  if (!res.ok) {
    body.innerHTML = '<h2 id="sheet-title" class="h4">Product not found</h2>';
  } else {
    const p = await res.json();
    body.innerHTML = `
      <p class="eyebrow mb-2">${escapeHtml(categoryNames[p.category_id] || '')}</p>
      <h2 id="sheet-title" class="sheet-title mb-2">${escapeHtml(p.name)}</h2>
      <p class="price fs-3 mb-1">${formatPrice(p.price)}</p>
      ${stockText(p)}
      <div class="mt-4">
        <label for="cart-qty" class="form-label">Quantity</label>
        <input type="number" id="cart-qty" class="form-control mb-3" min="1" max="${Number(p.stock)}" step="1" value="1">
        <button type="button" id="add-to-cart" class="btn btn-primary w-100">Add to Cart</button>
        <a href="../cart/" class="btn chip w-100 mt-2">View Cart</a>
        <p id="cart-message" class="mt-3" role="status"></p>
      </div>`;
    document.getElementById('add-to-cart').addEventListener('click', () => addToCart(p.id, Number(p.stock)));
  }
  if (!sheet.open) sheet.showModal();
}

document.addEventListener('DOMContentLoaded', async () => {
  document.getElementById('catalog-list').innerHTML = column(skeletonTile()).repeat(4);

  // Category chips: only one can be selected at a time.
  document.getElementById('category-chips').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-category]');
    if (!chip) return;
    selectChip(chip);
    loadCatalog();
  });

  // Wait until the user stops typing for 300 ms, then search once.
  let timer;
  document.getElementById('search').addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(loadCatalog, 300);
  });

  document.getElementById('catalog-list').addEventListener('click', (e) => {
    const button = e.target.closest('button[data-id]');
    if (button) showProduct(button.dataset.id);
  });

  const sheet = document.getElementById('product-sheet');
  // Clicking the blurred background (outside the sheet) closes it.
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet) sheet.close();
  });
  // After closing, remove ?product=ID so a refresh does not open it again.
  sheet.addEventListener('close', () => {
    const url = new URL(location.href);
    if (url.searchParams.has('product')) {
      url.searchParams.delete('product');
      history.replaceState(null, '', url);
    }
  });

  // Categories first, so tiles can show their category name.
  await loadCategories();

  // Links from the home page: catalog/?category=2 selects that category,
  // catalog/?product=3 opens that product.
  const params = new URLSearchParams(location.search);
  const chip = document.querySelector(`#category-chips [data-category="${CSS.escape(params.get('category') || '')}"]`);
  if (chip) selectChip(chip);

  await loadCatalog();

  const productId = params.get('product');
  if (productId && /^\d+$/.test(productId)) showProduct(productId);
});
