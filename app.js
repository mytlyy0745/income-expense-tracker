/* 收支记账小应用 — 原生 HTML + CSS + JS，无框架、无依赖、零外部请求
 * 数据只存在浏览器 localStorage（key: income-expense-tracker/v1）
 */
'use strict';

/* ================= 常量 ================= */

var STORAGE_KEY = 'income-expense-tracker/v1';

/* 分类固定写死（SPEC 第 3 节）。颜色见 DESIGN.md 5.3 分类色板。 */
var CATEGORIES = {
  expense: [
    { key: 'food', name: '餐饮', color: '#EA580C' },
    { key: 'transport', name: '交通', color: '#2563EB' },
    { key: 'shopping', name: '购物', color: '#7C3AED' },
    { key: 'housing', name: '居住', color: '#0F766E' },
    { key: 'entertainment', name: '娱乐', color: '#DB2777' },
    { key: 'medical', name: '医疗', color: '#0891B2' },
    { key: 'other-expense', name: '其他', color: '#8A919C' }
  ],
  income: [
    { key: 'salary', name: '工资', color: '#15803D' },
    { key: 'side', name: '副业', color: '#65A30D' },
    { key: 'gift', name: '红包', color: '#DC2626' },
    { key: 'other-income', name: '其他', color: '#8A919C' }
  ]
};

var ALL_CATEGORIES = {};
CATEGORIES.expense.concat(CATEGORIES.income).forEach(function (c) {
  ALL_CATEGORIES[c.key] = c;
});

/* ================= 状态 ================= */

var state = {
  records: [],
  month: currentMonthKey(), // 'YYYY-MM'，默认本月
  type: 'expense',
  category: 'food',
  editingId: null
};

/* ================= 日期工具 ================= */

function pad2(n) {
  return (n < 10 ? '0' : '') + n;
}

function dateToStr(d) {
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

function todayStr() {
  return dateToStr(new Date());
}

function currentMonthKey() {
  var d = new Date();
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1);
}

function monthLabel(monthKey) {
  var parts = monthKey.split('-');
  return Number(parts[0]) + '年' + Number(parts[1]) + '月';
}

function shiftMonth(monthKey, delta) {
  var parts = monthKey.split('-');
  var d = new Date(Number(parts[0]), Number(parts[1]) - 1 + delta, 1);
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1);
}

function addDays(dateStr, delta) {
  var parts = dateStr.split('-');
  var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]) + delta);
  return dateToStr(d);
}

/* 日期分组标题：今天 / 昨天 / M月D日 / YYYY年M月D日（跨年） */
function dateGroupLabel(dateStr) {
  var today = todayStr();
  if (dateStr === today) return '今天';
  if (dateStr === addDays(today, -1)) return '昨天';
  var parts = dateStr.split('-');
  var y = Number(parts[0]);
  var m = Number(parts[1]);
  var d = Number(parts[2]);
  if (y === new Date().getFullYear()) return m + '月' + d + '日';
  return y + '年' + m + '月' + d + '日';
}

/* ================= 数字工具 ================= */

function round2(n) {
  return Math.round(n * 100) / 100;
}

/* 金额显示：千分位，最多两位小数（整数不带小数位），¥ 与数字无空格 */
function formatMoney(n) {
  return Number(n).toLocaleString('zh-CN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  });
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ================= 数据层（localStorage） ================= */

function loadData() {
  try {
    var raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { version: 1, records: [] };
    var data = JSON.parse(raw);
    if (!data || !Array.isArray(data.records)) return { version: 1, records: [] };
    return { version: 1, records: data.records };
  } catch (e) {
    return { version: 1, records: [] };
  }
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, records: state.records }));
}

function makeId() {
  return Date.now().toString(36) + '-' + Math.random().toString(16).slice(2, 6);
}

/* ================= 校验 ================= */

/* 金额必须 > 0、最多两位小数；返回 { ok, value?, message? } */
function validateAmount(str) {
  var s = String(str == null ? '' : str).trim();
  if (!s) return { ok: false, message: '请输入金额' };
  if (!/^\d+(\.\d{1,2})?$/.test(s)) {
    return { ok: false, message: '金额格式不正确，请输入大于 0 的数字，最多两位小数' };
  }
  var v = parseFloat(s);
  if (!(v > 0)) return { ok: false, message: '请输入大于 0 的金额' };
  return { ok: true, value: round2(v) };
}

/* ================= 派生计算（不存 localStorage） ================= */

function recordsForMonth(records, monthKey) {
  return records
    .filter(function (r) { return r.date.slice(0, 7) === monthKey; })
    .sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return b.createdAt - a.createdAt;
    });
}

function computeSummary(records, monthKey) {
  var income = 0;
  var expense = 0;
  records.forEach(function (r) {
    if (r.date.slice(0, 7) !== monthKey) return;
    if (r.type === 'income') income += r.amount;
    else expense += r.amount;
  });
  income = round2(income);
  expense = round2(expense);
  return { income: income, expense: expense, balance: round2(income - expense) };
}

/* 本月支出按分类汇总：前 5 名，第 6 名起合并为「其他」 */
function computeCategoryStats(records, monthKey) {
  var totals = {};
  var total = 0;
  records.forEach(function (r) {
    if (r.type !== 'expense') return;
    if (r.date.slice(0, 7) !== monthKey) return;
    totals[r.category] = round2((totals[r.category] || 0) + r.amount);
    total = round2(total + r.amount);
  });
  var list = Object.keys(totals).map(function (key) {
    var cat = ALL_CATEGORIES[key] || { name: '其他', color: '#8A919C' };
    return { key: key, name: cat.name, color: cat.color, amount: totals[key] };
  });
  list.sort(function (a, b) { return b.amount - a.amount; });
  if (list.length > 5) {
    var rest = list.slice(5);
    var restAmount = round2(rest.reduce(function (sum, item) { return sum + item.amount; }, 0));
    list = list.slice(0, 5);
    list.push({ key: 'other-merged', name: '其他', color: '#8A919C', amount: restAmount });
  }
  list.forEach(function (item) {
    item.share = total > 0 ? round2((item.amount / total) * 1000) / 10 : 0;
  });
  return { total: total, list: list };
}

/* 按日期倒序分组（组内按 createdAt 倒序），返回 [{ label, date, items }] */
function groupRecordsByDate(records) {
  var groups = [];
  var map = {};
  records.forEach(function (r) {
    if (!map[r.date]) {
      map[r.date] = { label: dateGroupLabel(r.date), date: r.date, items: [] };
      groups.push(map[r.date]);
    }
    map[r.date].items.push(r);
  });
  groups.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  groups.forEach(function (g) {
    g.items.sort(function (a, b) { return b.createdAt - a.createdAt; });
  });
  return groups;
}

/* ================= 渲染 ================= */

function $(id) {
  return document.getElementById(id);
}

function renderMonthLabel() {
  $('monthLabel').textContent = monthLabel(state.month);
}

function renderSummary() {
  var s = computeSummary(state.records, state.month);
  var balanceEl = $('balanceAmount');
  balanceEl.textContent = (s.balance < 0 ? '−¥' : '¥') + formatMoney(Math.abs(s.balance));
  balanceEl.classList.toggle('negative', s.balance < 0);
  $('incomeAmount').textContent = '+¥' + formatMoney(s.income);
  $('expenseAmount').textContent = '−¥' + formatMoney(s.expense);
}

function renderCategoryPills() {
  var wrap = $('categoryPills');
  wrap.textContent = '';
  CATEGORIES[state.type].forEach(function (cat) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'category-pill' + (cat.key === state.category ? ' active' : '');
    btn.dataset.key = cat.key;
    if (cat.key === state.category) {
      btn.style.background = cat.color + '1A';
      btn.style.borderColor = cat.color;
    }
    var dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = cat.color;
    btn.appendChild(dot);
    btn.appendChild(document.createTextNode(cat.name));
    btn.addEventListener('click', function () {
      state.category = cat.key;
      renderCategoryPills();
    });
    wrap.appendChild(btn);
  });
}

function renderStats() {
  var stats = computeCategoryStats(state.records, state.month);
  var listEl = $('statsList');
  var emptyEl = $('statsEmpty');
  listEl.textContent = '';
  if (stats.list.length === 0) {
    emptyEl.hidden = false;
    return;
  }
  emptyEl.hidden = true;
  var max = stats.list[0].amount;
  stats.list.forEach(function (item) {
    var row = document.createElement('div');
    row.className = 'stat-row';

    var name = document.createElement('span');
    name.className = 'stat-name';
    name.textContent = item.name;
    row.appendChild(name);

    var bar = document.createElement('div');
    bar.className = 'stat-bar';
    var fill = document.createElement('div');
    fill.className = 'stat-fill';
    fill.style.width = (max > 0 ? (item.amount / max) * 100 : 0) + '%';
    fill.style.background = item.color;
    bar.appendChild(fill);
    row.appendChild(bar);

    var value = document.createElement('span');
    value.className = 'stat-value';
    var strong = document.createElement('strong');
    strong.textContent = '¥' + formatMoney(item.amount);
    value.appendChild(strong);
    value.appendChild(document.createTextNode(' ' + item.share + '%'));
    row.appendChild(value);

    listEl.appendChild(row);
  });
}

function categoryIcon(catKey) {
  var cat = ALL_CATEGORIES[catKey] || { name: '其他', color: '#8A919C' };
  var box = document.createElement('div');
  box.className = 'bill-icon';
  box.style.background = cat.color + '1A';
  box.style.color = cat.color;
  box.textContent = cat.name.charAt(0);
  return box;
}

function renderList() {
  var records = recordsForMonth(state.records, state.month);
  var listEl = $('billList');
  var emptyEl = $('billEmpty');
  listEl.textContent = '';
  if (records.length === 0) {
    emptyEl.hidden = false;
    return;
  }
  emptyEl.hidden = true;
  groupRecordsByDate(records).forEach(function (group) {
    var label = document.createElement('div');
    label.className = 'bill-group-label';
    label.textContent = group.label;
    listEl.appendChild(label);
    group.items.forEach(function (r) {
      var cat = ALL_CATEGORIES[r.category] || { name: '其他', color: '#8A919C' };
      var item = document.createElement('div');
      item.className = 'bill-item';
      item.dataset.id = r.id;

      item.appendChild(categoryIcon(r.category));

      var main = document.createElement('div');
      main.className = 'bill-main';
      var title = document.createElement('div');
      title.className = 'bill-title';
      title.textContent = cat.name;
      main.appendChild(title);
      var sub = document.createElement('div');
      sub.className = 'bill-sub';
      sub.textContent = r.note || '';
      main.appendChild(sub);
      item.appendChild(main);

      var right = document.createElement('div');
      right.className = 'bill-right';
      var amount = document.createElement('div');
      amount.className = 'bill-amount ' + r.type;
      amount.textContent = (r.type === 'income' ? '+' : '−') + '¥' + formatMoney(r.amount);
      right.appendChild(amount);
      var actions = document.createElement('div');
      actions.className = 'bill-actions';
      var editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'link-btn edit';
      editBtn.dataset.action = 'edit';
      editBtn.textContent = '编辑';
      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'link-btn delete';
      delBtn.dataset.action = 'delete';
      delBtn.textContent = '删除';
      actions.appendChild(editBtn);
      actions.appendChild(delBtn);
      right.appendChild(actions);
      item.appendChild(right);

      item.addEventListener('click', function (e) {
        var action = e.target && e.target.dataset ? e.target.dataset.action : null;
        if (action === 'delete') {
          deleteRecord(r.id);
        } else {
          startEdit(r.id);
        }
      });

      listEl.appendChild(item);
    });
  });
}

function renderAll() {
  renderMonthLabel();
  renderSummary();
  renderStats();
  renderList();
}

/* ================= 轻提示 ================= */

var toastTimer = null;

function hideToast() {
  var toast = $('toast');
  toast.hidden = true;
  toast.textContent = '';
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
}

function showToast(message, actionLabel, onAction, duration) {
  var toast = $('toast');
  toast.textContent = '';
  var span = document.createElement('span');
  span.textContent = message;
  toast.appendChild(span);
  if (actionLabel) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-action';
    btn.textContent = actionLabel;
    btn.addEventListener('click', function () {
      hideToast();
      if (onAction) onAction();
    });
    toast.appendChild(btn);
  }
  toast.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, duration || 3000);
}

/* ================= 表单操作 ================= */

function setType(type) {
  state.type = type;
  state.category = CATEGORIES[type][0].key;
  $('typeExpense').classList.toggle('active', type === 'expense');
  $('typeIncome').classList.toggle('active', type === 'income');
  var sign = $('amountSign');
  sign.textContent = type === 'income' ? '+ ¥' : '− ¥';
  sign.classList.toggle('income', type === 'income');
  sign.classList.toggle('expense', type === 'expense');
  renderCategoryPills();
}

function resetForm() {
  state.editingId = null;
  $('formTitle').textContent = '记一笔';
  $('cancelEditBtn').hidden = true;
  $('amountInput').value = '';
  $('noteInput').value = '';
  $('dateInput').value = todayStr();
  setAmountError('');
}

function setAmountError(message) {
  var errEl = $('amountError');
  var input = $('amountInput');
  if (message) {
    errEl.textContent = message;
    errEl.hidden = false;
    input.classList.add('input-error');
  } else {
    errEl.textContent = '';
    errEl.hidden = true;
    input.classList.remove('input-error');
  }
}

function saveRecord() {
  var check = validateAmount($('amountInput').value);
  if (!check.ok) {
    setAmountError(check.message);
    $('amountInput').focus();
    return;
  }
  setAmountError('');
  var dateVal = $('dateInput').value || todayStr();
  var noteVal = $('noteInput').value.trim().slice(0, 50);
  if (state.editingId) {
    var rec = null;
    state.records.forEach(function (r) {
      if (r.id === state.editingId) rec = r;
    });
    if (!rec) {
      resetForm();
      renderAll();
      return;
    }
    rec.type = state.type;
    rec.amount = check.value;
    rec.category = state.category;
    rec.date = dateVal;
    rec.note = noteVal;
  } else {
    state.records.push({
      id: makeId(),
      type: state.type,
      amount: check.value,
      category: state.category,
      date: dateVal,
      note: noteVal,
      createdAt: Date.now()
    });
  }
  saveData();
  resetForm();
  renderAll();
  showToast('已保存');
}

function startEdit(id) {
  var rec = null;
  state.records.forEach(function (r) {
    if (r.id === id) rec = r;
  });
  if (!rec) return;
  state.editingId = id;
  setType(rec.type);
  state.category = rec.category;
  renderCategoryPills();
  $('amountInput').value = String(rec.amount);
  $('dateInput').value = rec.date;
  $('noteInput').value = rec.note || '';
  $('formTitle').textContent = '改一笔';
  $('cancelEditBtn').hidden = false;
  setAmountError('');
  var formCard = document.querySelector('.form-card');
  if (formCard && formCard.scrollIntoView) {
    formCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  $('amountInput').focus();
}

function deleteRecord(id) {
  var index = -1;
  var rec = null;
  state.records.forEach(function (r, i) {
    if (r.id === id) {
      index = i;
      rec = r;
    }
  });
  if (!rec) return;
  if (!window.confirm('确定要删除这笔账单吗？')) return;
  state.records.splice(index, 1);
  saveData();
  if (state.editingId === id) resetForm();
  renderAll();
  showToast('已删除', '撤销', function () {
    state.records.splice(Math.min(index, state.records.length), 0, rec);
    saveData();
    renderAll();
  }, 5000);
}

/* ================= 初始化 ================= */

function init() {
  state.records = loadData().records;
  $('dateInput').value = todayStr();
  setType('expense');
  renderAll();

  $('typeExpense').addEventListener('click', function () { setType('expense'); });
  $('typeIncome').addEventListener('click', function () { setType('income'); });
  $('saveBtn').addEventListener('click', saveRecord);
  $('cancelEditBtn').addEventListener('click', function () {
    resetForm();
    renderAll();
  });
  $('amountInput').addEventListener('input', function () { setAmountError(''); });
  $('prevMonth').addEventListener('click', function () {
    state.month = shiftMonth(state.month, -1);
    renderAll();
  });
  $('nextMonth').addEventListener('click', function () {
    state.month = shiftMonth(state.month, 1);
    renderAll();
  });
  $('emptyAddBtn').addEventListener('click', function () {
    var formCard = document.querySelector('.form-card');
    if (formCard && formCard.scrollIntoView) {
      formCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    $('amountInput').focus();
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}

/* 暴露给验收自测（浏览器里无害） */
if (typeof window !== 'undefined') {
  window.IncomeExpenseApp = {
    STORAGE_KEY: STORAGE_KEY,
    CATEGORIES: CATEGORIES,
    state: state,
    validateAmount: validateAmount,
    formatMoney: formatMoney,
    computeSummary: computeSummary,
    computeCategoryStats: computeCategoryStats,
    recordsForMonth: recordsForMonth,
    groupRecordsByDate: groupRecordsByDate,
    todayStr: todayStr,
    loadData: loadData
  };
}
