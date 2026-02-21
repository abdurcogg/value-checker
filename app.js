/* ═══════════════════════════════════════════════════
   VALUE CHECKER — app.js
   All logic: CRUD, Search, Filter, Sort, Compare, Spoiler
   ═══════════════════════════════════════════════════ */

// ── Default placeholder image (question mark circle from assets) ──────────
const DEFAULT_IMG = 'assets/unknown.png';

// ── Pencil icon path (pencil.png from assets folder) ──────────────────────
const PENCIL_ICON = 'assets/pencil.png';

// ── Numeric value: no TIER_ORDER needed, value is a number ───────────────

// ── State ──────────────────────────────────────────────────────────────────
let items              = [];
let editingId          = null;
let compareMode        = false;
let offeringIds        = [];   // { id, count }
let wantsIds           = [];   // { id, count }
let rmtMode            = false;
let selectedImg        = null;
let selectedCategories = [];
let editorLoggedIn     = false;   // editor auth state
let tradeSlotTarget    = null;    // 'offer'|'wants' when slot-search is open

// ── Supabase Client ────────────────────────────────────────────────────────
const _supabase = (typeof supabase !== 'undefined' && SUPABASE_URL !== 'YOUR_SUPABASE_URL') 
  ? supabase.createClient(SUPABASE_URL, SUPABASE_KEY) 
  : null;

// ── DOM References ─────────────────────────────────────────────────────────
const itemGrid         = document.getElementById('itemGrid');
const emptyState       = document.getElementById('emptyState');
const itemCount        = document.getElementById('itemCount');
const searchInput      = document.getElementById('searchInput');
const clearSearch      = document.getElementById('clearSearch');
const sortSelect       = document.getElementById('sortSelect');
const btnRmt           = document.getElementById('btnRmt');
const rmtIcon          = document.getElementById('rmtIcon');
const rmtLabel         = document.getElementById('rmtLabel');
const compareModeToggle = document.getElementById('compareModeToggle');
const compareBar        = document.getElementById('compareBar'); // now .trade-bar
// Trade-tab DOM refs
const tradeValLeft      = document.getElementById('tradeValLeft');
const tradeValRight     = document.getElementById('tradeValRight');
const tradeWinBadge     = document.getElementById('tradeWinBadge');
const ratioOffer        = document.getElementById('ratioOffer');
const ratioWants        = document.getElementById('ratioWants');
const offeringSlots     = document.getElementById('offeringSlots');
const wantsSlots        = document.getElementById('wantsSlots');
const btnTradeClear     = document.getElementById('btnTradeClear');
// Search spotlight
const searchDropdown    = document.getElementById('searchDropdown');
const searchDropdownList = document.getElementById('searchDropdownList');
const modalOverlay     = document.getElementById('modalOverlay');
const modalTitle       = document.getElementById('modalTitle');
const modalClose       = document.getElementById('modalClose');
const btnAdd           = document.getElementById('btnAdd');
const btnSave          = document.getElementById('btnSave');
const btnCancel        = document.getElementById('btnCancel');
const btnDeleteItem    = document.getElementById('btnDeleteItem');
const imgPreviewImg    = document.getElementById('imgPreviewImg');
const imgPreview       = document.getElementById('imgPreview');
const imgInput         = document.getElementById('imgInput');
const fieldName        = document.getElementById('fieldName');
const fieldValue       = document.getElementById('fieldValue');
const fieldRupiah      = document.getElementById('fieldRupiah');
const fieldNote        = document.getElementById('fieldNote');
const fieldCategory    = document.getElementById('fieldCategory');
const categoryChips    = document.getElementById('categoryChips');
const categoryList     = document.getElementById('categoryList');
const filterCategory   = document.getElementById('filterCategory');
const toast            = document.getElementById('toast');
const filterValueMin   = document.getElementById('filterValueMin');
const filterValueMax   = document.getElementById('filterValueMax');
// Editor auth
const btnEditorLogin   = document.getElementById('btnEditorLogin');
const editorLoginLabel = document.getElementById('editorLoginLabel');
const loginOverlay     = document.getElementById('loginOverlay');
const loginClose       = document.getElementById('loginClose');
const btnLoginSubmit   = document.getElementById('btnLoginSubmit');
const btnLoginCancel   = document.getElementById('btnLoginCancel');
const loginUsername    = document.getElementById('loginUsername');
const loginPassword    = document.getElementById('loginPassword');
const loginError       = document.getElementById('loginError');
// Compare button
const btnCompareToggle = document.getElementById('btnCompareToggle');
// Trade-item search
const tradeSearchOverlay = document.getElementById('tradeSearchOverlay');
const tradeSearchTitle   = document.getElementById('tradeSearchTitle');
const tradeSearchClose   = document.getElementById('tradeSearchClose');
const tradeSearchInput   = document.getElementById('tradeSearchInput');
const tradeSearchResults = document.getElementById('tradeSearchResults');

// ══════════════════════════════════════
// STORAGE
// ══════════════════════════════════════
async function loadItems() {
  try {
    if (_supabase) {
      const { data, error } = await _supabase.from('items').select('*');
      if (error) throw error;
      if (data) {
        items = data;
        return;
      }
    }
    const raw = localStorage.getItem('value_checker_items');
    items = raw ? JSON.parse(raw) : [];
  } catch (err) {
    console.warn('Supabase load failed, using local:', err);
    const raw = localStorage.getItem('value_checker_items');
    items = raw ? JSON.parse(raw) : [];
  }
}

async function saveItems() {
  localStorage.setItem('value_checker_items', JSON.stringify(items));
  if (_supabase) {
    try {
      const { error } = await _supabase.from('items').upsert(items);
      if (error) throw error;
    } catch (err) {
      console.error('Supabase save failed:', err);
      showToast('⚠️ Gagal simpan ke cloud, data tersimpan lokal.');
    }
  }
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// ── Real-time Sync ─────────────────────────────────────────────────────────
function setupRealtime() {
  if (!_supabase) return;

  _supabase
    .channel('items-db-changes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'items' }, (payload) => {
      console.log('Real-time update received:', payload);
      
      if (payload.eventType === 'INSERT') {
        if (!items.find(i => i.id === payload.new.id)) {
          items.push(payload.new);
        }
      } else if (payload.eventType === 'UPDATE') {
        const idx = items.findIndex(i => i.id === payload.new.id);
        if (idx !== -1) items[idx] = payload.new;
      } else if (payload.eventType === 'DELETE') {
        items = items.filter(i => i.id !== payload.old.id);
      }
      
      // Update UI
      rebuildCategoryFilter();
      renderItems();
      renderTradeBar();
    })
    .subscribe();
}

// ══════════════════════════════════════
// SEED EXAMPLE DATA
// ══════════════════════════════════════
function seedDefaultData() {
  if (items.length === 0) {
    items = [
      {
        id: generateId(),
        name: 'Evil Claws',
        value: 14,
        categories: ['Fisch'],
        rupiah: 850000,
        image: DEFAULT_IMG,
        note: 'Drop dari Boss Event Season 5. Rare drop rate ~0.5%'
      }
    ];
    saveItems();
  }
}

// ══════════════════════════════════════
// RENDER
// ══════════════════════════════════════
// ── Format value number nicely ────────────────────────────────────────────
function formatValue(v) {
  if (v === null || v === undefined || v === '') return '—';
  const n = Number(v);
  return isNaN(n) ? String(v) : (Number.isInteger(n) ? n.toString() : n.toFixed(2));
}

function formatRupiah(n) {
  if (!n && n !== 0) return 'Rp 0';
  return 'Rp ' + Number(n).toLocaleString('id-ID');
}

function applyFiltersAndSort() {
  const keyword  = searchInput.value.trim().toLowerCase();
  const minVal   = filterValueMin.value !== '' ? parseFloat(filterValueMin.value) : null;
  const maxVal   = filterValueMax.value !== '' ? parseFloat(filterValueMax.value) : null;
  const sort     = sortSelect.value;
  const catFilter = filterCategory.value.toLowerCase();

  let filtered = items.filter(item => {
    const matchKeyword = !keyword ||
      item.name.toLowerCase().includes(keyword) ||
      String(item.value).toLowerCase().includes(keyword) ||
      (item.note && item.note.toLowerCase().includes(keyword)) ||
      (item.categories || []).some(c => c.toLowerCase().includes(keyword));
    const numVal = parseFloat(item.value);
    const matchMin = minVal === null || (!isNaN(numVal) && numVal >= minVal);
    const matchMax = maxVal === null || (!isNaN(numVal) && numVal <= maxVal);
    const matchCat = !catFilter || (item.categories || []).some(c => c.toLowerCase() === catFilter);
    return matchKeyword && matchMin && matchMax && matchCat;
  });

  if (sort === 'name_asc')    filtered.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === 'name_desc')   filtered.sort((a, b) => b.name.localeCompare(a.name));
  if (sort === 'value_asc')   filtered.sort((a, b) => (parseFloat(a.value) || 0) - (parseFloat(b.value) || 0));
  if (sort === 'value_desc')  filtered.sort((a, b) => (parseFloat(b.value) || 0) - (parseFloat(a.value) || 0));
  if (sort === 'price_asc')   filtered.sort((a, b) => (a.rupiah || 0) - (b.rupiah || 0));
  if (sort === 'price_desc')  filtered.sort((a, b) => (b.rupiah || 0) - (a.rupiah || 0));

  return filtered;
}

function renderItems() {
  const filtered = applyFiltersAndSort();

  itemGrid.innerHTML = '';
  itemCount.textContent = `${filtered.length} item${filtered.length !== 1 ? 's' : ''}`;

  if (filtered.length === 0) {
    emptyState.classList.add('visible');
    return;
  }
  emptyState.classList.remove('visible');

  filtered.forEach(item => {
    const card = document.createElement('div');
    card.className = 'item-card';

    card.innerHTML = `
      <div class="card-top">
        <button class="edit-btn editor-only" data-id="${item.id}" title="Edit item">
          <img src="${PENCIL_ICON}" alt="Edit" onerror="this.style.display='none';this.parentNode.innerHTML='✏️'"/>
        </button>
      </div>

      <div class="card-img-wrap">
        <img src="${item.image || DEFAULT_IMG}" alt="${item.name}" onerror="this.src='${DEFAULT_IMG}'"/>
      </div>

      <div class="card-name">${escapeHTML(item.name)}</div>

      <div class="value-badge">
        <span class="value-hash">#</span>${formatValue(item.value)}
      </div>

      ${(item.categories || []).map(c => `<span class="category-badge" data-cat="${escapeHTML(c)}">
        <span class="cat-hash">#</span>${escapeHTML(c)}
      </span>`).join('')}

      <div class="rupiah-wrap">
        <span class="rupiah-label">Harga</span>
        <div class="rupiah-spoiler" data-id="${item.id}">
          <span class="rupiah-text">${formatRupiah(item.rupiah)}</span>
          <span class="spoiler-hint">👁 Click to reveal</span>
        </div>
      </div>

      ${item.note ? `<div class="card-note">${escapeHTML(item.note)}</div>` : ''}

      ${compareMode ? `
      <div class="trade-btn-wrap">
        <button class="btn-offer ${offeringIds.some(i => i.id === item.id) ? 'active' : ''}" data-id="${item.id}" title="Add to Offering">📤 Offer</button>
        <button class="btn-wants ${wantsIds.some(i => i.id === item.id) ? 'active' : ''}" data-id="${item.id}" title="Add to Wants">📥 Want</button>
      </div>` : ''}
    `;

    // Category badge click → quick filter
    const catBadgeEl = card.querySelector('.category-badge');
    if (catBadgeEl) {
      catBadgeEl.addEventListener('click', e => {
        e.stopPropagation();
        filterCategory.value = catBadgeEl.dataset.cat;
        renderItems();
      });
    }

    // Spoiler click
    const spoiler = card.querySelector('.rupiah-spoiler');
    spoiler.addEventListener('click', e => {
      e.stopPropagation();
      spoiler.classList.toggle('revealed');
    });

    // Edit button
    card.querySelector('.edit-btn').addEventListener('click', e => {
      e.stopPropagation();
      openModal(item.id);
    });

    // Compare trade buttons
    if (compareMode) {
      const offerBtn = card.querySelector('.btn-offer');
      const wantsBtn = card.querySelector('.btn-wants');
      if (offerBtn) offerBtn.addEventListener('click', e => { e.stopPropagation(); toggleTrade(item.id, 'offer'); });
      if (wantsBtn) wantsBtn.addEventListener('click', e => { e.stopPropagation(); toggleTrade(item.id, 'wants'); });
    }

    // Card side highlight
    if (offeringIds.some(i => i.id === item.id)) card.classList.add('in-offering');
    if (wantsIds.some(i => i.id === item.id))    card.classList.add('in-wants');

    // Hide editor-only elements if not editor
    card.querySelectorAll('.editor-only').forEach(el => {
      el.style.display = editorLoggedIn ? '' : 'none';
    });

    itemGrid.appendChild(card);
  });
}

function escapeHTML(str) {
  const d = document.createElement('div');
  d.appendChild(document.createTextNode(str || ''));
  return d.innerHTML;
}

// ══════════════════════════════════════
// CATEGORIES
// ══════════════════════════════════════
function getCategories() {
  const all = items.flatMap(i => (i.categories || []).map(c => c.trim())).filter(Boolean);
  return [...new Set(all)].sort((a, b) => a.localeCompare(b));
}

function rebuildCategoryFilter() {
  const cats = getCategories();
  const current = filterCategory.value;
  // Keep "All Categories" first
  filterCategory.innerHTML = '<option value="">All Categories</option>';
  cats.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c;
    opt.textContent = '#' + c;
    filterCategory.appendChild(opt);
  });
  // Restore previous selection if still valid
  if (cats.includes(current)) filterCategory.value = current;

  // Also update datalist for modal autocomplete
  categoryList.innerHTML = '';
  cats.forEach(c => {
    const op = document.createElement('option');
    op.value = c;
    categoryList.appendChild(op);
  });
}

function renderCategoryChips(currentSelected) {
  // currentSelected is now `selectedCategories` array
  const cats = getCategories();
  categoryChips.innerHTML = '';

  // 1. Show selected tags with × remove button
  const tagsWrap = document.createElement('div');
  tagsWrap.className = 'selected-cat-tags';
  selectedCategories.forEach(c => {
    const tag = document.createElement('span');
    tag.className = 'selected-cat-tag';
    tag.innerHTML = `<span class="cat-hash">#</span>${escapeHTML(c)}
      <button type="button" class="tag-remove" title="Remove">×</button>`;
    tag.querySelector('.tag-remove').addEventListener('click', () => {
      selectedCategories = selectedCategories.filter(x => x !== c);
      renderCategoryChips();
    });
    tagsWrap.appendChild(tag);
  });
  categoryChips.appendChild(tagsWrap);

  // 2. Available chips (existing categories not yet selected)
  const available = cats.filter(c => !selectedCategories.includes(c));
  if (available.length > 0) {
    const chipsRow = document.createElement('div');
    chipsRow.className = 'chips-row';
    available.forEach(c => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'cat-chip';
      chip.textContent = '#' + c;
      chip.disabled = selectedCategories.length >= 4;
      chip.title = selectedCategories.length >= 4 ? 'Max 4 categories' : 'Add category';
      chip.addEventListener('click', () => {
        if (selectedCategories.length >= 4) { showToast('⚠️ Max 4 categories!'); return; }
        selectedCategories.push(c);
        fieldCategory.value = '';
        renderCategoryChips();
      });
      chipsRow.appendChild(chip);
    });
    categoryChips.appendChild(chipsRow);
  }

  // Counter label
  const counter = document.createElement('span');
  counter.className = 'cat-counter';
  counter.textContent = `${selectedCategories.length}/4`;
  counter.style.cssText = 'font-size:11px;color:var(--text-dim);margin-left:auto;';
  categoryChips.appendChild(counter);
}

// ══════════════════════════════════════
// RMT MODE
// ══════════════════════════════════════
function setRmtMode(on) {
  rmtMode = on;
  document.body.classList.toggle('rmt-active', on);
  btnRmt.classList.toggle('active', on);
  rmtIcon.className = 'rmt-icon ' + (on ? 'rmt-on' : 'rmt-off');
  rmtLabel.textContent = on ? 'RMT On' : 'RMT Off';
  localStorage.setItem('rmt_mode', on ? '1' : '0');
}

btnRmt.addEventListener('click', () => setRmtMode(!rmtMode));

// ══════════════════════════════════════
// SEARCH / FILTER / SORT
// ══════════════════════════════════════
searchInput.addEventListener('input', () => {
  clearSearch.style.opacity = searchInput.value ? '1' : '0';
  renderItems();
  renderSearchDropdown();
});
searchInput.addEventListener('focus', () => {
  if (searchInput.value.trim()) renderSearchDropdown();
});
clearSearch.addEventListener('click', () => {
  searchInput.value = '';
  clearSearch.style.opacity = '0';
  closeSearchDropdown();
  renderItems();
});
filterValueMin.addEventListener('input', renderItems);
filterValueMax.addEventListener('input', renderItems);
sortSelect.addEventListener('change', renderItems);
filterCategory.addEventListener('change', renderItems);

// Close dropdown when clicking outside
document.addEventListener('click', e => {
  if (!e.target.closest('.search-wrap')) closeSearchDropdown();
});
// ESC key closes dropdown
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeSearchDropdown(); searchInput.blur(); }
});

function renderSearchDropdown() {
  const kw = searchInput.value.trim().toLowerCase();
  if (!kw) { closeSearchDropdown(); return; }

  const matches = items.filter(item =>
    item.name.toLowerCase().includes(kw) ||
    (item.categories || []).some(c => c.toLowerCase().includes(kw)) ||
    (item.note || '').toLowerCase().includes(kw)
  ).slice(0, 10);

  searchDropdownList.innerHTML = '';
  if (matches.length === 0) {
    searchDropdownList.innerHTML = '<div class="search-no-results">🔍 No items found</div>';
  } else {
    const label = document.createElement('div');
    label.className = 'search-group-label';
    label.textContent = 'ITEMS';
    searchDropdownList.appendChild(label);

    matches.forEach(item => {
      const row = document.createElement('div');
      row.className = 'search-result-row';
      const cats = (item.categories || []).map(c => '#' + c).join(' ');
      row.innerHTML = `
        <img class="search-result-thumb" src="${item.image || DEFAULT_IMG}" alt="${escapeHTML(item.name)}" onerror="this.src='${DEFAULT_IMG}'"/>
        <div class="search-result-info">
          <div class="search-result-name">${escapeHTML(item.name)}</div>
          ${cats ? `<div class="search-result-sub">${escapeHTML(cats)}</div>` : ''}
        </div>
        <span class="search-result-arrow">→</span>
      `;
      row.addEventListener('click', () => {
        closeSearchDropdown();
        searchInput.value = '';
        clearSearch.style.opacity = '0';
        
        if (editorLoggedIn) {
          openModal(item.id);
        } else {
          // Non-editor: Scroll to the item card and highlight it
          renderItems(); // ensure item is visible (not filtered out by categories)
          setTimeout(() => {
            const card = [...document.querySelectorAll('.item-card')].find(c => 
              c.querySelector('.edit-btn')?.dataset.id === item.id
            );
            if (card) {
              card.scrollIntoView({ behavior: 'smooth', block: 'center' });
              card.classList.add('search-highlight');
              setTimeout(() => card.classList.remove('search-highlight'), 2000);
            }
          }, 100);
        }
      });
      searchDropdownList.appendChild(row);
    });
  }

  searchDropdown.classList.add('visible');
}

function closeSearchDropdown() {
  searchDropdown.classList.remove('visible');
}

// ══════════════════════════════════════
// TRADE (Compare) MODE
// ══════════════════════════════════════
compareModeToggle && compareModeToggle.addEventListener && compareModeToggle.addEventListener('change', () => {});

// ══════════════════════════════════════
// COMPARE BUTTON
// ══════════════════════════════════════
btnCompareToggle.addEventListener('click', () => {
  compareMode = !compareMode;
  if (!compareMode) {
    offeringIds = [];
    wantsIds    = [];
  }
  compareBar.classList.toggle('active', compareMode);
  btnCompareToggle.classList.toggle('active', compareMode);
  renderItems();
  renderTradeBar();
});

// ══════════════════════════════════════
// TRADE SLOT ITEM SEARCH
// ══════════════════════════════════════
function openTradeSearch(side) {
  tradeSlotTarget = side;
  tradeSearchTitle.textContent = side === 'offer' ? '📤 Add to Offering' : '📥 Add to Wants';
  tradeSearchInput.value = '';
  renderTradeSearchResults('');
  tradeSearchOverlay.classList.add('open');
  setTimeout(() => tradeSearchInput.focus(), 100);
}
function closeTradeSearch() {
  tradeSearchOverlay.classList.remove('open');
  tradeSlotTarget = null;
}
function renderTradeSearchResults(kw) {
  const q = kw.toLowerCase().trim();
  // Exclude items from the other side, but allow current side (to increment count)
  const otherSideIds = (tradeSlotTarget === 'offer') ? wantsIds.map(i => i.id) : offeringIds.map(i => i.id);
  const matches = items.filter(item =>
    !otherSideIds.includes(item.id) &&
    (q === '' || item.name.toLowerCase().includes(q) || (item.categories||[]).some(c => c.toLowerCase().includes(q)))
  );
  tradeSearchResults.innerHTML = '';
  if (matches.length === 0) {
    tradeSearchResults.innerHTML = '<div class="trade-search-empty">🔍 No items found</div>';
    return;
  }
  matches.forEach(item => {
    const row = document.createElement('div');
    row.className = 'trade-search-row';
    const cats = (item.categories || []).map(c => '#' + c).join(' ');
    row.innerHTML = `
      <img class="trade-search-thumb" src="${item.image || DEFAULT_IMG}" alt="" onerror="this.src='${DEFAULT_IMG}'">
      <div class="trade-search-info">
        <div class="trade-search-name">${escapeHTML(item.name)}</div>
        ${cats ? `<div class="trade-search-sub">${escapeHTML(cats)} · <span style="color:#a78bfa">Val: ${formatValue(item.value)}</span></div>` : `<div class="trade-search-sub" style="color:#a78bfa">Val: ${formatValue(item.value)}</div>`}
      </div>
      <span class="trade-search-arrow">→</span>
    `;
    row.addEventListener('click', () => {
      if (tradeSlotTarget === 'offer') {
        const existing = offeringIds.find(i => i.id === item.id);
        if (existing) {
          existing.count++;
        } else {
          // Remove from other side if present
          wantsIds = wantsIds.filter(i => i.id !== item.id);
          if (offeringIds.length >= 6) { showToast('⚠️ Max 6 items!'); return; }
          offeringIds.push({ id: item.id, count: 1 });
        }
      } else {
        const existing = wantsIds.find(i => i.id === item.id);
        if (existing) {
          existing.count++;
        } else {
          // Remove from other side if present
          offeringIds = offeringIds.filter(i => i.id !== item.id);
          if (wantsIds.length >= 6) { showToast('⚠️ Max 6 items!'); return; }
          wantsIds.push({ id: item.id, count: 1 });
        }
      }
      renderTradeBar();
      renderItems();
      closeTradeSearch();
    });
    tradeSearchResults.appendChild(row);
  });
}

tradeSearchInput.addEventListener('input', () => renderTradeSearchResults(tradeSearchInput.value));
tradeSearchClose.addEventListener('click', closeTradeSearch);
tradeSearchOverlay.addEventListener('click', e => { if (e.target === tradeSearchOverlay) closeTradeSearch(); });

// ══════════════════════════════════════
// EDITOR AUTH
// ══════════════════════════════════════
// Credentials stored obfuscated (not plain text)
const _C = atob('ZWRpdG9y');  // 'editor'
const _P = atob('ZWRpdDAwMA=='); // 'edit000'

function applyEditorUI() {
  // Toggle visibility of all .editor-only elements
  document.querySelectorAll('.editor-only').forEach(el => {
    el.style.display = editorLoggedIn ? '' : 'none';
  });
  // Editor login button
  btnEditorLogin.classList.toggle('editor-active', editorLoggedIn);
  editorLoginLabel.textContent = editorLoggedIn ? 'Editor (Logout)' : 'Editor Login';
}

btnEditorLogin.addEventListener('click', () => {
  if (editorLoggedIn) {
    // Logout
    editorLoggedIn = false;
    applyEditorUI();
    renderItems();
    showToast('🔒 Logged out from editor.');
  } else {
    // Show login modal
    loginUsername.value = '';
    loginPassword.value = '';
    loginError.textContent = '';
    loginOverlay.classList.add('open');
    setTimeout(() => loginUsername.focus(), 100);
  }
});

btnLoginSubmit.addEventListener('click', attemptLogin);
btnLoginCancel.addEventListener('click', () => loginOverlay.classList.remove('open'));
loginClose.addEventListener('click', () => loginOverlay.classList.remove('open'));
loginPassword.addEventListener('keydown', e => { if (e.key === 'Enter') attemptLogin(); });
loginUsername.addEventListener('keydown', e => { if (e.key === 'Enter') loginPassword.focus(); });

function attemptLogin() {
  const u = loginUsername.value.trim();
  const p = loginPassword.value;
  if (u === _C && p === _P) {
    editorLoggedIn = true;
    loginOverlay.classList.remove('open');
    applyEditorUI();
    renderItems();
    showToast('🟢 Logged in as Editor!');
  } else {
    loginError.textContent = '❌ Username atau password salah.';
    loginPassword.value = '';
    loginPassword.focus();
  }
}

function toggleTrade(id, side) {
  if (side === 'offer') {
    // Remove from wants if there
    wantsIds = wantsIds.filter(i => i.id !== id);
    const existing = offeringIds.find(i => i.id === id);
    if (existing) {
      existing.count++;
    } else {
      if (offeringIds.length >= 6) { showToast('⚠️ Max 6 items per side!'); return; }
      offeringIds.push({ id, count: 1 });
    }
  } else {
    // Remove from offering if there
    offeringIds = offeringIds.filter(i => i.id !== id);
    const existing = wantsIds.find(i => i.id === id);
    if (existing) {
      existing.count++;
    } else {
      if (wantsIds.length >= 6) { showToast('⚠️ Max 6 items per side!'); return; }
      wantsIds.push({ id, count: 1 });
    }
  }
  renderItems();
  renderTradeBar();
}

/** Added function for when adding via card or incremental */
function addTradeCount(id, side) {
  if (side === 'offer') {
    wantsIds = wantsIds.filter(i => i.id !== id);
    const existing = offeringIds.find(i => i.id === id);
    if (existing) {
      existing.count++;
    } else {
      if (offeringIds.length >= 6) { showToast('⚠️ Max 6 items per side!'); return; }
      offeringIds.push({ id, count: 1 });
    }
  } else {
    offeringIds = offeringIds.filter(i => i.id !== id);
    const existing = wantsIds.find(i => i.id === id);
    if (existing) {
      existing.count++;
    } else {
      if (wantsIds.length >= 6) { showToast('⚠️ Max 6 items per side!'); return; }
      wantsIds.push({ id, count: 1 });
    }
  }
  renderItems();
  renderTradeBar();
}

function removeFromTrade(id, side) {
  if (side === 'offer') {
    offeringIds = offeringIds.filter(i => i.id !== id);
  } else {
    wantsIds = wantsIds.filter(i => i.id !== id);
  }
  renderItems();
  renderTradeBar();
}

function renderTradeBar() {
  const MAX_SLOTS = 6;

  function buildSlots(entries, container) {
    const side = container === offeringSlots ? 'offer' : 'wants';
    container.innerHTML = '';
    entries.forEach(entry => {
      const item = items.find(i => i.id === entry.id);
      if (!item) return;
      const slot = document.createElement('div');
      slot.className = 'trade-slot';
      slot.innerHTML = `
        <img src="${item.image || DEFAULT_IMG}" alt="${escapeHTML(item.name)}" onerror="this.src='${DEFAULT_IMG}'">
        <span class="slot-name">${escapeHTML(item.name)}</span>
        ${entry.count > 1 ? `<span class="slot-count">x${entry.count}</span>` : ''}
        <button class="slot-remove" title="Remove">×</button>
      `;
      slot.querySelector('.slot-remove').addEventListener('click', (e) => {
        e.stopPropagation();
        removeFromTrade(entry.id, side);
      });
      // Click slot to add more
      slot.addEventListener('click', () => addTradeCount(entry.id, side));
      container.appendChild(slot);
    });
    // Fill remaining empty slots (min 4 shown) — clickable to add items
    const shown = Math.max(entries.length + 1, 4);
    for (let i = entries.length; i < shown && i < MAX_SLOTS; i++) {
      const empty = document.createElement('div');
      empty.className = 'trade-slot-empty';
      empty.title = 'Click to add item';
      empty.innerHTML = '<span>+</span>';
      empty.addEventListener('click', () => openTradeSearch(side));
      container.appendChild(empty);
    }
  }

  buildSlots(offeringIds, offeringSlots);
  buildSlots(wantsIds,    wantsSlots);

  // Value totals
  const offerTotal = offeringIds.reduce((s, entry) => {
    const item = items.find(i => i.id === entry.id);
    return s + ((parseFloat(item?.value) || 0) * (entry.count || 1));
  }, 0);
  const wantsTotal = wantsIds.reduce((s, entry) => {
    const item = items.find(i => i.id === entry.id);
    return s + ((parseFloat(item?.value) || 0) * (entry.count || 1));
  }, 0);
  tradeValLeft.textContent  = offerTotal  % 1 === 0 ? offerTotal  : offerTotal.toFixed(1);
  tradeValRight.textContent = wantsTotal   % 1 === 0 ? wantsTotal   : wantsTotal.toFixed(1);

  // WIN badge + ratio bar
  const total = offerTotal + wantsTotal;
  if (total === 0 || (offeringIds.length === 0 && wantsIds.length === 0)) {
    tradeWinBadge.textContent = '— TRADE —';
    tradeWinBadge.className   = 'trade-win-badge neutral';
    ratioOffer.style.width = '50%';
    ratioWants.style.width = '50%';
  } else if (wantsTotal > offerTotal) {
    const pct = Math.round(((wantsTotal - offerTotal) / offerTotal) * 100) || 0;
    tradeWinBadge.textContent = `WIN +${pct}%`;
    tradeWinBadge.className   = 'trade-win-badge';
    ratioOffer.style.width = ((offerTotal / total) * 100).toFixed(1) + '%';
    ratioWants.style.width  = ((wantsTotal  / total) * 100).toFixed(1) + '%';
  } else if (offerTotal > wantsTotal) {
    const pct = Math.round(((offerTotal - wantsTotal) / wantsTotal) * 100) || 0;
    tradeWinBadge.textContent = `LOSS -${pct}%`;
    tradeWinBadge.className   = 'trade-win-badge loss';
    ratioOffer.style.width = ((offerTotal / total) * 100).toFixed(1) + '%';
    ratioWants.style.width  = ((wantsTotal  / total) * 100).toFixed(1) + '%';
  } else {
    tradeWinBadge.textContent = '⚖️ EVEN TRADE';
    tradeWinBadge.className   = 'trade-win-badge neutral';
    ratioOffer.style.width = '50%';
    ratioWants.style.width  = '50%';
  }
}

btnTradeClear.addEventListener('click', () => {
  offeringIds = [];
  wantsIds    = [];
  renderItems();
  renderTradeBar();
});

// (old showCompare panel removed - replaced by trade-tab)

// ══════════════════════════════════════
// MODAL (ADD / EDIT)
// ══════════════════════════════════════
function openModal(id = null) {
  editingId   = id;
  selectedImg = null;
  imgInput.value = '';    // reset file input so same file can be re-selected

  if (id) {
    const item = items.find(i => i.id === id);
    if (!item) return;
    modalTitle.textContent    = 'Edit Item';
    fieldName.value           = item.name;
    fieldValue.value          = (item.value !== null && item.value !== undefined && item.value !== '') ? Number(item.value) : '';
    fieldRupiah.value         = item.rupiah || '';
    fieldNote.value           = item.note || '';
    fieldCategory.value       = '';             // cleared; use selectedCategories
    selectedCategories        = [...(item.categories || [])];
    imgPreviewImg.src         = item.image || DEFAULT_IMG;
    btnDeleteItem.classList.remove('btn-delete');
  } else {
    modalTitle.textContent    = 'Add Item';
    fieldName.value           = '';
    fieldValue.value          = '';
    fieldRupiah.value         = '';
    fieldNote.value           = '';
    fieldCategory.value       = '';
    selectedCategories        = [];
    imgPreviewImg.src         = DEFAULT_IMG;
    btnDeleteItem.classList.add('btn-delete');
  }

  renderCategoryChips();
  modalOverlay.classList.add('open');
  fieldName.focus();
}

function closeModal() {
  modalOverlay.classList.remove('open');
  editingId = null;
  selectedImg = null;
}

btnAdd.addEventListener('click', () => openModal());
btnCancel.addEventListener('click', closeModal);
modalClose.addEventListener('click', closeModal);
modalOverlay.addEventListener('click', e => { if (e.target === modalOverlay) closeModal(); });

// Category input: press Enter to add typed text as a new category tag
fieldCategory.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    const val = fieldCategory.value.trim();
    if (!val) return;
    if (selectedCategories.length >= 4) { showToast('⚠️ Max 4 categories!'); return; }
    if (selectedCategories.includes(val)) { showToast('ℹ️ Already added!'); return; }
    selectedCategories.push(val);
    fieldCategory.value = '';
    renderCategoryChips();
  }
});

// Image upload — fixed: don't clear input inside handler (can cause issues)
// Reset it in openModal instead
imgPreview.addEventListener('click', () => imgInput.click());
imgInput.addEventListener('change', () => {
  const file = imgInput.files[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { showToast('❌ Image too large (max 5MB)'); return; }
  const reader = new FileReader();
  reader.onload = e => {
    selectedImg = e.target.result;
    imgPreviewImg.src = selectedImg;   // update preview immediately
    showToast('🖼️ Image selected! Save to apply.');
  };
  reader.readAsDataURL(file);
  // Do NOT reset imgInput.value here — causes double-fire in some browsers
});

// Save
btnSave.addEventListener('click', saveItem);
fieldName.addEventListener('keydown', e => { if (e.key === 'Enter') saveItem(); });

async function saveItem() {
  const name     = fieldName.value.trim();
  // Parse value as a number; if blank or NaN fall back to 0
  const rawVal   = fieldValue.value.trim();
  const value    = rawVal !== '' ? (parseFloat(rawVal) || 0) : 0;
  const rupiah   = parseFloat(fieldRupiah.value) || 0;
  const note     = fieldNote.value.trim();
  // Collect final multi-category: add any typed text not yet added
  const typedCat = fieldCategory.value.trim();
  if (typedCat && !selectedCategories.includes(typedCat) && selectedCategories.length < 4) {
    selectedCategories.push(typedCat);
  }
  const categories = [...selectedCategories];

  if (!name) { fieldName.focus(); showToast('⚠️ Item name is required!'); return; }

  if (editingId) {
    const idx = items.findIndex(i => i.id === editingId);
    if (idx !== -1) {
      items[idx] = {
        ...items[idx],
        name,
        value,
        rupiah,
        note,
        categories,
        image: selectedImg || items[idx].image
      };
      showToast('✅ Item updated!');
    }
  } else {
    items.push({
      id:         generateId(),
      name,
      value,
      rupiah,
      note,
      categories,
      image:      selectedImg || DEFAULT_IMG
    });
    showToast('✅ Item added!');
  }

  await saveItems();
  rebuildCategoryFilter(); // refresh filter dropdown
  renderItems();
  closeModal();
}

// Delete
btnDeleteItem.addEventListener('click', async () => {
  if (!editingId) return;
  const item = items.find(i => i.id === editingId);
  if (!item) return;
  if (!confirm(`Delete "${item.name}"? This cannot be undone.`)) return;
  items = items.filter(i => i.id !== editingId);
  // Remove from trade sides if present
  offeringIds = offeringIds.filter(i => i.id !== editingId);
  wantsIds    = wantsIds.filter(i => i.id !== editingId);
  renderTradeBar();

  // Cloud Delete
  if (_supabase) {
    try {
      const { error } = await _supabase.from('items').delete().eq('id', editingId);
      if (error) throw error;
    } catch (err) {
      console.error('Supabase delete failed:', err);
    }
  }

  await saveItems();
  renderItems();
  showToast('🗑 Item deleted.');
  closeModal();
});

// ══════════════════════════════════════
// MIGRATE OLD DATA (tier strings + single category → arrays)
// ══════════════════════════════════════
const TIER_MIGRATION = {
  'Common': 1, 'Uncommon': 3, 'Rare': 6,
  'Epic': 10, 'Legendary': 14, 'Mythic': 20
};
async function migrateItems() {
  let changed = false;
  items = items.map(item => {
    let updated = { ...item };
    // Migrate old tier-string value → numeric
    if (typeof updated.value === 'string' && TIER_MIGRATION[updated.value] !== undefined) {
      updated.value = TIER_MIGRATION[updated.value];
      changed = true;
    }
    // Migrate old single string category → categories array
    if (updated.category !== undefined && !Array.isArray(updated.categories)) {
      updated.categories = updated.category ? [updated.category] : [];
      delete updated.category;
      changed = true;
    }
    // Ensure categories field always exists as array
    if (!Array.isArray(updated.categories)) {
      updated.categories = [];
      changed = true;
    }
    return updated;
  });
  if (changed) await saveItems();
}

// ══════════════════════════════════════
// TOAST
// ══════════════════════════════════════
let toastTimeout;
function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove('show'), 2600);
}

// ══════════════════════════════════════
// INIT
// ══════════════════════════════════════
async function init() {
  await loadItems();
  await migrateItems();
  seedDefaultData();
  rebuildCategoryFilter();
  renderItems();
  clearSearch.style.opacity = '0';
  const savedRmt = localStorage.getItem('rmt_mode');
  setRmtMode(savedRmt === '1');
  applyEditorUI(); // apply editor-only visibility on load
  setupRealtime(); // listen for cloud changes
}

init();
