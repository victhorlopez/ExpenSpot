/**
 * ExpenSpot relay: comdirect and Enable Banking requests, Gemini ticket reading, and Zepp Life weights.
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
 *
 * Optional: a model name in the Script Property GEMINI_MODEL is used instead of the
 * ones the app asks for, e.g. when Google retires them.
 */
var GEMINI_MODEL_NAME = /^gemini-[a-z0-9.\-]+$/;

function gemini(model, request) {
  var props = PropertiesService.getScriptProperties();
  model = (props.getProperty('GEMINI_MODEL') || '').trim() || model;
  if (typeof model !== 'string' || !GEMINI_MODEL_NAME.test(model)) throw new Error('Model not allowed: ' + model);
  var key = props.getProperty('GEMINI_API_KEY');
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

/**
 * Enable Banking: signs each request with the application's private key, which is kept
 * in this script's Script Properties and never reaches the browser:
 *   ENABLE_BANKING_APP_ID       the application id
 *   ENABLE_BANKING_PRIVATE_KEY  the whole .pem file (it starts with BEGIN PRIVATE KEY)
 * Only approving access and reading accounts is forwarded, never payments.
 */
var EB_BASE = 'https://api.enablebanking.com';
var EB_ALLOWED = [
  /^POST \/auth$/,
  /^POST \/sessions$/,
  /^GET \/sessions\/[\w-]+$/,
  /^GET \/accounts\/[\w-]+\/details$/,
  /^GET \/accounts\/[\w-]+\/transactions(\?[^#\s]*)?$/,
];

/** Whether the id and key are there; the app shows Enable Banking as not set up until they are. */
function enableBankingReady() {
  var props = PropertiesService.getScriptProperties();
  return !!(props.getProperty('ENABLE_BANKING_APP_ID') && props.getProperty('ENABLE_BANKING_PRIVATE_KEY'));
}

function enableBanking(req) {
  var call = req && req.method + ' ' + req.path;
  if (!EB_ALLOWED.some(function (allowed) { return allowed.test(call); })) throw new Error('Not allowed: ' + call);
  var options = {
    method: req.method.toLowerCase(),
    headers: { Authorization: 'Bearer ' + enableBankingToken_(), Accept: 'application/json' },
    muteHttpExceptions: true,
    followRedirects: false,
  };
  if (req.body) {
    options.payload = req.body;
    options.contentType = 'application/json';
  }
  var res = UrlFetchApp.fetch(EB_BASE + req.path, options);
  return { status: res.getResponseCode(), body: res.getContentText() };
}

/** A token for the next five minutes. The final _ keeps this from being called from outside. */
function enableBankingToken_() {
  if (!enableBankingReady())
    throw new Error('ENABLE_BANKING_APP_ID and ENABLE_BANKING_PRIVATE_KEY are not set in the relay script properties.');
  var props = PropertiesService.getScriptProperties();
  var now = Math.floor(Date.now() / 1000);
  var part = function (value) { return Utilities.base64EncodeWebSafe(value).replace(/=+$/, ''); };
  var unsigned =
    part(JSON.stringify({ typ: 'JWT', alg: 'RS256', kid: props.getProperty('ENABLE_BANKING_APP_ID').trim() })) + '.' +
    part(JSON.stringify({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat: now, exp: now + 300 }));
  return unsigned + '.' + part(Utilities.computeRsaSha256Signature(unsigned, pem_(props.getProperty('ENABLE_BANKING_PRIVATE_KEY'))));
}

/** The properties page may turn the key's line breaks into spaces, so they are put back. */
function pem_(text) {
  var found = /-----BEGIN PRIVATE KEY-----([\s\S]+?)-----END PRIVATE KEY-----/.exec(text.replace(/\\n/g, ' '));
  if (!found) throw new Error('ENABLE_BANKING_PRIVATE_KEY must start with BEGIN PRIVATE KEY. See "Enable Banking" in the README.');
  return '-----BEGIN PRIVATE KEY-----\n' + found[1].replace(/\s+/g, '').match(/.{1,64}/g).join('\n') + '\n-----END PRIVATE KEY-----\n';
}

/**
 * Zepp Life: reads your weight records, and nothing else, with the API its own app uses.
 * It is not an official one. Your sign-in there is kept in this script's Script Properties:
 *   ZEPP_USER_ID    the cookie "userid"
 *   ZEPP_APP_TOKEN  the cookie "apptoken"; it expires after some weeks
 *   ZEPP_HOST       optional, when your account is on another server
 */
var ZEPP_HOST_NAME = /^api-mifit[a-z0-9-]*\.(zepp|huami)\.com$/;

/** One page of records up to a time in epoch seconds. Status 0: not set up. */
function zeppWeights(toTime) {
  var props = PropertiesService.getScriptProperties();
  var user = (props.getProperty('ZEPP_USER_ID') || '').trim();
  var token = (props.getProperty('ZEPP_APP_TOKEN') || '').trim();
  var host = (props.getProperty('ZEPP_HOST') || '').trim() || 'api-mifit.zepp.com';
  if (!user || !token) return { status: 0, body: '' };
  if (!/^\d+$/.test(user)) throw new Error('ZEPP_USER_ID must be a number.');
  if (!ZEPP_HOST_NAME.test(host)) throw new Error('ZEPP_HOST is not a Zepp server: ' + host);
  if (typeof toTime !== 'number' || !isFinite(toTime)) throw new Error('Not a time: ' + toTime);
  var res = UrlFetchApp.fetch(
    'https://' + host + '/users/' + user + '/members/-1/weightRecords?limit=200&toTime=' + Math.floor(toTime),
    {
      method: 'get',
      // Without the app's name Zepp answers 500, even when the token is right.
      headers: { apptoken: token, appPlatform: 'web', appname: 'com.xiaomi.hm.health' },
      muteHttpExceptions: true,
      followRedirects: false,
    }
  );
  return { status: res.getResponseCode(), body: res.getContentText() };
}
