let turfsCache = [];
let initializedTurfs = false;

document.addEventListener("DOMContentLoaded", () => {
    const today = new Date().toISOString().split("T")[0];
    const dateInput = document.getElementById("dateSelect");
    dateInput.value = today;
    dateInput.min = today;
    refreshDashboard();
});

function notify(msg, isErr = false) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.className = isErr ? "toast show err" : "toast show";
    setTimeout(() => {
        el.className = "toast";
    }, 3000);
}

function refreshDashboard() {
    const turfId = document.getElementById("turfSelect").value;
    const date = document.getElementById("dateSelect").value;
    const query = turfId ? `?turf_id=${encodeURIComponent(turfId)}&date=${encodeURIComponent(date)}` : `?date=${encodeURIComponent(date)}`;

    fetch(`api/get_data.php${query}`)
        .then(res => res.json())
        .then(data => {
            if (data.status !== "success") return;

            turfsCache = data.turfs || [];
            const select = document.getElementById("turfSelect");

            if (!initializedTurfs && turfsCache.length > 0) {
                select.innerHTML = turfsCache.map(t =>
                    `<option value="${t.id}">${t.name} (${t.sport_type}) - ৳${t.price_per_hour}/hr</option>`
                ).join("");
                initializedTurfs = true;
            }

            const activeTurfId = select.value || (turfsCache[0] ? turfsCache[0].id : 1);
            const activeTurf = turfsCache.find(t => String(t.id) === String(activeTurfId));
            if (activeTurf) {
                document.getElementById("turfInfo").innerHTML = `
                    <strong>${activeTurf.name}</strong> | 📍 ${activeTurf.location} | 🏆 ${activeTurf.sport_type} | 💰 <strong>৳${activeTurf.price_per_hour}/hr</strong>
                    <div style="color:#94a3b8; font-size:0.85rem; margin-top:4px;">${activeTurf.description}</div>
                `;
            }

            renderSlots(data.slots || [], activeTurfId, date);
            renderBookings(data.bookings || []);
        })
        .catch(() => notify("Failed to load JSON data via PHP.", true));
}

function renderSlots(slots, turfId, date) {
    const container = document.getElementById("slotsContainer");
    if (!slots.length) {
        container.innerHTML = "<p>No slots found.</p>";
        return;
    }

    container.innerHTML = slots.map(slot => {
        if (slot.is_booked) {
            return `
                <div class="slot-box slot-taken">
                    ${slot.slot_label}
                    <span class="slot-sub">Booked</span>
                </div>
            `;
        }
        return `
            <div class="slot-box slot-free" onclick="bookSlot(${turfId}, ${slot.id}, '${slot.slot_label}', '${date}')">
                ${slot.slot_label}
                <span class="slot-sub">Available - Click to Book</span>
            </div>
        `;
    }).join("");
}

function bookSlot(turfId, slotId, slotLabel, date) {
    const playerName = document.getElementById("playerName").value.trim();
    const phone = document.getElementById("playerPhone").value.trim();

    if (!playerName || !phone) {
        notify("Please enter Player Name and Phone Number first!", true);
        return;
    }

    if (!confirm(`Book ${slotLabel} on ${date} for ${playerName}?`)) return;

    fetch("api/book_slot.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            player_name: playerName,
            phone: phone,
            turf_id: turfId,
            slot_id: slotId,
            booking_date: date
        })
    })
    .then(res => res.json())
    .then(data => {
        if (data.status === "success") {
            notify(data.message);
            refreshDashboard();
        } else {
            notify(data.message, true);
        }
    })
    .catch(() => notify("Booking request failed.", true));
}

function renderBookings(bookings) {
    const tbody = document.getElementById("bookingsBody");
    if (!bookings.length) {
        tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; color:#94a3b8;">No bookings yet.</td></tr>`;
        return;
    }

    tbody.innerHTML = bookings.map(b => {
        const badge = b.status === "Confirmed"
            ? `<span class="status-ok">Confirmed</span>`
            : `<span class="status-cancel">Cancelled</span>`;
        const action = b.status === "Confirmed"
            ? `<button class="btn-cancel" onclick="cancelBooking(${b.id})">Cancel</button>`
            : `-`;

        return `
            <tr>
                <td>#${b.id}</td>
                <td>${b.player_name}</td>
                <td>${b.phone}</td>
                <td>${b.turf_name}</td>
                <td>${b.booking_date}</td>
                <td>${b.slot_label}</td>
                <td>৳${b.price}</td>
                <td>${badge}</td>
                <td>${action}</td>
            </tr>
        `;
    }).join("");
}

function cancelBooking(bookingId) {
    if (!confirm("Cancel this booking?")) return;

    fetch("api/cancel_booking.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ booking_id: bookingId })
    })
    .then(res => res.json())
    .then(data => {
        if (data.status === "success") {
            notify(data.message);
            refreshDashboard();
        } else {
            notify(data.message, true);
        }
    })
    .catch(() => notify("Cancel request failed.", true));
}
