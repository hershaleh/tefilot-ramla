const $ = id => document.getElementById(id);
const STORAGE_KEY = 'ramla-prayers';
const prayerMap = { shacharit: 'שחרית', mincha: 'מנחה', maariv: 'ערבית' };
let data = [];
let editingId = null;
let toastTimer;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
function readTimes(key) {
  return [...document.querySelectorAll('#' + key + '-times input[type="time"]')].map(input => input.value).filter(Boolean).sort();
}
function showToast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 2800);
}
function saveLocal() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  render();
}
function addTimeInput(key, value = '') {
  const row = document.createElement('div');
  row.className = 'time-input-row';
  row.innerHTML = '<input type="time" aria-label="שעת תפילה"><button type="button" class="remove-time" aria-label="הסרת שעה">×</button>';
  row.querySelector('input').value = value;
  row.querySelector('.remove-time').addEventListener('click', () => {
    row.classList.add('removing');
    setTimeout(() => row.remove(), 170);
  });
  $(key + '-times').appendChild(row);
}
function setTimes(key, values = []) {
  $(key + '-times').innerHTML = '';
  (values.length ? values : ['']).forEach(value => addTimeInput(key, value));
}
function resetForm() {
  editingId = null;
  $('form').reset();
  $('record-id').value = '';
  $('editor-title').textContent = 'הוספת בית כנסת';
  $('editor-mode').textContent = 'רשומה חדשה';
  $('cancel-edit').hidden = true;
  Object.keys(prayerMap).forEach(key => setTimes(key));
}
function editRecord(id) {
  const record = data.find(item => item.id === id);
  if (!record) return;
  editingId = id;
  $('record-id').value = id;
  $('name').value = record.name || '';
  $('address').value = record.address || '';
  $('nusach').value = record.nusach || '';
  $('notes').value = record.notes || '';
  setTimes('shacharit', record.prayers?.['שחרית'] || []);
  setTimes('mincha', record.prayers?.['מנחה'] || []);
  setTimes('maariv', record.prayers?.['ערבית'] || []);
  $('editor-title').textContent = 'עריכת בית כנסת';
  $('editor-mode').textContent = 'עריכת רשומה';
  $('cancel-edit').hidden = false;
  $('editor').scrollIntoView({behavior:'smooth', block:'start'});
  $('name').focus({preventScroll:true});
}
function render() {
  const query = $('admin-search').value.trim().toLocaleLowerCase('he');
  const filtered = data.filter(item => [item.name,item.address,item.nusach].join(' ').toLocaleLowerCase('he').includes(query));
  $('sidebar-count').textContent = data.length;
  $('table-count').textContent = `${filtered.length} מתוך ${data.length} רשומות`;
  $('stat-synagogues').textContent = data.length;
  $('stat-addresses').textContent = data.filter(item => item.address?.trim()).length;
  $('stat-prayers').textContent = data.reduce((sum,item) => sum + Object.values(item.prayers || {}).reduce((n,times) => n + (times || []).length,0),0);
  $('synagogue-table').innerHTML = filtered.map((item,index) => {
    const prayerCount = Object.values(item.prayers || {}).reduce((n,times)=>n+(times||[]).length,0);
    return `<article class="synagogue-row" style="animation-delay:${Math.min(index*45,250)}ms">
      <div class="synagogue-symbol">⌂</div>
      <div class="synagogue-main"><b>${escapeHtml(item.name || 'ללא שם')}</b><small>${escapeHtml(item.address || 'לא הוזנה כתובת')}</small></div>
      <span class="row-nusach">${escapeHtml(item.nusach || 'נוסח לא צוין')}</span>
      <span class="row-prayers"><b>${prayerCount}</b> שעות תפילה</span>
      <div class="row-actions"><button type="button" class="row-edit" data-edit="${escapeHtml(item.id)}">עריכה</button><button type="button" class="row-delete" data-delete="${escapeHtml(item.id)}" aria-label="מחיקה">×</button></div>
    </article>`;
  }).join('');
  $('admin-empty').hidden = filtered.length !== 0;
  $('synagogue-table').hidden = filtered.length === 0;
}
function deleteRecord(id) {
  const record = data.find(item => item.id === id);
  if (!record || !confirm(`למחוק את "${record.name}"? הפעולה תשפיע על הנתונים השמורים בדפדפן הזה.`)) return;
  data = data.filter(item => item.id !== id);
  if (editingId === id) resetForm();
  saveLocal();
  showToast('בית הכנסת נמחק מהרשימה');
}
async function loadData() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved !== null) {
    try { data = JSON.parse(saved) || []; } catch { data = []; }
  } else {
    try {
      const response = await fetch('data.json', {cache:'no-store'});
      const initial = await response.json();
      data = Array.isArray(initial.synagogues) ? initial.synagogues : [];
    } catch { data = []; }
  }
  render();
}
$('form').addEventListener('submit', event => {
  event.preventDefault();
  const name = $('name').value.trim();
  if (!name) return;
  const wasEditing = Boolean(editingId);
  const record = {
    id: editingId || (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())),
    name,
    address: $('address').value.trim(),
    nusach: $('nusach').value,
    notes: $('notes').value.trim(),
    prayers: {
      'שחרית': readTimes('shacharit'),
      'מנחה': readTimes('mincha'),
      'ערבית': readTimes('maariv')
    }
  };
  if (editingId) data = data.map(item => item.id === editingId ? record : item);
  else data.push(record);
  saveLocal();
  resetForm();
  showToast(wasEditing ? 'פרטי בית הכנסת עודכנו' : 'בית הכנסת נוסף בהצלחה');
  $('synagogue-management').scrollIntoView({behavior:'smooth'});
});
$('synagogue-table').addEventListener('click', event => {
  const edit = event.target.closest('[data-edit]');
  const remove = event.target.closest('[data-delete]');
  if (edit) editRecord(edit.dataset.edit);
  if (remove) deleteRecord(remove.dataset.delete);
});
$('new-synagogue').addEventListener('click', () => {
  resetForm();
  $('editor').scrollIntoView({behavior:'smooth'});
  $('name').focus({preventScroll:true});
});
$('cancel-edit').addEventListener('click', () => { resetForm(); showToast('העריכה בוטלה'); });
$('admin-search').addEventListener('input', render);
document.querySelectorAll('.add-time').forEach(button => button.addEventListener('click', () => {
  addTimeInput(button.dataset.prayer);
  const inputs = $(button.dataset.prayer + '-times').querySelectorAll('input');
  inputs[inputs.length-1].focus();
}));
$('export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({synagogues:data},null,2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = 'tefilot-ramla-backup.json'; link.click();
  URL.revokeObjectURL(url);
  showToast('קובץ הגיבוי מוכן להורדה');
});
resetForm();
loadData();