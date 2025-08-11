
const $ = (sel, ctx=document)=>ctx.querySelector(sel);
const $$ = (sel, ctx=document)=>Array.from(ctx.querySelectorAll(sel));

const state = {
  data: window.__SEED__ || [],
  filtered: [],
  idx: -1, // selected index in filtered
  addPinArmed: false,
  theme: localStorage.getItem('wtt_theme') || 'dark'
};

function init() {
  document.documentElement.dataset.theme = state.theme;
  $('#dark').addEventListener('click', () => {
    state.theme = (state.theme==='dark') ? 'light' : 'dark';
    document.documentElement.dataset.theme = state.theme;
    localStorage.setItem('wtt_theme', state.theme);
  });

  // Filters
  const nations = ['All', ...new Set(state.data.map(v=>v.nation))];
  const nationSel = $('#nation');
  nations.forEach(n => { const o=document.createElement('option'); o.value=o.textContent=n; nationSel.appendChild(o); });
  nationSel.value='All';
  $('#q').addEventListener('input', applyFilters);
  $('#nation').addEventListener('change', applyFilters);
  $('#type').addEventListener('change', applyFilters);
  $('#brmax').addEventListener('change', applyFilters);

  applyFilters();

  // Modal navigation
  $('#closeSheet').addEventListener('click', closeSheet);
  $('#backBtn').addEventListener('click', closeSheet);
  $('#prevBtn').addEventListener('click', () => selectRel(-1));
  $('#nextBtn').addEventListener('click', () => selectRel(+1));
  $('#copyBtn').addEventListener('click', copyLink);

  // Tabs
  $$('.tabs button').forEach(btn => btn.addEventListener('click', () => {
    $$('.tabs button').forEach(b=>b.classList.toggle('active', b===btn));
    $$('.tab').forEach(t=>t.classList.remove('active'));
    $('#tab-'+btn.dataset.tab).classList.add('active');
  }));

  // X-ray upload / pins
  $('#imgFile').addEventListener('change', onUpload);
  $('#addPin').addEventListener('click', () => {
    state.addPinArmed = true;
    $('#pinLayer').style.pointerEvents = 'auto';
  });
  $('#clearPins').addEventListener('click', clearPins);
  $('#pinLayer').addEventListener('click', placePin);

  // Deep link support (?id=...)
  const url = new URL(location.href);
  const did = url.searchParams.get('id');
  if (did) {
    const i = state.filtered.findIndex(v=>v.id===did);
    if (i>=0) openSheet(i);
  }
}

function applyFilters() {
  const q = ($('#q').value||'').toLowerCase().trim();
  const nat = $('#nation').value;
  const typ = $('#type').value;
  const brmax = parseFloat($('#brmax').value || '13.0');

  state.filtered = state.data.filter(v => {
    const matchQ = v.name.toLowerCase().includes(q);
    const matchN = (nat==='All'||v.nation===nat);
    const matchT = (typ==='All'||v.type===typ);
    const matchB = (v.br?.RB||0) <= brmax;
    return matchQ && matchN && matchT && matchB;
  });

  renderGrid();
  $('#count').textContent = `${state.filtered.length} tank${state.filtered.length===1?'':'s'}`;
}

function renderGrid() {
  const grid = $('#grid');
  grid.innerHTML = '';
  state.filtered.forEach((v, i) => {
    const card = document.createElement('article');
    card.className = 'card';
    card.innerHTML = `
      <img class="thumb" src="${v.img}" alt="${escapeHTML(v.name)} thumbnail">
      <div class="pad">
        <h3>${escapeHTML(v.name)}</h3>
        <div class="meta">
          <span>${v.nation}</span>
          <span class="dot"></span>
          <span>${v.type}</span>
          <span class="dot"></span>
          <span>BR ${fmt(v.br?.RB)}</span>
        </div>
      </div>
    `;
    card.addEventListener('click', () => openSheet(i));
    grid.appendChild(card);
  });
}

function openSheet(index) {
  state.idx = index;
  const v = state.filtered[index];
  $('#vName').textContent = v.name;
  $('#vNation').textContent = v.nation;
  $('#vType').textContent = v.type;
  $('#vRank').textContent = `Rank ${v.rank||'—'}`;
  $('#vBR').textContent = `BR (AB/RB/SB): ${fmt(v.br?.AB)}/${fmt(v.br?.RB)}/${fmt(v.br?.SB)}`;
  $('#vImage').src = v.img;
  $('#xrayImg').src = v.img;
  $('#vNotes').textContent = v.notes || '';
  $('#wikiBtn').href = v.wiki || '#';
  $('#wikiBtn').style.display = v.wiki ? 'inline-block' : 'none';

  // Load pins + user notes
  renderPins(v.id);
  $('#userNotes').value = localStorage.getItem('wtt_notes_'+v.id) || '';
  $('#saveNotes').onclick = () => {
    localStorage.setItem('wtt_notes_'+v.id, $('#userNotes').value);
    $('#saveStatus').textContent = 'Saved ✓';
    setTimeout(()=>$('#saveStatus').textContent='', 1200);
  };

  // Update URL (doesn't navigate)
  const url = new URL(location.href);
  url.searchParams.set('id', v.id);
  history.replaceState(null, '', url);

  $('#sheet').hidden = false;
  // Ensure Overview tab is active
  $$('.tabs button').forEach(b=>b.classList.remove('active'));
  $$('.tab').forEach(t=>t.classList.remove('active'));
  $(`.tabs button[data-tab="overview"]`).classList.add('active');
  $('#tab-overview').classList.add('active');
}

function closeSheet() {
  $('#sheet').hidden = true;
  const url = new URL(location.href);
  url.searchParams.delete('id');
  history.replaceState(null, '', url);
}

function selectRel(delta) {
  if (state.idx<0) return;
  let n = state.idx + delta;
  if (n < 0) n = state.filtered.length - 1;
  if (n >= state.filtered.length) n = 0;
  openSheet(n);
}

function copyLink() {
  navigator.clipboard.writeText(location.href).then(()=>{
    alert('Link copied.');
  });
}

function onUpload(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    $('#xrayImg').src = ev.target.result;
    const v = state.filtered[state.idx];
    // Persist per-vehicle custom image
    localStorage.setItem('wtt_img_'+v.id, ev.target.result);
  };
  reader.readAsDataURL(file);
  e.target.value = '';
}

function placePin(ev) {
  if (!state.addPinArmed) return;
  const rect = $('#xrayImg').getBoundingClientRect();
  const x = (ev.clientX - rect.left)/rect.width;
  const y = (ev.clientY - rect.top)/rect.height;
  const type = $('#pinType').value;
  const v = state.filtered[state.idx];
  const key = 'wtt_pins_'+v.id;
  const pins = JSON.parse(localStorage.getItem(key) || '[]');
  pins.push({x,y,type});
  localStorage.setItem(key, JSON.stringify(pins));
  state.addPinArmed = false;
  $('#pinLayer').style.pointerEvents = 'none';
  renderPins(v.id);
}

function renderPins(vid) {
  // Restore user image if present
  const custom = localStorage.getItem('wtt_img_'+vid);
  if (custom) $('#xrayImg').src = custom;

  const key = 'wtt_pins_'+vid;
  const pins = JSON.parse(localStorage.getItem(key) || '[]');
  const layer = $('#pinLayer');
  layer.innerHTML = '';
  pins.forEach(p => {
    const dot = document.createElement('div');
    dot.className = 'pin-dot '+p.type;
    dot.style.left = (p.x*100)+'%';
    dot.style.top = (p.y*100)+'%';
    layer.appendChild(dot);
  });
}

function clearPins() {
  if (state.idx<0) return;
  const v = state.filtered[state.idx];
  const key = 'wtt_pins_'+v.id;
  if (confirm('Clear all pins for this tank?')) {
    localStorage.removeItem(key);
    renderPins(v.id);
  }
}

function fmt(n) { return (n==null) ? '—' : Number(n).toFixed(1); }
function escapeHTML(s=''){ return s.replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch])); }

document.addEventListener('keydown', (e) => {
  if (!$('#sheet').hidden) {
    if (e.key === 'Escape') closeSheet();
    if (e.key === 'ArrowLeft') selectRel(-1);
    if (e.key === 'ArrowRight') selectRel(+1);
  }
});

init();
