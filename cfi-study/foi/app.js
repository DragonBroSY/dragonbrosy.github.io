// FOI Mnemonics: flashcards, learn (quiz), match, mind map, listen, list.
// Data: cfi-study/foi/mnemonics.json. Audio: cfi-study/foi/audio/ (built by scripts/foi_audio.py).
(function () {
  'use strict';
  var BASE = 'cfi-study/foi/';
  var SHORT = { a: 'Human Behavior & Communication', b: 'Learning Process', c: 'Course Development & Lesson Plans',
                d: 'Evaluation, Assessment & Testing', e: 'Professional Environment', f: 'Risk Management & Accident Prevention' };
  var COLORS = { a: '#2f6fd6', b: '#c2410c', c: '#0f8a5f', d: '#8b3fd1', e: '#a07c00', f: '#d6336c' };

  var TASKS = [], ALL = [], BYID = {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function cvar(m) { return '--c:' + COLORS[m.task.id]; }
  function itemsHtml(m) {
    return '<ul class="items">' + m.items.map(function (it) { return '<li><b>' + esc(it[0]) + '</b><span>' + esc(it[1]) + '</span></li>'; }).join('') + '</ul>';
  }

  // ---------- persistence (per-browser convenience only) ----------
  var store = (function () {
    var KEY = 'foi-mnemonics:v1', s = {};
    try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { s = {}; }
    s.known = s.known || {}; s.best = s.best || {};
    return { s: s, save: function () { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} } };
  })();

  // ---------- audio clips ----------
  var clip = new Audio(), clipBtn = null, rate = Number(store.s.rate) || 1;
  clip.preload = 'none';
  function resetBtn() { if (clipBtn) { clipBtn.classList.remove('playing'); clipBtn.innerHTML = '&#128266;'; clipBtn = null; } }
  clip.addEventListener('ended', resetBtn);
  clip.addEventListener('pause', function () { if (clip.paused) resetBtn(); }); // ignore the pause from switching clips
  function playClip(id, btn) {
    var same = clipBtn === btn && !clip.paused;
    clip.pause(); resetBtn();
    if (same) return;
    stopTracks();
    clip.src = BASE + 'audio/m/' + id + '.mp3';
    clip.playbackRate = rate;
    clip.play().catch(function () {});
    if (btn) { clipBtn = btn; btn.classList.add('playing'); btn.innerHTML = '&#10074;&#10074;'; }
  }
  function playBtn(m) { return '<button class="play" data-play="' + m.id + '" aria-label="Play ' + esc(m.acronym) + '">&#128266;</button>'; }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-play]');
    if (!b) return;
    e.stopPropagation(); e.preventDefault();
    playClip(b.dataset.play, b);
  }, true);

  // ---------- filter + modes ----------
  var filter = store.s.filter || 'all', mode = 'cards';
  function pool() { return filter === 'all' ? ALL : ALL.filter(function (m) { return m.task.id === filter; }); }
  function renderFilters() {
    $('#filters').innerHTML = '<span class="lbl">Task</span>' +
      '<button data-f="all"' + (filter === 'all' ? ' class="on"' : '') + '>All ' + ALL.length + '</button>' +
      TASKS.map(function (t) {
        return '<button data-f="' + t.id + '" style="--c:' + COLORS[t.id] + '"' + (filter === t.id ? ' class="on"' : '') +
          ' title="' + esc(t.name) + '">' + t.code + ' &middot; ' + t.mnemonics.length + '</button>';
      }).join('');
  }
  $('#filters').addEventListener('click', function (e) {
    var b = e.target.closest('[data-f]'); if (!b) return;
    filter = b.dataset.f; store.s.filter = filter; store.save();
    renderFilters(); refresh(true);
  });
  var views = { cards: initCards, learn: initLearn, match: initMatch, map: initMap, listen: initListen, list: initList };
  var inited = {};
  function setMode(m, fromHash) {
    if (!views[m]) m = 'cards';
    mode = m;
    document.querySelectorAll('#modes button').forEach(function (b) { b.classList.toggle('on', b.dataset.mode === m); });
    document.querySelectorAll('.view').forEach(function (v) { v.classList.toggle('on', v.id === 'v-' + m); });
    $('#filters').style.display = m === 'map' ? 'none' : '';
    if (!inited[m]) { inited[m] = true; views[m](); }
    else if (m === 'map') mapShown();
    if (!fromHash) history.replaceState(null, '', '#' + m);
  }
  function refresh(filterChanged) {
    // Re-initialise the visible view; others rebuild when next opened.
    Object.keys(inited).forEach(function (k) { if (k !== mode && k !== 'map') delete inited[k]; });
    if (mode !== 'map') views[mode]();
  }
  $('#modes').addEventListener('click', function (e) { var b = e.target.closest('[data-mode]'); if (b) setMode(b.dataset.mode); });
  window.addEventListener('hashchange', function () { setMode(location.hash.slice(1), true); });

  // ================= FLASHCARDS =================
  var fc = { deck: [], i: 0, front: store.s.front || 'topic', flipped: false, shuffled: false };
  function initCards(deck) {
    fc.deck = deck || (fc.shuffled ? shuffle(pool()) : pool().slice());
    fc.i = 0; fc.flipped = false;
    drawCards();
  }
  function drawCards() {
    var el = $('#v-cards'), d = fc.deck;
    var known = d.filter(function (m) { return store.s.known[m.id] === 1; }).length;
    var learning = d.filter(function (m) { return store.s.known[m.id] === 0; }).length;
    if (fc.i >= d.length) {
      var left = d.filter(function (m) { return store.s.known[m.id] !== 1; });
      el.innerHTML = '<div class="panel done-box"><h2>&#127881; Deck complete</h2>' +
        '<p>You know <b>' + known + '</b> of ' + d.length + '. ' + (left.length ? left.length + ' still to nail down.' : 'Every card in this set is marked known.') + '</p>' +
        '<div class="btns">' + (left.length ? '<button class="btn primary" data-fc="focus">Study the ' + left.length + ' still learning</button>' : '') +
        '<button class="btn" data-fc="restart">Restart deck</button><button class="btn" data-fc="reset">Reset progress</button>' +
        '<button class="btn" data-goto="learn">Quiz me &rarr;</button></div></div>';
      return;
    }
    var m = d[fc.i];
    var front = fc.front === 'topic'
      ? '<div class="f-name">' + esc(m.name) + '</div><div class="f-count">' + m.items.length + ' items &middot; what&rsquo;s the mnemonic?</div>'
      : '<div class="f-acr">' + esc(m.acronym) + '</div><div class="f-count">What does it stand for?</div>';
    el.innerHTML =
      '<div class="fc-top"><div class="seg" role="group" aria-label="Card front">' +
        '<button data-front="topic"' + (fc.front === 'topic' ? ' class="on"' : '') + '>Front: Topic</button>' +
        '<button data-front="acronym"' + (fc.front === 'acronym' ? ' class="on"' : '') + '>Front: Mnemonic</button></div>' +
        '<div class="seg"><button data-fc="shuffle"' + (fc.shuffled ? ' class="on"' : '') + '>&#128256; Shuffle</button></div></div>' +
      '<div class="bar"><i style="width:' + (fc.i / d.length * 100) + '%"></i></div>' +
      '<div class="card-stage"><div class="card' + (fc.flipped ? ' flipped' : '') + '" id="card" style="' + cvar(m) + '" tabindex="0" aria-label="Flashcard, tap to flip">' +
        '<div class="face front"><span class="chip" style="' + cvar(m) + '">Task ' + m.task.code + '</span>' + playBtn(m) + front +
          '<div class="hint">Tap or press space to flip &middot; swipe &rarr; know it, &larr; still learning</div></div>' +
        '<div class="face back"><span class="chip" style="' + cvar(m) + '">Task ' + m.task.code + '</span>' + playBtn(m) +
          '<div class="b-head">' + esc(m.name) + '</div><div class="b-acr">' + esc(m.acronym) + '</div>' + itemsHtml(m) + '</div>' +
      '</div></div>' +
      '<div class="fc-nav"><button class="btn" data-fc="prev" aria-label="Previous"' + (fc.i ? '' : ' disabled') + '>&larr;</button>' +
        '<button class="btn learning" data-fc="learning">&#10007; Still learning</button>' +
        '<span class="count">' + (fc.i + 1) + ' / ' + d.length + '</span>' +
        '<button class="btn know" data-fc="know">&#10003; Know it</button>' +
        '<button class="btn" data-fc="next" aria-label="Next">&rarr;</button></div>' +
      '<div class="fc-stats"><b class="k">' + known + '</b> known &middot; <b class="l">' + learning + '</b> still learning &middot; ' +
        (d.length - known - learning) + ' not rated</div>';
    bindSwipe($('#card'));
  }
  function advance(mark, dir) {
    var m = fc.deck[fc.i]; if (!m) return;
    if (mark !== undefined) { store.s.known[m.id] = mark; store.save(); }
    var card = $('#card');
    if (card && dir) { card.classList.add(dir); setTimeout(function () { fc.i++; fc.flipped = false; drawCards(); }, 220); }
    else { fc.i++; fc.flipped = false; drawCards(); }
  }
  $('#v-cards').addEventListener('click', function (e) {
    var t = e.target.closest('[data-fc],[data-front],[data-goto],#card');
    if (!t) return;
    if (t.dataset.goto) return setMode(t.dataset.goto);
    if (t.dataset.front) { fc.front = t.dataset.front; store.s.front = fc.front; store.save(); fc.flipped = false; return drawCards(); }
    if (t.id === 'card') { if (t._swiped) { t._swiped = false; return; } fc.flipped = !fc.flipped; t.classList.toggle('flipped', fc.flipped); return; }
    switch (t.dataset.fc) {
      case 'prev': if (fc.i) { fc.i--; fc.flipped = false; drawCards(); } break;
      case 'next': advance(undefined); break;
      case 'know': advance(1, 'swipe-r'); break;
      case 'learning': advance(0, 'swipe-l'); break;
      case 'shuffle': fc.shuffled = !fc.shuffled; initCards(); break;
      case 'restart': initCards(); break;
      case 'focus': initCards(fc.deck.filter(function (m) { return store.s.known[m.id] !== 1; })); break;
      case 'reset': if (confirm('Clear known / still-learning marks for every card?')) { store.s.known = {}; store.save(); initCards(); } break;
    }
  });
  function bindSwipe(card) {
    if (!card) return;
    var x0 = null, y0 = 0, dx = 0;
    card.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; card.style.transition = 'none'; }, { passive: true });
    card.addEventListener('touchmove', function (e) {
      if (x0 === null) return;
      dx = e.touches[0].clientX - x0;
      if (Math.abs(dx) < Math.abs(e.touches[0].clientY - y0)) return;
      card.style.transform = 'translateX(' + dx + 'px) rotate(' + dx / 30 + 'deg)' + (fc.flipped ? ' rotateY(180deg)' : '');
    }, { passive: true });
    card.addEventListener('touchend', function () {
      card.style.transition = ''; card.style.transform = '';
      if (Math.abs(dx) > 80) { card._swiped = true; advance(dx > 0 ? 1 : 0, dx > 0 ? 'swipe-r' : 'swipe-l'); }
      x0 = null;
    });
  }

  // ================= LEARN =================
  var q = null;
  var ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
  function norm(s) { return String(s).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function letterLabel(m, i) {
    var L = m.items[i][0], same = 0, total = 0;
    m.items.forEach(function (it, j) { if (it[0] === L) { total++; if (j < i) same++; } });
    return total > 1 ? 'the ' + ORD[same] + ' ' + L : L;
  }
  function distinct(list, n, avoid) {
    var seen = {}, out = [];
    avoid.forEach(function (a) { seen[norm(a)] = 1; });
    shuffle(list).forEach(function (x) { if (out.length < n && !seen[norm(x)]) { seen[norm(x)] = 1; out.push(x); } });
    return out;
  }
  function sameTaskFirst(m, map) {
    var same = ALL.filter(function (o) { return o !== m && o.task === m.task; }).map(map);
    var other = ALL.filter(function (o) { return o.task !== m.task; }).map(map);
    return shuffle(same).concat(shuffle(other));
  }
  function makeQ(m) {
    var kinds = ['name', 'acr', 'letter', 'letter', 'odd', 'next', 'type'];
    if (m.items.length < 3) kinds = ['name', 'acr', 'letter', 'type'];
    var kind = pick(kinds), acr = '<span class="acr">' + esc(m.acronym) + '</span>';
    var Q = { m: m, kind: kind };
    if (kind === 'name') {
      Q.label = 'Mnemonic → topic';
      Q.html = acr + ' is the mnemonic for&hellip;';
      Q.answer = m.name;
      Q.opts = shuffle([m.name].concat(distinct(sameTaskFirst(m, function (o) { return o.name; }).slice(0, 12), 3, [m.name])));
    } else if (kind === 'acr') {
      Q.label = 'Topic → mnemonic';
      Q.html = 'What&rsquo;s the mnemonic for <b>' + esc(m.name) + '</b>?';
      Q.answer = m.acronym;
      Q.opts = shuffle([m.acronym].concat(distinct(sameTaskFirst(m, function (o) { return o.acronym; }).slice(0, 12), 3, [m.acronym])));
      Q.acrOpts = true;
    } else if (kind === 'letter') {
      var i = Math.floor(Math.random() * m.items.length), it = m.items[i];
      Q.label = 'Fill in the letter';
      Q.html = 'In ' + acr + ' (' + esc(m.name) + '), what does <b>' + esc(letterLabel(m, i)) + '</b> stand for?';
      Q.answer = it[1];
      var mine = m.items.map(function (x) { return x[1]; });
      var sameLetter = ALL.reduce(function (a, o) { return a.concat(o.items.filter(function (x) { return x[0] === it[0]; }).map(function (x) { return x[1]; })); }, []);
      var sibling = mine.filter(function (x) { return x !== it[1]; });
      Q.opts = shuffle([it[1]].concat(distinct(shuffle(sameLetter).concat(sibling), 3, mine.filter(function (x, j) { return m.items[j][0] === it[0] && x !== it[1]; }).concat([it[1]]))));
    } else if (kind === 'odd') {
      Q.label = 'Odd one out';
      Q.html = 'Which is <b>not</b> part of ' + acr + ' (' + esc(m.name) + ')?';
      var mineTerms = m.items.map(function (x) { return x[1]; });
      var intruder = distinct(sameTaskFirst(m, function (o) { return pick(o.items)[1]; }), 1, mineTerms)[0];
      Q.answer = intruder;
      Q.opts = shuffle([intruder].concat(shuffle(mineTerms).slice(0, 3)));
    } else if (kind === 'next') {
      var k = Math.floor(Math.random() * (m.items.length - 1));
      Q.label = 'What comes next';
      Q.html = 'In ' + acr + ' (' + esc(m.name) + '), what comes right after <b>&ldquo;' + esc(m.items[k][1]) + '&rdquo;</b>?';
      Q.answer = m.items[k + 1][1];
      Q.opts = shuffle([Q.answer].concat(distinct(m.items.filter(function (x, j) { return j !== k && j !== k + 1; }).map(function (x) { return x[1]; })
        .concat(sameTaskFirst(m, function (o) { return pick(o.items)[1]; }).slice(0, 6)), 3, [Q.answer, m.items[k][1]])));
    } else {
      Q.label = 'Spell it';
      Q.html = 'Type the mnemonic for <b>' + esc(m.name) + '</b> (' + m.items.length + ' letters).';
      Q.answer = m.acronym;
      Q.type = true;
    }
    return Q;
  }
  function initLearn() {
    var p = shuffle(pool());
    // Weight toward cards not yet marked known.
    p.sort(function (a, b) { return (store.s.known[a.id] === 1) - (store.s.known[b.id] === 1); });
    var round = p.slice(0, Math.min(10, p.length));
    q = { list: shuffle(round).map(makeQ), i: 0, score: 0, streak: 0, best: 0, missed: [], answered: false, total: round.length };
    drawQ();
  }
  function drawQ() {
    var el = $('#v-learn');
    if (q.i >= q.list.length) return drawResult();
    var Q = q.list[q.i], m = Q.m;
    var body = Q.type
      ? '<form class="type-row" id="typeForm"><input id="typeIn" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="e.g. REEPIR" aria-label="Your answer" />' +
        '<button class="btn primary">Check</button></form>'
      : '<div class="opts">' + Q.opts.map(function (o, j) {
          return '<button class="opt" data-opt="' + j + '"><span class="k">' + (j + 1) + '</span><span' + (Q.acrOpts ? ' style="font-weight:900;letter-spacing:0.05em;color:' + COLORS[m.task.id] + '"' : '') + '>' + esc(o) + '</span></button>';
        }).join('') + '</div>';
    el.innerHTML = '<div class="q-top"><span>Question ' + (q.i + 1) + ' of ' + q.list.length + (q.i >= q.total ? ' &middot; retry' : '') + '</span>' +
        '<span>' + (q.streak > 1 ? '<span class="streak">&#128293; ' + q.streak + ' in a row</span> &middot; ' : '') + 'Score ' + q.score + '/' + q.total + '</span></div>' +
      '<div class="bar"><i style="width:' + (q.i / q.list.length * 100) + '%"></i></div>' +
      '<div class="panel q-card" style="' + cvar(m) + '"><div class="q-kind"><span class="chip" style="' + cvar(m) + '">' + m.task.code + '</span> &nbsp;' + Q.label + '</div>' +
        '<div class="q-text">' + Q.html + '</div>' + body +
        '<div class="feedback" id="fb"></div></div>';
    q.answered = false;
    var ti = $('#typeIn'); if (ti) ti.focus();
  }
  function answer(ok, chosenEl) {
    if (q.answered) return;
    q.answered = true;
    var Q = q.list[q.i], m = Q.m, firstTry = q.i < q.total;
    if (ok) { if (firstTry) q.score++; q.streak++; q.best = Math.max(q.best, q.streak); }
    else { q.streak = 0; if (firstTry) { q.missed.push(m); q.list.push(makeQ(m)); } }
    if (!Q.type) {
      document.querySelectorAll('.opt').forEach(function (b) {
        b.disabled = true;
        if (Q.opts[b.dataset.opt] === Q.answer) b.classList.add('right');
      });
      if (!ok && chosenEl) chosenEl.classList.add('wrong');
    } else {
      var ti = $('#typeIn'); ti.classList.add(ok ? 'right' : 'wrong'); ti.disabled = true;
    }
    var fb = $('#fb');
    fb.innerHTML = '<div class="v ' + (ok ? 'ok">' + pick(['Nice!', 'Nailed it.', 'Correct!', 'Yes!', 'Spot on.']) : 'no">Not quite. ' + (Q.type ? 'It&rsquo;s ' + esc(m.acronym) + '.' : 'Answer: ' + esc(Q.answer))) + '</div>' +
      '<div style="font-weight:800;color:' + COLORS[m.task.id] + '">' + esc(m.acronym) + ' &middot; <span style="color:#1a2a3a;font-weight:700">' + esc(m.name) + '</span></div>' + itemsHtml(m) +
      '<div class="row">' + playBtn(m) + '<span class="kbd">Enter to continue</span><button class="btn primary" id="qNext">Continue &rarr;</button></div>';
    fb.classList.add('show');
    $('#qNext').focus({ preventScroll: true });
  }
  function drawResult() {
    var pct = q.total ? Math.round(q.score / q.total * 100) : 0, C = 2 * Math.PI * 52;
    var seen = {}, missed = q.missed.filter(function (m) { return seen[m.id] ? false : (seen[m.id] = 1); });
    $('#v-learn').innerHTML = '<div class="panel done-box">' +
      '<svg class="result-ring" viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" fill="none" stroke="#dde5ef" stroke-width="10"/>' +
        '<circle cx="60" cy="60" r="52" fill="none" stroke="' + (pct >= 80 ? '#1e8449' : pct >= 60 ? '#c8a400' : '#c0392b') + '" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + (C * pct / 100) + ' ' + C + '" transform="rotate(-90 60 60)"/>' +
        '<text x="60" y="68" text-anchor="middle" font-size="26" font-weight="900" fill="#1a3a6b">' + pct + '%</text></svg>' +
      '<h2>' + (pct === 100 ? 'Flawless! &#127942;' : pct >= 80 ? 'Strong round &#128170;' : pct >= 60 ? 'Getting there' : 'Keep at it &mdash; it&rsquo;ll click') + '</h2>' +
      '<p>' + q.score + ' of ' + q.total + ' right on the first try &middot; best streak ' + q.best + '</p>' +
      (missed.length ? '<div class="missed">' + missed.map(function (m) {
        return '<div style="' + cvar(m) + '"><b>' + esc(m.acronym) + '</b> &mdash; ' + esc(m.name) + ': ' + m.items.map(function (x) { return esc(x[1]); }).join(', ') + '</div>';
      }).join('') + '</div>' : '') +
      '<div class="btns"><button class="btn primary" data-q="again">New round</button>' +
        (missed.length ? '<button class="btn" data-q="cards">Flashcards for the ' + missed.length + ' missed</button>' : '') + '</div></div>';
    q.missedDeck = missed;
  }
  $('#v-learn').addEventListener('click', function (e) {
    var o = e.target.closest('[data-opt]');
    if (o && !q.answered) { var Q = q.list[q.i]; return answer(Q.opts[o.dataset.opt] === Q.answer, o); }
    if (e.target.closest('#qNext')) { q.i++; return drawQ(); }
    var a = e.target.closest('[data-q]');
    if (a && a.dataset.q === 'again') initLearn();
    if (a && a.dataset.q === 'cards') { var d = q.missedDeck; setMode('cards'); initCards(d); }
  });
  $('#v-learn').addEventListener('submit', function (e) {
    e.preventDefault();
    if (q.answered) { q.i++; return drawQ(); }
    var Q = q.list[q.i], v = norm($('#typeIn').value);
    if (!v) return;
    var letters = norm(Q.m.items.map(function (x) { return x[0]; }).join(''));
    answer(v === norm(Q.answer) || v === letters);
  });

  // ================= MATCH =================
  var mt = null;
  function bestKey() { return 'match:' + filter; }
  function initMatch() {
    if (mt && mt.timer) clearInterval(mt.timer);
    mt = null;
    var best = store.s.best[bestKey()];
    $('#v-match').innerHTML = '<div class="panel m-start"><h2>&#9889; Match</h2>' +
      '<p>Pair each mnemonic with its topic as fast as you can. A wrong pair costs 1 second.' +
      (best ? '<br>Your best' + (filter === 'all' ? '' : ' for Task ' + BYTASK[filter].code) + ': <b>' + best.toFixed(1) + 's</b>' : '') + '</p>' +
      '<button class="btn primary" data-m="start">Start game</button></div>';
  }
  function startMatch() {
    var set = shuffle(pool()).slice(0, 6);
    var tiles = [];
    set.forEach(function (m) { tiles.push({ m: m, acr: true }); tiles.push({ m: m, acr: false }); });
    mt = { tiles: shuffle(tiles), sel: null, left: set.length, t0: performance.now(), penalty: 0 };
    var el = $('#v-match');
    el.innerHTML = '<div class="m-top"><span class="timer" id="mTimer">0.0s</span><span class="best" id="mBest"></span>' +
      '<button class="btn" data-m="quit">Quit</button></div><div class="m-grid">' +
      mt.tiles.map(function (t, i) {
        return '<button class="tile' + (t.acr ? ' acr' : '') + '" data-t="' + i + '" style="' + cvar(t.m) + '">' + esc(t.acr ? t.m.acronym : t.m.name) + '</button>';
      }).join('') + '</div>';
    var best = store.s.best[bestKey()];
    $('#mBest').textContent = best ? 'Best ' + best.toFixed(1) + 's' : '';
    mt.timer = setInterval(function () { var tm = $('#mTimer'); if (tm) tm.textContent = elapsed().toFixed(1) + 's'; }, 100);
  }
  function elapsed() { return (performance.now() - mt.t0) / 1000 + mt.penalty; }
  $('#v-match').addEventListener('click', function (e) {
    var b = e.target.closest('[data-m]');
    if (b && b.dataset.m === 'start') return startMatch();
    if (b && b.dataset.m === 'quit') return initMatch();
    var t = e.target.closest('[data-t]');
    if (!t || !mt) return;
    var tile = mt.tiles[t.dataset.t];
    if (!mt.sel) { mt.sel = t; t.classList.add('sel'); return; }
    if (mt.sel === t) { t.classList.remove('sel'); mt.sel = null; return; }
    var other = mt.tiles[mt.sel.dataset.t], prev = mt.sel;
    mt.sel = null; prev.classList.remove('sel');
    if (other.m === tile.m && other.acr !== tile.acr) {
      prev.classList.add('gone'); t.classList.add('gone');
      if (--mt.left === 0) finishMatch();
    } else {
      mt.penalty += 1;
      [prev, t].forEach(function (x) { x.classList.add('bad'); setTimeout(function () { x.classList.remove('bad'); }, 450); });
    }
  });
  function finishMatch() {
    clearInterval(mt.timer);
    var time = elapsed(), key = bestKey(), prev = store.s.best[key], record = !prev || time < prev;
    if (record) { store.s.best[key] = time; store.save(); }
    $('#v-match').innerHTML = '<div class="panel m-start"><h2>' + (record ? '&#127942; New best!' : '&#9989; Done!') + '</h2>' +
      '<p><span class="timer">' + time.toFixed(1) + 's</span>' + (mt.penalty ? '<br>including ' + mt.penalty + 's of penalties' : '') +
      (!record ? '<br>Best: ' + prev.toFixed(1) + 's' : '') + '</p>' +
      '<button class="btn primary" data-m="start">Play again</button></div>';
  }

  // ================= MIND MAP =================
  var mm = null;
  var measureCtx = document.createElement('canvas').getContext('2d');
  function tw(text, size, weight) { measureCtx.font = (weight || 400) + ' ' + size + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif'; return measureCtx.measureText(text).width; }
  function buildTree() {
    var root = { id: 'root', depth: 0, label: 'Fundamentals of Instructing', open: true, kids: [] };
    TASKS.forEach(function (t) {
      var tn = { id: 't-' + t.id, depth: 1, parent: root, task: t, label: t.code + ' · ' + SHORT[t.id], open: false, kids: [] };
      root.kids.push(tn);
      t.mnemonics.forEach(function (m) {
        var mn = { id: 'm-' + m.id, depth: 2, parent: tn, task: t, m: m, label: m.name, open: false, kids: [] };
        tn.kids.push(mn);
        m.items.forEach(function (it, i) { mn.kids.push({ id: 'i-' + m.id + '-' + i, depth: 3, parent: mn, task: t, letter: it[0], label: it[1], kids: [] }); });
      });
    });
    function size(n) {
      if (n.depth === 0) { n.w = tw(n.label, 16, 800) + 32; n.h = 44; }
      else if (n.depth === 1) { n.w = tw(n.label, 14, 700) + 28; n.h = 36; }
      else if (n.depth === 2) { n.w = tw(n.m.acronym, 14, 900) + tw('  ' + n.label, 13, 500) + 62; n.h = 34; }
      else { n.w = tw(n.letter, 13, 900) + tw('  ' + n.label, 13, 400) + 24; n.h = 28; }
      n.kids.forEach(size);
    }
    size(root);
    return root;
  }
  function visible(n, out) { out.push(n); if (n.open) n.kids.forEach(function (k) { visible(k, out); }); return out; }
  function layout() {
    var nodes = visible(mm.root, []), colW = [0, 0, 0, 0];
    nodes.forEach(function (n) { colW[n.depth] = Math.max(colW[n.depth], n.w); });
    var colX = [0], GAP = 56;
    for (var d = 1; d < 4; d++) colX[d] = colX[d - 1] + colW[d - 1] + GAP;
    var y = 0;
    (function place(n) {
      n.tx = colX[n.depth];
      if (n.open && n.kids.length) {
        n.kids.forEach(place);
        n.ty = (n.kids[0].ty + n.kids[n.kids.length - 1].ty) / 2;
      } else {
        var sp = n.depth === 3 ? 34 : n.depth === 2 ? 42 : 48;
        n.ty = y + sp / 2; y += sp;
      }
    })(mm.root);
    return nodes;
  }
  function nodeSvg(n) {
    var c = n.task ? COLORS[n.task.id] : '#1a3a6b', h = n.h, w = n.w, r = n.depth === 3 ? 8 : 10;
    var s = '<rect x="0" y="' + (-h / 2) + '" width="' + w + '" height="' + h + '" rx="' + r + '" ';
    if (n.depth === 0) s += 'fill="#1a3a6b" stroke="#c8a400"/><text x="16" y="5.5" font-size="16" font-weight="800" fill="#fff">' + esc(n.label) + '</text>';
    else if (n.depth === 1) s += 'fill="' + c + '" stroke="' + c + '"/><text x="14" y="5" font-size="14" font-weight="700" fill="#fff">' + esc(n.label) + '</text>';
    else if (n.depth === 2) s += 'fill="' + c + '14" stroke="' + c + '"/><text x="12" y="5" font-size="14"><tspan font-weight="900" fill="' + c + '">' + esc(n.m.acronym) +
      '</tspan><tspan font-size="13" font-weight="500" fill="#1a2a3a">  ' + esc(n.label) + '</tspan></text>' +
      '<g class="spk" data-spk="' + n.m.id + '" transform="translate(' + (w - 20) + ',0)" style="cursor:pointer"><circle r="12" fill="#fff" stroke="' + c + '"/>' +
      '<text x="0" y="4.5" text-anchor="middle" font-size="11" fill="' + c + '">&#9654;</text></g>';
    else s += 'fill="#fff" stroke="' + c + '66"/><text x="10" y="4.5" font-size="13"><tspan font-weight="900" fill="' + c + '">' + esc(n.letter) +
      '</tspan><tspan fill="#1a2a3a">  ' + esc(n.label) + '</tspan></text>';
    if (n.kids.length && n.depth < 3 && n.depth > 0) {
      s += '<g transform="translate(' + (w + 1) + ',0)"><circle r="8" fill="#fff" stroke="' + c + '"/><text y="4" text-anchor="middle" font-size="12" font-weight="800" fill="' + c + '">' + (n.open ? '&minus;' : '+') + '</text></g>';
    }
    return s;
  }
  function edgePath(p, c) {
    var x1 = p.x + p.w + (p.depth > 0 ? 9 : 0), y1 = p.y, x2 = c.x, y2 = c.y, mx = (x1 + x2) / 2;
    return 'M' + x1 + ',' + y1 + ' C' + mx + ',' + y1 + ' ' + mx + ',' + y2 + ' ' + x2 + ',' + y2;
  }
  function applyView() { $('#mmG').setAttribute('transform', 'translate(' + mm.view.x + ',' + mm.view.y + ') scale(' + mm.view.k + ')'); }
  function redraw(anchor) {
    var nodes = layout(), nodeLayer = $('#mmNodes'), edgeLayer = $('#mmEdges'), keep = {};
    var ax0 = anchor ? anchor.x : 0, ay0 = anchor ? anchor.y : 0, v0 = { x: mm.view.x, y: mm.view.y };
    nodes.forEach(function (n) {
      keep[n.id] = 1;
      if (n.x === undefined) { var p = n.parent || n; n.x = p.x !== undefined ? p.x + (p.w || 0) * 0.5 : n.tx; n.y = p.y !== undefined ? p.y : n.ty; }
      n.sx = n.x; n.sy = n.y;
      var g = mm.els[n.id];
      if (!g) { g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('class', 'node'); g.dataset.id = n.id; mm.els[n.id] = g; nodeLayer.appendChild(g); }
      g.innerHTML = nodeSvg(n);
      g.classList.toggle('hit', mm.hit === n.id);
    });
    Object.keys(mm.els).forEach(function (id) { if (!keep[id]) { mm.els[id].remove(); delete mm.els[id]; } });
    mm.byId = {}; nodes.forEach(function (n) { mm.byId[n.id] = n; });
    mm.nodes = nodes;
    var t0 = performance.now(), D = 320;
    cancelAnimationFrame(mm.raf);
    (function step(now) {
      var k = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - k, 3);
      nodes.forEach(function (n) {
        n.x = n.sx + (n.tx - n.sx) * e; n.y = n.sy + (n.ty - n.sy) * e;
        mm.els[n.id].setAttribute('transform', 'translate(' + n.x + ',' + n.y + ')');
      });
      edgeLayer.innerHTML = nodes.filter(function (n) { return n.parent; }).map(function (n) {
        return '<path class="edge" stroke="' + (n.task ? COLORS[n.task.id] : '#1a3a6b') + '" d="' + edgePath(n.parent, n) + '"/>';
      }).join('');
      if (anchor) { // keep the tapped node under the finger while the tree reflows
        mm.view.x = v0.x - (anchor.x - ax0) * mm.view.k; mm.view.y = v0.y - (anchor.y - ay0) * mm.view.k; applyView();
      }
      if (k < 1) mm.raf = requestAnimationFrame(step);
    })(t0);
  }
  function fit(animate) {
    var nodes = mm.nodes || [], wrap = $('#mmWrap');
    if (!nodes.length || !wrap.clientWidth) return;
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    nodes.forEach(function (n) { x0 = Math.min(x0, n.tx); x1 = Math.max(x1, n.tx + n.w + 12); y0 = Math.min(y0, n.ty - n.h / 2); y1 = Math.max(y1, n.ty + n.h / 2); });
    var W = wrap.clientWidth, H = wrap.clientHeight, pad = 24, top = 56;
    var k = Math.min((W - pad * 2) / (x1 - x0), (H - top - pad) / (y1 - y0), 1.25);
    k = Math.max(k, 0.25);
    var target = { k: k, x: (W - (x1 - x0) * k) / 2 - x0 * k, y: top + (H - top - pad - (y1 - y0) * k) / 2 - y0 * k };
    animateView(target, animate ? 350 : 0);
  }
  function animateView(target, D) {
    var from = { x: mm.view.x, y: mm.view.y, k: mm.view.k }, t0 = performance.now();
    cancelAnimationFrame(mm.vraf);
    (function step(now) {
      var k = D ? Math.min(1, (now - t0) / D) : 1, e = 1 - Math.pow(1 - k, 3);
      mm.view.x = from.x + (target.x - from.x) * e; mm.view.y = from.y + (target.y - from.y) * e; mm.view.k = from.k + (target.k - from.k) * e;
      applyView();
      if (k < 1) mm.vraf = requestAnimationFrame(step);
    })(t0);
  }
  function centerOn(n) {
    var wrap = $('#mmWrap'), k = Math.max(mm.view.k, 0.9);
    animateView({ k: k, x: wrap.clientWidth / 2 - (n.tx + n.w / 2) * k, y: wrap.clientHeight / 2 - n.ty * k }, 400);
  }
  // After opening a branch, pan (and zoom out if needed) so the node and its children are on screen.
  function reveal(n) {
    var wrap = $('#mmWrap'), W = wrap.clientWidth, H = wrap.clientHeight, top = 56, pad = 16, v = mm.view;
    var set = [n].concat(n.kids), x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    set.forEach(function (c) { x0 = Math.min(x0, c.tx); x1 = Math.max(x1, c.tx + c.w + 12); y0 = Math.min(y0, c.ty - c.h / 2); y1 = Math.max(y1, c.ty + c.h / 2); });
    var sx0 = x0 * v.k + v.x, sx1 = x1 * v.k + v.x, sy0 = y0 * v.k + v.y, sy1 = y1 * v.k + v.y;
    if (sx0 >= pad && sx1 <= W - pad && sy0 >= top && sy1 <= H - pad) return;
    var k = Math.max(0.35, Math.min(v.k, (W - pad * 2) / (x1 - x0), (H - top - pad) / (y1 - y0)));
    var x = (x1 - x0) * k <= W - pad * 2 ? (W - (x1 - x0) * k) / 2 - x0 * k : pad - x0 * k;
    var y = top + (H - top - pad - (y1 - y0) * k) / 2 - y0 * k;
    animateView({ k: k, x: x, y: y }, 380);
  }
  function setAll(n, open) { if (n.depth > 0) n.open = open && n.kids.length > 0; n.kids.forEach(function (k) { setAll(k, open); }); }
  function initMap() {
    mm = { root: buildTree(), els: {}, view: { x: 20, y: 0, k: 1 }, hit: null };
    if (filter !== 'all') mm.root.kids.forEach(function (t) { t.open = t.task.id === filter; });
    redraw(); setTimeout(function () { fit(false); }, 0);
    var svg = $('#mm'), pts = new Map(), moved = false, last = null, pinch = null;
    svg.addEventListener('pointerdown', function (e) {
      svg.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moved = false; last = { x: e.clientX, y: e.clientY };
      if (pts.size === 2) {
        var p = Array.from(pts.values());
        pinch = { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), k: mm.view.k };
      }
    });
    svg.addEventListener('pointermove', function (e) {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2 && pinch) {
        var p = Array.from(pts.values()), d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        var r = svg.getBoundingClientRect();
        zoomAt((p[0].x + p[1].x) / 2 - r.left, (p[0].y + p[1].y) / 2 - r.top, pinch.k * d / pinch.d / mm.view.k);
        moved = true; return;
      }
      if (pts.size !== 1) return;
      var dx = e.clientX - last.x, dy = e.clientY - last.y;
      if (!moved && Math.hypot(dx, dy) < 6) return;
      if (!moved) { svg.classList.add('drag'); }
      moved = true;
      mm.view.x += dx; mm.view.y += dy; last = { x: e.clientX, y: e.clientY }; applyView();
    });
    function up(e) {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (pts.size === 1) { var p = Array.from(pts.values())[0]; last = { x: p.x, y: p.y }; }
      svg.classList.remove('drag');
    }
    svg.addEventListener('pointerup', function (e) {
      var wasMove = moved; up(e);
      if (wasMove) return;
      // Pointer capture retargets events to the <svg>, so hit-test where the tap landed.
      var hitEl = document.elementFromPoint(e.clientX, e.clientY);
      if (!hitEl || !hitEl.closest) return;
      var spk = hitEl.closest('[data-spk]');
      if (spk) return playClip(spk.dataset.spk, null);
      var g = hitEl.closest('.node'); if (!g) return;
      var n = mm.byId[g.dataset.id]; if (!n) return;
      if (!n.kids.length) { if (n.parent && n.parent.m) playClip(n.parent.m.id, null); return; }
      n.open = !n.open;
      if (!n.open) n.kids.forEach(function (k) { setAll(k, false); });
      redraw(n);
      if (n.open) setTimeout(function () { reveal(n); }, 340);
    });
    svg.addEventListener('pointercancel', up);
    svg.addEventListener('wheel', function (e) {
      e.preventDefault();
      var r = svg.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)));
    }, { passive: false });
    function zoomAt(px, py, f) {
      var k = Math.max(0.2, Math.min(3, mm.view.k * f)); f = k / mm.view.k;
      mm.view.x = px - (px - mm.view.x) * f; mm.view.y = py - (py - mm.view.y) * f; mm.view.k = k; applyView();
    }
    $('#mmExpand').onclick = function () { setAll(mm.root, true); redraw(); setTimeout(function () { fit(true); }, 340); };
    $('#mmCollapse').onclick = function () { setAll(mm.root, false); redraw(); setTimeout(function () { fit(true); }, 340); };
    $('#mmFit').onclick = function () { fit(true); };
    var findIdx = 0, lastQ = '';
    $('#mmFind').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); find(true); } });
    $('#mmFind').addEventListener('input', function () { find(false); });
    function find(next) {
      var qv = $('#mmFind').value.trim().toLowerCase();
      if (!qv) { mm.hit = null; redraw(); return; }
      var all = [];
      (function walk(n) { all.push(n); n.kids.forEach(walk); })(mm.root);
      var hits = all.filter(function (n) { return (n.label + ' ' + (n.m ? n.m.acronym : '')).toLowerCase().indexOf(qv) >= 0; });
      if (!hits.length) return;
      findIdx = next && qv === lastQ ? (findIdx + 1) % hits.length : 0; lastQ = qv;
      var n = hits[findIdx];
      for (var p = n.parent; p; p = p.parent) p.open = true;
      mm.hit = n.id; redraw();
      setTimeout(function () { centerOn(n); }, 330);
    }
  }
  function mapShown() { if (mm) setTimeout(function () { fit(false); }, 0); }

  // ================= LISTEN =================
  var trackEls = [];
  function stopTracks() { trackEls.forEach(function (a) { a.pause(); }); }
  function initListen() {
    var tasks = filter === 'all' ? TASKS : TASKS.filter(function (t) { return t.id === filter; });
    $('#v-listen').innerHTML = '<div class="listen-top"><p>Quiz-yourself audio: you hear a topic and its mnemonic, try to recall every item in the pause, then it&rsquo;s revealed. ' +
        'Great for the car or the gym. Every mnemonic also has its own short clip &mdash; tap &#128266; on any card.</p>' +
        '<div style="display:flex;gap:0.6rem;align-items:center;flex-wrap:wrap"><label class="speed">Speed <span class="seg" id="spd">' +
          [1, 1.15, 1.3, 1.5].map(function (r) { return '<button data-rate="' + r + '"' + (r === rate ? ' class="on"' : '') + '>' + r + '&times;</button>'; }).join('') +
        '</span></label><button class="btn primary" id="playAll">&#9654; Play all</button></div></div>' +
      '<div class="tracks">' + tasks.map(function (t) {
        return '<div class="track" style="--c:' + COLORS[t.id] + '"><div class="track-head"><span class="track-title">Task ' + t.code + ' &middot; ' + esc(t.name) + '</span>' +
          '<span class="track-sub">' + t.mnemonics.length + ' mnemonics</span></div>' +
          '<audio controls preload="none" src="' + BASE + 'audio/task-' + t.id + '.mp3"></audio></div>';
      }).join('') + '</div>' +
      '<details class="voices"><summary>Try a different voice</summary><p style="font-size:0.76rem;color:#6a8aaa;margin-top:0.5rem">The narration uses <b>Ava</b>. Here&rsquo;s the same card in other voices; any of them can be swapped in.</p>' +
        [['ava', 'Ava (current)'], ['andrew', 'Andrew'], ['brian', 'Brian'], ['emma', 'Emma']].map(function (v) {
          return '<div class="voice-row"><span>' + v[1] + '</span><audio controls preload="none" src="' + BASE + 'audio/samples/' + v[0] + '.mp3"></audio></div>';
        }).join('') + '</details>';
    trackEls = Array.from(document.querySelectorAll('#v-listen .track audio'));
    trackEls.forEach(function (a, i) {
      a.playbackRate = rate;
      a.addEventListener('play', function () {
        a.playbackRate = rate;
        clip.pause();
        trackEls.forEach(function (o) { if (o !== a) o.pause(); });
        document.querySelectorAll('.track').forEach(function (t) { t.classList.remove('now'); });
        a.closest('.track').classList.add('now');
      });
      a.addEventListener('ended', function () {
        a.closest('.track').classList.remove('now');
        if (playingAll && trackEls[i + 1]) { trackEls[i + 1].currentTime = 0; trackEls[i + 1].play(); trackEls[i + 1].closest('.track').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        else playingAll = false;
      });
    });
    var playingAll = false;
    $('#playAll').onclick = function () { playingAll = true; trackEls[0].currentTime = 0; trackEls[0].play(); };
    $('#spd').onclick = function (e) {
      var b = e.target.closest('[data-rate]'); if (!b) return;
      rate = Number(b.dataset.rate); store.s.rate = rate; store.save();
      this.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
      trackEls.forEach(function (a) { a.playbackRate = rate; }); clip.playbackRate = rate;
    };
  }

  // ================= LIST =================
  function initList() {
    var tasks = filter === 'all' ? TASKS : TASKS.filter(function (t) { return t.id === filter; });
    $('#v-list').innerHTML = tasks.map(function (t) {
      return '<div class="task-h" style="--c:' + COLORS[t.id] + '"><span class="chip">' + t.code + '</span><h2>' + esc(t.name) + '</h2></div>' +
        '<div class="l-grid">' + t.mnemonics.map(function (m) {
          return '<div class="l-card" style="' + cvar(m) + '"><div class="hd"><div><div class="ac">' + esc(m.acronym) + '</div><div class="nm">' + esc(m.name) + '</div></div>' + playBtn(m) + '</div>' + itemsHtml(m) + '</div>';
        }).join('') + '</div>';
    }).join('');
  }

  // ---------- keyboard ----------
  document.addEventListener('keydown', function (e) {
    if (e.target.matches('input, textarea, select') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (mode === 'cards' && fc.deck[fc.i]) {
      if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); var c = $('#card'); fc.flipped = !fc.flipped; if (c) c.classList.toggle('flipped', fc.flipped); }
      else if (e.key === 'ArrowRight') advance(undefined);
      else if (e.key === 'ArrowLeft' && fc.i) { fc.i--; fc.flipped = false; drawCards(); }
      else if (e.key === 'k') advance(1, 'swipe-r');
      else if (e.key === 'l') advance(0, 'swipe-l');
    } else if (mode === 'learn' && q && q.list[q.i]) {
      if (!q.answered && /^[1-4]$/.test(e.key)) { var o = document.querySelector('[data-opt="' + (e.key - 1) + '"]'); if (o) o.click(); }
      else if (q.answered && e.key === 'Enter') { e.preventDefault(); q.i++; drawQ(); }
    }
  });

  // ---------- boot ----------
  var BYTASK = {};
  fetch(BASE + 'mnemonics.json').then(function (r) { return r.json(); }).then(function (data) {
    TASKS = data.tasks;
    TASKS.forEach(function (t) { BYTASK[t.id] = t; t.mnemonics.forEach(function (m) { m.task = t; ALL.push(m); BYID[m.id] = m; }); });
    if (filter !== 'all' && !BYTASK[filter]) filter = 'all';
    renderFilters();
    setMode(location.hash.slice(1) || 'cards', true);
  }).catch(function (err) {
    $('#v-cards').innerHTML = '<div class="panel">Couldn&rsquo;t load the mnemonics (' + esc(err.message) + '). Reload to try again.</div>';
  });
})();
