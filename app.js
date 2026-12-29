const $ = id => document.getElementById(id);
let synagogues = [];
let activeFilter = 'all';

const today = new Date();
$('today').textContent = new Intl.DateTimeFormat('he-IL', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
}).format(today);

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function getUpcoming() {
  const now = new Date();
  const upcoming = [];
  synagogues.forEach(synagogue => {
    Object.entries(synagogue.prayers || {}).forEach(([type, times]) => {
      (times || []).forEach(time => {
        const [hours, minutes] = time.split(':').map(Number);
        const date = new Date();
        date.setHours(hours, minutes, 0, 0);
        if (date >= now) upcoming.push({ synagogue, type, time, date });
      });
    });
  });
  return upcoming.sort((a, b) => a.date - b.date).slice(0, 6);
}

function renderUpcoming() {
  const upcoming = getUpcoming();
  $('upcoming-list').innerHTML = upcoming.length
    ? upcoming.map(item => `<article class="upcoming-card">
        <div class="upcoming-time">${escapeHtml(item.time)}</div>
        <div class="upcoming-info"><strong>${escapeHtml(item.synagogue.name)}</strong>
          <span>${escapeHtml(item.synagogue.address || 'רמלה')}</span>
          <span class="upcoming-type">${escapeHtml(item.type)}</span>
        </div>
      </article>`).join('')
    : '<div class="loading-card">לא נותרו מניינים להיום לפי השעות שפורסמו.</div>';
}

function renderSynagogues() {
  const query = $('search').value.trim().toLocaleLowerCase('he');
  const filtered = synagogues.filter(s => {
    const text = [s.name, s.address, s.nusach, s.notes].join(' ').toLocaleLowerCase('he');
    const matchesText = text.includes(query);
    const matchesPrayer = activeFilter === 'all' || (s.prayers?.[activeFilter] || []).length > 0;
    return matchesText && matchesPrayer;
  });

  $('result-count').textContent = `${filtered.length} בתי כנסת`;
  $('synagogue-list').innerHTML = filtered.map((s, index) => `
    <article class="synagogue-card" style="animation-delay:${Math.min(index * 55, 330)}ms">
      <div class="synagogue-card-head"><h3>${escapeHtml(s.name)}</h3>
        ${s.nusach ? `<span class="nusach-tag">${escapeHtml(s.nusach)}</span>` : ''}
      </div>
      ${s.address ? `<div class="synagogue-address">⌖ &nbsp;${escapeHtml(s.address)}</div>` : ''}
      ${['שחרית', 'מנחה', 'ערבית'].map(type => {
        const times = s.prayers?.[type] || [];
        if (activeFilter !== 'all' && activeFilter !== type) return '';
        return `<div class="prayer-row"><span class="prayer-name">${type}</span><span class="prayer-times">${times.length
          ? times.map(t => `<span class="time-chip">${escapeHtml(t)}</span>`).join('')
          : '<span class="no-times">לא פורסמו שעות</span>'}</span></div>`;
      }).join('')}
      ${s.notes ? `<div class="synagogue-notes">${escapeHtml(s.notes)}</div>` : ''}
    </article>`).join('');

  $('empty-state').hidden = filtered.length !== 0;
  $('synagogue-list').hidden = filtered.length === 0;
}

function setFilter(filter) {
  activeFilter = filter;
  document.querySelectorAll('.filter-pill').forEach(button => {
    const active = button.dataset.filter === filter;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  renderSynagogues();
}

async function init() {
  try {
    const response = await fetch('data.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('Could not load data');
    const data = await response.json();
    synagogues = Array.isArray(data.synagogues) ? data.synagogues : [];
    renderUpcoming();
    renderSynagogues();
  } catch (error) {
    $('upcoming-list').innerHTML = '<div class="loading-card">לא הצלחנו לטעון את זמני התפילה. נסו לרענן את הדף.</div>';
    $('synagogue-list').innerHTML = '';
    $('result-count').textContent = '';
  }
}

$('search').addEventListener('input', renderSynagogues);
document.querySelectorAll('.filter-pill').forEach(button =>
  button.addEventListener('click', () => setFilter(button.dataset.filter))
);
$('reset-filters').addEventListener('click', () => {
  $('search').value = '';
  setFilter('all');
});
document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    $('search').focus();
  }
});

init();