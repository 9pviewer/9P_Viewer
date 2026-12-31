(() => {
  'use strict';
  const find = s => document.querySelector(s);
  const nav = find('#small-nav'), toggle = find('#toggle');
  function setMenu(open) {
    nav.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }
  toggle.addEventListener('click', () => setMenu(nav.hidden));
  document.addEventListener('click', e => { if (!toggle.contains(e.target)) setMenu(false); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !nav.hidden) { setMenu(false); toggle.focus(); }
  });
  function reveal(hash = location.hash) {
    if (hash === '#file' || hash === '#update') find(hash).open = true;
  }
  document.querySelectorAll('header a,.warnings a').forEach(a => a.addEventListener('click', () => reveal(a.hash)));
  window.addEventListener('hashchange', () => reveal());
  reveal();

  const warningShot = find('.warning-shot'), warningLightbox = find('#warning-lightbox');
  let warningScrollY;
  warningShot.addEventListener('click', () => {
    warningScrollY = window.scrollY;
    warningLightbox.showModal();
  });
  // Click the image, close button or backdrop. Escape is handled by the native dialog.
  warningLightbox.addEventListener('click', () => warningLightbox.close());
  warningLightbox.addEventListener('close', () => {
    warningShot.focus({preventScroll: true});
    window.scrollTo({top: warningScrollY, behavior: 'instant'});
  });

  const n = 50;
  const pad = i => String(i || n).padStart(3, '0');
  const createImage = (i, folder, ahead = false) => {
    const img = new Image();
    const demo = folder === 'demo';
    img.alt = demo ? 'DEMO ' + pad(i) + 'ページ' : '';
    img.width = demo ? 566 : 102;
    img.height = demo ? 800 : 144;
    img.draggable = false;
    if (ahead) img.fetchPriority = 'low';
    img.src = 'assets/' + folder + '/' + pad(i) + '.webp' + ((i === 14 || i === 15) ? '?v=27' : demo ? '?v=25' : '');
    return img;
  };

  // Compare the same centre spread as the display width or page count changes.
  const desk = find('#desk');
  const screens = [...document.querySelectorAll('[data-monitors]')];
  const amounts = [...document.querySelectorAll('[data-sheets]')];
  const centre = 8;
  // Clip adjacent parts of the same window inside the three physical frames.
  const windowSlice = desk.querySelector('.span-window');
  desk.querySelector('.middle-screen').append(windowSlice);
  for (const side of ['left', 'right']) {
    desk.querySelector('.' + side + '-screen').append(windowSlice.cloneNode(true));
  }
  const rows = [...desk.querySelectorAll('.manuscripts')];
  const firstSheet = amount => centre - Math.floor((amount - 1) / 2);
  const sheets = new Map();
  function imageReady(img) {
    if (img.decode) return img.decode();
    if (img.complete) return img.naturalWidth ? Promise.resolve() : Promise.reject();
    return new Promise((resolve, reject) => {
      img.addEventListener('load', resolve, {once:true});
      img.addEventListener('error', reject, {once:true});
    });
  }

  // Keep the three slices of each sheet. Reuse the nine sheets already in the HTML.
  function getSheet(p, initialIndex) {
    if (sheets.has(p)) return sheets.get(p);
    const leaves = rows.map(row => {
      if (initialIndex !== undefined) return row.children[initialIndex];
      const leaf = document.createElement('div');
      const filename = document.createElement('span');
      filename.textContent = '9P_Viewer_DEMO_' + pad(p) + '.jpg';
      const img = createImage(p, 'demo', true);
      img.alt = '';
      leaf.append(filename, img);
      return leaf;
    });
    const ready = Promise.all(leaves.map(leaf => imageReady(leaf.lastElementChild)))
      .then(() => true, () => {
        sheets.delete(p); // Retry on the next selection, keeping the previous view intact.
        return false;
      });
    const sheet = {leaves, ready};
    sheets.set(p, sheet);
    return sheet;
  }
  const initial = +desk.dataset.pages;
  const maximum = Math.max(...amounts.map(b => +b.dataset.sheets));
  for (let i = 0; i < initial; i++) getSheet(firstSheet(initial) + initial - 1 - i, i);
  for (let i = 0; i < maximum; i++) getSheet(firstSheet(maximum) + i);

  function describeDesk() {
    const amount = +desk.dataset.pages, monitors = +desk.dataset.screens;
    const first = firstSheet(amount), last = first + amount - 1;
    desk.setAttribute('aria-label', monitors + '画面に、' + pad(first) + 'から' + pad(last) + 'までの原稿' + amount + '枚を右から左に表示');
  }
  screens.forEach(b => b.addEventListener('click', () => {
    desk.dataset.screens = b.dataset.monitors;
    screens.forEach(option => option.setAttribute('aria-pressed', String(option === b)));
    describeDesk();
  }));
  let selection = 0;
  amounts.forEach(b => b.addEventListener('click', async () => {
    const id = ++selection;
    const amount = +b.dataset.sheets;
    if (amount === +desk.dataset.pages) return;
    const last = firstSheet(amount) + amount - 1;
    const visible = Array.from({length:amount}, (_, i) => getSheet(last - i));
    // Switch all screens together, and ignore stale completions after rapid clicks.
    const ready = await Promise.all(visible.map(sheet => sheet.ready));
    if (selection !== id || !ready.every(Boolean)) return;
    rows.forEach((row, i) => row.replaceChildren(...visible.map(sheet => sheet.leaves[i])));
    desk.dataset.pages = amount;
    amounts.forEach(option => option.setAttribute('aria-pressed', String(option === b)));
    describeDesk();
  }));

  // Match 9P's right-to-left cover pair, centre spread and end stops.
  let count = 6, start = 0, focus = 0;
  const pages = find('#pages'), thumbs = find('#thumbs'), book = find('.book');
  const next = find('#next'), prev = find('#prev'), reset = find('#reset');
  const choices = [...document.querySelectorAll('#preview button[data-count]')];
  const clamp = k => Math.max(0, Math.min(n - count, k));
  const offset = () => Math.floor((count - 1) / 2);
  const thumb = [];
  const strip = find('#strip');
  function hideStrip() { strip.hidden = true; }
  function showStrip() { strip.hidden = false; }
  function lowerEdge(e) {
    const bounds = book.getBoundingClientRect();
    const threshold = Math.max(bounds.height / 5, strip.hidden ? 0 : strip.offsetHeight);
    return e.clientY >= bounds.bottom - threshold && e.clientY <= bounds.bottom;
  }
  function checkHover(e) {
    if (e.pointerType === 'touch') return;
    if (!lowerEdge(e)) return hideStrip();
    if (!e.buttons && strip.hidden) showStrip();
  }
  book.addEventListener('pointerenter', checkHover);
  book.addEventListener('pointermove', checkHover);
  book.addEventListener('pointerleave', e => {
    if (e.pointerType !== 'touch') hideStrip();
  });
  window.addEventListener('blur',hideStrip);
  document.addEventListener('pointerdown', e => {
    if (!book.contains(e.target)) hideStrip();
  });
  book.addEventListener('focusout', e => {
    if (!book.contains(e.relatedTarget)) hideStrip();
  });
  book.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !strip.hidden) {
      book.focus({preventScroll:true});
      hideStrip();
    }
  });
  function scrollThumbs(direction) {
    thumbs.scrollBy({left:direction * thumbs.clientWidth * .9,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
  }
  find('#older').addEventListener('click', () => scrollThumbs(-1));
  find('#newer').addEventListener('click', () => scrollThumbs(1));

  function select(i) {
    focus = i & ~1;
    start = clamp(focus - offset());
    draw();
  }
  function advance(direction, end = false) {
    const step = start % 2 === offset() % 2 ? 2 : 1;
    const at = clamp(start + direction * (end ? n : step));
    if (at === start) return;
    start = at;
    focus = Math.max((start + 1) & ~1, Math.min((start + count - 2) & ~1, (start + offset() + 1) & ~1));
    draw();
  }
  for (let i = 0; i < n; ++i) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', pad(i) + 'ページを表示');
    button.append(createImage(i,'thumb'));
    button.addEventListener('click', () => select(i));
    thumbs.append(button);
    thumb.push(button);
  }
  function label() {
    const widths = Array.from(pages.children, e => e.clientWidth);
    widths.forEach((w, i) => {
      const e = pages.children[i], num = e.dataset.num;
      const text = w < 80 ? num : w < 148 ? '…_' + num + '.jpg' : w < 183 ? '…DEMO_' + num + '.jpg' : '9P_Viewer_DEMO_' + num + '.jpg';
      if (e.firstChild.textContent !== text) e.firstChild.textContent = text;
    });
  }

  // Retain the actual image elements so turning a spread reuses decoded pages.
  // Index 0 is the back cover (050), followed by 001 through 049.
  const nearby = new Map();
  const preparing = new WeakMap();
  const lookahead = 6;
  let turn = 0;
  function getPage(i, ahead = false) {
    let leaf = nearby.get(i);
    if (leaf) {
      if (!ahead && leaf.lastChild.fetchPriority === 'low') leaf.lastChild.fetchPriority = 'high';
      return leaf;
    }
    leaf = document.createElement('div');
    leaf.className = i % 2 ? 'leaf spread' : 'leaf';
    leaf.dataset.num = pad(i);
    const filename = document.createElement('span');
    filename.setAttribute('aria-hidden', 'true');
    filename.title = '9P_Viewer_DEMO_' + pad(i) + '.jpg';
    const image = createImage(i, 'demo', ahead);
    leaf.append(filename, image);
    nearby.set(i, leaf);
    image.addEventListener('error', () => {
      if (nearby.get(i) === leaf) nearby.delete(i);
    }, {once:true});
    if (image.decode) {
      // A failed request must not block the rest of the spread.
      const ready = image.decode().catch(() => {}).then(() => preparing.delete(leaf));
      preparing.set(leaf, ready);
    }
    return leaf;
  }

  function warmNeighbours() {
    const end = start + count;
    for (const i of nearby.keys()) {
      if (i < start - lookahead || i >= end + lookahead) nearby.delete(i);
    }
    for (let d = 0; d < lookahead; d++) {
      if (end + d < n) getPage(end + d, true);
      if (start > d) getPage(start - 1 - d, true);
    }
  }
  async function draw() {
    const id = ++turn;
    choices.forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.count === count)));
    const visible = Array.from({length:count}, (_, j) => getPage(start + count - 1 - j));
    next.disabled = start === n - count;
    prev.disabled = reset.disabled = start === 0;
    thumb.forEach((b,i) => { b.tabIndex = i === focus ? 0 : -1; });
    warmNeighbours();

    // Keep the previous spread intact on a cold jump or a burst of key presses.
    // A completed older request must never move the reader back.
    const pending = visible.map(leaf => preparing.get(leaf)).filter(Boolean);
    if (id > 1 && pending.length) {
      await Promise.all(pending);
      if (turn !== id) return;
    }
    book.dataset.count = count;
    for (const leaf of Array.from(pages.children)) {
      if (!visible.includes(leaf)) leaf.remove();
    }
    visible.forEach((leaf, j) => {
      const current = pages.children[j];
      if (current !== leaf) pages.insertBefore(leaf, current || null);
    });
    label();
    find('#status').textContent = (start === 0 ? '050・001' : pad(start)) + '〜' + pad(start + count - 1) + ' ／ 全50枚';
  }
  choices.forEach(b => b.addEventListener('click', () => {
    hideStrip();
    count = +b.dataset.count;
    select(focus);
  }));
  next.addEventListener('click', () => advance(1));
  prev.addEventListener('click', () => advance(-1));
  reset.addEventListener('click', () => select(0));
  find('#preview').addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || !['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
    e.preventDefault();
    const forward = e.key === 'ArrowLeft' || e.key === 'End';
    const onStrip = thumbs.contains(e.target);
    advance(forward ? 1 : -1, e.shiftKey || ['Home','End'].includes(e.key));
    if (onStrip) thumb[focus].focus({preventScroll:true});
  });
  let touch;
  pages.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    hideStrip();
    touch = [e.clientX, e.clientY];
    pages.setPointerCapture(e.pointerId);
    book.focus({preventScroll:true});
  });
  pages.addEventListener('pointerup', e => {
    if (!touch) return;
    const dx = e.clientX - touch[0], dy = e.clientY - touch[1];
    if (Math.abs(dx) > Math.max(32, Math.abs(dy) * 1.25)) advance(Math.sign(dx));
    else if (e.pointerType === 'touch' && lowerEdge(e) && Math.hypot(dx,dy) < 10) showStrip();
    touch = null;
  });
  pages.addEventListener('pointercancel', () => {touch = null;});
  new ResizeObserver(label).observe(pages);
  draw();
})();
