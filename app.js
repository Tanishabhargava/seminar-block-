// ================================================================
// app.js — Simple UI connecting the 3 Unit II trees to a FULL MONTH
//
// How multi-day / full-month works (easy to explain in class!):
//   For each date (like "2026-12-21"), we store one DayData object:
//     - roomTrees : { "Room A": IntervalTree, "Room B": ..., "Room C": ... }
//     - segTree   : SegmentTree (12 hourly slots)
//     - unionTree : UnionTree   (12 hourly slots)
//     - bookings  : array of bookings on that day
//
//   When booking a range or whole month, we simply loop through the
//   target days and run the SAME 3 trees on each day!
// ================================================================

const ROOMS = ['Room A', 'Room B', 'Room C'];
const ROOM_CAPACITY = {
  'Room A': 100,
  'Room B': 60,
  'Room C': 40,
};
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const daysMap = {};      // dateKey "YYYY-MM-DD" -> DayData
let viewYear = 2026;
let viewMonth = 11;      // 0-indexed (11 = December)
let selectedDay = 21;    // 1..daysInMonth
let selectedHour = 10;   // 8..19
let clashesBlocked = 0;
let nextId = 1;

function daysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

function dateKey(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function shortDate(year, month, day) {
  return `${MONTH_NAMES[month].slice(0, 3)} ${day}`;
}

function fmtHour(h) {
  return `${String(h).padStart(2, '0')}:00`;
}

// Return (or create) the 3 Unit II trees for a given date
function getDayData(key) {
  if (!daysMap[key]) {
    const roomTrees = {};
    for (const r of ROOMS) roomTrees[r] = new IntervalTree();
    daysMap[key] = {
      roomTrees,
      segTree: new SegmentTree(SLOTS),
      unionTree: new UnionTree(SLOTS),
      bookings: [],
    };
  }
  return daysMap[key];
}

// Fill Start Hour (8..19) and End Hour (9..20) dropdowns
function fillTimeSelects() {
  const startSel = document.getElementById('inputStart');
  const endSel = document.getElementById('inputEnd');
  startSel.innerHTML = '';
  endSel.innerHTML = '';

  for (let h = START_HOUR; h < END_HOUR; h++) {
    startSel.innerHTML += `<option value="${h}">${fmtHour(h)}</option>`;
  }
  for (let h = START_HOUR + 1; h <= END_HOUR; h++) {
    endSel.innerHTML += `<option value="${h}">${fmtHour(h)}</option>`;
  }
  startSel.value = 10;
  endSel.value = 12;
}

// Show/hide From Day and To Day based on repeat mode
function syncRepeatFields() {
  const mode = document.getElementById('inputRepeat').value;
  const dateRow = document.getElementById('dateRow');
  const endWrap = document.getElementById('endDayWrap');
  const totalDays = daysInMonth(viewYear, viewMonth);

  document.getElementById('inputStartDay').max = totalDays;
  document.getElementById('inputEndDay').max = totalDays;

  if (mode === 'single') {
    dateRow.classList.remove('hidden');
    endWrap.classList.add('hidden');
  } else if (mode === 'range') {
    dateRow.classList.remove('hidden');
    endWrap.classList.remove('hidden');
  } else {
    dateRow.classList.add('hidden');
  }
}

// Compute which day numbers (1..daysInMonth) to book
function getTargetDays(mode, startDay, endDay) {
  const total = daysInMonth(viewYear, viewMonth);
  const days = [];

  if (mode === 'single') {
    days.push(startDay);
  } else if (mode === 'range') {
    const a = Math.max(1, Math.min(total, startDay));
    const b = Math.max(1, Math.min(total, endDay));
    for (let d = Math.min(a, b); d <= Math.max(a, b); d++) days.push(d);
  } else if (mode === 'weekdays') {
    for (let d = 1; d <= total; d++) {
      const dow = new Date(viewYear, viewMonth, d).getDay(); // 0=Sun, 6=Sat
      if (dow >= 1 && dow <= 5) days.push(d);
    }
  } else if (mode === 'full') {
    for (let d = 1; d <= total; d++) days.push(d);
  }

  return days;
}

// Update max seats hint whenever room or people input changes
function updateCapacityHint() {
  const room = document.getElementById('inputRoom').value;
  const max = ROOM_CAPACITY[room];
  const peopleInput = document.getElementById('inputPeople');
  const hint = document.getElementById('capacityHint');
  const val = Number(peopleInput.value) || 0;

  peopleInput.max = max;
  if (val > max) {
    hint.textContent = `Exceeds max (${max} seats)!`;
    hint.classList.add('over');
  } else {
    hint.textContent = `Max: ${max} seats`;
    hint.classList.remove('over');
  }
}

// Add ONE booking to a specific dateKey through all 3 trees
function addBookingOnDate(key, room, title, start, end, people) {
  const maxCap = ROOM_CAPACITY[room];
  if (!Number.isFinite(people) || people < 1) {
    return { ok: false, reason: 'capacity', error: 'People count must be at least 1.' };
  }
  if (people > maxCap) {
    return {
      ok: false,
      reason: 'capacity',
      error: `${room} only seats ${maxCap} people (entered ${people}).`,
    };
  }

  const day = getDayData(key);
  const booking = { id: nextId++, date: key, room, title, start, end, people };

  // 1) Interval Tree check
  const result = day.roomTrees[room].insert(booking);
  if (!result.ok) {
    clashesBlocked++;
    return { ok: false, reason: 'clash', clash: result.clash };
  }

  // 2) Segment Tree update (+people)
  day.segTree.addRange(start, end, people);

  // 3) Union Tree update (+1 cover)
  day.unionTree.updateRange(start, end, +1);

  day.bookings.push(booking);
  return { ok: true, booking };
}

// Book across a single day, custom range, weekdays, or whole month!
function bookMultipleDays(mode, startDay, endDay, room, title, start, end, people) {
  if (!title) {
    showMessage('Please enter an event name.', 'err');
    return false;
  }
  if (end <= start) {
    showMessage('End hour must be after start hour.', 'err');
    return false;
  }
  const maxCap = ROOM_CAPACITY[room];
  if (!Number.isFinite(people) || people < 1) {
    showMessage('People count must be at least 1.', 'err');
    return false;
  }
  if (people > maxCap) {
    const larger = ROOMS.filter((r) => ROOM_CAPACITY[r] >= people);
    const suggestion = larger.length ? ` Try ${larger.join(' or ')}.` : ' Max room size is 100.';
    showMessage(
      `Capacity exceeded! ${room} holds max ${maxCap} people (you entered ${people}).${suggestion}`,
      'err'
    );
    return false;
  }

  const targetDays = getTargetDays(mode, startDay, endDay);
  let bookedCount = 0;
  const skippedDays = [];

  for (const d of targetDays) {
    const key = dateKey(viewYear, viewMonth, d);
    const res = addBookingOnDate(key, room, title, start, end, people);
    if (res.ok) bookedCount++;
    else skippedDays.push(d);
  }

  if (mode === 'single') selectedDay = startDay;

  if (bookedCount === 0) {
    showMessage(
      `Clash blocked! ${room} is already booked on ${skippedDays.map((d) => shortDate(viewYear, viewMonth, d)).slice(0, 4).join(', ')}${skippedDays.length > 4 ? '…' : ''}.`,
      'err'
    );
  } else if (skippedDays.length === 0) {
    showMessage(
      `Booked "${title}" in ${room} for ${bookedCount} day${bookedCount === 1 ? '' : 's'} (${fmtHour(start)}–${fmtHour(end)}).`,
      'ok'
    );
  } else {
    showMessage(
      `Booked ${bookedCount} day${bookedCount === 1 ? '' : 's'} in ${room}. Skipped ${skippedDays.length} clashing day(s): ${skippedDays.slice(0, 5).join(', ')}${skippedDays.length > 5 ? '…' : ''}.`,
      'ok'
    );
  }

  render();
  return bookedCount > 0;
}

// Delete a booking from a specific day's 3 trees
function deleteBooking(key, id) {
  const day = getDayData(key);
  const b = day.bookings.find((x) => x.id === id);
  if (!b) return;

  day.roomTrees[b.room].removeById(id);
  day.segTree.addRange(b.start, b.end, -b.people);
  day.unionTree.updateRange(b.start, b.end, -1);
  day.bookings = day.bookings.filter((x) => x.id !== id);

  showMessage(`Removed "${b.title}" from ${b.room}.`, 'ok');
  render();
}

// Clear all bookings inside the currently displayed month
function clearCurrentMonth() {
  const total = daysInMonth(viewYear, viewMonth);
  for (let d = 1; d <= total; d++) {
    delete daysMap[dateKey(viewYear, viewMonth, d)];
  }
  showMessage(`Cleared all bookings in ${MONTH_NAMES[viewMonth]} ${viewYear}.`, 'ok');
  render();
}

// Reset everything and load a clean, easy-to-explain December demo schedule
function resetDemo() {
  for (const k of Object.keys(daysMap)) delete daysMap[k];
  viewYear = 2026;
  viewMonth = 11; // December 2026
  selectedDay = 21;
  selectedHour = 10;
  clashesBlocked = 0;
  nextId = 1;

  // Weekly recurring demo: DSA Lecture on Mon/Wed/Fri of December (Room A, 9–11)
  const total = daysInMonth(viewYear, viewMonth);
  for (let d = 1; d <= total; d++) {
    const dow = new Date(viewYear, viewMonth, d).getDay();
    if (dow === 1 || dow === 3 || dow === 5) {
      addBookingOnDate(dateKey(viewYear, viewMonth, d), 'Room A', 'DSA Lecture', 9, 11, 60);
    }
    if (dow === 1 || dow === 4) {
      addBookingOnDate(dateKey(viewYear, viewMonth, d), 'Room B', 'OS Seminar', 10, 12, 45);
    }
  }
  // Extra afternoon session on Dec 21 so selected day clearly shows an AC OFF gap (12–14)
  addBookingOnDate(dateKey(viewYear, viewMonth, 21), 'Room C', 'Math Workshop', 14, 16, 30);

  document.getElementById('inputStartDay').value = selectedDay;
  document.getElementById('inputEndDay').value = 25;
  hideMessage();
  render();
}

function showMessage(text, type) {
  const el = document.getElementById('message');
  el.textContent = text;
  el.className = `message ${type}`;
}

function hideMessage() {
  document.getElementById('message').className = 'message hidden';
}

// Change displayed month
function shiftMonth(delta) {
  viewMonth += delta;
  if (viewMonth < 0) {
    viewMonth = 11;
    viewYear -= 1;
  } else if (viewMonth > 11) {
    viewMonth = 0;
    viewYear += 1;
  }
  selectedDay = Math.min(selectedDay, daysInMonth(viewYear, viewMonth));
  document.getElementById('inputStartDay').value = selectedDay;
  document.getElementById('inputEndDay').value = Math.min(selectedDay + 4, daysInMonth(viewYear, viewMonth));
  syncRepeatFields();
  render();
}

// Render the entire dashboard
function render() {
  const totalDays = daysInMonth(viewYear, viewMonth);
  const shortMonth = MONTH_NAMES[viewMonth].slice(0, 3);
  const selKey = dateKey(viewYear, viewMonth, selectedDay);
  const selDay = getDayData(selKey);

  // Month label
  document.getElementById('monthLabel').textContent = `${MONTH_NAMES[viewMonth]} ${viewYear}`;
  document.getElementById('statMonthName1').textContent = shortMonth;
  document.getElementById('statMonthName2').textContent = shortMonth;

  // --- Calculate monthly totals by summing each day's Unit II trees ---
  let monthBookings = 0;
  let monthPeak = 0;
  let monthAcHours = 0;
  let monthNaiveHours = 0;

  for (let d = 1; d <= totalDays; d++) {
    const data = daysMap[dateKey(viewYear, viewMonth, d)];
    if (!data) continue;
    monthBookings += data.bookings.length;
    monthPeak = Math.max(monthPeak, data.segTree.getPeakPeople());
    monthAcHours += data.unionTree.getTotalHours();
    monthNaiveHours += data.bookings.reduce((s, b) => s + (b.end - b.start), 0);
  }

  // --- Top 3 Summary Cards ---
  document.getElementById('statMonthBookings').textContent = monthBookings;
  document.getElementById('statClashes').textContent =
    `${selDay.bookings.length} on ${shortMonth} ${selectedDay} · ${clashesBlocked} clash${clashesBlocked === 1 ? '' : 'es'} blocked`;

  const peopleNow = selDay.segTree.getPeopleAt(selectedHour);
  document.getElementById('statPeople').textContent = peopleNow;
  document.getElementById('statSelectedDate').textContent = `${shortMonth} ${selectedDay}`;
  document.getElementById('statHourLabel').textContent = fmtHour(selectedHour);
  document.getElementById('statPeak').textContent = `Day peak: ${selDay.segTree.getPeakPeople()} · Month peak: ${monthPeak}`;

  const dayAcHours = selDay.unionTree.getTotalHours();
  document.getElementById('statMonthAc').textContent = `${monthAcHours} hrs`;
  document.getElementById('statSaved').textContent =
    `${shortMonth} ${selectedDay}: ${dayAcHours} hrs · vs ${monthNaiveHours} hrs naive`;

  document.getElementById('sliderDayLabel').textContent = `${shortMonth} ${selectedDay}`;
  document.getElementById('sliderTime').textContent = `${fmtHour(selectedHour)} – ${fmtHour(selectedHour + 1)}`;
  document.getElementById('timetableDateLabel').textContent = `${shortMonth} ${selectedDay}, ${viewYear}`;
  document.getElementById('listDateLabel').textContent = `${shortMonth} ${selectedDay}, ${viewYear}`;

  // --- Render Monthly Calendar Grid (Mon–Sun) ---
  const cal = document.getElementById('calendarGrid');
  const firstDow = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7; // Mon=0..Sun=6
  let calHtml = '';

  for (let i = 0; i < firstDow; i++) {
    calHtml += '<div class="cal-empty"></div>';
  }

  for (let d = 1; d <= totalDays; d++) {
    const data = daysMap[dateKey(viewYear, viewMonth, d)];
    const bkCount = data ? data.bookings.length : 0;
    const acHrs = data ? data.unionTree.getTotalHours() : 0;
    const cls = [
      'cal-day',
      bkCount > 0 ? 'has-bookings' : '',
      d === selectedDay ? 'is-selected' : '',
    ].join(' ');

    calHtml += `
      <button type="button" class="${cls}" data-day="${d}">
        <span class="cal-num">${d}</span>
        <div class="cal-tags">
          ${bkCount > 0
            ? `<span class="cal-tag-bk">${bkCount} bk</span><span class="cal-tag-ac">${acHrs}h AC</span>`
            : `<span class="cal-tag-free">free</span>`
          }
        </div>
      </button>
    `;
  }
  cal.innerHTML = calHtml;

  cal.querySelectorAll('.cal-day').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedDay = Number(btn.dataset.day);
      document.getElementById('inputStartDay').value = selectedDay;
      render();
    });
  });

  // --- Render Selected Day Timetable ---
  const table = document.getElementById('timetable');
  let html = '<thead><tr><th>Room</th>';
  for (let h = START_HOUR; h < END_HOUR; h++) {
    html += `<th class="${h === selectedHour ? 'active-col' : ''}">${h}</th>`;
  }
  html += '</tr></thead><tbody>';

  for (const room of ROOMS) {
    html += `<tr><td class="room-cell">${room}</td>`;
    const roomList = selDay.roomTrees[room].getAll();
    for (let h = START_HOUR; h < END_HOUR; h++) {
      const hit = roomList.find((b) => h >= b.start && h < b.end);
      const hi = h === selectedHour ? ' slot-highlight' : '';
      if (hit) {
        html += `<td class="slot-booked${hi}" title="${hit.title} (${hit.people} people)">${hit.title.slice(0, 4)}</td>`;
      } else {
        html += `<td class="${hi}"></td>`;
      }
    }
    html += '</tr>';
  }

  // Segment Tree row
  html += '<tr><td class="room-cell text-green">People</td>';
  for (let h = START_HOUR; h < END_HOUR; h++) {
    const p = selDay.segTree.getPeopleAt(h);
    const hi = h === selectedHour ? ' slot-highlight' : '';
    html += `<td class="${p > 0 ? 'slot-people' : ''}${hi}">${p || '-'}</td>`;
  }
  html += '</tr>';

  // Union Tree row
  html += '<tr><td class="room-cell text-orange">AC / Power</td>';
  for (let h = START_HOUR; h < END_HOUR; h++) {
    const on = selDay.unionTree.isHourOn(h);
    const hi = h === selectedHour ? ' slot-highlight' : '';
    html += `<td class="${on ? 'slot-ac-on' : 'slot-ac-off'}${hi}">${on ? 'ON' : 'off'}</td>`;
  }
  html += '</tr></tbody>';
  table.innerHTML = html;

  const dayNaive = selDay.bookings.reduce((s, b) => s + (b.end - b.start), 0);
  document.getElementById('acSummary').innerHTML =
    `<strong>${shortMonth} ${selectedDay} Union Tree:</strong> Run Power &amp; AC for <strong>${dayAcHours} hrs</strong> ` +
    `(OFF for <strong>${SLOTS - dayAcHours} hrs</strong>). Naive room sum: ${dayNaive} hrs.`;

  // --- Selected Day Bookings List ---
  const tbody = document.getElementById('bookingRows');
  if (selDay.bookings.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:#6b7280;">No bookings on ${shortMonth} ${selectedDay}.</td></tr>`;
  } else {
    const sorted = [...selDay.bookings].sort((a, b) => a.start - b.start || a.room.localeCompare(b.room));
    tbody.innerHTML = sorted
      .map(
        (b) => `
        <tr>
          <td><strong>${b.room}</strong></td>
          <td>${b.title}</td>
          <td class="mono">${fmtHour(b.start)}–${fmtHour(b.end)}</td>
          <td>${b.people}</td>
          <td><button type="button" class="btn-del" onclick="deleteBooking('${selKey}', ${b.id})">×</button></td>
        </tr>`
      )
      .join('');
  }
}

// Event Listeners
document.getElementById('bookingForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const title = document.getElementById('inputTitle').value.trim();
  const room = document.getElementById('inputRoom').value;
  const mode = document.getElementById('inputRepeat').value;
  const startDay = Number(document.getElementById('inputStartDay').value);
  const endDay = Number(document.getElementById('inputEndDay').value);
  const start = Number(document.getElementById('inputStart').value);
  const end = Number(document.getElementById('inputEnd').value);
  const people = Number(document.getElementById('inputPeople').value);

  if (bookMultipleDays(mode, startDay, endDay, room, title, start, end, people)) {
    document.getElementById('inputTitle').value = '';
  }
});

document.getElementById('inputRepeat').addEventListener('change', syncRepeatFields);
document.getElementById('inputRoom').addEventListener('change', updateCapacityHint);
document.getElementById('inputPeople').addEventListener('input', updateCapacityHint);
document.getElementById('btnPrevMonth').addEventListener('click', () => shiftMonth(-1));
document.getElementById('btnNextMonth').addEventListener('click', () => shiftMonth(1));
document.getElementById('btnClearMonth').addEventListener('click', clearCurrentMonth);
document.getElementById('btnReset').addEventListener('click', resetDemo);

document.getElementById('hourSlider').addEventListener('input', (e) => {
  selectedHour = Number(e.target.value);
  render();
});

// Start app
fillTimeSelects();
syncRepeatFields();
updateCapacityHint();
resetDemo();
