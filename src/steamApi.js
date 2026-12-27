// Steam Wishlist & Store Browse API Client
// Uses the user's active store.steampowered.com session (no API key or password required)

const STORE_BASE = 'https://store.steampowered.com';
const API_BASE = 'https://api.steampowered.com';
const ASSET_CDN = 'https://shared.fastly.steamstatic.com/store_item_assets/';

/**
 * Decode HTML entities in attribute values if needed
 */
function safeJsonParse(str) {
  if (!str) return null;
  try {
    return JSON.parse(str);
  } catch {
    return null;
  }
}

/**
 * Decode JWT payload (base64url) to extract `sub` (steamId) from webapi_token
 */
function decodeJwtPayload(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length < 2) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

/**
 * Recursively search any parsed JSON object or string for a webapi_token JWT
 */
function findWebApiToken(val) {
  if (!val) return null;
  if (typeof val === 'string') {
    if (val.startsWith('ey') && val.split('.').length === 3 && val.length > 40) {
      return val;
    }
    return null;
  }
  if (typeof val === 'object') {
    if (typeof val.webapi_token === 'string' && val.webapi_token.length > 20) {
      return val.webapi_token;
    }
    for (const v of Object.values(val)) {
      const found = findWebApiToken(v);
      if (found) return found;
    }
  }
  return null;
}

/**
 * Parse session fields from a Steam HTML page
 */
function parseSteamHtml(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const configEls = [
    doc.getElementById('application_config'),
    doc.getElementById('webui_config'),
    ...doc.querySelectorAll('[data-loyalty_webapi_token], [data-store_user_config], [data-loyaltystore]')
  ].filter(Boolean);

  let webapiToken = null;
  let steamId = null;
  let sessionId = null;
  let language = null;
  let countryCode = null;
  let personaName = null;

  // Extract public Steam display name (persona name), never private login account_name
  const pulldownEl = doc.getElementById('account_pulldown');
  if (pulldownEl && pulldownEl.textContent) {
    const text = pulldownEl.textContent.trim();
    if (text) personaName = text;
  }

  for (const el of configEls) {
    for (const attr of Array.from(el.attributes)) {
      if (!attr.name.startsWith('data-')) continue;
      const parsed = safeJsonParse(attr.value);

      if (!webapiToken) {
        if (attr.name.includes('token')) {
          const rawVal = typeof parsed === 'string' ? parsed : attr.value.replace(/^"|"$/g, '').trim();
          if (rawVal.length > 20 && !rawVal.startsWith('{') && !rawVal.startsWith('[')) {
            webapiToken = rawVal;
          }
        }
        if (!webapiToken) {
          const found = findWebApiToken(parsed);
          if (found) webapiToken = found;
        }
      }

      if (attr.name === 'data-userinfo' && parsed) {
        if (!steamId && parsed.steamid && String(parsed.steamid) !== '0') steamId = String(parsed.steamid);
        if (!countryCode && parsed.country_code) countryCode = String(parsed.country_code).toUpperCase();
        if (!personaName && parsed.persona_name) personaName = String(parsed.persona_name).trim();
      }

      if (attr.name === 'data-config' && parsed) {
        if (!language && parsed.LANGUAGE) language = String(parsed.LANGUAGE).toLowerCase();
        if (!countryCode && parsed.COUNTRY) countryCode = String(parsed.COUNTRY).toUpperCase();
      }
    }
  }

  if (!webapiToken) {
    const tokenMatch =
      html.match(/"webapi_token"\s*:\s*"([^"]{20,})"/) ||
      html.match(/&quot;webapi_token&quot;\s*:\s*&quot;([^&]{20,})&quot;/);
    if (tokenMatch) webapiToken = tokenMatch[1];
  }

  if (!steamId) {
    const steamIdMatch = html.match(/g_steamID\s*=\s*"(\d+)"/);
    if (steamIdMatch && steamIdMatch[1] !== '0') steamId = steamIdMatch[1];
  }

  const sessionMatch = html.match(/g_sessionID\s*=\s*"([^"]+)"/);
  if (sessionMatch) sessionId = sessionMatch[1];

  return { webapiToken, steamId, sessionId, language, countryCode, personaName };
}

const extApi = typeof browser !== 'undefined' ? browser : chrome;

/**
 * Read a Steam cookie (including across Firefox Container cookie stores if needed)
 */
async function readSteamCookie(name) {
  if (!extApi?.cookies?.getAll) return null;
  try {
    const direct = await extApi.cookies.getAll({ url: `${STORE_BASE}/`, name });
    if (direct && direct.length > 0 && direct[0].value) {
      return direct[0].value;
    }
    if (extApi.cookies.getAllCookieStores) {
      const stores = await extApi.cookies.getAllCookieStores();
      for (const store of stores) {
        const list = await extApi.cookies.getAll({
          url: `${STORE_BASE}/`,
          name,
          storeId: store.id
        });
        if (list && list.length > 0 && list[0].value) {
          return list[0].value;
        }
      }
    }
  } catch (err) {
    console.warn('[SteamWL] Cookie read error:', err);
  }
  return null;
}

/**
 * Extract active Steam session directly from steamLoginSecure cookie (<steamid>||<access_token>)
 * plus optional locale/account metadata from store.steampowered.com
 */
export async function fetchSteamSession() {
  const [loginCookieRaw, sessionCookieRaw] = await Promise.all([
    readSteamCookie('steamLoginSecure'),
    readSteamCookie('sessionid')
  ]);

  let steamId = null;
  let webapiToken = null;
  let sessionId = sessionCookieRaw || null;
  let language = 'english';
  let countryCode = 'US';
  let personaName = '';

  if (loginCookieRaw) {
    const decoded = decodeURIComponent(loginCookieRaw);
    const sepIdx = decoded.indexOf('||');
    if (sepIdx > 0) {
      const sid = decoded.slice(0, sepIdx).trim();
      const tok = decoded.slice(sepIdx + 2).trim();
      if (/^\d+$/.test(sid) && sid !== '0') steamId = sid;
      if (tok.length > 20) webapiToken = tok;
    }
  }

  if (!steamId || !webapiToken) {
    const err = new Error(
      'Steam session cookie (steamLoginSecure) not found. Please sign in at store.steampowered.com and try again.'
    );
    err.code = 'NOT_LOGGED_IN';
    throw err;
  }

  // Optional non-blocking fetch for public persona name, country & store language
  try {
    const storeRes = await fetch(`${STORE_BASE}/`, {
      credentials: 'include',
      cache: 'no-store'
    });
    if (storeRes.ok) {
      const html = await storeRes.text();
      const parsed = parseSteamHtml(html);
      if (parsed.language) language = parsed.language;
      if (parsed.countryCode) countryCode = parsed.countryCode;
      if (parsed.personaName) personaName = parsed.personaName;
      if (!sessionId && parsed.sessionId) sessionId = parsed.sessionId;
    }
  } catch {
    // defaults are fine
  }

  return {
    steamId,
    webapiToken,
    sessionId,
    language,
    countryCode,
    personaName
  };
}

/**
 * Helper to call Steam Web API service methods with access_token
 */
async function callSteamService(interfaceName, methodName, { method = 'GET', accessToken, input = null, formFields = null } = {}) {
  const url = new URL(`${API_BASE}/${interfaceName}/${methodName}/v1/`);
  if (accessToken) {
    url.searchParams.set('access_token', accessToken);
  }

  const fetchOpts = { method };

  if (method === 'GET') {
    if (input) {
      url.searchParams.set('input_json', JSON.stringify(input));
    }
  } else {
    const fd = new FormData();
    if (input) {
      fd.append('input_json', JSON.stringify(input));
    }
    if (formFields) {
      for (const [k, v] of Object.entries(formFields)) {
        if (v !== undefined && v !== null) {
          fd.append(k, String(v));
        }
      }
    }
    fetchOpts.body = fd;
  }

  const res = await fetch(url.toString(), fetchOpts);
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const err = new Error(`Steam API error (${interfaceName}/${methodName}: HTTP ${res.status}) ${text.slice(0, 120)}`);
    err.status = res.status;
    throw err;
  }

  const json = await res.json();
  return json?.response ?? json;
}

function normalizeCategoryId(raw) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === 'object') {
    const id = raw.categoryid ?? raw.category_id ?? raw.id;
    return id !== undefined && id !== null ? String(id) : null;
  }
  return String(raw);
}

/**
 * Record item <-> category associations from any Steam response array shape
 */
function ingestItemCategoryMappings(entries, itemCategoryMap) {
  if (!Array.isArray(entries)) return;

  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue;

    // Shape A: { appid, categoryid } or { appid, category_id }
    const appid = Number(entry.appid ?? entry.app_id ?? 0);
    const singleCatId = normalizeCategoryId(entry.categoryid ?? entry.category_id);
    if (appid && singleCatId) {
      if (!itemCategoryMap.has(appid)) itemCategoryMap.set(appid, new Set());
      itemCategoryMap.get(appid).add(singleCatId);
    }

    // Shape B: { appid, categories / categoryids / category_ids: [...] }
    const multiCats = entry.categories || entry.categoryids || entry.category_ids || entry.category_id_list;
    if (appid && Array.isArray(multiCats)) {
      if (!itemCategoryMap.has(appid)) itemCategoryMap.set(appid, new Set());
      for (const c of multiCats) {
        const cid = normalizeCategoryId(c);
        if (cid) itemCategoryMap.get(appid).add(cid);
      }
    }

    // Shape C: { categoryid, appids / items / apps: [...] }
    const catApps = entry.appids || entry.app_ids || entry.items || entry.apps;
    if (singleCatId && Array.isArray(catApps)) {
      for (const a of catApps) {
        const aid = Number(typeof a === 'object' ? (a.appid ?? a.app_id) : a);
        if (!aid) continue;
        if (!itemCategoryMap.has(aid)) itemCategoryMap.set(aid, new Set());
        itemCategoryMap.get(aid).add(singleCatId);
      }
    }
  }
}

/**
 * Fetch categories assigned to a single wishlist item via IWishlistService/GetItemCategories
 */
export async function fetchItemCategories(appid, session) {
  const resp = await callSteamService('IWishlistService', 'GetItemCategories', {
    method: 'GET',
    accessToken: session.webapiToken,
    input: { appid: Number(appid) }
  });

  const ids = new Set();
  if (resp && typeof resp === 'object') {
    const candidates = [
      resp.categoryids,
      resp.category_ids,
      resp.categories,
      resp.item_categories
    ];
    for (const arr of candidates) {
      if (!Array.isArray(arr)) continue;
      for (const c of arr) {
        const cid = normalizeCategoryId(c);
        if (cid) ids.add(cid);
      }
    }
    // Also check any other array property just in case
    if (ids.size === 0) {
      for (const val of Object.values(resp)) {
        if (Array.isArray(val)) {
          for (const c of val) {
            const cid = normalizeCategoryId(c);
            if (cid) ids.add(cid);
          }
        }
      }
    }
  }
  return Array.from(ids);
}

/**
 * Fetch user's wishlist items AND native Steam wishlist categories + item mappings
 */
export async function fetchWishlistAndCategories(session) {
  const [wishlistResp, categoriesResp, sortedResp] = await Promise.all([
    callSteamService('IWishlistService', 'GetWishlist', {
      method: 'GET',
      accessToken: session.webapiToken,
      input: { steamid: session.steamId }
    }),
    callSteamService('IWishlistService', 'GetWishlistCategories', {
      method: 'GET',
      accessToken: session.webapiToken
    }).catch((err) => {
      console.warn('[SteamWL] GetWishlistCategories warning:', err);
      return {};
    }),
    callSteamService('IWishlistService', 'GetWishlistSortedFiltered', {
      method: 'GET',
      accessToken: session.webapiToken,
      input: {
        steamid: session.steamId,
        context: {
          language: session.language || 'turkish',
          country_code: session.countryCode || 'TR',
          steam_realm: 1
        },
        page_size: 2000
      }
    }).catch(() => ({}))
  ]);

  const rawCategories =
    categoriesResp?.categories ||
    categoriesResp?.wishlist_categories ||
    [];

  const categories = [];
  const itemCategoryMap = new Map(); // appid -> Set<categoryId>

  for (const cat of rawCategories) {
    const id = normalizeCategoryId(cat);
    if (!id) continue;
    const name = cat.name || cat.category_name || `Category #${id}`;
    const itemCount = Number(cat.item_count ?? cat.count ?? 0);
    categories.push({ id, name, itemCount });
  }

  ingestItemCategoryMappings(rawCategories, itemCategoryMap);

  const rawItems = wishlistResp?.items || [];
  ingestItemCategoryMappings(rawItems, itemCategoryMap);
  if (Array.isArray(sortedResp?.items)) {
    ingestItemCategoryMappings(sortedResp.items, itemCategoryMap);
  }

  const hasBulkCategoryMappings = itemCategoryMap.size > 0;
  const totalCategorizedHint = categories.reduce((sum, c) => sum + (c.itemCount || 0), 0);

  const items = rawItems.map((item, idx) => {
    const appid = Number(item.appid);
    const catSet = new Set(itemCategoryMap.get(appid) || []);

    return {
      appid,
      priority: Number(item.priority ?? idx + 1),
      dateAdded: Number(item.date_added || 0),
      categoryIds: Array.from(catSet),
      categoriesLoaded: hasBulkCategoryMappings || totalCategorizedHint === 0,
      details: null
    };
  });

  // Sort by Steam priority (0 usually means unranked -> put after ranked items)
  items.sort((a, b) => {
    const pa = a.priority > 0 ? a.priority : Number.MAX_SAFE_INTEGER;
    const pb = b.priority > 0 ? b.priority : Number.MAX_SAFE_INTEGER;
    if (pa !== pb) return pa - pb;
    return b.dateAdded - a.dateAdded;
  });

  return {
    items,
    categories,
    needsPerItemCategories: !hasBulkCategoryMappings && totalCategorizedHint > 0
  };
}

/**
 * Fetch localized Steam tag dictionary (tagid -> localized name)
 */
export async function fetchTagDictionary(language = 'turkish') {
  const tagMap = new Map();
  const langs = language === 'english' ? ['english'] : [language, 'english'];

  for (const lang of langs) {
    try {
      const res = await fetch(`${STORE_BASE}/tagdata/populartags/${encodeURIComponent(lang)}`);
      if (!res.ok) continue;
      const list = await res.json();
      if (Array.isArray(list)) {
        for (const t of list) {
          if (t.tagid && t.name && !tagMap.has(Number(t.tagid))) {
            tagMap.set(Number(t.tagid), t.name);
          }
        }
        if (tagMap.size > 0) break;
      }
    } catch {
      // try fallback
    }
  }
  return tagMap;
}

function buildAssetUrl(format, filename) {
  if (!filename) return null;
  if (filename.startsWith('http://') || filename.startsWith('https://')) return filename;
  if (format) {
    const path = format.replace('${FILENAME}', filename);
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    return `${ASSET_CDN}${path.replace(/^\/+/, '')}`;
  }
  return `${ASSET_CDN}${filename.replace(/^\/+/, '')}`;
}

function buildScreenshotUrl(filename) {
  if (!filename) return null;
  if (filename.startsWith('http://') || filename.startsWith('https://')) return filename;
  return `${ASSET_CDN}${filename.replace(/^\/+/, '')}`;
}

function formatReleaseDate(release, steamLang) {
  if (!release) return null;
  if (release.custom_release_date_message) return release.custom_release_date_message;
  if (release.is_coming_soon && !release.steam_release_date) return null;
  if (release.steam_release_date) {
    try {
      const locale = steamLang === 'turkish' ? 'tr-TR' : 'en-US';
      return new Intl.DateTimeFormat(locale, {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      }).format(new Date(release.steam_release_date * 1000));
    } catch {
      return new Date(release.steam_release_date * 1000).toLocaleDateString();
    }
  }
  return null;
}

function mapReviewSentimentClass(score, percent) {
  if (score >= 7 || percent >= 80) return 'positive';
  if (score >= 5 || percent >= 70) return 'mostly-positive';
  if (score >= 4 || percent >= 40) return 'mixed';
  if (score > 0) return 'negative';
  return 'none';
}

/**
 * Fetch detailed store metadata (screenshots, reviews, price, tags, release date) in batches
 */
export async function fetchStoreItemsBatch(appIds, session, tagMap, steamLang = 'english') {
  if (!appIds || appIds.length === 0) return new Map();

  const payload = {
    ids: appIds.map((appid) => ({ appid: Number(appid) })),
    context: {
      language: steamLang || 'english',
      country_code: session.countryCode || 'US',
      steam_realm: 1
    },
    data_request: {
      include_assets: true,
      include_release: true,
      include_platforms: true,
      include_screenshots: true,
      include_reviews: true,
      include_tag_count: 8
    }
  };

  const resp = await callSteamService('IStoreBrowseService', 'GetItems', {
    method: 'GET',
    accessToken: session.webapiToken,
    input: payload
  });

  const storeItems = resp?.store_items || [];
  const result = new Map();

  for (const item of storeItems) {
    const appid = Number(item.appid || item.id);
    if (!appid) continue;

    const assets = item.assets || {};
    const format = assets.asset_url_format || '';
    const fallbackHeader = `${ASSET_CDN}steam/apps/${appid}/header.jpg`;
    const headerImage =
      buildAssetUrl(format, assets.header) ||
      buildAssetUrl(format, assets.main_capsule) ||
      fallbackHeader;

    const rawScreens = [
      ...(item.screenshots?.all_ages_screenshots || []),
      ...(item.screenshots?.mature_content_screenshots || [])
    ];
    const screenshots = rawScreens
      .map((s) => buildScreenshotUrl(s.filename))
      .filter(Boolean);

    const rev = item.reviews?.summary_filtered || item.reviews?.summary_unfiltered || null;
    const reviewCount = Number(rev?.review_count || 0);
    const percentPositive = Number(rev?.percent_positive || 0);
    const reviewScore = Number(rev?.review_score || 0);
    const reviewLabel =
      rev?.review_score_label ||
      (reviewCount === 0 ? '' : `${percentPositive}%`);

    const purchase = item.best_purchase_option || null;
    const isFree = Boolean(item.is_free || item.is_free_temporarily);
    const discountPercent = Number(purchase?.discount_pct || 0);
    const finalCents = purchase?.final_price_in_cents != null ? Number(purchase.final_price_in_cents) : null;
    const formattedFinal = isFree
      ? null
      : purchase?.formatted_final_price || null;
    const formattedOriginal = discountPercent > 0 ? purchase?.formatted_original_price || '' : '';

    const rawTags = item.tags || [];
    const tagIds = rawTags.length > 0
      ? rawTags.map((t) => Number(t.tagid || t))
      : (item.tagids || []).map(Number);
    const tags = tagIds
      .slice(0, 6)
      .map((id) => tagMap.get(id))
      .filter(Boolean);

    const releaseTimestamp = Number(item.release?.steam_release_date || 0);
    const releaseText = formatReleaseDate(item.release, steamLang);
    const isComingSoon = Boolean(item.release?.is_coming_soon);

    result.set(appid, {
      appid,
      name: item.name || `App #${appid}`,
      headerImage,
      screenshots: screenshots.length > 0 ? screenshots : [headerImage],
      review: {
        count: reviewCount,
        percent: percentPositive,
        score: reviewScore,
        label: reviewLabel,
        sentiment: mapReviewSentimentClass(reviewScore, percentPositive)
      },
      price: {
        isFree,
        discountPercent,
        finalCents,
        formattedFinal,
        formattedOriginal
      },
      tags,
      release: {
        timestamp: releaseTimestamp,
        text: releaseText,
        isComingSoon
      },
      storeUrl: `${STORE_BASE}/app/${appid}/`
    });
  }

  return result;
}

/**
 * Remove a game from Steam wishlist (with storefront fallback)
 */
export async function removeFromWishlist(appid, session) {
  try {
    await callSteamService('IWishlistService', 'RemoveFromWishlist', {
      method: 'POST',
      accessToken: session.webapiToken,
      input: { appid: Number(appid) },
      formFields: { appid: Number(appid) }
    });
    return true;
  } catch (apiErr) {
    if (!session.sessionId) throw apiErr;
    const fd = new FormData();
    fd.append('sessionid', session.sessionId);
    fd.append('appid', String(appid));
    const res = await fetch(`${STORE_BASE}/api/removefromwishlist`, {
      method: 'POST',
      credentials: 'include',
      body: fd
    });
    if (!res.ok) throw apiErr;
    const json = await res.json().catch(() => ({}));
    if (json && json.success === false) throw apiErr;
    return true;
  }
}

/**
 * Re-add a game to Steam wishlist (used for Undo)
 */
export async function addToWishlist(appid, session) {
  try {
    await callSteamService('IWishlistService', 'AddToWishlist', {
      method: 'POST',
      accessToken: session.webapiToken,
      input: { appid: Number(appid) },
      formFields: { appid: Number(appid) }
    });
    return true;
  } catch (apiErr) {
    if (!session.sessionId) throw apiErr;
    const fd = new FormData();
    fd.append('sessionid', session.sessionId);
    fd.append('appid', String(appid));
    const res = await fetch(`${STORE_BASE}/api/addtowishlist`, {
      method: 'POST',
      credentials: 'include',
      body: fd
    });
    if (!res.ok) throw apiErr;
    return true;
  }
}

/**
 * Add a game to an existing native Steam wishlist category (or create a new category by name)
 */
export async function addItemToCategory(appid, { categoryId = null, categoryName = null }, session) {
  const input = { appid: Number(appid) };
  if (categoryId) input.categoryid = String(categoryId);
  if (categoryName) input.category_name = String(categoryName);

  const resp = await callSteamService('IWishlistService', 'AddWishlistItemCategory', {
    method: 'POST',
    accessToken: session.webapiToken,
    input
  });

  const returnedId = normalizeCategoryId(
    resp?.categoryid ?? resp?.category_id ?? resp?.category?.categoryid ?? categoryId
  );

  return {
    categoryId: returnedId,
    raw: resp
  };
}

/**
 * Remove a game from a native Steam wishlist category
 */
export async function removeItemFromCategory(appid, categoryId, session) {
  const input = {
    appid: Number(appid),
    categoryid: String(categoryId)
  };

  try {
    await callSteamService('IWishlistService', 'RemoveFromWishlistItemCategory', {
      method: 'POST',
      accessToken: session.webapiToken,
      input
    });
    return true;
  } catch (err) {
    if (err.status === 404) {
      await callSteamService('IWishlistService', 'RemoveWishlistItemCategory', {
        method: 'POST',
        accessToken: session.webapiToken,
        input
      });
      return true;
    }
    throw err;
  }
}
