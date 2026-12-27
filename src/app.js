import {
  fetchSteamSession,
  fetchWishlistAndCategories,
  fetchItemCategories,
  fetchTagDictionary,
  fetchStoreItemsBatch,
  removeFromWishlist,
  addToWishlist,
  addItemToCategory,
  removeItemFromCategory
} from './steamApi.js';
import { preloadUpcomingGames } from './preloader.js';
import { TRANSLATIONS } from './i18n.js';

const extApi = typeof browser !== 'undefined' ? browser : chrome;

// Application State
const state = {
  lang: 'en',        // Default UI language: English ('en' | 'tr')
  session: null,
  tagMap: new Map(),
  allItems: [],      // Full wishlist items
  categories: [],    // Native Steam wishlist categories [{ id, name, itemCount }]
  filteredItems: [], // Current view slice after filter/sort/search
  currentIndex: 0,
  currentShotIndex: 0,
  viewMode: 'focus', // 'focus' | 'list'
  filter: 'all',     // 'all' | 'uncategorized' | 'cat:<id>'
  sort: 'priority',
  search: '',
  autoAdvance: false,
  confirmRemove: true,
  pendingRemoveItem: null,
  removedCount: 0,
  listLimit: 60,
  undoStack: [],
  bgLoadCancelled: false
};

function t(key, ...args) {
  const dict = TRANSLATIONS[state.lang] || TRANSLATIONS.en;
  const val = dict[key] ?? TRANSLATIONS.en[key];
  return typeof val === 'function' ? val(...args) : val;
}

function currentLocale() {
  return state.lang === 'tr' ? 'tr-TR' : 'en-US';
}

function currentSteamLang() {
  return state.lang === 'tr' ? 'turkish' : 'english';
}

// DOM References
const els = {
  accountMeta: document.getElementById('account-meta'),
  btnViewFocus: document.getElementById('btn-view-focus'),
  btnViewList: document.getElementById('btn-view-list'),
  filterSelect: document.getElementById('filter-select'),
  sortSelect: document.getElementById('sort-select'),
  searchInput: document.getElementById('search-input'),
  langSelect: document.getElementById('lang-select'),
  btnUndo: document.getElementById('btn-undo'),
  btnRefresh: document.getElementById('btn-refresh'),
  btnHelp: document.getElementById('btn-help'),
  progressText: document.getElementById('progress-text'),
  removedCounter: document.getElementById('removed-counter'),
  bgLoadingPill: document.getElementById('bg-loading-pill'),
  chkAutoAdvance: document.getElementById('chk-auto-advance'),
  autoAdvanceLabel: document.getElementById('auto-advance-label'),
  autoAdvanceText: document.getElementById('auto-advance-text'),
  chkConfirmRemove: document.getElementById('chk-confirm-remove'),
  confirmRemoveLabel: document.getElementById('confirm-remove-label'),
  confirmRemoveText: document.getElementById('confirm-remove-text'),

  statePanel: document.getElementById('state-panel'),
  stateSpinner: document.getElementById('state-spinner'),
  stateTitle: document.getElementById('state-title'),
  stateDesc: document.getElementById('state-desc'),
  stateActions: document.getElementById('state-actions'),
  btnGrantPerms: document.getElementById('btn-grant-perms'),
  btnSteamLogin: document.getElementById('btn-steam-login'),
  btnRetry: document.getElementById('btn-retry'),

  focusView: document.getElementById('focus-view'),
  focusEmpty: document.getElementById('focus-empty'),
  emptyFilterTitle: document.getElementById('empty-filter-title'),
  emptyFilterDesc: document.getElementById('empty-filter-desc'),
  btnResetFilter: document.getElementById('btn-reset-filter'),
  focusLayout: document.getElementById('focus-layout'),
  focusCard: document.getElementById('focus-card'),

  sidebarTitle: document.getElementById('sidebar-title'),
  sidebarCount: document.getElementById('sidebar-count'),
  sidebarList: document.getElementById('sidebar-list'),

  stageImg: document.getElementById('stage-img'),
  btnPrevShot: document.getElementById('btn-prev-shot'),
  btnNextShot: document.getElementById('btn-next-shot'),
  shotCounter: document.getElementById('shot-counter'),
  thumbStrip: document.getElementById('thumb-strip'),

  gameHeaderImg: document.getElementById('game-header-img'),
  gameTitleLink: document.getElementById('game-title-link'),
  gameRelease: document.getElementById('game-release'),
  gameAdded: document.getElementById('game-added'),
  reviewBadge: document.getElementById('review-badge'),
  reviewLabel: document.getElementById('review-label'),
  reviewDetail: document.getElementById('review-detail'),
  discountBadge: document.getElementById('discount-badge'),
  priceOriginal: document.getElementById('price-original'),
  priceFinal: document.getElementById('price-final'),
  gameTags: document.getElementById('game-tags'),
  categoriesHeading: document.getElementById('categories-heading'),
  shortcutHintKeys: document.getElementById('shortcut-hint-keys'),
  categoryChips: document.getElementById('category-chips'),
  newCatForm: document.getElementById('new-category-form'),
  newCatInput: document.getElementById('new-category-input'),
  btnAddCat: document.getElementById('btn-add-cat'),

  btnRemove: document.getElementById('btn-remove'),
  btnRemoveText: document.getElementById('btn-remove-text'),
  btnPrevGame: document.getElementById('btn-prev-game'),
  btnNextGame: document.getElementById('btn-next-game'),
  btnNextText: document.getElementById('btn-next-text'),

  listView: document.getElementById('list-view'),
  listGrid: document.getElementById('list-grid'),
  listMoreWrap: document.getElementById('list-more-wrap'),
  btnLoadMore: document.getElementById('btn-load-more'),

  toastContainer: document.getElementById('toast-container'),
  confirmModal: document.getElementById('confirm-modal'),
  confirmModalTitle: document.getElementById('confirm-modal-title'),
  confirmModalDesc: document.getElementById('confirm-modal-desc'),
  chkDontAskAgain: document.getElementById('chk-dont-ask-again'),
  confirmDontAskText: document.getElementById('confirm-dont-ask-text'),
  btnCloseConfirm: document.getElementById('btn-close-confirm'),
  btnCancelRemove: document.getElementById('btn-cancel-remove'),
  btnConfirmRemove: document.getElementById('btn-confirm-remove'),
  helpModal: document.getElementById('help-modal'),
  btnCloseHelp: document.getElementById('btn-close-help'),
  shortcutsTitle: document.getElementById('shortcuts-title'),
  scScreenshots: document.getElementById('sc-screenshots'),
  scNextGame: document.getElementById('sc-next-game'),
  scPrevGame: document.getElementById('sc-prev-game'),
  scRemove: document.getElementById('sc-remove'),
  scCategories: document.getElementById('sc-categories'),
  scUndo: document.getElementById('sc-undo'),
  scToggleView: document.getElementById('sc-toggle-view')
};

function applyStaticTranslations() {
  document.documentElement.lang = state.lang;
  document.title = t('pageTitle');

  els.btnViewFocus.textContent = t('viewFocus');
  els.btnViewList.textContent = t('viewList');
  els.filterSelect.title = t('filterTitle');
  els.sortSelect.title = t('sortTitle');

  const sortMap = {
    priority: 'sortPriority',
    reviews: 'sortReviews',
    discount: 'sortDiscount',
    date_added: 'sortDateAdded',
    release: 'sortRelease'
  };
  for (const opt of Array.from(els.sortSelect.options)) {
    if (sortMap[opt.value]) opt.textContent = t(sortMap[opt.value]);
  }

  els.searchInput.placeholder = t('searchPlaceholder');
  els.btnUndo.textContent = t('undoBtn');
  els.btnUndo.title = t('undoTitle');
  els.btnRefresh.textContent = t('refreshBtn');
  els.btnRefresh.title = t('refreshTitle');
  els.btnHelp.title = t('helpTitle');

  els.autoAdvanceLabel.title = t('autoAdvanceTitle');
  els.autoAdvanceText.textContent = t('autoAdvanceLabel');
  els.confirmRemoveLabel.title = t('confirmRemoveSettingTitle');
  els.confirmRemoveText.textContent = t('confirmRemoveSettingLabel');
  els.confirmModalTitle.textContent = t('confirmModalTitle');
  els.confirmDontAskText.textContent = t('confirmDontAskAgain');
  els.btnCancelRemove.textContent = t('cancelBtn');
  els.btnConfirmRemove.textContent = t('confirmRemoveBtn');

  els.btnGrantPerms.textContent = t('statePermBtn');
  els.btnSteamLogin.textContent = t('stateLoginBtn');
  els.btnRetry.textContent = t('stateRetryBtn');

  els.emptyFilterTitle.textContent = t('emptyFilterTitle');
  els.emptyFilterDesc.textContent = t('emptyFilterDesc');
  els.btnResetFilter.textContent = t('emptyResetBtn');

  els.sidebarTitle.textContent = t('sidebarHeader');
  els.btnPrevShot.setAttribute('aria-label', t('prevShotAria'));
  els.btnNextShot.setAttribute('aria-label', t('nextShotAria'));
  els.stageImg.alt = t('shotAlt');

  els.categoriesHeading.textContent = t('categoriesHeading');
  els.shortcutHintKeys.textContent = t('shortcutHintKeys');
  els.newCatInput.placeholder = t('newCategoryPlaceholder');
  els.btnAddCat.textContent = t('addBtn');

  els.btnRemove.title = t('removeBtnTitle');
  els.btnRemoveText.textContent = t('removeBtn');
  els.btnPrevGame.textContent = t('prevGameBtn');
  els.btnPrevGame.title = t('prevGameTitle');
  els.btnNextGame.title = t('nextGameTitle');
  els.btnNextText.textContent = t('nextGameBtn');
  els.btnLoadMore.textContent = t('loadMoreBtn');

  els.shortcutsTitle.textContent = t('shortcutsTitle');
  els.scScreenshots.textContent = t('scScreenshots');
  els.scNextGame.textContent = t('scNextGame');
  els.scPrevGame.textContent = t('scPrevGame');
  els.scRemove.textContent = t('scRemove');
  els.scCategories.textContent = t('scCategories');
  els.scUndo.textContent = t('scUndo');
  els.scToggleView.textContent = t('scToggleView');
}

function showToast(message, isError = false) {
  const el = document.createElement('div');
  el.className = `toast${isError ? ' error' : ''}`;
  el.textContent = message;
  els.toastContainer.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function formatDate(unixSec) {
  if (!unixSec) return '-';
  try {
    return new Intl.DateTimeFormat(currentLocale(), {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    }).format(new Date(unixSec * 1000));
  } catch {
    return '-';
  }
}

function formatNumber(n) {
  try {
    return new Intl.NumberFormat(currentLocale()).format(n);
  } catch {
    return String(n);
  }
}

function formatPriceDisplay(d) {
  if (!d) return '...';
  if (d.price?.isFree) return t('freeLabel');
  if (d.price?.formattedFinal) return d.price.formattedFinal;
  if (d.release?.isComingSoon) return t('unreleasedLabel');
  return t('noPriceLabel');
}

function formatReleaseDisplay(d) {
  if (!d) return '...';
  if (d.release?.text) return d.release.text;
  if (d.release?.isComingSoon) return t('unreleasedLabel');
  return t('unknownLabel');
}

async function loadPreferences() {
  try {
    const saved = await extApi.storage.local.get(['autoAdvance', 'confirmRemove', 'sort', 'lang']);
    if (saved.lang === 'en' || saved.lang === 'tr') {
      state.lang = saved.lang;
    }
    els.langSelect.value = state.lang;

    if (typeof saved.autoAdvance === 'boolean') {
      state.autoAdvance = saved.autoAdvance;
      els.chkAutoAdvance.checked = saved.autoAdvance;
    }
    if (typeof saved.confirmRemove === 'boolean') {
      state.confirmRemove = saved.confirmRemove;
      els.chkConfirmRemove.checked = saved.confirmRemove;
    }
    if (saved.sort) {
      state.sort = saved.sort;
      els.sortSelect.value = saved.sort;
    }
  } catch {
    // ignore storage errors
  }
  applyStaticTranslations();
}

function savePreference(patch) {
  try {
    extApi.storage.local.set(patch);
  } catch {
    // ignore
  }
}

function setLoadingState(title, desc, isError = false) {
  els.statePanel.classList.remove('hidden');
  els.focusView.classList.add('hidden');
  els.listView.classList.add('hidden');

  els.stateTitle.textContent = title;
  els.stateDesc.textContent = desc;
  els.stateSpinner.classList.toggle('hidden', isError);
  els.stateActions.classList.toggle('hidden', !isError);
}

function hideLoadingState() {
  els.statePanel.classList.add('hidden');
  renderCurrentView();
}

function rebuildFilterOptions() {
  const prev = state.filter;
  els.filterSelect.innerHTML = '';

  const totalCount = state.allItems.length;
  const uncatCount = state.allItems.filter((it) => it.categoryIds.length === 0).length;

  const optAll = document.createElement('option');
  optAll.value = 'all';
  optAll.textContent = t('filterAll', totalCount);
  els.filterSelect.appendChild(optAll);

  const optUncat = document.createElement('option');
  optUncat.value = 'uncategorized';
  optUncat.textContent = t('filterUncategorized', uncatCount);
  els.filterSelect.appendChild(optUncat);

  for (const cat of state.categories) {
    const count = state.allItems.filter((it) => it.categoryIds.includes(cat.id)).length;
    const opt = document.createElement('option');
    opt.value = `cat:${cat.id}`;
    opt.textContent = t('filterCategory', cat.name, count);
    els.filterSelect.appendChild(opt);
  }

  const validValues = new Set(Array.from(els.filterSelect.options).map((o) => o.value));
  state.filter = validValues.has(prev) ? prev : 'all';
  els.filterSelect.value = state.filter;
}

function applyFilterAndSort(preserveAppId = null) {
  const q = state.search.trim().toLowerCase();

  let list = state.allItems.filter((item) => {
    if (state.filter === 'uncategorized' && item.categoryIds.length > 0) return false;
    if (state.filter.startsWith('cat:')) {
      const targetCatId = state.filter.slice(4);
      if (!item.categoryIds.includes(targetCatId)) return false;
    }

    if (q) {
      const name = (item.details?.name || `app ${item.appid}`).toLowerCase();
      const tags = (item.details?.tags || []).join(' ').toLowerCase();
      if (!name.includes(q) && !tags.includes(q) && !String(item.appid).includes(q)) {
        return false;
      }
    }

    return true;
  });

  if (state.sort === 'reviews') {
    list = [...list].sort((a, b) => {
      const pa = a.details?.review?.count > 0 ? a.details.review.percent : -1;
      const pb = b.details?.review?.count > 0 ? b.details.review.percent : -1;
      if (pb !== pa) return pb - pa;
      return (b.details?.review?.count || 0) - (a.details?.review?.count || 0);
    });
  } else if (state.sort === 'discount') {
    list = [...list].sort(
      (a, b) => (b.details?.price?.discountPercent || 0) - (a.details?.price?.discountPercent || 0)
    );
  } else if (state.sort === 'date_added') {
    list = [...list].sort((a, b) => b.dateAdded - a.dateAdded);
  } else if (state.sort === 'release') {
    list = [...list].sort(
      (a, b) => (b.details?.release?.timestamp || 0) - (a.details?.release?.timestamp || 0)
    );
  }

  state.filteredItems = list;

  if (preserveAppId !== null) {
    const newIdx = state.filteredItems.findIndex((it) => it.appid === preserveAppId);
    if (newIdx !== -1) {
      state.currentIndex = newIdx;
    } else if (state.currentIndex >= state.filteredItems.length) {
      state.currentIndex = Math.max(0, state.filteredItems.length - 1);
    }
  } else if (state.currentIndex >= state.filteredItems.length) {
    state.currentIndex = Math.max(0, state.filteredItems.length - 1);
  }
}

function updateStatusBar() {
  const total = state.filteredItems.length;
  if (total === 0) {
    els.progressText.textContent = t('gamesCountZero');
  } else if (state.viewMode === 'focus') {
    els.progressText.textContent = t('gamesProgressFocus', state.currentIndex + 1, total);
  } else {
    els.progressText.textContent = t('gamesCountList', total);
  }

  if (state.removedCount > 0) {
    els.removedCounter.classList.remove('hidden');
    els.removedCounter.textContent = t('removedCounter', state.removedCount);
  } else {
    els.removedCounter.classList.add('hidden');
  }

  els.btnUndo.disabled = state.undoStack.length === 0;
}

function renderCurrentView() {
  els.btnViewFocus.classList.toggle('active', state.viewMode === 'focus');
  els.btnViewList.classList.toggle('active', state.viewMode === 'list');

  updateStatusBar();

  if (state.viewMode === 'focus') {
    els.focusView.classList.remove('hidden');
    els.listView.classList.add('hidden');
    renderFocusCard();
  } else {
    els.focusView.classList.add('hidden');
    els.listView.classList.remove('hidden');
    renderListView();
  }
}

function renderFocusSidebar() {
  els.sidebarCount.textContent = String(state.filteredItems.length);
  els.sidebarList.innerHTML = '';

  const frag = document.createDocumentFragment();
  let activeEl = null;

  state.filteredItems.forEach((item, idx) => {
    const d = item.details;
    const isActive = idx === state.currentIndex;
    const fallbackHeader = `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${item.appid}/header.jpg`;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `sidebar-item${isActive ? ' active' : ''}`;
    btn.addEventListener('click', () => {
      state.currentIndex = idx;
      state.currentShotIndex = 0;
      renderCurrentView();
    });

    const thumb = document.createElement('img');
    thumb.className = 'sidebar-thumb';
    thumb.src = d?.headerImage || fallbackHeader;
    thumb.loading = 'lazy';
    thumb.alt = '';

    const info = document.createElement('div');
    info.className = 'sidebar-item-info';

    const title = document.createElement('div');
    title.className = 'sidebar-item-title';
    title.textContent = d?.name || `#${item.appid}`;

    const sub = document.createElement('div');
    sub.className = 'sidebar-item-sub';

    if (d?.review?.count > 0) {
      const rev = document.createElement('span');
      rev.textContent = `${d.review.percent}%`;
      sub.appendChild(rev);
    }

    if (d?.price?.discountPercent > 0) {
      const disc = document.createElement('span');
      disc.className = 'sidebar-discount';
      disc.textContent = `-${d.price.discountPercent}%`;
      sub.appendChild(disc);
    }

    if (item.categoryIds.length > 0) {
      const catDot = document.createElement('span');
      catDot.className = 'sidebar-cat-dot';
      catDot.textContent = `• ${item.categoryIds.length}`;
      sub.appendChild(catDot);
    }

    info.append(title, sub);
    btn.append(thumb, info);
    frag.appendChild(btn);

    if (isActive) activeEl = btn;
  });

  els.sidebarList.appendChild(frag);
  if (activeEl) {
    activeEl.scrollIntoView({ block: 'nearest' });
  }
}

function renderScreenshotStage(details) {
  const screens = details?.screenshots?.length ? details.screenshots : [details?.headerImage].filter(Boolean);
  if (state.currentShotIndex >= screens.length) state.currentShotIndex = 0;
  if (state.currentShotIndex < 0) state.currentShotIndex = Math.max(0, screens.length - 1);

  const activeUrl = screens[state.currentShotIndex] || '';
  els.stageImg.src = activeUrl;
  els.shotCounter.textContent = screens.length > 0 ? `${state.currentShotIndex + 1} / ${screens.length}` : '0 / 0';

  els.btnPrevShot.classList.toggle('hidden', screens.length <= 1);
  els.btnNextShot.classList.toggle('hidden', screens.length <= 1);

  els.thumbStrip.innerHTML = '';
  screens.forEach((url, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `thumb-btn${idx === state.currentShotIndex ? ' active' : ''}`;
    btn.title = t('shotTitle', idx + 1);
    const img = document.createElement('img');
    img.src = url;
    img.loading = 'lazy';
    img.alt = '';
    btn.appendChild(img);
    btn.addEventListener('click', () => {
      state.currentShotIndex = idx;
      renderScreenshotStage(details);
    });
    els.thumbStrip.appendChild(btn);
  });
}

function renderFocusCard() {
  const item = state.filteredItems[state.currentIndex];
  if (!item) {
    els.focusLayout.classList.add('hidden');
    els.focusEmpty.classList.remove('hidden');
    return;
  }

  els.focusEmpty.classList.add('hidden');
  els.focusLayout.classList.remove('hidden');

  renderFocusSidebar();

  const d = item.details;
  const fallbackHeader = `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${item.appid}/header.jpg`;

  els.gameHeaderImg.src = d?.headerImage || fallbackHeader;
  els.gameTitleLink.textContent = d?.name || `${t('loadingShort')} (#${item.appid})`;
  els.gameTitleLink.href = d?.storeUrl || `https://store.steampowered.com/app/${item.appid}/`;
  els.gameRelease.textContent = `${t('releasePrefix')}: ${formatReleaseDisplay(d)}`;
  els.gameAdded.textContent = `${t('addedPrefix')}: ${formatDate(item.dateAdded)}`;

  // Reviews
  const rev = d?.review;
  els.reviewBadge.className = `review-badge ${rev?.sentiment || 'none'}`;
  if (rev && rev.count > 0) {
    els.reviewLabel.textContent = `${rev.label} (${rev.percent}%)`;
    els.reviewDetail.textContent = t('reviewsCount', formatNumber(rev.count));
  } else {
    els.reviewLabel.textContent = d ? t('noReviews') : t('loadingShort');
    els.reviewDetail.textContent = '';
  }

  // Price
  const price = d?.price;
  if (price && price.discountPercent > 0) {
    els.discountBadge.classList.remove('hidden');
    els.discountBadge.textContent = `-${price.discountPercent}%`;
    els.priceOriginal.classList.remove('hidden');
    els.priceOriginal.textContent = price.formattedOriginal;
  } else {
    els.discountBadge.classList.add('hidden');
    els.priceOriginal.classList.add('hidden');
  }
  els.priceFinal.textContent = formatPriceDisplay(d);

  // Tags
  els.gameTags.innerHTML = '';
  for (const tag of d?.tags || []) {
    const span = document.createElement('span');
    span.className = 'tag-chip';
    span.textContent = tag;
    els.gameTags.appendChild(span);
  }

  // Screenshots
  renderScreenshotStage(d || { headerImage: fallbackHeader, screenshots: [fallbackHeader] });

  // Categories
  els.categoryChips.innerHTML = '';
  if (state.categories.length === 0) {
    const hint = document.createElement('div');
    hint.className = 'cat-empty-hint';
    hint.textContent = t('noCategoriesHint');
    els.categoryChips.appendChild(hint);
  } else {
    state.categories.forEach((cat, idx) => {
      const isAssigned = item.categoryIds.includes(cat.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cat-chip${isAssigned ? ' active' : ''}`;

      if (idx < 9) {
        const keyBadge = document.createElement('span');
        keyBadge.className = 'cat-key';
        keyBadge.textContent = String(idx + 1);
        btn.appendChild(keyBadge);
      }

      const label = document.createElement('span');
      label.textContent = `${isAssigned ? '✓ ' : ''}${cat.name}`;
      btn.appendChild(label);

      btn.addEventListener('click', () => handleToggleCategory(item, cat));
      els.categoryChips.appendChild(btn);
    });
  }

  // Preload upcoming games' screenshots for instant transitions
  preloadUpcomingGames(state.filteredItems, state.currentIndex, 6);

  // Ensure current & next few games have their Steam categories loaded immediately
  ensureCategoriesForWindow(state.currentIndex, 5);
}

function renderListView() {
  els.listGrid.innerHTML = '';

  if (state.filteredItems.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-box';
    const h2 = document.createElement('h2');
    h2.textContent = t('emptyListTitle');
    const p = document.createElement('p');
    p.textContent = t('emptyListDesc');
    empty.append(h2, p);
    els.listGrid.appendChild(empty);
    els.listMoreWrap.classList.add('hidden');
    return;
  }

  const slice = state.filteredItems.slice(0, state.listLimit);
  const frag = document.createDocumentFragment();

  slice.forEach((item, idx) => {
    const d = item.details;
    const fallbackHeader = `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${item.appid}/header.jpg`;

    const card = document.createElement('article');
    card.className = 'list-card';

    const imgWrap = document.createElement('div');
    imgWrap.className = 'list-card-img-wrap';
    imgWrap.title = t('inspectBtn');
    imgWrap.addEventListener('click', () => {
      state.currentIndex = idx;
      state.currentShotIndex = 0;
      state.viewMode = 'focus';
      renderCurrentView();
    });

    const img = document.createElement('img');
    img.src = d?.headerImage || fallbackHeader;
    img.loading = 'lazy';
    img.alt = d?.name || '';
    imgWrap.appendChild(img);

    if (d?.price?.discountPercent > 0) {
      const disc = document.createElement('span');
      disc.className = 'list-card-discount';
      disc.textContent = `-${d.price.discountPercent}%`;
      imgWrap.appendChild(disc);
    }

    const body = document.createElement('div');
    body.className = 'list-card-body';

    const title = document.createElement('a');
    title.className = 'list-card-title';
    title.href = d?.storeUrl || `https://store.steampowered.com/app/${item.appid}/`;
    title.target = '_blank';
    title.rel = 'noopener';
    title.textContent = d?.name || `App #${item.appid}`;

    const meta = document.createElement('div');
    meta.className = 'list-card-meta';

    const revSpan = document.createElement('span');
    revSpan.className = `review-badge ${d?.review?.sentiment || 'none'}`;
    const revInner = document.createElement('span');
    revInner.className = 'review-label';
    revInner.style.fontSize = '12px';
    revInner.textContent =
      d?.review?.count > 0 ? `${d.review.label} (${d.review.percent}%)` : t('noReviews');
    revSpan.appendChild(revInner);

    const priceSpan = document.createElement('strong');
    priceSpan.textContent = formatPriceDisplay(d);

    meta.append(revSpan, priceSpan);

    const catsWrap = document.createElement('div');
    catsWrap.className = 'list-card-cats';
    for (const cat of state.categories) {
      const isAssigned = item.categoryIds.includes(cat.id);
      const cbtn = document.createElement('button');
      cbtn.type = 'button';
      cbtn.className = `mini-cat-btn${isAssigned ? ' active' : ''}`;
      cbtn.textContent = `${isAssigned ? '✓ ' : ''}${cat.name}`;
      cbtn.addEventListener('click', () => handleToggleCategory(item, cat, false));
      catsWrap.appendChild(cbtn);
    }

    const actions = document.createElement('div');
    actions.className = 'list-card-actions';

    const focusBtn = document.createElement('button');
    focusBtn.type = 'button';
    focusBtn.className = 'btn btn-secondary';
    focusBtn.textContent = t('inspectBtn');
    focusBtn.addEventListener('click', () => {
      state.currentIndex = idx;
      state.currentShotIndex = 0;
      state.viewMode = 'focus';
      renderCurrentView();
    });

    const remBtn = document.createElement('button');
    remBtn.type = 'button';
    remBtn.className = 'btn btn-danger';
    remBtn.textContent = t('removeShortBtn');
    remBtn.addEventListener('click', () => requestRemoveGame(item));

    actions.append(focusBtn, remBtn);
    body.append(title, meta, catsWrap, actions);
    card.append(imgWrap, body);
    frag.appendChild(card);
  });

  els.listGrid.appendChild(frag);
  els.listMoreWrap.classList.toggle('hidden', state.filteredItems.length <= state.listLimit);
}

// Navigation
function goToNextGame() {
  if (state.filteredItems.length === 0) return;
  if (state.currentIndex < state.filteredItems.length - 1) {
    state.currentIndex += 1;
    state.currentShotIndex = 0;
    renderCurrentView();
  } else {
    showToast(t('toastEndOfList'));
  }
}

function goToPrevGame() {
  if (state.filteredItems.length === 0) return;
  if (state.currentIndex > 0) {
    state.currentIndex -= 1;
    state.currentShotIndex = 0;
    renderCurrentView();
  }
}

function stepScreenshot(delta) {
  const item = state.filteredItems[state.currentIndex];
  if (!item?.details) return;
  const total = item.details.screenshots?.length || 1;
  state.currentShotIndex = (state.currentShotIndex + delta + total) % total;
  renderScreenshotStage(item.details);
}

function openConfirmRemoveModal(item) {
  state.pendingRemoveItem = item;
  const gameName = item.details?.name || `App #${item.appid}`;
  els.confirmModalTitle.textContent = t('confirmModalTitle');
  els.confirmModalDesc.textContent = t('confirmModalDesc', gameName);
  els.chkDontAskAgain.checked = false;
  els.confirmModal.classList.remove('hidden');
  els.btnConfirmRemove.focus();
}

function closeConfirmRemoveModal() {
  state.pendingRemoveItem = null;
  els.confirmModal.classList.add('hidden');
}

function requestRemoveGame(item) {
  if (!item || !state.session) return;
  if (state.confirmRemove) {
    openConfirmRemoveModal(item);
  } else {
    handleRemoveGame(item);
  }
}

// Optimistic Steam Actions
async function handleRemoveGame(item) {
  if (!item || !state.session) return;

  const allIdx = state.allItems.findIndex((it) => it.appid === item.appid);
  if (allIdx === -1) return;

  const removedItem = state.allItems[allIdx];
  const prevFilteredIdx = state.currentIndex;

  state.allItems.splice(allIdx, 1);
  state.removedCount += 1;
  state.undoStack.push({
    type: 'remove',
    item: removedItem,
    allIdx,
    filteredIdx: prevFilteredIdx
  });

  rebuildFilterOptions();
  applyFilterAndSort();
  if (state.currentIndex >= state.filteredItems.length) {
    state.currentIndex = Math.max(0, state.filteredItems.length - 1);
  }
  state.currentShotIndex = 0;
  renderCurrentView();
  showToast(t('toastRemoved', removedItem.details?.name || removedItem.appid));

  try {
    await removeFromWishlist(removedItem.appid, state.session);
  } catch (err) {
    state.allItems.splice(allIdx, 0, removedItem);
    state.removedCount = Math.max(0, state.removedCount - 1);
    rebuildFilterOptions();
    applyFilterAndSort(removedItem.appid);
    renderCurrentView();
    showToast(t('toastRemoveFailed', err.message), true);
  }
}

async function handleToggleCategory(item, cat, allowAutoAdvance = true) {
  if (!item || !cat || !state.session) return;

  const wasAssigned = item.categoryIds.includes(cat.id);
  const currentAppId = item.appid;

  if (wasAssigned) {
    item.categoryIds = item.categoryIds.filter((id) => id !== cat.id);
  } else {
    item.categoryIds = [...item.categoryIds, cat.id];
  }

  state.undoStack.push({
    type: 'category',
    appid: item.appid,
    categoryId: cat.id,
    categoryName: cat.name,
    added: !wasAssigned
  });

  rebuildFilterOptions();

  const shouldAdvance =
    allowAutoAdvance &&
    state.viewMode === 'focus' &&
    !wasAssigned &&
    state.autoAdvance;

  if (state.filter === 'uncategorized' && !wasAssigned) {
    applyFilterAndSort();
    state.currentShotIndex = 0;
  } else if (shouldAdvance) {
    applyFilterAndSort(currentAppId);
    if (state.currentIndex < state.filteredItems.length - 1) {
      state.currentIndex += 1;
      state.currentShotIndex = 0;
    }
  } else {
    applyFilterAndSort(currentAppId);
  }

  renderCurrentView();
  showToast(wasAssigned ? t('toastCatRemoved', cat.name) : t('toastCatAdded', cat.name));

  try {
    if (wasAssigned) {
      await removeItemFromCategory(item.appid, cat.id, state.session);
    } else {
      await addItemToCategory(item.appid, { categoryId: cat.id }, state.session);
    }
  } catch (err) {
    if (wasAssigned) {
      if (!item.categoryIds.includes(cat.id)) item.categoryIds.push(cat.id);
    } else {
      item.categoryIds = item.categoryIds.filter((id) => id !== cat.id);
    }
    rebuildFilterOptions();
    applyFilterAndSort(currentAppId);
    renderCurrentView();
    showToast(t('toastCatFailed', err.message), true);
  }
}

async function handleCreateCategory(e) {
  e.preventDefault();
  const name = els.newCatInput.value.trim();
  const item = state.filteredItems[state.currentIndex];
  if (!name || !item || !state.session) return;

  const existing = state.categories.find((c) => c.name.toLowerCase() === name.toLowerCase());
  if (existing) {
    els.newCatInput.value = '';
    if (!item.categoryIds.includes(existing.id)) {
      await handleToggleCategory(item, existing);
    } else {
      showToast(t('toastAlreadyInCat', existing.name));
    }
    return;
  }

  els.newCatInput.disabled = true;
  try {
    const res = await addItemToCategory(item.appid, { categoryName: name }, state.session);
    const newId = res.categoryId || `local-${Date.now()}`;
    const newCat = { id: newId, name };
    state.categories.push(newCat);
    if (!item.categoryIds.includes(newId)) {
      item.categoryIds.push(newId);
    }
    els.newCatInput.value = '';
    rebuildFilterOptions();
    applyFilterAndSort(item.appid);
    renderCurrentView();
    showToast(t('toastCatCreated', name));
  } catch (err) {
    showToast(t('toastCatCreateFailed', err.message), true);
  } finally {
    els.newCatInput.disabled = false;
  }
}

async function handleUndo() {
  const action = state.undoStack.pop();
  if (!action || !state.session) return;

  updateStatusBar();

  if (action.type === 'remove') {
    const { item, allIdx } = action;
    state.allItems.splice(Math.min(allIdx, state.allItems.length), 0, item);
    state.removedCount = Math.max(0, state.removedCount - 1);
    rebuildFilterOptions();
    applyFilterAndSort(item.appid);
    state.currentShotIndex = 0;
    renderCurrentView();
    showToast(t('toastRestored', item.details?.name || item.appid));

    try {
      await addToWishlist(item.appid, state.session);
      for (const cid of item.categoryIds) {
        await addItemToCategory(item.appid, { categoryId: cid }, state.session).catch(() => {});
      }
    } catch (err) {
      showToast(t('toastRestoreFailed', err.message), true);
    }
  } else if (action.type === 'category') {
    const item = state.allItems.find((it) => it.appid === action.appid);
    if (!item) return;

    if (action.added) {
      item.categoryIds = item.categoryIds.filter((id) => id !== action.categoryId);
    } else if (!item.categoryIds.includes(action.categoryId)) {
      item.categoryIds.push(action.categoryId);
    }

    rebuildFilterOptions();
    applyFilterAndSort(item.appid);
    renderCurrentView();
    showToast(t('toastCatUndone', action.categoryName));

    try {
      if (action.added) {
        await removeItemFromCategory(item.appid, action.categoryId, state.session);
      } else {
        await addItemToCategory(item.appid, { categoryId: action.categoryId }, state.session);
      }
    } catch (err) {
      showToast(t('toastUndoFailed', err.message), true);
    }
  }
}

const pendingCatAppIds = new Set();

async function loadSingleItemCategories(item) {
  if (!item || item.categoriesLoaded || pendingCatAppIds.has(item.appid) || !state.session) return;
  pendingCatAppIds.add(item.appid);
  try {
    const cids = await fetchItemCategories(item.appid, state.session);
    item.categoryIds = cids;
    item.categoriesLoaded = true;
  } catch {
    item.categoriesLoaded = true;
  } finally {
    pendingCatAppIds.delete(item.appid);
  }
}

async function ensureCategoriesForWindow(startIndex, count = 5) {
  const targets = [];
  for (let i = startIndex; i < Math.min(startIndex + count, state.filteredItems.length); i++) {
    const it = state.filteredItems[i];
    if (it && !it.categoriesLoaded && !pendingCatAppIds.has(it.appid)) {
      targets.push(it);
    }
  }
  if (targets.length === 0) return;

  await Promise.all(targets.map(loadSingleItemCategories));
  rebuildFilterOptions();
  const currentAppId = state.filteredItems[state.currentIndex]?.appid ?? null;
  applyFilterAndSort(currentAppId);
  renderCurrentView();
}

async function hydrateAllItemCategories(items) {
  const CONCURRENCY = 6;
  let idx = 0;

  async function worker() {
    while (idx < items.length) {
      if (state.bgLoadCancelled) return;
      const item = items[idx++];
      if (item.categoriesLoaded) continue;
      await loadSingleItemCategories(item);
      if (idx % 24 === 0 || idx === items.length) {
        rebuildFilterOptions();
        const currentAppId = state.filteredItems[state.currentIndex]?.appid ?? null;
        applyFilterAndSort(currentAppId);
        renderCurrentView();
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
}

// Progressive Batch Loader for Store Details
async function hydrateDetailsInBatches(items) {
  const BATCH_SIZE = 50;
  let loaded = 0;
  const total = items.length;
  const steamLang = currentSteamLang();

  for (let i = 0; i < total; i += BATCH_SIZE) {
    if (state.bgLoadCancelled) return;

    const chunk = items.slice(i, i + BATCH_SIZE);
    const appIds = chunk.map((it) => it.appid);

    try {
      const detailsMap = await fetchStoreItemsBatch(appIds, state.session, state.tagMap, steamLang);
      for (const item of chunk) {
        if (detailsMap.has(item.appid)) {
          item.details = detailsMap.get(item.appid);
        }
      }
    } catch (err) {
      console.warn('[SteamWL] Batch load warning:', err);
    }

    loaded = Math.min(i + BATCH_SIZE, total);

    if (i === 0) {
      applyFilterAndSort();
      hideLoadingState();
    } else {
      const currentAppId = state.filteredItems[state.currentIndex]?.appid ?? null;
      applyFilterAndSort(currentAppId);
      renderCurrentView();
    }

    if (loaded < total) {
      els.bgLoadingPill.classList.remove('hidden');
      els.bgLoadingPill.textContent = t('bgLoading', loaded, total);
    } else {
      els.bgLoadingPill.classList.add('hidden');
    }
  }
}

async function checkHostPermissions() {
  if (!extApi?.permissions?.contains) return true;
  try {
    return await extApi.permissions.contains({
      origins: ['https://store.steampowered.com/*', 'https://api.steampowered.com/*']
    });
  } catch {
    return true;
  }
}

async function init() {
  state.bgLoadCancelled = true;
  await new Promise((r) => setTimeout(r, 0));
  state.bgLoadCancelled = false;

  state.undoStack = [];
  state.removedCount = 0;
  state.currentIndex = 0;
  state.currentShotIndex = 0;
  state.listLimit = 60;

  els.btnGrantPerms.classList.add('hidden');

  const hasPerms = await checkHostPermissions();
  if (!hasPerms) {
    els.accountMeta.textContent = t('permRequiredMeta');
    setLoadingState(t('statePermTitle'), t('statePermDesc'), true);
    els.btnGrantPerms.classList.remove('hidden');
    return;
  }

  setLoadingState(t('stateCheckingSession'), t('stateCheckingSessionDesc'));

  try {
    const session = await fetchSteamSession();
    state.session = session;
    els.accountMeta.textContent = session.personaName
      ? `${session.personaName} • ${session.countryCode}`
      : `SteamID: ${session.steamId}`;

    setLoadingState(t('stateFetchingWishlist'), t('stateFetchingWishlistDesc'));

    const [{ items, categories, needsPerItemCategories }, tagMap] = await Promise.all([
      fetchWishlistAndCategories(session),
      fetchTagDictionary(currentSteamLang())
    ]);

    state.allItems = items;
    state.categories = categories;
    state.tagMap = tagMap;

    rebuildFilterOptions();

    if (items.length === 0) {
      applyFilterAndSort();
      hideLoadingState();
      return;
    }

    setLoadingState(t('stateGamesFound', items.length), t('stateGamesFoundDesc'));

    if (needsPerItemCategories) {
      Promise.all(items.slice(0, 10).map(loadSingleItemCategories)).then(() => {
        rebuildFilterOptions();
        const currentAppId = state.filteredItems[state.currentIndex]?.appid ?? null;
        applyFilterAndSort(currentAppId);
        renderCurrentView();
        hydrateAllItemCategories(items);
      });
    }

    await hydrateDetailsInBatches(items);
  } catch (err) {
    console.error('[SteamWL] Init error:', err);
    els.accountMeta.textContent = t('noConnection');
    setLoadingState(
      err.code === 'NOT_LOGGED_IN' ? t('stateLoginTitle') : t('stateErrorTitle'),
      err.code === 'NOT_LOGGED_IN' ? t('errNoSession') : err.message,
      true
    );
  }
}

// Event Listeners
els.btnViewFocus.addEventListener('click', () => {
  state.viewMode = 'focus';
  renderCurrentView();
});

els.btnViewList.addEventListener('click', () => {
  state.viewMode = 'list';
  renderCurrentView();
});

els.filterSelect.addEventListener('change', () => {
  state.filter = els.filterSelect.value;
  state.currentIndex = 0;
  state.currentShotIndex = 0;
  state.listLimit = 60;
  applyFilterAndSort();
  renderCurrentView();
});

els.sortSelect.addEventListener('change', () => {
  state.sort = els.sortSelect.value;
  savePreference({ sort: state.sort });
  state.currentIndex = 0;
  state.currentShotIndex = 0;
  applyFilterAndSort();
  renderCurrentView();
});

els.searchInput.addEventListener('input', () => {
  state.search = els.searchInput.value;
  state.currentIndex = 0;
  state.currentShotIndex = 0;
  state.listLimit = 60;
  applyFilterAndSort();
  renderCurrentView();
});

els.langSelect.addEventListener('change', () => {
  state.lang = els.langSelect.value === 'tr' ? 'tr' : 'en';
  savePreference({ lang: state.lang });
  applyStaticTranslations();
  rebuildFilterOptions();
  renderCurrentView();
});

els.chkAutoAdvance.addEventListener('change', () => {
  state.autoAdvance = els.chkAutoAdvance.checked;
  savePreference({ autoAdvance: state.autoAdvance });
});

els.chkConfirmRemove.addEventListener('change', () => {
  state.confirmRemove = els.chkConfirmRemove.checked;
  savePreference({ confirmRemove: state.confirmRemove });
});

els.btnCloseConfirm.addEventListener('click', closeConfirmRemoveModal);
els.btnCancelRemove.addEventListener('click', closeConfirmRemoveModal);
els.confirmModal.addEventListener('click', (e) => {
  if (e.target === els.confirmModal) closeConfirmRemoveModal();
});
els.btnConfirmRemove.addEventListener('click', () => {
  const item = state.pendingRemoveItem;
  if (els.chkDontAskAgain.checked) {
    state.confirmRemove = false;
    els.chkConfirmRemove.checked = false;
    savePreference({ confirmRemove: false });
  }
  closeConfirmRemoveModal();
  if (item) handleRemoveGame(item);
});

els.btnUndo.addEventListener('click', handleUndo);
els.btnRefresh.addEventListener('click', init);
els.btnRetry.addEventListener('click', init);
els.btnGrantPerms.addEventListener('click', async () => {
  try {
    const granted = await extApi.permissions.request({
      origins: ['https://store.steampowered.com/*', 'https://api.steampowered.com/*']
    });
    if (granted) init();
  } catch (err) {
    showToast(t('toastPermFailed', err.message), true);
  }
});

els.btnResetFilter.addEventListener('click', () => {
  state.filter = 'all';
  state.search = '';
  els.filterSelect.value = 'all';
  els.searchInput.value = '';
  state.currentIndex = 0;
  state.currentShotIndex = 0;
  applyFilterAndSort();
  renderCurrentView();
});

els.btnPrevShot.addEventListener('click', () => stepScreenshot(-1));
els.btnNextShot.addEventListener('click', () => stepScreenshot(1));
els.btnPrevGame.addEventListener('click', goToPrevGame);
els.btnNextGame.addEventListener('click', goToNextGame);
els.btnRemove.addEventListener('click', () => {
  const item = state.filteredItems[state.currentIndex];
  if (item) requestRemoveGame(item);
});

els.newCatForm.addEventListener('submit', handleCreateCategory);

els.btnLoadMore.addEventListener('click', () => {
  state.listLimit += 60;
  renderListView();
});

// Help Modal
els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));
els.helpModal.addEventListener('click', (e) => {
  if (e.target === els.helpModal) els.helpModal.classList.add('hidden');
});

// Keyboard Shortcuts
document.addEventListener('keydown', (e) => {
  if (!els.confirmModal.classList.contains('hidden')) {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeConfirmRemoveModal();
    } else if (e.key === 'Enter' && e.target !== els.btnCancelRemove && e.target !== els.btnCloseConfirm) {
      e.preventDefault();
      els.btnConfirmRemove.click();
    }
    return;
  }

  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  if (!els.helpModal.classList.contains('hidden')) {
    if (e.key === 'Escape') els.helpModal.classList.add('hidden');
    return;
  }

  if (e.key === 'l' || e.key === 'L') {
    e.preventDefault();
    state.viewMode = state.viewMode === 'focus' ? 'list' : 'focus';
    renderCurrentView();
    return;
  }

  if ((e.key === 'z' || e.key === 'Z') && (e.ctrlKey || e.metaKey || !e.altKey)) {
    if (state.undoStack.length > 0) {
      e.preventDefault();
      handleUndo();
    }
    return;
  }

  if (state.viewMode !== 'focus') return;

  const currentItem = state.filteredItems[state.currentIndex];
  if (!currentItem) return;

  if (e.key === 'ArrowRight') {
    e.preventDefault();
    stepScreenshot(1);
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    stepScreenshot(-1);
  } else if (e.key === 'ArrowDown' || e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    goToNextGame();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    goToPrevGame();
  } else if (e.key === 'x' || e.key === 'X' || e.key === 'Delete') {
    e.preventDefault();
    requestRemoveGame(currentItem);
  } else if (e.key >= '1' && e.key <= '9') {
    const idx = Number(e.key) - 1;
    const cat = state.categories[idx];
    if (cat) {
      e.preventDefault();
      handleToggleCategory(currentItem, cat);
    }
  }
});

// Boot
loadPreferences().then(init);
