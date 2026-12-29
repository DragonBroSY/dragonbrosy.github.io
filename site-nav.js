// Shared top navigation for every page. Edit the LINKS list here, not in each page.
// Each page has <nav class="nav"> with the brand and an empty <div class="nav-links"></div>;
// this script fills it in, marks the current page, and makes the link strip scrollable at
// every width (iPad widths used to overflow with no way to scroll).
(function () {
  var LINKS = [
    ['https://dragonbrosy.github.io/Elevate-Courses/', 'Courses'],
    ['https://dragonbrosy.github.io/Elevate-Courses/feed.xml', 'Podcast'],
    ['ifr-study.html', 'IFR Study'],
    ['commercial-study.html', 'Commercial Study'],
    ['multi-study.html', 'Multi Study'],
    ['cfi-study.html', 'CFI Study', ['foi-mnemonics.html', 'cfi-cards.html']],
    ['pdk-lzu-radio.html', 'Radio'],
    ['index.html#files', 'Files'],
    ['index.html#logbook', 'Logbook'],
    ['propel.html', 'Propel'],
    ['https://github.com/DragonBroSY', 'GitHub']
  ];

  var css = '' +
    '.nav{gap:1rem;}' +
    '.nav-brand{flex-shrink:0;}' +
    '.nav .nav-links{display:flex;flex:0 1 auto;min-width:0;max-width:none;overflow-x:auto;overflow-y:hidden;' +
      '-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;touch-action:pan-x;scrollbar-width:none;' +
      '-webkit-mask-image:linear-gradient(to right,transparent 0,#000 var(--fl,0px),#000 calc(100% - var(--fr,0px)),transparent 100%);' +
      'mask-image:linear-gradient(to right,transparent 0,#000 var(--fl,0px),#000 calc(100% - var(--fr,0px)),transparent 100%);}' +
    '.nav .nav-links::-webkit-scrollbar{display:none;}' +
    '.nav .nav-links a{flex-shrink:0;white-space:nowrap;}' +
    '.nav .nav-links a.active{color:#fff;border-bottom-color:#c8a400;}' +
    '@media (max-width:640px){.nav .nav-links a{padding:0 0.55rem;font-size:0.64rem;}}';
  var style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  var here = location.pathname.split('/').pop() || 'index.html';
  var onHome = here === 'index.html';

  function render() {
    var box = document.querySelector('.nav .nav-links');
    if (!box) return;
    box.innerHTML = LINKS.map(function (l) {
      var href = l[0], page = href.split('#')[0];
      // On the home page, in-page sections jump without reloading.
      if (onHome && href.indexOf('index.html#') === 0) href = href.slice(10);
      var active = l[0].indexOf('#') < 0 && (page === here || (l[2] && l[2].indexOf(here) >= 0));
      return '<a href="' + href + '"' + (active ? ' class="active" aria-current="page"' : '') + '>' + l[1] + '</a>';
    }).join('');

    // Fade the edge(s) that have more links hidden behind them.
    function edges() {
      var max = box.scrollWidth - box.clientWidth;
      box.style.setProperty('--fl', box.scrollLeft > 2 ? '24px' : '0px');
      box.style.setProperty('--fr', box.scrollLeft < max - 2 ? '24px' : '0px');
    }
    box.addEventListener('scroll', edges, { passive: true });
    window.addEventListener('resize', edges);
    // Mouse wheels scroll the strip sideways when it overflows.
    box.addEventListener('wheel', function (e) {
      if (box.scrollWidth <= box.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      box.scrollLeft += e.deltaY;
      e.preventDefault();
    }, { passive: false });
    var act = box.querySelector('.active');
    if (act) box.scrollLeft = act.offsetLeft - (box.clientWidth - act.offsetWidth) / 2;
    edges();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render);
  else render();
})();
