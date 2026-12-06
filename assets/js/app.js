let turfsCache = [];
let currentUser = null;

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
    const err = Error(d.message || 'Request failed');
    err.unverified = Boolean(d.unverified);
    throw err;
  }
  return d;
}

function notify(msg, error = false) {
  const el = $('toast');
  el.textContent = msg;
  el.className = 'toast show' + (error ? ' err' : '');
  setTimeout(() => {
    el.className = 'toast';
  }, 4500);
}

window.switchAuthTab = function(tab) {
  $('tabUserLogin').classList.toggle('active', tab === 'userLogin');
  $('tabUserRegister').classList.toggle('active', tab === 'userRegister');
  $('tabAdminLogin').classList.toggle('active', tab === 'adminLogin');

  $('userLoginForm').classList.toggle('hidden', tab !== 'userLogin');
  $('userRegisterForm').classList.toggle('hidden', tab !== 'userRegister');
  $('adminLoginForm').classList.toggle('hidden', tab !== 'adminLogin');

  const card = document.querySelector('#authView .auth-card');
  const badge = $('authBadge');
  if (tab === 'adminLogin') {
    card.classList.add('admin-border');
    badge.className = 'badge-pill admin-pill';
    badge.textContent = '🛡️ ADMINISTRATOR LOGIN';
    $('authHeading').textContent = 'Admin Control Login';
    $('authSubtext').textContent = 'Sign in to arrange slots, capacity, turfs, Brevo SMTP & Profit & Loss.';
  } else if (tab === 'userRegister') {
    card.classList.remove('admin-border');
    badge.className = 'badge-pill';
    badge.textContent = '✉️ BREVO SMTP REGISTRATION';
    $('authHeading').textContent = 'Create Player Account';
    $('authSubtext').textContent = 'Register with your email to receive a Brevo verification link & 6-digit code.';
  } else {
    card.classList.remove('admin-border');
    badge.className = 'badge-pill';
    badge.textContent = '⚽ PLAYER & ADMIN ACCESS';
    $('authHeading').textContent = 'Sign In to TurfZone';
    $('authSubtext').textContent = 'Players sign in to book turf slots · Admins sign in to manage everything.';
  }
};

window.fillAdminCredentials = function() {
  $('adminEmailInput').value = 'admin@turfzone.local';
  $('adminPassInput').value = 'Admin@12345';
};

function showAuth() {
  currentUser = null;
  $('authView').classList.remove('hidden');
  $('userDashboardView').classList.add('hidden');
  $('adminDashboardView').classList.add('hidden');
  $('topUser').textContent = '';
  $('topLogoutBtn').classList.add('hidden');
  $('portalBadge').className = 'portal-tag user-tag';
  $('portalBadge').textContent = 'BREVO VERIFIED PORTAL';
}

function showDashboard(user) {
  currentUser = user;
  $('authView').classList.add('hidden');
  $('topLogoutBtn').classList.remove('hidden');

  if (user.role === 'admin') {
    $('userDashboardView').classList.add('hidden');
    $('adminDashboardView').classList.remove('hidden');
    $('topUser').textContent = `🛡️ ${user.name}`;
    $('portalBadge').className = 'portal-tag admin-tag';
    $('portalBadge').textContent = 'ADMIN PANEL';
    loadAdmin();
  } else {
    $('adminDashboardView').classList.add('hidden');
    $('userDashboardView').classList.remove('hidden');
    $('topUser').textContent = `👤 ${user.name}`;
    $('userWelcomeTitle').textContent = `Welcome, ${user.name}!`;
    $('portalBadge').className = 'portal-tag user-tag';
    $('portalBadge').textContent = 'PLAYER BOOKING';
    loadUserPortal();
  }
}

window.logoutAll = async function() {
  try {
    await api('api/auth.php?action=logout', {});
    showAuth();
    notify('Logged out successfully.');
  } catch (e) {
    notify(e.message, true);
  }
};

// User Login
$('userLoginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const payload = Object.fromEntries(new FormData(e.currentTarget));
  payload.login_role = 'user';
  try {
    const d = await api('api/auth.php?action=login', payload);
    $('verifyPanel').classList.add('hidden');
    showDashboard(d.user);
    notify(d.message);
  } catch (err) {
    if (err.unverified) $('verifyPanel').classList.remove('hidden');
    notify(err.message, true);
  }
});

// User Register (Sends Brevo SMTP verification)
$('userRegisterForm').addEventListener('submit', async e => {
  e.preventDefault();
  const payload = Object.fromEntries(new FormData(e.currentTarget));
  try {
    const d = await api('api/auth.php?action=register', payload);
    notify(d.message);
    e.currentTarget.reset();
    $('userLoginEmail').value = payload.email;
    window.switchAuthTab('userLogin');
    if (d.brevo_sent) {
      $('verifyPanel').classList.remove('hidden');
    }
  } catch (err) {
    if (err.unverified) {
      $('userLoginEmail').value = payload.email;
      window.switchAuthTab('userLogin');
      $('verifyPanel').classList.remove('hidden');
    }
    notify(err.message, true);
  }
});

// Verify 6-digit OTP code from Brevo email
$('verifyOtpBtn').addEventListener('click', async () => {
  const email = $('userLoginEmail').value.trim();
  const code = $('otpCodeInput').value.trim();
  try {
    const d = await api('api/auth.php?action=verify_code', { email, code });
    notify(d.message);
    $('otpCodeInput').value = '';
    $('verifyPanel').classList.add('hidden');
  } catch (err) {
    notify(err.message, true);
  }
});

// Resend Brevo Verification Email
$('resendVerifyBtn').addEventListener('click', async () => {
  const email = $('userLoginEmail').value.trim();
  try {
    const d = await api('api/auth.php?action=resend_verification', { email });
    notify(d.message);
  } catch (err) {
    notify(err.message, true);
  }
});

// Admin Login
$('adminLoginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const payload = Object.fromEntries(new FormData(e.currentTarget));
  payload.login_role = 'admin';
  try {
    const d = await api('api/auth.php?action=login', payload);
    showDashboard(d.user);
    notify(d.message);
  } catch (err) {
    notify(err.message, true);
  }
});

function stat(label, value, sub) {
  return `<div class="stat-card"><span>${label}</span><strong>${value}</strong><small>${sub}</small></div>`;
}

// ================= USER DASHBOARD =================
async function loadUserPortal() {
  const d = await api('api/get_data.php');
  turfsCache = d.turfs || [];
  const sel = $('turfSelect');
  sel.innerHTML = turfsCache
    .map(t => `<option value="${t.id}">${esc(t.name)} · ৳${Number(t.price_per_hour).toLocaleString()}/hr</option>`)
    .join('');

  $('playerName').value = currentUser.name;
  $('playerPhone').value = currentUser.phone || '';

  const today = new Date();
  const localDate = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  $('dateSelect').min = localDate;
  $('dateSelect').value = localDate;

  $('turfSelect').onchange = refreshUserDashboard;
  $('dateSelect').onchange = refreshUserDashboard;
  await refreshUserDashboard();
}

async function refreshUserDashboard() {
  try {
    const tid = $('turfSelect').value;
    const date = $('dateSelect').value;
    const d = await api(`api/get_data.php?turf_id=${encodeURIComponent(tid)}&date=${encodeURIComponent(date)}`);
    const t = turfsCache.find(x => String(x.id) === String(tid));

    if (t) {
      $('turfInfo').innerHTML = `
        <b>${esc(t.name)}</b> · 📍 ${esc(t.location)} · ${esc(t.sport_type)} · <b>৳${Number(t.price_per_hour).toLocaleString()}/hour</b>
        <p>${esc(t.description)}</p>
      `;
    }

    renderSlots(d.slots || [], tid, date);
    renderUserBookings(d.bookings || []);

    const active = (d.bookings || []).filter(x => x.status === 'Confirmed');
    const availableCount = (d.slots || []).reduce((sum, s) => sum + Number(s.remaining || 0), 0);

    $('userStats').innerHTML =
      stat('Available Spots Today', availableCount, 'Open slots on selected turf') +
      stat('My Confirmed Bookings', active.length, 'Active reservations') +
      stat('My Total Spend', '৳' + active.reduce((s, x) => s + Number(x.price), 0).toLocaleString(), 'Confirmed booking value');
  } catch (e) {
    notify(e.message, true);
  }
}

function renderSlots(slots, tid, date) {
  $('slotsContainer').innerHTML = slots.length
    ? slots.map(s => {
      const rem = Number(s.remaining ?? (s.is_booked ? 0 : 1));
      const cap = Number(s.max_capacity ?? 1);
      if (s.is_booked || rem <= 0) {
        return `<div class="slot-box slot-taken">${esc(s.slot_label)}<span class="slot-sub">Fully Booked (${s.booked_count}/${cap})</span></div>`;
      }
      return `<button type="button" class="slot-box slot-free" onclick="bookSlot(${Number(tid)},${Number(s.id)},'${esc(s.slot_label)}','${esc(date)}')">
        ${esc(s.slot_label)}
        <span class="slot-sub">${rem} of ${cap} Spot(s) Open · Click to Book</span>
      </button>`;
    }).join('')
    : '<p class="muted">No time slots available right now.</p>';
}

async function bookSlot(tid, sid, label, date) {
  if (!confirm(`Confirm turf booking for ${label} on ${date}?`)) return;
  try {
    const d = await api('api/book_slot.php', {
      player_name: $('playerName').value,
      phone: $('playerPhone').value,
      turf_id: tid,
      slot_id: sid,
      booking_date: date
    });
    notify(d.message);
    refreshUserDashboard();
  } catch (e) {
    notify(e.message, true);
  }
}

function renderUserBookings(items) {
  $('userBookingsBody').innerHTML = items.length
    ? items.map(b => `
      <tr>
        <td>#${b.id}</td>
        <td>${esc(b.turf_name)}</td>
        <td>${esc(b.booking_date)}</td>
        <td>${esc(b.slot_label)}</td>
        <td>${esc(b.created_at || '—')}</td>
        <td>৳${Number(b.price).toLocaleString()}</td>
        <td><span class="status ${b.status === 'Confirmed' ? 'ok' : 'cancel'}">${esc(b.status)}</span></td>
        <td>${b.status === 'Confirmed' ? `<button class="btn-cancel" onclick="cancelUserBooking(${b.id})">Cancel</button>` : '—'}</td>
      </tr>
    `).join('')
    : '<tr><td colspan="8" class="empty">No bookings yet. Click any green slot above to book!</td></tr>';
}

async function cancelUserBooking(id) {
  if (!confirm('Are you sure you want to cancel this booking?')) return;
  try {
    const d = await api('api/cancel_booking.php', { booking_id: id });
    notify(d.message);
    refreshUserDashboard();
  } catch (e) {
    notify(e.message, true);
  }
}

// ================= ADMIN DASHBOARD =================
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
      ? `✅ Brevo Connected: <b>${esc(smtp.host)}</b> (Port ${esc(smtp.port)}) · Sender: <b>${esc(smtp.from_email)}</b>`
      : `⚠️ Brevo keys not set yet. Open <code>config/smtp.php</code> and paste your Brevo SMTP Login, Key &amp; Verified Sender email.`;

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
  try {
    const d = await api('api/admin.php?action=add_slot', Object.fromEntries(new FormData(e.currentTarget)));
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
  if (!confirm('Remove this time slot?')) return;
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
  try {
    const d = await api('api/admin.php?action=add_turf', Object.fromEntries(new FormData(e.currentTarget)));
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
  try {
    const d = await api('api/admin.php?action=add_expense', Object.fromEntries(new FormData(e.currentTarget)));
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

// Initial session & Brevo status check
(async () => {
  try {
    const d = await api('api/auth.php?action=me');
    if (d.brevo_ready) {
      $('brevoAuthHint').innerHTML = '✅ <b>Brevo SMTP Active:</b> A verification link &amp; 6-digit code will be sent to your email.';
    } else {
      $('brevoAuthHint').innerHTML = 'ℹ️ Configure your Brevo SMTP keys in <code>config/smtp.php</code> to send live verification emails.';
    }
    if (d.user) {
      showDashboard(d.user);
    } else {
      showAuth();
    }
  } catch {
    showAuth();
  }
})();
