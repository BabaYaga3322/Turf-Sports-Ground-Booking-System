const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]));

async function api(url, body) {
  const opt = body
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    : {};
  const r = await fetch(url, opt);
  const rawText = await r.text();
  let d;
  try {
    d = JSON.parse(rawText);
  } catch {
    const cleanErr = rawText.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    throw Error(cleanErr ? cleanErr.slice(0, 180) : 'Server returned an invalid response.');
  }
  if (!r.ok || d.status === 'error') {
    throw Error(d.message || 'Request failed');
  }
  return d;
}

function notify(msg, error = false) {
  const el = $('toast');
  el.textContent = msg;
  el.className = 'toast show' + (error ? ' err' : '');
  setTimeout(() => {
    el.className = 'toast';
  }, 4200);
}

window.fillAdminCredentials = function() {
  $('adminEmailInput').value = 'admin@turfzone.local';
  $('adminPassInput').value = 'Admin@12345';
};

function showAdminAuth() {
  $('adminAuthView').classList.remove('hidden');
  $('adminDashboardView').classList.add('hidden');
  $('topAdmin').textContent = '';
}

function showAdminDashboard(user) {
  $('adminAuthView').classList.add('hidden');
  $('adminDashboardView').classList.remove('hidden');
  $('topAdmin').textContent = `🛡️ ${user.name}`;
  loadAdmin();
}

$('adminLoginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const f = new FormData(e.currentTarget);
  const payload = Object.fromEntries(f);
  payload.login_role = 'admin';
  try {
    const d = await api('api/auth.php?action=login', payload);
    showAdminDashboard(d.user);
    notify(d.message);
  } catch (err) {
    notify(err.message, true);
  }
});

$('adminLogoutBtn').addEventListener('click', async () => {
  try {
    await api('api/auth.php?action=logout', {});
    showAdminAuth();
    notify('Logged out from Admin Panel.');
  } catch (e) {
    notify(e.message, true);
  }
});

function stat(label, value, sub) {
  return `<div class="stat-card"><span>${label}</span><strong>${value}</strong><small>${sub}</small></div>`;
}

async function loadAdmin() {
  try {
    const d = await api('api/admin.php?action=summary');
    const s = d.stats;
    const rev = Number(s.revenue || 0);
    const exp = Number(s.expenses || 0);
    const profit = Number(s.profit || 0);
    const isLoss = profit < 0;

    $('adminStats').innerHTML =
      stat('Daily Slot Capacity', `${s.daily_capacity || 0} / Turf`, 'Bookable slots per day') +
      stat('Confirmed Bookings', s.confirmed, `Out of ${s.bookings} total`) +
      stat('Total Income', '৳' + rev.toLocaleString(), 'Booking revenue') +
      stat('Total Expenses', '৳' + exp.toLocaleString(), `${s.expense_count || 0} expense entries`) +
      stat(isLoss ? 'Net Loss' : 'Net Profit', (isLoss ? '-৳' : '৳') + Math.abs(profit).toLocaleString(), `Margin: ${s.margin}%`);

    const smtp = d.smtp || {};
    $('smtpStatusText').innerHTML = smtp.configured
      ? `✅ Configured: <b>${esc(smtp.host)}</b> (Port ${esc(smtp.port)}) · From: <b>${esc(smtp.from_email)}</b>`
      : `⚠️ Not configured yet. Edit <code>config/smtp.php</code> to enable SMTP emails.`;

    $('pnlIncome').textContent = '৳' + rev.toLocaleString();
    $('pnlConfirmedCount').textContent = `${s.confirmed} confirmed bookings`;
    $('pnlExpense').textContent = '৳' + exp.toLocaleString();
    $('pnlExpenseCount').textContent = `${s.expense_count || 0} expense records`;

    const netBox = $('pnlNetBox');
    const badge = $('pnlStatusBadge');
    netBox.classList.toggle('is-loss', isLoss);
    badge.classList.toggle('loss', isLoss);
    badge.textContent = isLoss ? 'NET LOSS' : 'NET PROFIT';
    $('pnlNetLabel').textContent = isLoss ? 'Net Loss' : 'Net Profit';
    $('pnlNetAmount').textContent = (isLoss ? '-৳' : '৳') + Math.abs(profit).toLocaleString();
    $('pnlMargin').textContent = `Profit Margin: ${s.margin}%`;

    const totalFlow = rev + exp;
    const incPct = totalFlow > 0 ? Math.round((rev / totalFlow) * 100) : 50;
    const expPct = totalFlow > 0 ? 100 - incPct : 50;
    $('pnlIncomeBar').style.width = incPct + '%';
    $('pnlExpenseBar').style.width = expPct + '%';
    $('pnlRatioText').textContent = `${incPct}% Income / ${expPct}% Expense`;

    const slots = d.slots || [];
    $('adminSlotsBody').innerHTML = slots.length
      ? slots.map(sl => `
        <tr>
          <td>#${sl.id}</td>
          <td><b>${esc(sl.slot_label)}</b></td>
          <td>
            <div class="inline-price">
              <input type="number" id="slotCap_${sl.id}" value="${Number(sl.max_capacity || 1)}" min="1" max="50">
              <button type="button" class="btn-ok" onclick="updateSlotCapacity(${sl.id})">Update</button>
            </div>
          </td>
          <td><button type="button" class="btn-cancel" onclick="deleteSlot(${sl.id})">Remove</button></td>
        </tr>
      `).join('')
      : '<tr><td colspan="4" class="empty">No time slots configured.</td></tr>';

    const turfs = d.turfs || [];
    $('adminTurfsBody').innerHTML = turfs.length
      ? turfs.map(t => `
        <tr>
          <td><b>${esc(t.name)}</b><br><small class="muted">${esc(t.sport_type)}</small></td>
          <td>${esc(t.location)}</td>
          <td>
            <div class="inline-price">
              <input type="number" id="turfPrice_${t.id}" value="${Number(t.price_per_hour)}" min="100" step="50">
              <button type="button" class="btn-ok" onclick="updateTurfPrice(${t.id})">Save</button>
            </div>
          </td>
          <td><button type="button" class="btn-cancel" onclick="deleteTurf(${t.id})">Remove</button></td>
        </tr>
      `).join('')
      : '<tr><td colspan="4" class="empty">No turfs configured.</td></tr>';

    $('adminBookingsBody').innerHTML = d.bookings.length
      ? d.bookings.map(b => `
        <tr>
          <td>#${b.id}</td>
          <td><b>${esc(b.player_name)}</b><br><small class="muted">${esc(b.email || '')}</small></td>
          <td>${esc(b.phone)}</td>
          <td>${esc(b.turf_name)}</td>
          <td>${esc(b.booking_date)}</td>
          <td>${esc(b.slot_label)}</td>
          <td>${esc(b.created_at || '—')}</td>
          <td>৳${Number(b.price).toLocaleString()}</td>
          <td><span class="status ${b.status === 'Confirmed' ? 'ok' : 'cancel'}">${esc(b.status)}</span></td>
          <td class="action-cell">
            ${b.status === 'Confirmed'
              ? `<button class="btn-warn" onclick="toggleBookingStatus(${b.id}, 'Cancelled')">Cancel</button>`
              : `<button class="btn-ok" onclick="toggleBookingStatus(${b.id}, 'Confirmed')">Confirm</button>`}
            <button class="btn-cancel" onclick="deleteBookingAdmin(${b.id})">Delete</button>
          </td>
        </tr>
      `).join('')
      : '<tr><td colspan="10" class="empty">No user bookings yet.</td></tr>';

    $('turfRevenueBody').innerHTML = (d.turf_breakdown || []).length
      ? d.turf_breakdown.map(t => `
        <tr>
          <td>${esc(t.turf_name)}</td>
          <td>${t.count}</td>
          <td>৳${Number(t.income).toLocaleString()}</td>
        </tr>
      `).join('')
      : '<tr><td colspan="3" class="empty">No confirmed turf income yet.</td></tr>';

    $('categoryExpenseBody').innerHTML = (d.expense_breakdown || []).length
      ? d.expense_breakdown.map(c => `
        <tr>
          <td>${esc(c.category)}</td>
          <td>${c.count}</td>
          <td>৳${Number(c.amount).toLocaleString()}</td>
        </tr>
      `).join('')
      : '<tr><td colspan="3" class="empty">No expenses added yet.</td></tr>';

    $('expensesBody').innerHTML = d.expenses.length
      ? d.expenses.map(x => `
        <tr>
          <td>${esc(x.date)}</td>
          <td>${esc(x.title)}</td>
          <td>${esc(x.category)}</td>
          <td>৳${Number(x.amount).toLocaleString()}</td>
          <td><button class="btn-cancel" onclick="deleteExpense(${x.id})">Delete</button></td>
        </tr>
      `).join('')
      : '<tr><td colspan="5" class="empty">No expenses recorded.</td></tr>';

    $('usersBody').innerHTML = d.users.length
      ? d.users.map(u => `
        <tr>
          <td>${esc(u.name)}</td>
          <td>${esc(u.email)}</td>
          <td>${esc(u.phone || '—')}</td>
          <td>${u.verified ? '<span class="status ok">Verified</span>' : '<span class="status cancel">Pending</span>'}</td>
        </tr>
      `).join('')
      : '<tr><td colspan="4" class="empty">No registered users yet.</td></tr>';
  } catch (e) {
    notify(e.message, true);
  }
}

$('smtpTestForm').addEventListener('submit', async e => {
  e.preventDefault();
  const to_email = $('smtpTestEmail').value.trim();
  try {
    const d = await api('api/admin.php?action=test_smtp', { to_email });
    notify(d.message);
  } catch (err) {
    notify(err.message, true);
  }
});

$('addSlotForm').addEventListener('submit', async e => {
  e.preventDefault();
  const f = new FormData(e.currentTarget);
  try {
    const d = await api('api/admin.php?action=add_slot', Object.fromEntries(f));
    notify(d.message);
    e.currentTarget.reset();
    loadAdmin();
  } catch (err) {
    notify(err.message, true);
  }
});

async function updateSlotCapacity(id) {
  const cap = $('slotCap_' + id).value;
  try {
    const d = await api('api/admin.php?action=update_slot_capacity', { id, max_capacity: cap });
    notify(d.message);
    loadAdmin();
  } catch (e) {
    notify(e.message, true);
  }
}

async function deleteSlot(id) {
  if (!confirm('Remove this time slot from User Portal?')) return;
  try {
    const d = await api('api/admin.php?action=delete_slot', { id });
    notify(d.message);
    loadAdmin();
  } catch (e) {
    notify(e.message, true);
  }
}

$('addTurfForm').addEventListener('submit', async e => {
  e.preventDefault();
  const f = new FormData(e.currentTarget);
  try {
    const d = await api('api/admin.php?action=add_turf', Object.fromEntries(f));
    notify(d.message);
    e.currentTarget.reset();
    loadAdmin();
  } catch (err) {
    notify(err.message, true);
  }
});

async function updateTurfPrice(id) {
  const val = $('turfPrice_' + id).value;
  try {
    const d = await api('api/admin.php?action=update_turf_price', { id, price_per_hour: val });
    notify(d.message);
    loadAdmin();
  } catch (e) {
    notify(e.message, true);
  }
}

async function deleteTurf(id) {
  if (!confirm('Remove this turf venue?')) return;
  try {
    const d = await api('api/admin.php?action=delete_turf', { id });
    notify(d.message);
    loadAdmin();
  } catch (e) {
    notify(e.message, true);
  }
}

async function toggleBookingStatus(id, status) {
  try {
    const d = await api('api/admin.php?action=toggle_booking_status', { id, status });
    notify(d.message);
    loadAdmin();
  } catch (e) {
    notify(e.message, true);
  }
}

async function deleteBookingAdmin(id) {
  if (!confirm('Permanently delete this booking record?')) return;
  try {
    const d = await api('api/admin.php?action=delete_booking', { id });
    notify(d.message);
    loadAdmin();
  } catch (e) {
    notify(e.message, true);
  }
}

$('expenseForm').addEventListener('submit', async e => {
  e.preventDefault();
  const f = new FormData(e.currentTarget);
  try {
    const d = await api('api/admin.php?action=add_expense', Object.fromEntries(f));
    notify(d.message);
    e.currentTarget.reset();
    loadAdmin();
  } catch (err) {
    notify(err.message, true);
  }
});

async function deleteExpense(id) {
  if (!confirm('Delete this expense record?')) return;
  try {
    const d = await api('api/admin.php?action=delete_expense', { id });
    notify(d.message);
    loadAdmin();
  } catch (e) {
    notify(e.message, true);
  }
}

(async () => {
  try {
    const d = await api('api/auth.php?action=me');
    if (d.user && d.user.role === 'admin') {
      showAdminDashboard(d.user);
    } else {
      showAdminAuth();
    }
  } catch {
    showAdminAuth();
  }
})();
