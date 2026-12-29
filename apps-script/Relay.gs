/**
 * ExpenSpot relay: comdirect banking requests and Gemini ticket reading.
 *
 * Browsers may not call api.comdirect.de (it refuses cross-site requests), so the
 * ExpenSpot page asks this script to forward each request, through the Apps Script
 * API (scripts.run) with your own Google sign-in. Nothing is stored here: the
 * credentials and tokens only pass through in memory.
 *
 * Only comdirect's login, session and read-only banking paths are forwarded.
 *
 * Optional: put your comdirect API client_id and client_secret in this script's
 * Script Properties as COMDIRECT_CLIENT_ID and COMDIRECT_CLIENT_SECRET. When the
 * app sends them empty, they are filled in here on the way to /oauth/token, so
 * you only type your Zugangsnummer and PIN. The PIN is never stored here.
 */
var BASE = 'https://api.comdirect.de';
var ALLOWED_PATH = /^\/(oauth\/token$|api\/session\/clients\/user\/v1\/sessions|api\/banking\/)/;
var ALLOWED_METHODS = ['GET', 'POST', 'PATCH'];
var RETURNED_HEADERS = ['x-once-authentication-info'];

function relay(req) {
  if (!req || typeof req.path !== 'string' || !ALLOWED_PATH.test(req.path) || req.path.indexOf('..') >= 0)
    throw new Error('Path not allowed: ' + (req && req.path));
  if (ALLOWED_METHODS.indexOf(req.method) < 0) throw new Error('Method not allowed: ' + req.method);

  var headers = {};
  var contentType;
  Object.keys(req.headers || {}).forEach(function (k) {
    // UrlFetchApp sets Content-Type through its own option.
    if (k.toLowerCase() === 'content-type') contentType = req.headers[k];
    else headers[k] = req.headers[k];
  });

  var options = {
    method: req.method.toLowerCase(),
    headers: headers,
    muteHttpExceptions: true,
    followRedirects: false,
  };
  var body = req.path === '/oauth/token' ? withStoredClient(req.body) : req.body;
  if (body) {
    options.payload = body;
    if (contentType) options.contentType = contentType;
  }

  var res = UrlFetchApp.fetch(BASE + req.path, options);
  var all = res.getAllHeaders();
  var out = {};
  Object.keys(all).forEach(function (k) {
    if (RETURNED_HEADERS.indexOf(k.toLowerCase()) >= 0) out[k.toLowerCase()] = String(all[k]);
  });
  return { status: res.getResponseCode(), headers: out, body: res.getContentText() };
}

/** Fills an empty client_id / client_secret in the token form from Script Properties. */
function withStoredClient(body) {
  var props = PropertiesService.getScriptProperties();
  var stored = {
    client_id: props.getProperty('COMDIRECT_CLIENT_ID'),
    client_secret: props.getProperty('COMDIRECT_CLIENT_SECRET'),
  };
  var parts = String(body || '').split('&').filter(function (p) { return p; });
  var out = parts.map(function (p) {
    var key = decodeURIComponent(p.split('=')[0]);
    var value = p.indexOf('=') >= 0 ? decodeURIComponent(p.slice(p.indexOf('=') + 1).replace(/\+/g, ' ')) : '';
    if (!(key in stored) || value) return p;
    if (!stored[key]) throw new Error(key + ' was left empty and COMDIRECT_' + key.toUpperCase() + ' is not set in the relay script properties.');
    return encodeURIComponent(key) + '=' + encodeURIComponent(stored[key]);
  });
  return out.join('&');
}

/**
 * Reads a ticket photo with Gemini. The API key is kept in this script's
 * Script Properties (GEMINI_API_KEY), so it never reaches the browser.
 * Only generateContent on Gemini models is forwarded; nothing is stored.
 */
var GEMINI_MODEL = /^gemini-[a-z0-9.\-]+$/;

function gemini(model, request) {
  if (typeof model !== 'string' || !GEMINI_MODEL.test(model)) throw new Error('Model not allowed: ' + model);
  var key = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!key) throw new Error('GEMINI_API_KEY is not set in the relay script properties.');
  var res = UrlFetchApp.fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
    {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-goog-api-key': key },
      payload: JSON.stringify(request),
      muteHttpExceptions: true,
    }
  );
  return { status: res.getResponseCode(), body: res.getContentText() };
}
