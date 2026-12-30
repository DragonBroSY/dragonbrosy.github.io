// Shared "Sign in with GitHub" for File Drop (index.html) and the CFI flashcards (cfi-cards.html).
// Uses the "DragonBroSY File Drop" GitHub App. GitHub sends the browser back to
// the site root with a one-time code; the Cloudflare Worker in
// workers/github-oauth swaps it for an 8-hour token, kept in localStorage so every
// tab shares it until it expires or you sign out (which signs out all tabs).
// GitHub only accepts the root as the return address, so a
// sign-in started on another page comes back through index.html and is then
// sent on to the page that started it.
(function() {
  var CLIENT_ID = 'Iv23li1WNeCUgA1hlL5a';
  var AUTH_URL = 'https://dragonbrosy-oauth.dragonbrosy.workers.dev/token';
  var REDIRECT = 'https://dragonbrosy.github.io/';
  var SESSION_KEY = 'dragonbrosy_gh_oauth';
  var STATE_KEY = 'dragonbrosy_gh_oauth_state';
  var RETURN_KEY = 'dragonbrosy_gh_oauth_return';
  var ERROR_KEY = 'dragonbrosy_gh_oauth_error';

  // The old pasted personal access token is no longer used anywhere; drop it.
  try { localStorage.removeItem('dragonbrosy_gh_token'); } catch (e) {}

  function token() {
    try {
      var t = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      return t && t.exp > Date.now() ? t.token : '';
    } catch (e) { return ''; }
  }

  function signIn(returnTo) {
    var state = Array.from(crypto.getRandomValues(new Uint8Array(16)), function(b) {
      return b.toString(16).padStart(2, '0');
    }).join('');
    localStorage.setItem(STATE_KEY, state);
    localStorage.setItem(RETURN_KEY, returnTo || (location.pathname + location.hash));
    location.href = 'https://github.com/login/oauth/authorize?client_id=' + CLIENT_ID +
      '&redirect_uri=' + encodeURIComponent(REDIRECT) + '&state=' + state;
  }

  function signOut() { localStorage.removeItem(SESSION_KEY); }

  // Signed out in another tab: reload so this one stops showing private files too.
  window.addEventListener('storage', function(e) {
    if (e.key === SESSION_KEY && !e.newValue) location.reload();
  });

  // The error from a sign-in that this page started and that failed on the way back.
  function lastError() {
    var m = sessionStorage.getItem(ERROR_KEY) || '';
    sessionStorage.removeItem(ERROR_KEY);
    return m;
  }

  function samePage(target) {
    return target.pathname.replace(/index\.html$/, '') === location.pathname.replace(/index\.html$/, '');
  }

  // Show a failure on the page the sign-in started from, not on the home page.
  function fail(message, returnTo) {
    var target = new URL(returnTo, location.origin);
    if (samePage(target)) return { error: message };
    sessionStorage.setItem(ERROR_KEY, message);
    location.replace(target.pathname + target.hash);
    return { redirecting: true };
  }

  // Call on page load. Resolves to { redirecting: true } when it is sending the
  // browser on to another page, { error: '...' } on failure, otherwise {}.
  async function finishLogin() {
    var q = new URLSearchParams(location.search);
    var code = q.get('code'), state = q.get('state'), denied = q.get('error');
    if (!code && !denied) return {};
    var expected = localStorage.getItem(STATE_KEY);
    var returnTo = localStorage.getItem(RETURN_KEY) || '/';
    localStorage.removeItem(STATE_KEY);
    localStorage.removeItem(RETURN_KEY);
    history.replaceState(null, '', location.pathname + location.hash);
    if (!expected || state !== expected) return fail('login request didn\'t match. Try again.', returnTo);
    if (denied) return fail('GitHub sign-in was cancelled.', returnTo);
    try {
      // The Worker says retry:true when GitHub briefly throttles it; a fresh request usually works.
      var res, j;
      for (var attempt = 0; attempt < 5; attempt++) {
        if (attempt) await new Promise(function(r){ setTimeout(r, 700 * attempt); });
        res = await fetch(AUTH_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
                                      body: JSON.stringify({ code: code }) });
        j = await res.json();
        if (!j.retry) break;
      }
      if (!res.ok || !j.access_token) throw new Error(j.retry ? 'GitHub is busy, try again in a minute.' : (j.error || res.status));
      localStorage.setItem(SESSION_KEY, JSON.stringify({ token: j.access_token, exp: Date.now() + (j.expires_in - 60) * 1000 }));
    } catch (e) {
      return fail(e.message, returnTo);
    }
    var target = new URL(returnTo, location.origin);
    if (!samePage(target)) {
      location.replace(target.pathname + target.hash);
      return { redirecting: true };
    }
    // Same page: just restore the #section without reloading.
    history.replaceState(null, '', location.pathname + target.hash);
    return {};
  }

  window.GHAuth = { token: token, signIn: signIn, signOut: signOut, finishLogin: finishLogin, lastError: lastError };
})();
