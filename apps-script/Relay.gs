/**
 * ExpenSpot comdirect relay.
 *
 * Browsers may not call api.comdirect.de (it refuses cross-site requests), so the
 * ExpenSpot page asks this script to forward each request, through the Apps Script
 * API (scripts.run) with your own Google sign-in. Nothing is stored here: the
 * credentials and tokens only pass through in memory.
 *
 * Only comdirect's login, session and read-only banking paths are forwarded.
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
  if (req.body) {
    options.payload = req.body;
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
