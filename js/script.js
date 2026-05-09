/* ============================================================
   NEXPEER — Main Application Script (ESM)
   ============================================================ */
import { supabase, escapeHtml, formatPrice, timeAgo, showToast, rootPath } from './supabase.js';
import { Auth, AuthModal } from './auth.js';
import { DB } from './data.js';

/* ════════════════════════════════════════════════════════════
   THEME
════════════════════════════════════════════════════════════ */
const Theme = (() => {
  const KEY  = 'nx-theme';
  const root = document.documentElement;

  function set(val) {
    root.setAttribute('data-theme', val);
    localStorage.setItem(KEY, val);
    document.querySelectorAll('.theme-toggle').forEach(b => {
      b.setAttribute('aria-label', val === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    });
  }

  function init() {
    const saved     = localStorage.getItem(KEY);
    const preferred = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    set(saved || preferred);
    document.querySelectorAll('.theme-toggle').forEach(b =>
      b.addEventListener('click', () => set(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'))
    );
  }

  return { init, set };
})();

/* ════════════════════════════════════════════════════════════
   HERO SLIDER
════════════════════════════════════════════════════════════ */
const HeroSlider = (() => {
  let cur = 0, total = 0, timer = null;

  function go(n) {
    const slides  = document.querySelectorAll('.hero-slide');
    const dots    = document.querySelectorAll('.hero-dot');
    const wrapper = document.querySelector('.hero-slides');
    if (!slides.length) return;
    slides[cur].classList.remove('active');
    dots[cur]?.classList.remove('active');
    cur = ((n % total) + total) % total;
    slides[cur].classList.add('active');
    dots[cur]?.classList.add('active');
    if (wrapper) wrapper.style.transform = `translateX(-${cur * 100}%)`;
  }

  function autoplay() {
    clearInterval(timer);
    timer = setInterval(() => go(cur + 1), 5200);
  }

  function init() {
    const slides = document.querySelectorAll('.hero-slide');
    if (!slides.length) return;
    total = slides.length;
    go(0);
    document.querySelector('.hero-next')?.addEventListener('click', () => { go(cur + 1); autoplay(); });
    document.querySelector('.hero-prev')?.addEventListener('click', () => { go(cur - 1); autoplay(); });
    document.querySelectorAll('.hero-dot').forEach((d, i) =>
      d.addEventListener('click', () => { go(i); autoplay(); })
    );
    autoplay();
  }

  return { init };
})();

/* ════════════════════════════════════════════════════════════
   MOBILE MENU
════════════════════════════════════════════════════════════ */
function initMobileMenu() {
  const btn   = document.querySelector('.mobile-menu-btn');
  const menu  = document.querySelector('.mobile-menu');
  const close = document.querySelector('.mobile-menu-close');
  if (!btn || !menu) return;
  btn.addEventListener('click',   () => menu.classList.add('open'));
  close?.addEventListener('click', () => menu.classList.remove('open'));
  menu.addEventListener('click',  e => { if (e.target === menu) menu.classList.remove('open'); });
}

/* ════════════════════════════════════════════════════════════
   GALLERY (product-details)
════════════════════════════════════════════════════════════ */
function initGallery() {
  const main   = document.getElementById('mainImage');
  const thumbs = document.querySelectorAll('.thumbnail');
  if (!main || !thumbs.length) return;
  thumbs.forEach(t => {
    t.addEventListener('click', () => {
      setMainImage(t);
    });
  });
}

function setMainImage(el) {
  const img = el?.querySelector('img');
  const main = document.getElementById('mainImage');
  if (!img || !main) return;
  document.querySelectorAll('.thumbnail').forEach(x => x.classList.remove('active'));
  el.classList.add('active');
  main.src = img.src;
  main.alt = img.alt || 'Product image';
}

/* ════════════════════════════════════════════════════════════
   UPLOAD DRAG & DROP
════════════════════════════════════════════════════════════ */
function initUpload() {
  const area    = document.querySelector('.upload-area');
  const input   = document.getElementById('photo-input');
  const preview = document.querySelector('.upload-previews');
  if (!area || !input) return;

  area.addEventListener('click', e => { if (e.target !== input) input.click(); });
  area.addEventListener('dragover',  e => { e.preventDefault(); area.classList.add('drag-over'); });
  area.addEventListener('dragleave', ()  => area.classList.remove('drag-over'));
  area.addEventListener('drop', e => {
    e.preventDefault(); area.classList.remove('drag-over');
    addFilesToInput(e.dataTransfer.files);
  });
  input.addEventListener('change', () => renderPreviews(input.files));

  function addFilesToInput(files) {
    const dt = new DataTransfer();
    Array.from(input.files).forEach(f => dt.items.add(f));
    Array.from(files).filter(f => f.type.startsWith('image/')).forEach(f => dt.items.add(f));
    input.files = dt.files;
    renderPreviews(input.files);
  }

  function renderPreviews(files) {
    if (!preview) return;
    preview.innerHTML = '';
    Array.from(files).slice(0, 10).forEach((file, idx) => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = ev => {
        const wrap = document.createElement('div');
        wrap.className = 'upload-preview-item';
        wrap.innerHTML = `
          <img src="${ev.target.result}" alt="Preview ${idx + 1}">
          <button class="upload-remove-btn" data-index="${idx}" type="button" aria-label="Remove">✕</button>
          ${idx === 0 ? '<span class="upload-primary-badge">Cover</span>' : ''}
        `;
        wrap.querySelector('.upload-remove-btn').addEventListener('click', () => {
          const dt = new DataTransfer();
          Array.from(input.files).forEach((f, i) => { if (i !== idx) dt.items.add(f); });
          input.files = dt.files;
          renderPreviews(input.files);
        });
        preview.appendChild(wrap);
      };
      reader.readAsDataURL(file);
    });
    const desc = area.querySelector('.upload-desc');
    if (desc && files.length) desc.textContent = `${files.length} photo(s) selected. First is the cover image.`;
  }
}

/* ════════════════════════════════════════════════════════════
   SCROLL REVEAL
════════════════════════════════════════════════════════════ */
function initScrollReveal() {
  if (!('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('revealed'); observer.unobserve(e.target); } });
  }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });
  document.querySelectorAll('.product-card, .category-card, .value-card').forEach(el => observer.observe(el));
}

/* ════════════════════════════════════════════════════════════
   PRODUCT CARD RENDERER
════════════════════════════════════════════════════════════ */
function getQuantityInfo(product) {
  const quantity = product.quantity == null
    ? null
    : Math.max(0, parseInt(product.quantity, 10) || 0);
  if (quantity == null) return { quantity, text: 'Availability unavailable', className: 'unavailable' };
  if (quantity === 0) return { quantity, text: 'Out of stock', className: 'unavailable' };
  if (quantity === 1) return { quantity, text: 'Only 1 available', className: 'low-quantity' };
  return { quantity, text: `${quantity} available`, className: '' };
}

function renderProductCard(p, basePath = '') {
  const badge = p.badge
    ? `<span class="product-badge badge-${escapeHtml(p.badge)}">${p.badge === 'verified' ? '✓ Verified' : '⭐ Featured'}</span>`
    : '';
  const img = p.image || `https://placehold.co/600x400?text=${encodeURIComponent(p.title)}`;
  const quantityInfo = getQuantityInfo(p);
  return `
    <a href="${basePath}product-details.html?id=${escapeHtml(p.id)}" class="product-card">
      <div class="product-image">
        <img src="${escapeHtml(img)}" alt="${escapeHtml(p.title)}" loading="lazy"
             onerror="this.src='https://placehold.co/600x400?text=No+Image'">
        <button class="product-save" data-id="${escapeHtml(p.id)}" aria-label="Save" aria-pressed="false">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
        </button>
        ${badge}
      </div>
      <div class="product-info">
        <h3 class="product-title">${escapeHtml(p.title)}</h3>
        <div class="product-price">${formatPrice(p.price)}</div>
        <div class="product-meta">
          <span>${escapeHtml(p.location)}</span>
          <span class="product-condition">${escapeHtml(p.condition)}</span>
        </div>
        <div class="product-card-quantity ${quantityInfo.className}">${quantityInfo.text}</div>
        <div class="product-time">${timeAgo(p.created_at)}</div>
      </div>
    </a>`;
}

function renderTrendingCard(p, basePath = '') {
  const img = p.image || `https://placehold.co/400x300?text=${encodeURIComponent(p.title)}`;
  return `
    <a href="${basePath}product-details.html?id=${escapeHtml(p.id)}" class="trending-card">
      <img src="${escapeHtml(img)}" alt="${escapeHtml(p.title)}" loading="lazy"
           onerror="this.src='https://placehold.co/400x300?text=No+Image'">
      <div class="trending-info">
        <p class="trending-title">${escapeHtml(p.title)}</p>
        <p class="trending-price">${formatPrice(p.price)}</p>
      </div>
    </a>`;
}

/* ════════════════════════════════════════════════════════════
   SKELETON LOADER
════════════════════════════════════════════════════════════ */
function renderSkeletons(container, count = 8) {
  container.innerHTML = Array(count).fill(0).map(() => `
    <div class="product-card skeleton-card">
      <div class="product-image skeleton skeleton-img"></div>
      <div class="product-info">
        <div class="skeleton skeleton-title"></div>
        <div class="skeleton skeleton-price"></div>
        <div class="skeleton skeleton-meta"></div>
      </div>
    </div>`).join('');
}

/* ════════════════════════════════════════════════════════════
   SAVE / FAVORITE BUTTONS
════════════════════════════════════════════════════════════ */
function initSaveButtons() {
  document.querySelectorAll('.product-save').forEach(btn => {
    btn.addEventListener('click', async e => {
      e.preventDefault(); e.stopPropagation();
      const profile = Auth.getProfile();
      if (!profile) { AuthModal.open('login'); return; }
      const productId = btn.dataset.id;
      btn.disabled = true;
      const added = await DB.favorites.toggle(profile.id, productId);
      btn.classList.toggle('saved', added);
      btn.setAttribute('aria-pressed', String(added));
      btn.innerHTML = added
        ? `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`
        : `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
      btn.disabled = false;
      showToast(added ? 'Added to favorites' : 'Removed from favorites', added ? 'success' : 'info');
    });
  });
}

/* ════════════════════════════════════════════════════════════
   HOMEPAGE
════════════════════════════════════════════════════════════ */
async function initHomepage() {
  const grid       = document.getElementById('products-grid');
  const trendScroll= document.getElementById('trending-scroll');
  if (!grid) return;

  const basePath   = grid.dataset.basePath || '';
  let   allProducts = [];

  // Show skeletons immediately
  renderSkeletons(grid);

  // Fetch all approved products once
  allProducts = await DB.products.getApproved();

  // Populate trending section
  if (trendScroll) {
    const trending = allProducts
      .filter(p => p.badge === 'featured' || p.badge === 'verified')
      .slice(0, 8);
    trendScroll.innerHTML = trending.length
      ? trending.map(p => renderTrendingCard(p, basePath)).join('')
      : '<p style="padding:1rem;color:var(--text-muted)">No featured listings yet.</p>';
  }

  function applyFilters() {
    const cat    = document.querySelector('.filter-select[data-filter="category"]')?.value || '';
    const price  = document.querySelector('.filter-select[data-filter="price"]')?.value    || '';
    const loc    = document.querySelector('.filter-select[data-filter="location"]')?.value || '';
    const sort   = document.querySelector('.filter-select[data-filter="sort"]')?.value     || '';
    const search = (document.getElementById('hero-search') || document.querySelector('.search-input'))?.value?.trim().toLowerCase() || '';

    let products = [...allProducts];

    if (cat)    products = products.filter(p => p.category === cat);
    if (loc)    products = products.filter(p => p.location === loc);
    if (search) products = products.filter(p =>
      p.title.toLowerCase().includes(search) || (p.description || '').toLowerCase().includes(search)
    );

    const ranges = {
      'under500':   p => p.price < 500,
      '500-2000':   p => p.price >= 500 && p.price <= 2000,
      '2000-5000':  p => p.price > 2000 && p.price <= 5000,
      'over5000':   p => p.price > 5000,
    };
    if (ranges[price]) products = products.filter(ranges[price]);

    if (sort === 'price-asc')       products.sort((a, b) => a.price - b.price);
    else if (sort === 'price-desc') products.sort((a, b) => b.price - a.price);
    else products.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    grid.innerHTML = products.length
      ? products.map(p => renderProductCard(p, basePath)).join('')
      : `<div class="empty-state" style="grid-column:1/-1">
           <div class="empty-icon">🔍</div>
           <h3>No listings found</h3>
           <p>Try adjusting your filters or search term.</p>
         </div>`;

    initSaveButtons();
    initScrollReveal();
  }

  applyFilters();

  document.querySelectorAll('.filter-select').forEach(s => s.addEventListener('change', applyFilters));

  const searchEl = document.getElementById('hero-search') || document.querySelector('.search-input');
  if (searchEl) {
    searchEl.addEventListener('input', applyFilters);
    // Hero search button
    document.querySelector('.hero-search-btn')?.addEventListener('click', applyFilters);
    // Hero search enter key
    searchEl.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); applyFilters(); } });
  }

  document.getElementById('clearFilters')?.addEventListener('click', () => {
    document.querySelectorAll('.filter-select').forEach(s => s.selectedIndex = 0);
    if (searchEl) searchEl.value = '';
    applyFilters();
  });

  // Hero search bar (separate element in hero section)
  const heroSearchInput = document.querySelector('.hero-search-box input');
  if (heroSearchInput && heroSearchInput !== searchEl) {
    heroSearchInput.addEventListener('input', () => {
      if (searchEl) { searchEl.value = heroSearchInput.value; applyFilters(); }
    });
    heroSearchInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); document.querySelector('#products')?.scrollIntoView({ behavior: 'smooth' }); applyFilters(); }
    });
    document.querySelector('.hero-search-btn')?.addEventListener('click', () => {
      if (searchEl) { searchEl.value = heroSearchInput.value; applyFilters(); }
      document.querySelector('#products')?.scrollIntoView({ behavior: 'smooth' });
    });
  }
}

/* ════════════════════════════════════════════════════════════
   PRODUCT DETAILS PAGE
════════════════════════════════════════════════════════════ */
async function initProductPage() {
  const container = document.querySelector('.product-detail-page');
  if (!container) return;

  const id = new URLSearchParams(window.location.search).get('id');
  if (!id) { showProductError('Product not found.'); return; }

  // Skeleton
  document.getElementById('pd-title') && showProductSkeleton();

  const product = await DB.products.get(id);

  if (!product) {
    showProductError('This listing could not be found. It may have been removed.');
    return;
  }

  // Breadcrumb
  const bcCat = document.getElementById('pd-bc-category');
  const bcTitle = document.getElementById('pd-bc-title');
  if (bcCat)   { bcCat.textContent = product.category || 'Browse'; bcCat.href = 'index.html'; }
  if (bcTitle) bcTitle.textContent = product.title;

  // Gallery
  const mainImg = document.getElementById('mainImage');
  const thumbsContainer = document.querySelector('.gallery-thumbs');
  const imgs = product.images?.length ? product.images : [{ url: product.image }];

  if (mainImg && imgs.length > 0) {
    mainImg.src = imgs[0].url;
    mainImg.alt = product.title;
  }

  if (thumbsContainer) {
    thumbsContainer.innerHTML = imgs.map((img, i) => `
      <div class="thumbnail ${i === 0 ? 'active' : ''}" onclick="setMainImage(this)">
        <img src="${escapeHtml(img.url)}" alt="Image ${i+1}" loading="lazy"
             onerror="this.src='https://placehold.co/200x150?text=Image'">
      </div>`).join('');
    initGallery();
  }

  // Badges
  const badgeEl = document.getElementById('pd-verified-badge');
  if (badgeEl) {
    if (product.badge === 'verified') {
      badgeEl.textContent = '✓ Verified Listing'; badgeEl.className = 'badge badge-success';
    } else if (product.badge === 'featured') {
      badgeEl.textContent = '⭐ Featured'; badgeEl.className = 'badge badge-accent';
    } else {
      badgeEl.style.display = 'none';
    }
  }

  const catBadge = document.getElementById('pd-cat-badge');
  if (catBadge) { catBadge.textContent = product.category || 'Other'; }

  // Core info
  const setEl = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  setEl('pd-title', product.title);
  const priceEl = document.getElementById('pd-price');
  if (priceEl) priceEl.textContent = formatPrice(product.price);
  const quantityInfo = getQuantityInfo(product);
  const canAddToCart = Number.isFinite(quantityInfo.quantity) && quantityInfo.quantity > 0;
  const qtyBox = document.getElementById('quantityBox');
  if (qtyBox) {
    qtyBox.textContent = quantityInfo.text;
    qtyBox.classList.toggle('unavailable', !canAddToCart);
    qtyBox.classList.toggle('low-quantity', quantityInfo.quantity === 1);
  }
  const ratingSection = document.getElementById('ratingSection');
  if (ratingSection) ratingSection.style.display = quantityInfo.quantity > 1 ? '' : 'none';
  setEl('pd-rating-line', `Listed ${timeAgo(product.created_at)}`);
  setEl('pd-location', product.location);
  setEl('pd-short-desc', product.description);

  const condEl = document.getElementById('pd-condition');
  if (condEl) { condEl.textContent = 'Condition: ' + product.condition; }

  // Full description
  const descFull = document.getElementById('pd-description');
  if (descFull) descFull.textContent = product.description;

  // Specs
  const specsTable = document.getElementById('pd-specs-body');
  if (specsTable && product.specs) {
    specsTable.innerHTML = Object.entries(product.specs)
      .map(([k, v]) => `<tr><td class="spec-key">${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>`)
      .join('');
  }

  // Seller — may be null if public.users has no row; fetch separately as fallback
  let seller = product.seller;
  if (!seller && product.seller_id) {
    seller = await DB.users.get(product.seller_id);
  }
  if (seller) {
    const sellerLink = document.querySelector('.seller-preview');
    if (sellerLink) sellerLink.href = `user/index.html?id=${seller.id}`;

    const spAvatar = document.getElementById('pd-sp-avatar');
    if (spAvatar) {
      spAvatar.src = seller.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(seller.name)}`;
      spAvatar.alt = seller.name;
    }
    setEl('pd-sp-name', seller.name);
    setEl('pd-sp-rating', `${seller.rating || 0} · ${seller.sales_count || 0} sales`);
    setEl('pd-seller-location', seller.location);
    setEl('pd-seller-response', seller.response_time || '< 1 hour');
  }

  // Message button
  const msgBtn = document.getElementById('pd-message-btn');
  if (msgBtn) {
    msgBtn.addEventListener('click', async () => {
      const profile = Auth.getProfile();
      if (!profile) { AuthModal.open('login'); return; }
      if (profile.id === product.seller_id) { showToast("You can't message yourself.", 'warning'); return; }
      // Navigate to messages page with context
      window.location.href = `user/messages.html?with=${product.seller_id}&product=${product.id}`;
    });
  }

  // Save/Favorite button
  const saveBtn = document.getElementById('pd-save-btn');
  if (saveBtn) {
    const profile = Auth.getProfile();
    if (profile) {
      const isFav = await DB.favorites.check(profile.id, product.id);
      saveBtn.classList.toggle('saved', isFav);
    }
    saveBtn.dataset.id = product.id;
    saveBtn.addEventListener('click', async () => {
      const p2 = Auth.getProfile();
      if (!p2) { AuthModal.open('login'); return; }
      const added = await DB.favorites.toggle(p2.id, product.id);
      saveBtn.classList.toggle('saved', added);
      showToast(added ? 'Saved to favorites' : 'Removed from favorites', added ? 'success' : 'info');
    });
  }

  // Report button
  const reportBtn = document.getElementById('pd-report-btn');
  if (reportBtn) {
    reportBtn.addEventListener('click', async () => {
      const profile = Auth.getProfile();
      if (!profile) { AuthModal.open('login'); return; }
      const reason = prompt('Reason for reporting this listing:\n(e.g., spam, scam, inappropriate content)');
      if (!reason) return;
      await DB.reports.submit({ reporterId: profile.id, productId: product.id, reason });
      showToast('Report submitted. Our team will review it.', 'success');
    });
  }

  // ── Offer & Cart buttons ──────────────────────────────────────
  const offerBtn    = document.getElementById('pd-offer-btn');
  const cartBtn     = document.getElementById('pd-cart-btn');
  const cartQtyWrap = document.getElementById('cart-quantity-wrap');
  const cartQtyInput = document.getElementById('cart-quantity-input');
  const offerModal  = document.getElementById('offer-modal');
  const offerPriceEl = document.getElementById('offer-listed-price');
  const isOwnListing = Auth.getUser()?.id === product.seller_id;

  if (isOwnListing) {
    if (offerBtn) offerBtn.style.display = 'none';
  }
  if (cartQtyInput && canAddToCart) {
    cartQtyInput.max = String(quantityInfo.quantity);
    cartQtyInput.value = '1';
  }
  if (cartQtyWrap) cartQtyWrap.style.display = canAddToCart ? '' : 'none';
  if (cartBtn) {
    cartBtn.style.display = canAddToCart ? '' : 'none';
    cartBtn.disabled = !canAddToCart;
  }
  if (offerPriceEl) offerPriceEl.textContent = formatPrice(product.price);

  if (offerBtn) {
    offerBtn.addEventListener('click', () => {
      const p = Auth.getProfile();
      if (!p) { AuthModal.open('login'); return; }
      if (isOwnListing) { showToast("You can't make an offer on your own listing.", 'warning'); return; }
      offerModal?.classList.add('open');
    });
  }
  document.getElementById('offer-cancel-btn')?.addEventListener('click', () => offerModal?.classList.remove('open'));
  offerModal?.addEventListener('click', e => { if (e.target === offerModal) offerModal.classList.remove('open'); });

  document.getElementById('offer-submit-btn')?.addEventListener('click', async () => {
    const p = Auth.getProfile();
    if (!p) { AuthModal.open('login'); return; }
    const amount = parseFloat(document.getElementById('offer-amount-input')?.value);
    if (!amount || amount <= 0) { showToast('Please enter a valid offer amount.', 'warning'); return; }
    const submitBtn = document.getElementById('offer-submit-btn');
    submitBtn.disabled = true; submitBtn.textContent = 'Sending…';
    const result = await DB.offers.send({
      productId: product.id, buyerId: p.id, sellerId: product.seller_id,
      amount, note: document.getElementById('offer-note-input')?.value || '',
      buyerName: p.name || p.email, buyerEmail: p.email || '',
      sellerName: seller?.name || seller?.email || 'Seller', sellerEmail: seller?.email || '',
    });
    submitBtn.disabled = false; submitBtn.textContent = 'Send Offer';
    if (result) {
      offerModal?.classList.remove('open');
      if (document.getElementById('offer-amount-input')) document.getElementById('offer-amount-input').value = '';
      if (document.getElementById('offer-note-input')) document.getElementById('offer-note-input').value = '';
      showToast('Offer sent! The seller will respond soon.', 'success');
    } else {
      showToast('Failed to send offer. Please try again.', 'error');
    }
  });

  if (cartBtn) {
    cartBtn.addEventListener('click', async () => {
      if (!canAddToCart) return;
      const p = Auth.getProfile();
      if (!p) { AuthModal.open('login'); return; }
      if (isOwnListing) { showToast("You can't add your own listing to cart.", 'warning'); return; }
      const selectedQuantity = Math.min(
        quantityInfo.quantity,
        Math.max(1, parseInt(cartQtyInput?.value, 10) || 1)
      );
      const orig = cartBtn.textContent;
      cartBtn.disabled = true; cartBtn.textContent = 'Adding…';
      const result = await DB.cart.add(p.id, product.id, selectedQuantity, p.name || p.email, p.email || '');
      cartBtn.disabled = false;
      if (result !== undefined && result !== null) {
        cartBtn.textContent = '✓ Added to Cart';
        cartBtn.style.cssText = 'background:var(--success,#22c55e);color:#fff;border:none;cursor:default';
        showToast('Added to cart!', 'success');
      } else {
        cartBtn.textContent = orig;
        showToast('Already in your cart.', 'info');
      }
    });
  }

  // Load reviews
  if (seller) {
    const reviews = await DB.reviews.getBySeller(seller.id);
    const reviewContainer = document.getElementById('seller-reviews');
    if (reviewContainer && reviews.length) {
      reviewContainer.innerHTML = reviews.map(r => `
        <div class="review-card">
          <div class="flex items-center gap-3 mb-2">
            <img src="${escapeHtml(r.reviewer?.avatar_url || 'https://api.dicebear.com/7.x/initials/svg?seed=user')}"
                 class="avatar avatar-sm" alt="${escapeHtml(r.reviewer?.name || 'User')}">
            <div>
              <div style="font-weight:600;font-size:var(--text-sm)">${escapeHtml(r.reviewer?.name || 'Buyer')}</div>
              <div class="stars" style="font-size:12px">${'★'.repeat(r.rating)}${'☆'.repeat(5-r.rating)}</div>
            </div>
            <span style="font-size:var(--text-xs);color:var(--text-muted);margin-left:auto">${timeAgo(r.created_at)}</span>
          </div>
          ${r.comment ? `<p style="font-size:var(--text-sm);color:var(--text-secondary);line-height:1.6">${escapeHtml(r.comment)}</p>` : ''}
        </div>`).join('');
    }
  }

  // Page title
  document.title = product.title + ' — Nexpeer';
}

function showProductError(msg) {
  const c = document.querySelector('.product-detail-page');
  if (!c) return;
  c.innerHTML = `
    <div class="container" style="text-align:center;padding:8rem 2rem">
      <div style="font-size:4rem;margin-bottom:1rem">😕</div>
      <h2 style="margin-bottom:.5rem">Listing Not Found</h2>
      <p style="color:var(--text-secondary);margin-bottom:2rem">${escapeHtml(msg)}</p>
      <a href="index.html" class="btn btn-primary">Browse All Listings</a>
    </div>`;
}

function showProductSkeleton() {
  // Optionally add skeleton classes; product HTML already has placeholders
}

/* ════════════════════════════════════════════════════════════
   ADD PRODUCT PAGE
════════════════════════════════════════════════════════════ */
async function initAddProduct() {
  const form = document.querySelector('.add-product-form');
  if (!form) return;

  // NOTE: Do NOT return early here based on auth state — the submit listener
  // must always be attached so the button works even if auth resolves later.
  // Auth is checked inside the submit handler instead.

  // Populate categories — cache in closure so submit handler can resolve text names.
  let cats = [];
  const catSelect = form.querySelector('select[name="category"]');
  if (catSelect) {
    try {
      const catTimeout = new Promise(resolve => setTimeout(() => resolve([]), 5000));
      cats = await Promise.race([DB.categories.getAll(), catTimeout]);
      if (cats.length) {
        catSelect.innerHTML = '<option value="">Select a category</option>' +
          cats.map(c => `<option value="${c.id}">${escapeHtml(c.icon || '')} ${escapeHtml(c.name)}</option>`).join('');
      } else {
        // DB empty — keep hardcoded fallback but with name-as-value so lookup still works
        catSelect.innerHTML = '<option value="" disabled selected>Select a category</option>' +
          ['Mobiles','Electronics','Gaming','Cars','Home & Living','Fashion','Books','Sports','Other']
          .map(n => `<option value="${n}">${n}</option>`).join('');
      }
    } catch (_) { /* leave HTML options in place */ }
  }

  // Condition options (static)
  const condSelect = form.querySelector('select[name="condition"]');
  if (condSelect) {
    condSelect.innerHTML = ['New','Like New','Excellent','Good','Fair']
      .map(c => `<option value="${c}">${c}</option>`).join('');
  }

  // ── Edit mode: pre-fill form if ?edit=<id> in URL ──────────────────
  const editId = new URLSearchParams(window.location.search).get('edit');
  let existingProduct = null;
  if (editId) {
    const titleEl = document.querySelector('.section-title');
    if (titleEl) titleEl.textContent = 'Edit Your Listing';
    const subEl = document.querySelector('.section-subtitle');
    if (subEl) subEl.textContent = 'Update the details below. Your listing will return to pending review after saving.';
    const reviewNote = document.querySelector('.form-note');
    if (reviewNote) reviewNote.style.display = 'none';
    const submitBtn = form.querySelector('[type="submit"]');
    if (submitBtn) submitBtn.innerHTML = 'Save Changes <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>';

    existingProduct = await DB.products.get(editId);
    if (existingProduct) {
      const setVal = (name, val) => { const el = form.querySelector(`[name="${name}"]`); if (el && val != null) el.value = val; };
      setVal('title',       existingProduct.title);
      setVal('description', existingProduct.description);
      setVal('price',       existingProduct.price);
      setVal('quantity',    existingProduct.quantity || 1);
      setVal('condition',   existingProduct.condition);
      setVal('location',    existingProduct.location);
      // Set category: try numeric ID first (DB-loaded options), then name text match
      if (catSelect) {
        if (existingProduct.category_id) catSelect.value = existingProduct.category_id;
        if (!catSelect.value && existingProduct.category) {
          for (const opt of catSelect.options) {
            if (opt.text.trim().toLowerCase().includes(existingProduct.category.toLowerCase())) {
              catSelect.value = opt.value;
              break;
            }
          }
        }
      }

      // Show existing images in the preview area with a remove button each
      const existingImgs = existingProduct.images || (existingProduct.image ? [{ url: existingProduct.image }] : []);
      if (existingImgs.length) {
        const preview = form.querySelector('.upload-previews');
        if (preview) {
          preview.innerHTML = '';
          existingImgs.forEach((img, idx) => {
            const url = img.url || img.image_url || '';
            if (!url) return;
            const wrap = document.createElement('div');
            wrap.className = 'upload-preview-item';
            wrap.dataset.existingUrl = url;
            wrap.innerHTML = `
              <img src="${escapeHtml(url)}" alt="Photo ${idx + 1}" style="width:100%;height:100%;object-fit:cover">
              <button class="upload-remove-btn" type="button" aria-label="Remove existing">✕</button>
              ${idx === 0 ? '<span class="upload-primary-badge">Cover</span>' : ''}
            `;
            wrap.querySelector('.upload-remove-btn').addEventListener('click', () => wrap.remove());
            preview.appendChild(wrap);
          });
        }
      }
    }
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    console.log('FORM SUBMIT triggered');

    // Use locally cached user — avoids a network round-trip that can hang
    const sessionUser = Auth.getUser();
    if (!sessionUser) {
      AuthModal.open('login');
      showToast('You must be logged in to submit a listing.', 'error');
      return;
    }

    const btn    = form.querySelector('[type="submit"]');
    const orig   = btn.innerHTML;
    const errDiv = document.getElementById('submit-error');
    const showErr = msg => {
      if (errDiv) { errDiv.textContent = msg; errDiv.style.display = 'block'; errDiv.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      showToast(msg, 'error');
    };
    if (errDiv) errDiv.style.display = 'none';

    // Loading state
    btn.innerHTML = `<svg class="spin" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg> Submitting…`;
    btn.disabled = true;

    let submitted = false;
    try {
      const fd          = new FormData(form);
      const title       = fd.get('title')?.trim();
      const description = fd.get('description')?.trim() || '';
      const price       = parseFloat(fd.get('price'));
      const quantity    = Math.max(1, parseInt(fd.get('quantity'), 10) || 1);
      const condition   = fd.get('condition') || 'Good';
      const location    = fd.get('location')?.trim() || '';
      const categoryRaw = fd.get('category');
      let   categoryId  = null;
      if (categoryRaw) {
        const asInt = parseInt(categoryRaw, 10);
        if (!isNaN(asInt)) {
          categoryId = asInt;               // DB-loaded option (numeric ID)
        } else {
          // Fallback: look up by name from cached cats list
          const match = cats.find(c => c.name.toLowerCase() === categoryRaw.toLowerCase());
          if (match) categoryId = match.id;
          else console.warn('[initAddProduct] Category not resolved:', categoryRaw);
        }
      }

      if (!title || !price) {
        showErr('Please fill in all required fields (title and price).');
        return;
      }

      // ── EDIT MODE: PATCH existing product ────────────────────────────────
      if (editId) {
        let accessToken = null;
        try {
          const stored = localStorage.getItem('sb-mvxaocebjvrlszcevqir-auth-token');
          if (stored) accessToken = JSON.parse(stored)?.access_token;
        } catch (_) {}
        if (!accessToken) {
          try {
            const { data: { session } } = await Promise.race([
              supabase.auth.getSession(),
              new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 5000)),
            ]);
            accessToken = session?.access_token;
          } catch (_) {}
        }
        if (!accessToken) { showErr('Your session has expired. Please sign in again.'); AuthModal.open('login'); return; }

        const ANON_KEY_E = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im12eGFvY2VianZybHN6Y2V2cWlyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU4MTYxNDksImV4cCI6MjA5MTM5MjE0OX0.XnI_C6CqYms2kbxo-63qLAyWutwf97wCgaxEQnvwiS4';
        const BASE_E     = 'https://mvxaocebjvrlszcevqir.supabase.co';
        const AUTH_E     = { 'apikey': ANON_KEY_E, 'Authorization': `Bearer ${accessToken}` };

        const patchRes = await fetch(`${BASE_E}/rest/v1/products?id=eq.${editId}`, {
          method: 'PATCH',
          headers: { ...AUTH_E, 'Content-Type': 'application/json', 'Prefer': 'return=minimal' },
          body: JSON.stringify({ title, description, price: Number(price), quantity, condition, location, category_id: categoryId, status: 'pending', updated_at: new Date().toISOString() }),
        });
        if (!patchRes.ok) {
          const errJson = await patchRes.json().catch(() => ({}));
          showErr(errJson.message || `Update failed (${patchRes.status}). Please try again.`);
          return;
        }
        submitted = true;

        // Delete images the user removed (those no longer in .upload-previews)
        if (existingProduct?.images?.length) {
          const keptUrls = new Set(
            Array.from(form.querySelectorAll('.upload-preview-item[data-existing-url]'))
              .map(el => el.dataset.existingUrl)
          );
          const removedUrls = existingProduct.images
            .map(i => i.url || i.image_url || '')
            .filter(u => u && !keptUrls.has(u));
          for (const url of removedUrls) {
            await fetch(
              `${BASE_E}/rest/v1/product_images?product_id=eq.${editId}&image_url=eq.${encodeURIComponent(url)}`,
              { method: 'DELETE', headers: AUTH_E }
            );
          }
        }

        // Upload any newly selected photos
        const photoInputE = document.getElementById('photo-input');
        if (photoInputE?.files?.length) {
          const files = Array.from(photoInputE.files).slice(0, 10);
          for (let i = 0; i < files.length; i++) {
            btn.innerHTML = `⬆ Uploading photos (${i+1}/${files.length})…`;
            const file = files[i];
            const ext  = (file.name.split('.').pop() || 'jpg').toLowerCase();
            const path = `${sessionUser.id}/${editId}/${Date.now()}-${i}.${ext}`;
            try {
              const upRes = await fetch(`${BASE_E}/storage/v1/object/product-images/${path}`, {
                method: 'POST',
                headers: { ...AUTH_E, 'Content-Type': file.type || 'application/octet-stream', 'x-upsert': 'true' },
                body: file,
              });
              if (upRes.ok) {
                const publicUrl = `${BASE_E}/storage/v1/object/public/product-images/${path}`;
                await fetch(`${BASE_E}/rest/v1/product_images`, {
                  method: 'POST',
                  headers: { ...AUTH_E, 'Content-Type': 'application/json', 'Prefer': 'return=minimal' },
                  body: JSON.stringify({ product_id: editId, image_url: publicUrl }),
                });
              }
            } catch (_) {}
          }
        }

        btn.innerHTML = '✓ Changes Saved!';
        btn.style.background = '#059669';
        showToast('Your listing has been updated and is pending review.', 'success');
        setTimeout(() => { window.location.href = '../user/index.html'; }, 2000);
        return;
      }
      // ── END EDIT MODE ───────────────────────────────────────────────────

      // Step 1: Ensure user row exists in public.users (fixes FK constraint).
      // Race with a 5s timeout — an idle connection after ~60s of inactivity can
      // silently stall the upsert, freezing the button permanently.
      try {
        await Promise.race([
          supabase.from('users').upsert({
            id:    sessionUser.id,
            name:  sessionUser.user_metadata?.name || sessionUser.email || 'Unknown',
            email: sessionUser.email,
            role:  sessionUser.user_metadata?.role  || 'user',
          }, { onConflict: 'id', ignoreDuplicates: true }),
          new Promise(resolve => setTimeout(resolve, 5000)),
        ]);
      } catch (_) { /* non-blocking */ }

      const payload = {
        title,
        description,
        price:       Number(price),
        quantity,
        condition,
        location,
        category_id: categoryId,
        seller_id:   sessionUser.id,
        status:      'pending',
      };
      console.log('USER ID:', sessionUser.id);
      console.log('Sending to Supabase:', payload);

      // Step 2: Insert via native fetch + AbortController.
      // This ACTUALLY cancels the request on timeout — unlike Promise.race which
      // only stops waiting while leaving the Supabase client fetch running in the
      // background, blocking every future request through the same stale connection.
      //
      // We also read the access token directly from localStorage so we never touch
      // supabase.auth.getSession() which can hang during an internal token refresh.
      let accessToken = null;
      try {
        const stored = localStorage.getItem(
          'sb-mvxaocebjvrlszcevqir-auth-token'
        );
        if (stored) accessToken = JSON.parse(stored)?.access_token;
      } catch (_) {}
      // Fallback: try the SDK (with hard timeout)
      if (!accessToken) {
        try {
          const { data: { session } } = await Promise.race([
            supabase.auth.getSession(),
            new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 5000)),
          ]);
          accessToken = session?.access_token;
        } catch (_) {}
      }
      if (!accessToken) {
        showErr('Your session has expired. Please sign in again.');
        AuthModal.open('login');
        return;
      }

      const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im12eGFvY2VianZybHN6Y2V2cWlyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU4MTYxNDksImV4cCI6MjA5MTM5MjE0OX0.XnI_C6CqYms2kbxo-63qLAyWutwf97wCgaxEQnvwiS4';
      const BASE     = 'https://mvxaocebjvrlszcevqir.supabase.co';
      const AUTH_HDR = { 'apikey': ANON_KEY, 'Authorization': `Bearer ${accessToken}` };

      // Step 2: Insert product — use return=representation so we get the id back directly.
      const abortCtrl = new AbortController();
      const abortTimer = setTimeout(() => abortCtrl.abort(), 20000);
      let insertResponse;
      try {
        insertResponse = await fetch(`${BASE}/rest/v1/products`, {
          method: 'POST',
          signal: abortCtrl.signal,
          headers: { ...AUTH_HDR, 'Content-Type': 'application/json', 'Prefer': 'return=representation' },
          body: JSON.stringify(payload),
        });
        clearTimeout(abortTimer);
      } catch (fetchErr) {
        clearTimeout(abortTimer);
        if (fetchErr.name === 'AbortError') {
          showErr('Request timed out. Please try submitting again.');
        } else {
          showErr(fetchErr.message || 'Network error. Please check your connection.');
        }
        return;
      }

      if (!insertResponse.ok) {
        const errJson = await insertResponse.json().catch(() => ({}));
        console.error('Product insert failed:', insertResponse.status, errJson);
        showErr(errJson.message || `Submit failed (${insertResponse.status}). Please try again.`);
        return;
      }

      // Parse the new product id directly from the insert response — no second fetch needed.
      const insertedRows = await insertResponse.json().catch(() => []);
      const newProductId = insertedRows?.[0]?.id || null;
      console.log('Inserted product id:', newProductId);

      // Insert succeeded.
      submitted = true;

      // Step 3: Upload images and save URLs to product_images.
      const photoInput = document.getElementById('photo-input');
      if (newProductId && photoInput?.files?.length) {
        const files = Array.from(photoInput.files).slice(0, 10);
        btn.innerHTML = `⬆ Uploading photos (0/${files.length})…`;

        for (let i = 0; i < files.length; i++) {
          btn.innerHTML = `⬆ Uploading photos (${i + 1}/${files.length})…`;
          const file     = files[i];
          const ext      = (file.name.split('.').pop() || 'jpg').toLowerCase();
          const fileName = `${Date.now()}-${i}.${ext}`;
          const path     = `${sessionUser.id}/${newProductId}/${fileName}`;

          try {
            // 3a. Upload file to Supabase Storage via native fetch + AbortController.
            const upAbort = new AbortController();
            const upTimer = setTimeout(() => upAbort.abort(), 30000);
            const upRes = await fetch(
              `${BASE}/storage/v1/object/product-images/${path}`,
              {
                method:  'POST',
                signal:  upAbort.signal,
                headers: { ...AUTH_HDR, 'Content-Type': file.type || 'application/octet-stream', 'x-upsert': 'true' },
                body:    file,
              }
            );
            clearTimeout(upTimer);

            if (!upRes.ok) {
              const upErr = await upRes.json().catch(() => ({}));
              console.warn(`Image ${i+1} storage upload failed (${upRes.status}):`, upErr);
              showToast(`Photo ${i+1} failed to upload: ${upErr.error || upRes.status}`, 'error');
              continue;
            }

            // 3b. Public URL — deterministic, no extra request.
            const publicUrl = `${BASE}/storage/v1/object/public/product-images/${path}`;
            console.log(`Image ${i+1} stored → ${publicUrl}`);

            // 3c. Save URL in product_images table.
            const dbRes = await fetch(`${BASE}/rest/v1/product_images`, {
              method:  'POST',
              headers: { ...AUTH_HDR, 'Content-Type': 'application/json', 'Prefer': 'return=minimal' },
              body:    JSON.stringify({ product_id: newProductId, image_url: publicUrl }),
            });
            if (dbRes.ok) {
              console.log(`Image ${i+1} saved to product_images ✓`);
            } else {
              const dbErr = await dbRes.json().catch(() => ({}));
              console.warn(`Image ${i+1} DB insert failed (${dbRes.status}):`, dbErr);
              showToast(`Photo ${i+1} saved to storage but DB record failed: ${dbErr.message || dbRes.status}`, 'error');
            }
          } catch (upEx) {
            console.warn(`Image ${i+1} exception:`, upEx);
          }
        }
      }

      btn.innerHTML = '✓ Listing Submitted for Review!';
      btn.style.background = '#059669';
      showToast('Your listing has been submitted and is awaiting review.', 'success');
      setTimeout(() => { window.location.href = '../user/index.html'; }, 2000);

    } catch (err) {
      console.error('Submit listing error (unexpected):', err);
      showErr(err.message || 'An unexpected error occurred.');
    } finally {
      if (!submitted) {
        btn.innerHTML = orig;
        btn.disabled = false;
      }
    }
  });
}

/* ════════════════════════════════════════════════════════════
   USER PROFILE PAGE
════════════════════════════════════════════════════════════ */
async function initProfile() {
  const page = document.querySelector('.profile-page');
  if (!page) return;

  // Determine whose profile to show
  const urlId     = new URLSearchParams(window.location.search).get('id');
  const myProfile = Auth.getProfile();
  // Fall back to the auth user id when the DB profile row is unavailable
  // (e.g. RLS not yet configured) so the page never wrongly redirects home.
  const profileId = urlId || myProfile?.id || Auth.getUser()?.id;
  if (!profileId) {
    // Not logged in and no ID: redirect
    window.location.href = '../index.html';
    return;
  }

  const isOwn = (Auth.getUser()?.id === profileId);

  // Load profile data from DB; if RLS blocks the read, fall back to auth
  // user_metadata so own profile page never shows "User not found".
  let user = await DB.users.get(profileId);
  if (!user && isOwn) {
    const meta = Auth.getUser()?.user_metadata;
    user = {
      id:         profileId,
      name:       meta?.name    || Auth.getUser()?.email || 'Unknown',
      email:      Auth.getUser()?.email || '',
      location:   meta?.location || '',
      avatar_url: '',
      rating:     0,
      sales_count: 0,
      about:      '',
      response_time: '< 1 hour',
      created_at: Auth.getUser()?.created_at || new Date().toISOString()
    };
  }
  if (!user) {
    page.innerHTML = '<div class="container" style="padding:4rem;text-align:center"><h2>User not found</h2></div>';
    return;
  }

  // Update DOM
  const setEl = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };

  document.getElementById('profile-avatar')?.setAttribute('src',
    user.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user.name)}`);
  setEl('profile-name', user.name);
  setEl('profile-rating', (user.rating || 0) + ' rating');
  setEl('profile-location', (user.location || 'Saudi Arabia'));
  setEl('profile-since', new Date(user.created_at).getFullYear());
  setEl('profile-sales', user.sales_count || 0);
  setEl('profile-about', user.about || 'No bio yet.');
  setEl('profile-response', user.response_time || '< 1 hour');
  setEl('profile-response-rate', user.response_time || '< 1 hour');

  // Load their listings
  const products = await DB.products.getBySeller(profileId);
  const activeProducts = products.filter(p => p.status === 'approved');
  setEl('profile-listings', activeProducts.length);

  const grid = document.getElementById('profile-listings-grid');
  if (grid) {
    grid.innerHTML = products.length
      ? products.map(p => {
        const quantityInfo = getQuantityInfo(p);
        return `
          <a href="../product-details.html?id=${escapeHtml(p.id)}" class="product-card ${p.status !== 'approved' ? 'product-card-pending' : ''}">
            <div class="product-image">
              <img src="${escapeHtml(p.image || 'https://placehold.co/600x400?text=No+Image')}"
                   alt="${escapeHtml(p.title)}" loading="lazy"
                   onerror="this.src='https://placehold.co/600x400?text=No+Image'">
              ${p.status === 'pending' ? '<span class="product-badge" style="background:#F59E0B">Pending Review</span>' : ''}
              ${p.status === 'rejected' ? '<span class="product-badge" style="background:#EF4444">Rejected</span>' : ''}
            </div>
            <div class="product-info">
              <h3 class="product-title">${escapeHtml(p.title)}</h3>
              <div class="product-price">${formatPrice(p.price)}</div>
              <div class="product-meta"><span>${escapeHtml(p.location)}</span><span class="product-condition">${escapeHtml(p.condition)}</span></div>
              <div class="product-card-quantity ${quantityInfo.className}">${quantityInfo.text}</div>
              ${isOwn ? `
                <div class="product-actions mt-2" style="display:flex;gap:8px">
                  <button class="btn btn-sm btn-outline" onclick="event.preventDefault();editProduct('${p.id}')">Edit</button>
                  <button class="btn btn-sm" style="background:var(--danger);color:#fff" onclick="event.preventDefault();deleteProduct('${p.id}',this)">Delete</button>
                </div>` : ''}
            </div>
          </a>`;
      }).join('')
      : `<div class="empty-state" style="grid-column:1/-1">
           <div class="empty-icon">📦</div>
           <h3>No listings yet</h3>
           ${isOwn ? '<a href="add-product.html" class="btn btn-primary mt-4">Add Your First Listing</a>' : ''}
         </div>`;
  }

  // Reviews
  const reviews = await DB.reviews.getBySeller(profileId);
  setEl('profile-reviews', reviews.length);
  const reviewsContainer = document.getElementById('profile-reviews-list');
  if (reviewsContainer) {
    reviewsContainer.innerHTML = reviews.length
      ? reviews.map(r => `
          <div class="review-card">
            <div class="flex items-center gap-3 mb-2">
              <img src="${escapeHtml(r.reviewer?.avatar_url || 'https://api.dicebear.com/7.x/initials/svg?seed=u')}"
                   class="avatar avatar-sm" alt="${escapeHtml(r.reviewer?.name||'User')}">
              <div>
                <div style="font-weight:600;font-size:var(--text-sm)">${escapeHtml(r.reviewer?.name||'Buyer')}</div>
                <div class="stars" style="font-size:12px">${'★'.repeat(r.rating)}${'☆'.repeat(5-r.rating)}</div>
              </div>
              <span style="font-size:var(--text-xs);color:var(--text-muted);margin-left:auto">${timeAgo(r.created_at)}</span>
            </div>
            ${r.comment ? `<p style="font-size:var(--text-sm);color:var(--text-secondary)">${escapeHtml(r.comment)}</p>` : ''}
          </div>`).join('')
      : '<p style="color:var(--text-muted);font-size:var(--text-sm)">No reviews yet.</p>';
  }

  // Edit profile section (owner only)
  const editSection = document.getElementById('edit-profile-section');
  if (editSection && isOwn) {
    editSection.style.display = '';
    // Show avatar edit button too
    const avatarEditBtn = document.getElementById('avatar-edit-btn');
    if (avatarEditBtn) avatarEditBtn.style.display = 'flex';
    const editForm = document.getElementById('edit-profile-form');
    if (editForm) {
      // Pre-fill
      editForm.querySelector('[name="name"]')?.setAttribute('value', user.name);
      editForm.querySelector('[name="location"]')?.setAttribute('value', user.location || '');
      editForm.querySelector('[name="about"]') && (editForm.querySelector('[name="about"]').value = user.about || '');
      editForm.querySelector('[name="response_time"]')?.setAttribute('value', user.response_time || '');

      editForm.addEventListener('submit', async e => {
        e.preventDefault();
        const btn  = editForm.querySelector('[type="submit"]');
        btn.textContent = 'Saving…'; btn.disabled = true;
        const fd  = new FormData(editForm);
        const upd = { name: fd.get('name'), location: fd.get('location'), about: fd.get('about'), response_time: fd.get('response_time') };
        const result = await DB.users.update(profileId, upd);
        if (result) {
          showToast('Profile updated!', 'success');
          setEl('profile-name', result.name);
          setEl('profile-location', result.location);
        }
        btn.textContent = 'Save Changes'; btn.disabled = false;
      });

      // Avatar upload
      const avatarInput = document.getElementById('avatar-input');
      if (avatarInput) {
        avatarInput.addEventListener('change', async () => {
          if (!avatarInput.files[0]) return;
          showToast('Uploading avatar…', 'info');
          const url = await DB.users.uploadAvatar(avatarInput.files[0], profileId);
          if (url) {
            document.getElementById('profile-avatar')?.setAttribute('src', url);
            document.querySelectorAll('[data-auth-avatar]').forEach(el => el.src = url);
            showToast('Avatar updated!', 'success');
          }
        });
      }
    }
  }

  document.title = user.name + ' — Nexpeer';

  if (isOwn) {
    await initProfileOffers(profileId);
    await initProfileOrders(profileId);
  }
}

/* ════════ CART PAGE ════════════════════════════════════════
   Runs on user/cart.html
════════════════════════════════════════════════════════════ */
async function initCart() {
  const profile = Auth.getProfile();
  if (!profile) { AuthModal.open('login'); return; }

  const itemsList   = document.getElementById('cart-items-list');
  const summaryBox  = document.getElementById('cart-summary');
  const countEl     = document.getElementById('cart-item-count');
  const subtotalEl  = document.getElementById('cart-subtotal');
  const totalEl     = document.getElementById('cart-total');
  const checkoutBtn = document.getElementById('cart-checkout-btn');

  if (!itemsList) return;
  itemsList.innerHTML = '<p style="color:var(--text-muted)">Loading cart…</p>';

  const items = await DB.cart.getItems(profile.id);

  if (!items.length) {
    itemsList.innerHTML = '<p style="color:var(--text-muted);text-align:center;padding:2rem">Your cart is empty. <a href="../index.html">Browse listings</a></p>';
    if (summaryBox) summaryBox.style.display = 'none';
    return;
  }

  const subtotal = items.reduce((sum, i) => {
    const price = Number(i.product?.price) || 0;
    const quantity = Math.max(1, Number(i.quantity || 1));
    return sum + (price * quantity);
  }, 0);
  if (countEl)    countEl.textContent    = items.reduce((sum, item) => sum + Math.max(1, Number(item.quantity || 1)), 0);
  if (subtotalEl) subtotalEl.textContent = formatPrice(subtotal);
  if (totalEl)    totalEl.textContent    = formatPrice(subtotal);
  if (summaryBox) summaryBox.style.display = '';

  itemsList.innerHTML = items.map(item => {
    const p   = item.product || {};
    const price = Number(p.price) || 0;
    const quantity = Math.max(1, Number(item.quantity || 1));
    const img = p.images?.[0]?.image_url || 'https://api.dicebear.com/7.x/shapes/svg?seed=' + p.id;
    return `
      <div class="cart-item" id="cart-item-${item.id}" style="display:flex;gap:1rem;align-items:center;padding:1rem;border:1px solid var(--border);border-radius:var(--radius-md);margin-bottom:1rem;background:var(--surface)">
        <img src="${escapeHtml(img)}" alt="${escapeHtml(p.title||'Item')}" style="width:80px;height:80px;object-fit:cover;border-radius:var(--radius-sm);flex-shrink:0">
        <div style="flex:1;min-width:0">
          <div style="font-weight:600;margin-bottom:.25rem">${escapeHtml(p.title || 'Untitled')}</div>
          <div style="color:var(--text-muted);font-size:var(--text-sm)">${escapeHtml(p.condition || '')} &bull; ${escapeHtml(p.location || '')}</div>
          <div style="font-weight:700;color:var(--primary);margin-top:.25rem">${formatPrice(price)} × ${quantity}</div>
        </div>
        <button onclick="removeCartItem(this,'${item.id}','${p.id}')" style="background:none;border:none;cursor:pointer;color:var(--text-muted);font-size:1.25rem" title="Remove">&times;</button>
      </div>`;
  }).join('');

  if (checkoutBtn) {
    checkoutBtn.addEventListener('click', async () => {
      checkoutBtn.disabled = true; checkoutBtn.textContent = 'Processing…';
      const orderItems = items.map(i => ({
        productId: i.product_id,
        sellerId: i.product?.seller_id,
        price: Number(i.product?.price) || 0,
        quantity: Math.max(1, Number(i.quantity || 1)),
        productQuantity: Number(i.product?.quantity),
      }));
      const order = await DB.orders.checkout({
        buyerId: profile.id, items: orderItems,
        buyerName: profile.name || profile.email, buyerEmail: profile.email || '',
      });
      checkoutBtn.disabled = false; checkoutBtn.textContent = 'Place Order & Hold in Escrow';
      if (order) {
        showToast('Order placed! Funds held in escrow.', 'success');
        setTimeout(() => { window.location.href = 'index.html'; }, 1500);
      } else {
        showToast('Checkout failed. Please try again.', 'error');
      }
    });
  }
}

window.removeCartItem = async function(btn, itemId, productId) {
  const profile = Auth.getProfile();
  if (!profile) return;
  btn.disabled = true;
  const ok = await DB.cart.remove(profile.id, productId);
  if (ok !== false) {
    document.getElementById('cart-item-' + itemId)?.remove();
    showToast('Item removed from cart.', 'info');
    const remaining = document.querySelectorAll('[id^="cart-item-"]').length;
    if (!remaining) {
      const itemsList = document.getElementById('cart-items-list');
      if (itemsList) itemsList.innerHTML = '<p style="color:var(--text-muted);text-align:center;padding:2rem">Your cart is empty. <a href="../index.html">Browse listings</a></p>';
      const summaryBox = document.getElementById('cart-summary');
      if (summaryBox) summaryBox.style.display = 'none';
    }
  } else {
    btn.disabled = false;
  }
};

/* ════════ PROFILE OFFERS ════════════════════════════════════ */
async function initProfileOffers(userId) {
  const section = document.getElementById('profile-offers-section');
  if (!section) return;
  section.style.display = '';

  const [received, sent] = await Promise.all([
    DB.offers.getReceived(userId),
    DB.offers.getSent(userId),
  ]);

  const receivedList = document.getElementById('received-offers-list');
  const sentList     = document.getElementById('sent-offers-list');

  if (receivedList) {
    receivedList.innerHTML = received.length
      ? received.map(o => `
        <div class="offer-card" id="offer-${o.id}" style="border:1px solid var(--border);border-radius:var(--radius-md);padding:1rem;margin-bottom:.75rem;background:var(--surface)">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.5rem">
            <div>
              Someone offered <strong>${formatPrice(o.amount)}</strong>
              for <a href="../product-details.html?id=${o.product_id}">${escapeHtml(o.product?.title || 'listing')}</a>
            </div>
            <span class="badge ${o.status==='pending'?'badge-warning':o.status==='accepted'?'badge-success':'badge-muted'}">${o.status}</span>
          </div>
          ${o.note ? `<div style="color:var(--text-muted);font-size:var(--text-sm);margin-top:.5rem">${escapeHtml(o.note)}</div>` : ''}
          ${o.status === 'pending' ? `
            <div style="display:flex;gap:.5rem;margin-top:.75rem">
              <button onclick="respondOffer('${o.id}','accepted',this)" class="btn btn-primary btn-sm">Accept</button>
              <button onclick="respondOffer('${o.id}','rejected',this)" class="btn btn-outline btn-sm">Decline</button>
            </div>` : ''}
        </div>`).join('')
      : '<p style="color:var(--text-muted)">No offers received yet.</p>';
  }

  if (sentList) {
    sentList.innerHTML = sent.length
      ? sent.map(o => `
        <div class="offer-card" id="offer-sent-${o.id}" style="border:1px solid var(--border);border-radius:var(--radius-md);padding:1rem;margin-bottom:.75rem;background:var(--surface)">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.5rem">
            <div>
              You offered <strong>${formatPrice(o.amount)}</strong>
              for <a href="../product-details.html?id=${o.product_id}">${escapeHtml(o.product?.title || 'listing')}</a>
            </div>
            <span class="badge ${o.status==='pending'?'badge-warning':o.status==='accepted'?'badge-success':'badge-muted'}">${o.status}</span>
          </div>
          ${o.status === 'pending' ? `
            <div style="margin-top:.75rem">
              <button onclick="withdrawOffer('${o.id}',this)" class="btn btn-outline btn-sm">Withdraw</button>
            </div>` : ''}
        </div>`).join('')
      : '<p style="color:var(--text-muted)">No offers sent yet.</p>';
  }
}

window.respondOffer = async function(offerId, status, btn) {
  btn.disabled = true;
  const ok = await DB.offers.updateStatus(offerId, status);
  if (ok) {
    const card = document.getElementById('offer-' + offerId);
    if (card) {
      const badge = card.querySelector('.badge');
      if (badge) { badge.textContent = status; badge.className = 'badge ' + (status === 'accepted' ? 'badge-success' : 'badge-muted'); }
      card.querySelectorAll('button').forEach(b => b.remove());
    }
    showToast(status === 'accepted' ? 'Offer accepted!' : 'Offer declined.', status === 'accepted' ? 'success' : 'info');
  } else {
    btn.disabled = false;
    showToast('Failed to update offer.', 'error');
  }
};

window.withdrawOffer = async function(offerId, btn) {
  btn.disabled = true;
  const ok = await DB.offers.updateStatus(offerId, 'withdrawn');
  if (ok) {
    const card = document.getElementById('offer-sent-' + offerId);
    if (card) {
      const badge = card.querySelector('.badge');
      if (badge) { badge.textContent = 'withdrawn'; badge.className = 'badge badge-muted'; }
      card.querySelectorAll('button').forEach(b => b.remove());
    }
    showToast('Offer withdrawn.', 'info');
  } else {
    btn.disabled = false;
    showToast('Failed to withdraw offer.', 'error');
  }
};

/* ════════ PROFILE ORDERS ════════════════════════════════════ */
async function initProfileOrders(userId) {
  const section = document.getElementById('profile-orders-section');
  if (!section) return;
  section.style.display = '';

  const [buyerOrders, sellerOrders] = await Promise.all([
    DB.orders.getByBuyer(userId),
    DB.orders.getBySeller(userId),
  ]);
  const list   = document.getElementById('orders-list');
  if (!list) return;

  if (!buyerOrders.length && !sellerOrders.length) {
    list.innerHTML = '<p style="color:var(--text-muted)">No orders yet.</p>';
    return;
  }

  const renderOrder = (order, role) => {
    const esc    = order.escrow?.[0];
    const items  = order.items || [];
    const status = order.status;
    const statusClass = status === 'completed'
      ? 'badge-success'
      : status === 'cancelled'
        ? 'badge-muted'
        : status === 'shipped'
          ? 'badge-accent'
          : 'badge-warning';
    const actions = role === 'seller'
      ? status === 'pending'
        ? `<button onclick="sellerConfirmOrder('${order.id}',this)" class="btn btn-primary btn-sm">Confirm Order</button>
           <button onclick="sellerCancelOrder('${order.id}',this)" class="btn btn-outline btn-sm">Cancel</button>`
        : status === 'confirmed'
          ? `<button onclick="sellerShipOrder('${order.id}',this)" class="btn btn-primary btn-sm">Mark Shipped</button>`
          : ''
      : status === 'shipped'
        ? `<button onclick="markOrderReceived('${order.id}',this)" class="btn btn-primary btn-sm">Mark as Received</button>`
        : (status === 'pending' || status === 'confirmed')
          ? `<button onclick="cancelOrder('${order.id}',this)" class="btn btn-outline btn-sm">Cancel</button>`
          : '';
    return `
      <div class="order-card" id="order-${order.id}" style="border:1px solid var(--border);border-radius:var(--radius-md);padding:1rem;margin-bottom:1rem;background:var(--surface)">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.5rem;margin-bottom:.75rem">
          <span style="font-weight:600">${role === 'seller' ? 'Sale' : 'Order'} #${order.id.slice(0,8)}…</span>
          <span class="badge ${statusClass}">${status}</span>
        </div>
        <div style="color:var(--text-muted);font-size:var(--text-sm);margin-bottom:.5rem">${new Date(order.created_at).toLocaleDateString()}</div>
        <ul style="margin:0 0 .75rem;padding-left:1.25rem">
          ${items.map(i => {
            const price = Number(i.price) || 0;
            const quantity = Math.max(1, Number(i.quantity || 1));
            return `<li>${escapeHtml(i.product?.title || 'Item')} &mdash; ${formatPrice(price)}${quantity > 1 ? ` × ${quantity}` : ''}</li>`;
          }).join('')}
        </ul>
        <div style="font-weight:700">Total: ${formatPrice(Number(order.total_amount) || 0)}</div>
        ${esc ? `<div style="font-size:var(--text-sm);color:var(--text-muted);margin-top:.25rem">Escrow: ${esc.status}</div>` : ''}
        ${actions ? `<div style="display:flex;gap:.5rem;margin-top:.75rem;flex-wrap:wrap">${actions}</div>` : ''}
      </div>`;
  };

  list.innerHTML = `
    ${buyerOrders.length ? `<h3 style="font-size:var(--text-base);font-weight:700;margin:0 0 .75rem">Purchases</h3>${buyerOrders.map(order => renderOrder(order, 'buyer')).join('')}` : ''}
    ${sellerOrders.length ? `<h3 style="font-size:var(--text-base);font-weight:700;margin:1.5rem 0 .75rem">Sales</h3>${sellerOrders.map(order => renderOrder(order, 'seller')).join('')}` : ''}
  `;
}

function updateOrderCardStatus(orderId, status) {
  const card = document.getElementById('order-' + orderId);
  if (!card) return;
  const badge = card.querySelector('.badge');
  if (badge) {
    badge.textContent = status;
    badge.className = 'badge ' + (status === 'completed'
      ? 'badge-success'
      : status === 'cancelled'
        ? 'badge-muted'
        : status === 'shipped'
          ? 'badge-accent'
          : 'badge-warning');
  }
  card.querySelectorAll('button').forEach(b => b.remove());
}

window.sellerConfirmOrder = async function(orderId, btn) {
  btn.disabled = true;
  const ok = await DB.orders.updateStatus(orderId, 'confirmed');
  if (ok) {
    updateOrderCardStatus(orderId, 'confirmed');
    showToast('Order confirmed. Prepare it for shipping or pickup.', 'success');
  } else {
    btn.disabled = false;
    showToast('Failed to confirm order.', 'error');
  }
};

window.sellerShipOrder = async function(orderId, btn) {
  btn.disabled = true;
  const ok = await DB.orders.updateStatus(orderId, 'shipped');
  if (ok) {
    updateOrderCardStatus(orderId, 'shipped');
    showToast('Order marked as shipped.', 'success');
  } else {
    btn.disabled = false;
    showToast('Failed to update order.', 'error');
  }
};

window.sellerCancelOrder = async function(orderId, btn) {
  if (!confirm('Cancel this sale? The buyer will be refunded.')) return;
  btn.disabled = true;
  const ok = await DB.orders.updateStatus(orderId, 'cancelled');
  if (ok) {
    updateOrderCardStatus(orderId, 'cancelled');
    showToast('Sale cancelled. Refund initiated.', 'info');
  } else {
    btn.disabled = false;
    showToast('Failed to cancel order.', 'error');
  }
};

window.markOrderReceived = async function(orderId, btn) {
  btn.disabled = true;
  const ok = await DB.orders.updateStatus(orderId, 'completed');
  if (ok) {
    updateOrderCardStatus(orderId, 'completed');
    showToast('Order marked as received. Funds released to seller.', 'success');
  } else {
    btn.disabled = false;
    showToast('Failed to update order.', 'error');
  }
};

window.cancelOrder = async function(orderId, btn) {
  if (!confirm('Cancel this order? Funds will be refunded.')) return;
  btn.disabled = true;
  const ok = await DB.orders.updateStatus(orderId, 'cancelled');
  if (ok) {
    updateOrderCardStatus(orderId, 'cancelled');
    showToast('Order cancelled. Refund initiated.', 'info');
  } else {
    btn.disabled = false;
    showToast('Failed to cancel order.', 'error');
  }
};

/* ── Helpers called from profile listing cards ─────────── */
async function editProduct(productId) {
  window.location.href = `add-product.html?edit=${productId}`;
}

/* ── Category shortcut (called from onclick in index.html) ── */
function filterByCategory(cat) {
  const sel = document.querySelector('.filter-select[data-filter="category"]');
  if (sel) { sel.value = cat; sel.dispatchEvent(new Event('change')); }
  document.getElementById('products')?.scrollIntoView({ behavior: 'smooth' });
}

async function deleteProduct(productId, btn) {
  if (!confirm('Delete this listing? This cannot be undone.')) return;
  btn.textContent = '…'; btn.disabled = true;
  const ok = await DB.products.delete(productId);
  if (ok) {
    btn.closest('.product-card')?.remove();
    showToast('Listing deleted.', 'success');
  } else {
    showToast('Failed to delete listing.', 'error');
    btn.textContent = 'Delete'; btn.disabled = false;
  }
}

/* ════════════════════════════════════════════════════════════
   MESSAGES PAGE
════════════════════════════════════════════════════════════ */
async function initMessages() {
  const page = document.querySelector('.messages-page');
  if (!page) return;

  // Use the raw auth session — avoids redirect when public.users row is missing
  const sessionUser = Auth.getUser();
  if (!sessionUser) { window.location.href = '../index.html'; return; }

  // Build a minimal profile object so the rest of the function keeps working
  const profile = Auth.getProfile() || {
    id:         sessionUser.id,
    name:       sessionUser.user_metadata?.name || sessionUser.email || 'Me',
    avatar_url: '',
  };

  const convList  = document.getElementById('conversations-list');
  const chatBody  = document.getElementById('chat-messages');
  const chatInput = document.getElementById('chat-input');
  const sendBtn   = document.getElementById('chat-send-btn');
  const chatHeader = document.getElementById('chat-header');

  let activePartnerId  = null;
  let activeProductId  = null;
  let activePartner    = null;
  let pollingInterval  = null;

  // Check URL params for direct open
  const params       = new URLSearchParams(window.location.search);
  const withUserId   = params.get('with');
  const withProductId= params.get('product');

  // Load conversations
  async function loadConversations() {
    const convs = await DB.messages.getConversations(profile.id);
    if (!convList) return;
    convList.innerHTML = convs.length
      ? convs.map(c => `
          <div class="conversation-item ${c.partnerId === activePartnerId ? 'active' : ''}"
               data-partner="${c.partnerId}" data-product="${c.lastMsg.product_id || ''}">
            <img src="${escapeHtml(c.partner?.avatar_url || 'https://api.dicebear.com/7.x/initials/svg?seed=u')}"
                 class="avatar avatar-md" alt="${escapeHtml(c.partner?.name||'')}">
            <div class="conv-info">
              <div class="conv-name">${escapeHtml(c.partner?.name || 'Unknown')}</div>
              <div class="conv-last">${escapeHtml(((c.lastMsg.content||c.lastMsg.message||'').substring(0,50)))}${(c.lastMsg.content||c.lastMsg.message||'').length>50?'…':''}</div>
            </div>
            <div class="conv-meta">
              <span class="conv-time">${timeAgo(c.lastMsg.created_at)}</span>
              ${c.unread ? '<span class="conv-unread">●</span>' : ''}
            </div>
          </div>`).join('')
      : '<div class="empty-state" style="padding:2rem;text-align:center"><div style="font-size:2rem">💬</div><p>No conversations yet</p></div>';

    // Attach click handlers
    convList.querySelectorAll('.conversation-item').forEach(item => {
      item.addEventListener('click', () => {
        convList.querySelectorAll('.conversation-item').forEach(x => x.classList.remove('active'));
        item.classList.add('active');
        item.querySelector('.conv-unread')?.remove();
        openChat(item.dataset.partner, item.dataset.product);
      });
    });
  }

  // Open a chat thread
  async function openChat(partnerId, productId) {
    activePartnerId = partnerId;
    activeProductId = productId || null;
    clearInterval(pollingInterval);

    const partner = await DB.users.get(partnerId);
    activePartner = partner || { id: partnerId, name: 'User', avatar_url: '' };
    if (chatHeader) {
      const seed = encodeURIComponent(activePartner.name || partnerId);
      chatHeader.innerHTML = `
        <img src="${escapeHtml(activePartner.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${seed}`)}"
             class="avatar avatar-md" alt="${escapeHtml(activePartner.name)}">
        <div>
          <div style="font-weight:600">${escapeHtml(activePartner.name)}</div>
          <div style="font-size:var(--text-xs);color:var(--text-muted)">${escapeHtml(activePartner.location || '')}</div>
        </div>`;
    }

    await loadMessages();
    await DB.messages.markRead(partnerId, profile.id);

    // Poll for new messages every 5 seconds
    pollingInterval = setInterval(loadMessages, 5000);

    if (chatInput) chatInput.focus();
  }

  async function loadMessages() {
    if (!activePartnerId || !chatBody) return;
    const msgs = await DB.messages.getThread(profile.id, activePartnerId);

    chatBody.innerHTML = msgs.map(m => {
      const isMe = m.sender_id === profile.id;
      const text  = m.content || m.message || '';
      return `
        <div class="message-row ${isMe ? 'outgoing' : ''}">
          ${!isMe ? `<img src="${escapeHtml(m.sender?.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(m.sender?.name||'u')}`)}"
               class="avatar avatar-sm" alt="${escapeHtml(m.sender?.name||'')}">` : ''}
          <div style="display:flex;flex-direction:column;align-items:${isMe?'flex-end':'flex-start'};gap:2px">
            <div class="message-bubble">${escapeHtml(text)}</div>
            <span class="message-time">${timeAgo(m.created_at)}</span>
          </div>
        </div>`;
    }).join('');

    chatBody.scrollTop = chatBody.scrollHeight;
  }

  async function sendMessage() {
    if (!chatInput || !activePartnerId) return;
    const content = chatInput.value.trim();
    if (!content) return;
    chatInput.value = '';
    chatInput.style.height = 'auto';

    // Optimistically show the message immediately — don't wait for DB
    if (chatBody) {
      const wrap = document.createElement('div');
      wrap.className = 'message-row outgoing';
      wrap.dataset.optimistic = '1';
      wrap.innerHTML = `
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:2px">
          <div class="message-bubble">${escapeHtml(content)}</div>
          <span class="message-time" style="opacity:.5">Sending…</span>
        </div>`;
      chatBody.appendChild(wrap);
      chatBody.scrollTop = chatBody.scrollHeight;
    }

    const msg = await DB.messages.send({
      senderId:    profile.id,
      receiverId:  activePartnerId,
      productId:   activeProductId,
      content,
      senderName:  profile.name,
      senderEmail: sessionUser.email,
      receiverName: activePartner?.name,
    });

    if (msg) {
      // Replace optimistic bubble with confirmed data from DB
      await loadMessages();
      await loadConversations();
    } else {
      // Remove optimistic bubble, restore text, show error
      chatBody?.querySelectorAll('[data-optimistic]').forEach(el => el.remove());
      showToast('Failed to send message. Please try again.', 'error');
      chatInput.value = content;
    }
  }

  // Send on button click or Enter
  sendBtn?.addEventListener('click', sendMessage);
  chatInput?.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  });

  // Auto-resize textarea
  chatInput?.addEventListener('input', () => {
    chatInput.style.height = 'auto';
    chatInput.style.height = Math.min(chatInput.scrollHeight, 120) + 'px';
  });

  await loadConversations();

  // Auto-open from URL params
  if (withUserId) {
    openChat(withUserId, withProductId);
  }
}

/* ════════════════════════════════════════════════════════════
   CONTACT FORM
════════════════════════════════════════════════════════════ */
function initContactForm() {
  const form = document.querySelector('.contact-form');
  if (!form) return;
  form.addEventListener('submit', e => {
    e.preventDefault();
    const btn  = form.querySelector('[type="submit"]');
    const orig = btn.textContent;
    btn.textContent = 'Sending…'; btn.disabled = true;
    // In production, connect to a form backend / email service
    setTimeout(() => {
      btn.textContent = '✓ Message Sent!';
      btn.style.background = '#059669';
      showToast('Your message has been sent. We\'ll get back to you soon!', 'success');
      setTimeout(() => { btn.textContent = orig; btn.style.background = ''; btn.disabled = false; form.reset(); }, 3000);
    }, 1200);
  });
}

/* ════════════════════════════════════════════════════════════
   ADMIN — DASHBOARD
════════════════════════════════════════════════════════════ */
async function initAdminDashboard() {
  const page = document.querySelector('.admin-page, .main-content');
  if (!page) return;
  if (!Auth.requireAdmin()) return;

  const stats = await DB.admin.getStats();
  const setEl = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v.toLocaleString(); };
  setEl('admin-stat-users',    stats.users);
  setEl('admin-stat-listings', stats.products);
  setEl('admin-stat-pending',  stats.pending);
  setEl('admin-stat-messages', stats.messages);
  setEl('admin-stat-reports',  stats.reports);

  // Recent listings table
  const allProducts = await DB.products.getAll();
  const tableBody   = document.getElementById('admin-recent-listings');
  if (tableBody) {
    tableBody.innerHTML = allProducts.slice(0, 20).map(p => `
      <tr>
        <td><img src="${escapeHtml(p.image||'')}" style="width:40px;height:40px;object-fit:cover;border-radius:6px"
                 onerror="this.style.display='none'" alt=""></td>
        <td><a href="../product-details.html?id=${p.id}" style="font-weight:500">${escapeHtml(p.title)}</a></td>
        <td>${formatPrice(p.price)}</td>
        <td>${escapeHtml(p.seller?.name || '—')}</td>
        <td><span class="badge ${p.status==='approved'?'badge-success':p.status==='pending'?'badge-warning':'badge-danger'}">${escapeHtml(p.status)}</span></td>
        <td>${timeAgo(p.created_at)}</td>
        <td>
          ${p.status==='pending' ? `<button class="btn btn-sm" style="background:var(--success);color:#fff" onclick="adminApprove('${p.id}',this)">Approve</button>` : ''}
          <button class="btn btn-sm" style="background:var(--danger);color:#fff" onclick="adminDelete('${p.id}',this)">Delete</button>
        </td>
      </tr>`).join('');
  }
}

/* ════════════════════════════════════════════════════════════
   ADMIN — PENDING LISTINGS
════════════════════════════════════════════════════════════ */
async function initAdminPending() {
  if (!Auth.requireAdmin()) return;

  const pending = await DB.products.getPending();
  const grid    = document.getElementById('pending-grid');
  const count   = document.getElementById('pending-count');
  if (count) count.textContent = pending.length;

  if (!grid) return;
  grid.innerHTML = pending.length
    ? pending.map(p => `
        <div class="pending-card" id="pending-${p.id}">
          <img src="${escapeHtml(p.image||'https://placehold.co/400x250?text=No+Image')}"
               class="pending-img" alt="${escapeHtml(p.title)}"
               onerror="this.src='https://placehold.co/400x250?text=No+Image'">
          <div class="pending-body">
            <h3 class="pending-title">${escapeHtml(p.title)}</h3>
            <div class="pending-price">${formatPrice(p.price)}</div>
            <div class="pending-meta">
              <span>${escapeHtml(p.location)}</span>
              <span>${escapeHtml(p.condition)}</span>
              <span>${escapeHtml(p.category||'Uncategorized')}</span>
            </div>
            <p class="pending-desc">${escapeHtml((p.description||'').substring(0,150))}${(p.description||'').length>150?'…':''}</p>
            <div class="pending-seller">
              Seller: <strong>${escapeHtml(p.seller?.name||'Unknown')}</strong>
              · Posted ${timeAgo(p.created_at)}
            </div>
            <div class="pending-actions">
              <button class="btn btn-sm" style="background:var(--success);color:#fff" onclick="adminApprove('${p.id}',this)">✓ Approve</button>
              <button class="btn btn-sm" style="background:var(--danger);color:#fff" onclick="adminReject('${p.id}',this)">✗ Reject</button>
              <a href="../product-details.html?id=${p.id}" target="_blank" class="btn btn-sm btn-outline">Preview</a>
            </div>
          </div>
        </div>`).join('')
    : `<div class="empty-state" style="grid-column:1/-1">
         <div class="empty-icon">✅</div>
         <h3>All caught up!</h3>
         <p>No listings pending review.</p>
       </div>`;
}

/* ════════════════════════════════════════════════════════════
   ADMIN — USERS
════════════════════════════════════════════════════════════ */
async function initAdminUsers() {
  if (!Auth.requireAdmin()) return;

  const users = await DB.users.getAll();
  const tbody = document.getElementById('users-table-body');
  const count = document.getElementById('users-count');
  if (count) count.textContent = users.length;
  if (!tbody) return;

  tbody.innerHTML = users.map(u => `
    <tr>
      <td>
        <div class="flex items-center gap-3">
          <img src="${escapeHtml(u.avatar_url||'https://api.dicebear.com/7.x/initials/svg?seed=u')}"
               class="avatar avatar-sm" alt="${escapeHtml(u.name)}">
          <span style="font-weight:500">${escapeHtml(u.name)}</span>
        </div>
      </td>
      <td>${escapeHtml(u.email)}</td>
      <td>${escapeHtml(u.location||'—')}</td>
      <td><span class="badge ${u.role==='admin'?'badge-accent':'badge-muted'}">${u.role}</span></td>
      <td>${u.sales_count||0}</td>
      <td>${timeAgo(u.created_at)}</td>
      <td>
        ${u.role !== 'admin' ? `
          <button class="btn btn-sm btn-outline" onclick="adminMakeAdmin('${u.id}',this)">Make Admin</button>
        ` : '<span style="color:var(--text-muted);font-size:var(--text-xs)">Admin</span>'}
      </td>
    </tr>`).join('');
}

/* ════════════════════════════════════════════════════════════
   ADMIN — REPORTS
════════════════════════════════════════════════════════════ */
async function initAdminReports() {
  if (!Auth.requireAdmin()) return;

  const reports = await DB.reports.getAll();
  const tbody = document.getElementById('reports-table-body');
  const count = document.getElementById('reports-count');
  if (count) count.textContent = reports.length;
  if (!tbody) return;

  tbody.innerHTML = reports.map(r => `
    <tr id="report-${r.id}">
      <td>${escapeHtml(r.reporter?.name||'Unknown')}</td>
      <td>${r.product ? `<a href="../product-details.html?id=${r.product.id}">${escapeHtml(r.product.title)}</a>` : (r.reported_user?.name||'—')}</td>
      <td>${escapeHtml(r.reason)}</td>
      <td>${escapeHtml(r.description||'—')}</td>
      <td><span class="badge ${r.status==='pending'?'badge-warning':r.status==='resolved'?'badge-success':'badge-muted'}">${r.status}</span></td>
      <td>${timeAgo(r.created_at)}</td>
      <td>
        ${r.status==='pending' ? `
          <button class="btn btn-sm" style="background:var(--success);color:#fff" onclick="resolveReport('${r.id}','resolved',this)">Resolve</button>
          <button class="btn btn-sm btn-outline" onclick="resolveReport('${r.id}','dismissed',this)">Dismiss</button>
        ` : '—'}
      </td>
    </tr>`).join('');

  // Stats cards update
  const stats = await DB.admin.getStats();
  document.getElementById('report-stat-pending')  && (document.getElementById('report-stat-pending').textContent  = reports.filter(r => r.status==='pending').length);
  document.getElementById('report-stat-resolved') && (document.getElementById('report-stat-resolved').textContent = reports.filter(r => r.status==='resolved').length);
  document.getElementById('report-stat-total')    && (document.getElementById('report-stat-total').textContent    = reports.length);
}

/* ════════════════════════════════════════════════════════════
   ADMIN — APPROVED LISTINGS
════════════════════════════════════════════════════════════ */
async function initAdminApproved() {
  if (!Auth.requireAdmin()) return;

  const grid  = document.getElementById('approved-grid');
  const count = document.getElementById('approved-count');
  if (!grid) return;

  grid.innerHTML = '<p style="padding:2rem;color:var(--text-muted)">Loading…</p>';

  const allProducts = await DB.products.getAll();
  const approved    = allProducts.filter(p => p.status === 'approved');

  if (count) count.textContent = approved.length;

  if (!approved.length) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column:1/-1;padding:4rem;text-align:center">
        <div style="font-size:3rem;margin-bottom:1rem">✅</div>
        <h3>No approved listings yet</h3>
        <p style="color:var(--text-muted)">Listings you approve will appear here.</p>
      </div>`;
    return;
  }

  grid.innerHTML = approved.map(p => `
    <div class="pending-card" id="approved-card-${p.id}">
      <div class="pending-card-img">
        <img src="${escapeHtml(p.image || 'https://placehold.co/400x260?text=No+Image')}"
             alt="${escapeHtml(p.title)}"
             onerror="this.src='https://placehold.co/400x260?text=No+Image'">
      </div>
      <div class="pending-card-body">
        <h3 class="pending-card-title">${escapeHtml(p.title)}</h3>
        <p class="pending-card-meta">
          <span>${escapeHtml(p.category || 'Other')}</span> ·
          <span>${escapeHtml(p.condition)}</span> ·
          <span>${escapeHtml(p.location)}</span>
        </p>
        <p class="pending-card-price">${formatPrice(p.price)}</p>
        <p class="pending-card-time">Listed ${timeAgo(p.created_at)}</p>
        <div class="pending-card-actions">
          <a href="../product-details.html?id=${escapeHtml(p.id)}" target="_blank" class="btn btn-sm btn-outline">Preview</a>
          <button class="btn btn-sm" style="background:var(--danger);color:#fff"
                  onclick="adminDelete('${p.id}', this, 'approved-card-${p.id}')">Delete</button>
        </div>
      </div>
    </div>`).join('');

  // Live search
  const searchInput = document.querySelector('.search-input');
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      const q = searchInput.value.toLowerCase();
      document.querySelectorAll('[id^="approved-card-"]').forEach(card => {
        const title = card.querySelector('.pending-card-title')?.textContent?.toLowerCase() || '';
        card.style.display = title.includes(q) ? '' : 'none';
      });
    });
  }
}

/* ════════════════════════════════════════════════════════════
   ADMIN — CATEGORIES
════════════════════════════════════════════════════════════ */
async function initAdminCategories() {
  if (!Auth.requireAdmin()) return;

  const tbody = document.getElementById('categories-table-body');
  const count  = document.getElementById('categories-count');
  if (!tbody) return;

  const cats = await DB.categories.getAll();
  if (count) count.textContent = cats.length;

  tbody.innerHTML = cats.length
    ? cats.map(c => `
        <tr>
          <td style="font-size:1.5rem;text-align:center">${escapeHtml(c.icon || '')}</td>
          <td style="font-weight:600">${escapeHtml(c.name)}</td>
          <td style="color:var(--text-muted)">${escapeHtml(c.description || '—')}</td>
          <td>${c.product_count ?? '—'}</td>
        </tr>`).join('')
    : '<tr><td colspan="4" style="text-align:center;padding:2rem;color:var(--text-muted)">No categories found.</td></tr>';
}

/* ── Admin action helpers (global, called from onclick) ── */
async function adminApprove(id, btn) {
  const origText = btn.textContent;
  btn.disabled = true; btn.textContent = '…';
  const ok = await DB.admin.approveProduct(id);
  if (ok) {
    // Card view (pending / approved pages)
    btn.closest('.pending-card')?.remove();
    // Table row view (dashboard)
    const row = btn.closest('tr');
    if (row) {
      const badge = row.querySelector('.badge');
      if (badge) { badge.textContent = 'approved'; badge.className = 'badge badge-success'; }
      btn.remove();
    }
    showToast('Listing approved!', 'success');
  } else {
    btn.disabled = false; btn.textContent = origText;
    showToast('Failed to approve. Run the RLS fix SQL in Supabase (see console).', 'error');
  }
}

async function adminReject(id, btn) {
  const origText = btn.textContent;
  btn.disabled = true; btn.textContent = '…';
  const ok = await DB.admin.rejectProduct(id);
  if (ok) {
    btn.closest('.pending-card')?.remove();
    const row = btn.closest('tr');
    if (row) {
      const badge = row.querySelector('.badge');
      if (badge) { badge.textContent = 'rejected'; badge.className = 'badge badge-danger'; }
      row.querySelectorAll('.pending-card, button[onclick*="adminApprove"], button[onclick*="adminReject"]').forEach(b => b.remove());
    }
    showToast('Listing rejected.', 'info');
  } else {
    btn.disabled = false; btn.textContent = origText;
    showToast('Failed to reject. Run the RLS fix SQL in Supabase (see console).', 'error');
  }
}

async function adminDelete(id, btn, cardId) {
  if (!confirm('Permanently delete this listing?')) return;
  btn.disabled = true; btn.textContent = '…';
  const ok = await DB.products.delete(id);
  if (ok) {
    btn.closest('tr')?.remove();
    document.getElementById(`pending-${id}`)?.remove();
    if (cardId) document.getElementById(cardId)?.remove();
    // Update count on approved page
    const countEl = document.getElementById('approved-count');
    if (countEl) countEl.textContent = Math.max(0, parseInt(countEl.textContent || '0') - 1);
    showToast('Listing deleted.', 'success');
  } else {
    btn.disabled = false; btn.textContent = 'Delete';
    showToast('Failed to delete listing.', 'error');
  }
}

async function adminMakeAdmin(userId, btn) {
  if (!confirm('Grant admin role to this user?')) return;
  btn.disabled = true;
  await DB.users.update(userId, { role: 'admin' });
  btn.textContent = 'Admin'; btn.className = 'badge badge-accent';
  showToast('User promoted to admin.', 'success');
}

async function resolveReport(id, status, btn) {
  btn.disabled = true; btn.textContent = '…';
  await DB.reports.updateStatus(id, status);
  const row = document.getElementById(`report-${id}`);
  if (row) {
    const badge = row.querySelector('.badge');
    if (badge) { badge.textContent = status; badge.className = `badge ${status==='resolved'?'badge-success':'badge-muted'}`; }
    row.querySelectorAll('button').forEach(b => b.remove());
    row.lastElementChild.textContent = '—';
  }
  showToast(`Report marked as ${status}.`, 'success');
}

/* ════════════════════════════════════════════════════════════
   ENTRY POINT
════════════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', async () => {
  // 1. Theme (runs instantly, sets data-theme before paint)
  Theme.init();

  // 2. Auth session restore + navbar + modal injection
  await Auth.init();

  // 3. Common UI
  initMobileMenu();
  HeroSlider.init();
  initUpload();
  initContactForm();
  initScrollReveal();

  // 4. Page-specific initialization
  const path = window.location.pathname;
  const isHomepage = (path === '/' || path === '' ||
    (path.endsWith('index.html') && !path.includes('/admin/') && !path.includes('/user/')));

  if (isHomepage) {
    await initHomepage();
  }
  if (path.includes('product-details.html')) {
    await initProductPage();
  }
  if (path.includes('add-product.html')) {
    await initAddProduct();
  }
  if (path.includes('/user/index.html') || (path.includes('/user/') && path.endsWith('index.html'))) {
    await initProfile();
  }
  if (path.includes('messages.html')) {
    await initMessages();
  }
  if (path.includes('cart.html')) {
    await initCart();
  }

  // Admin pages
  if (path.includes('/admin/index.html') || (path.includes('/admin/') && path.endsWith('index.html'))) {
    await initAdminDashboard();
  }
  if (path.includes('pending.html')) {
    await initAdminPending();
  }
  if (path.includes('/admin/users.html')) {
    await initAdminUsers();
  }
  if (path.includes('reports.html')) {
    await initAdminReports();
  }
  if (path.includes('approved.html')) {
    await initAdminApproved();
  }
  if (path.includes('categories.html') && path.includes('/admin/')) {
    await initAdminCategories();
  }

  // Unread message badge
  const profile = Auth.getProfile();
  if (profile) {
    const unread = await DB.messages.countUnread(profile.id);
    if (unread > 0) {
      document.querySelectorAll('.badge-dot').forEach(el => {
        el.style.display = '';
        el.textContent   = unread > 9 ? '9+' : unread;
      });
    }
  }
});

/* ════════════════════════════════════════════════════════════
   GLOBAL EXPORTS
   Expose functions needed by inline onclick handlers in HTML
   (Required because ES module scope is not global)
════════════════════════════════════════════════════════════ */
Object.assign(window, {
  filterByCategory,
  setMainImage,
  editProduct,
  deleteProduct,
  adminApprove,
  adminReject,
  adminDelete,
  adminMakeAdmin,
  resolveReport,
  AuthModal,
  removeCartItem: window.removeCartItem,
  respondOffer: window.respondOffer,
  withdrawOffer: window.withdrawOffer,
  sellerConfirmOrder: window.sellerConfirmOrder,
  sellerShipOrder: window.sellerShipOrder,
  sellerCancelOrder: window.sellerCancelOrder,
  markOrderReceived: window.markOrderReceived,
  cancelOrder: window.cancelOrder,
});

