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
  }, 4200);
}

window.setUserTab = function(tab) {
  $('tabLoginBtn').classList.toggle('active', tab === 'login');
  $('tabRegisterBtn').classList.toggle('active', tab === 'register');
  $('userLoginForm').classList.toggle('hidden', tab !== 'login');
  $('userRegisterForm').classList.toggle('hidden', tab !== 'register');
};

function showUserAuth() {
  $('userAuthView').classList.remove('hidden');
  $('userDashboardView').classList.add('hidden');
  $('topUser').textContent = '';
}

function showUserDashboard(user) {
  currentUser = user;
  $('userAuthView').classList.add('hidden');
  $('userDashboardView').classList.remove('hidden');
  $('topUser').textContent = `👤 ${user.name}`;
  $('userWelcomeTitle').textContent = `Welcome, ${user.name}!`;
  loadUserPortal();
}

$('userLoginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const f = new FormData(e.currentTarget);
  const payload = Object.fromEntries(f);
  payload.login_role = 'user';
  try {
    const d = await api('api/auth.php?action=login', payload);
    $('resendBox').classList.add('hidden');
    showUserDashboard(d.user);
    notify(d.message);
  } catch (err) {
    if (err.unverified) {
      $('resendBox').classList.remove('hidden');
    }
    notify(err.message, true);
  }
});

$('userRegisterForm').addEventListener('submit', async e => {
  e.preventDefault();
  const f = new FormData(e.currentTarget);
  const payload = Object.fromEntries(f);
  try {
    const d = await api('api/auth.php?action=register', payload);
    notify(d.message);
    e.currentTarget.reset();
    $('userLoginEmail').value = payload.email;
    window.setUserTab('login');
  } catch (err) {
    if (err.unverified) {
      $('userLoginEmail').value = payload.email;
      window.setUserTab('login');
      $('resendBox').classList.remove('hidden');
    }
    notify(err.message, true);
  }
});

$('resendVerifyBtn').addEventListener('click', async () => {
  const email = $('userLoginEmail').value.trim();
  try {
    const d = await api('api/auth.php?action=resend_verification', { email });
    notify(d.message);
    $('resendBox').classList.add('hidden');
  } catch (err) {
    notify(err.message, true);
  }
});

$('userLogoutBtn').addEventListener('click', async () => {
  try {
    await api('api/auth.php?action=logout', {});
    showUserAuth();
    notify('Logged out from User Portal.');
  } catch (e) {
    notify(e.message, true);
  }
});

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

function stat(label, value, sub) {
  return `<div class="stat-card"><span>${label}</span><strong>${value}</strong><small>${sub}</small></div>`;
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

(async () => {
  try {
    const d = await api('api/auth.php?action=me');
    if (d.user && d.user.role === 'user') {
      showUserDashboard(d.user);
    } else {
      showUserAuth();
    }
  } catch {
    showUserAuth();
  }
})();
