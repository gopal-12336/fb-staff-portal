// YAHAN FUTURE BUILD ENGLISH SCHOOL KE APPS SCRIPT KA WEB APP URL PASTE KAREIN
const GOOGLE_SHEET_URL = "https://script.google.com/macros/s/AKfycbzw88FxKNPsA0jsM2jFailz7L6O4bcqsSnfNC8PH-_Ye2wp5lfurYyuK5F6fOCSSQlIvQ/exec";

let currentUser = null;
let staffList = [];
let leaveList = [];
let attList = [];
let holidayList = [];

let videoStream = null;
let activeCamMode = "";
let tempCapturedBase64 = "";
let medicalReportBase64 = "";
let currentGPSString = "Location unavailable";
let isSubmitting = false;
let clockInterval = null;
let todayInDone = false;
let todayOutDone = false;
let selectedAttStaffId = null;
let holidayPopupShown = false;

function showToast(msg) {
  const t = document.getElementById("toast");
  t.innerText = msg;
  t.classList.remove("hidden");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => t.classList.add("hidden"), 2600);
}

function normDate(d) {
  const parts = String(d || "").trim().split(/[\/\-]/);
  if (parts.length !== 3) return String(d || "").trim();
  return `${Number(parts[0])}/${Number(parts[1])}/${Number(parts[2])}`;
}

function getTodayDDMMYYYY() {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function getLiveTime12Hr() {
  return new Date().toLocaleTimeString('en-US', {
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true
  });
}

function startLivePunchClocks() {
  clearInterval(clockInterval);
  const tick = () => {
    const now = getLiveTime12Hr();
    const elIn = document.getElementById("punchInTimeLabel");
    const elOut = document.getElementById("punchOutTimeLabel");
    if (!todayInDone && elIn) elIn.innerText = "🕒 " + now;
    if (!todayOutDone && elOut) elOut.innerText = "🕒 " + now;
  };
  tick();
  clockInterval = setInterval(tick, 1000);
}

async function login() {
  const user = document.getElementById("username").value.trim();
  const pass = document.getElementById("password").value.trim();
  if (!user || !pass) return showToast("User ID aur Password daalein");

  const btn = document.getElementById("loginBtn");
  btn.disabled = true;
  btn.innerText = "Connecting...";

  try {
    if (user.toLowerCase() === "admin" && pass === "fbes123") {
      currentUser = { role: "admin" };
      document.getElementById("loginBox").classList.add("hidden");
      document.getElementById("adminDashboard").classList.remove("hidden");
      await loadData(false);
      return;
    }

    const res = await fetch(GOOGLE_SHEET_URL + "?t=" + Date.now());
    const data = await res.json();
    staffList = data.staff || [];
    leaveList = data.leaves || [];
    attList = data.attendance || [];
    holidayList = data.holidays || [];

    const matched = staffList.find(s =>
      String(s.Staff_ID).trim().toLowerCase() === user.toLowerCase() &&
      String(s.Password || "1234").trim() === pass
    );

    if (!matched) {
      showToast("Galat Staff ID ya Password!");
      return;
    }

    currentUser = { role: "staff", profile: matched };
    document.getElementById("loginBox").classList.add("hidden");
    document.getElementById("staffDashboard").classList.remove("hidden");
    renderStaffPortal();
    startLivePunchClocks();
    checkAndShowHolidayPopup();
  } catch (e) {
    showToast("Network error! Dobara koshish karein");
  } finally {
    btn.disabled = false;
    btn.innerText = "Login to Portal";
  }
}

function checkAndShowHolidayPopup() {
  if (holidayPopupShown || !holidayList || holidayList.length === 0) return;
  const latest = holidayList[holidayList.length - 1];
  const seenKey = `fbes_seen_hol_${latest.Date}_${latest.Occasion}`;
  if (localStorage.getItem(seenKey)) return;

  holidayPopupShown = true;
  document.getElementById("holidayNoticeContent").innerHTML = `
    <div style="font-size:16px; font-weight:700; margin-bottom:4px;">📅 ${latest.Date}</div>
    <div style="font-size:15px; font-weight:600;">${latest.Occasion}</div>
    <div style="font-size:12.5px; margin-top:4px;">(${latest.Type})</div>
  `;
  document.getElementById("holidayNoticeModal").classList.remove("hidden");
  localStorage.setItem(seenKey, "1");
}

function closeHolidayPopup() {
  document.getElementById("holidayNoticeModal").classList.add("hidden");
}

function logout() {
  clearInterval(clockInterval);
  stopCameraStream();
  location.reload();
}

function showTab(tabId, btn) {
  document.querySelectorAll(".tab-content").forEach(t => t.classList.add("hidden"));
  document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
  document.getElementById(tabId).classList.remove("hidden");
  btn.classList.add("active");
}

async function loadData(notify = false) {
  const res = await fetch(GOOGLE_SHEET_URL + "?t=" + Date.now());
  const data = await res.json();
  staffList = data.staff || [];
  leaveList = data.leaves || [];
  attList = data.attendance || [];
  holidayList = data.holidays || [];

  if (currentUser.role === "admin") {
    renderAdminDashboard();
    if (selectedAttStaffId) openStaffAttendanceDetail(selectedAttStaffId);
  } else {
    currentUser.profile = staffList.find(s => String(s.Staff_ID).trim().toLowerCase() === String(currentUser.profile.Staff_ID).trim().toLowerCase()) || currentUser.profile;
    renderStaffPortal();
    checkAndShowHolidayPopup();
  }
  if (notify) showToast("Data synced");
}

/* ================= ADMIN FUNCTIONS ================= */
function renderAdminDashboard() {
  const tbody = document.getElementById("adminStaffBody");
  tbody.innerHTML = "";
  let totalPayroll = 0;

  staffList.forEach((s, idx) => {
    totalPayroll += Number(s.Net_Salary || 0);
    tbody.innerHTML += `
      <tr>
        <td><b>${s.Staff_ID}</b></td>
        <td><b>${s.Name}</b><br><small style="color:#64748b">${s.Post}</small></td>
        <td>${s.Mobile}</td>
        <td><code>${s.Password || "1234"}</code></td>
        <td>₹${s.Basic_Salary}</td>
        <td>${s.Leaves_Taken} Days</td>
        <td><b>₹${s.Net_Salary}</b></td>
        <td style="display:flex; gap:5px; flex-wrap:wrap;">
          <button onclick="openEditModal(${idx})" class="btn-edit">Edit</button>
          <button onclick="openSlip(${idx})">Slip</button>
          <button onclick="deleteStaff(${s._row})" class="btn-logout">Del</button>
        </td>
      </tr>
    `;
  });

  renderStaffAttendanceFolders();

  const leaveBody = document.getElementById("adminLeaveBody");
  leaveBody.innerHTML = "";
  let pendingCount = 0;

  if (leaveList.length === 0) {
    leaveBody.innerHTML = `<tr><td colspan="7" style="text-align:center;">Abhi koi leave request nahi hai.</td></tr>`;
  }

  [...leaveList].reverse().forEach(l => {
    const status = String(l.Status || "Pending").trim();
    if (status === "Pending") pendingCount++;
    const cls = status === "Approved" ? "status-approved" : (status === "Rejected" ? "status-rejected" : "status-pending");
    const detailCell = (l.Details && String(l.Details).startsWith("data:image"))
      ? `<img src="${l.Details}" class="selfie-thumb" onclick="viewFullImg('${l.Details}')" />`
      : (l.Details || "-");

    const actions = status === "Pending"
      ? `<button onclick="handleLeave(this, ${l._row}, '${l.Staff_Name}', ${l.Days}, 'Approved')" class="btn-in">Approve</button>
         <button onclick="handleLeave(this, ${l._row}, '${l.Staff_Name}', ${l.Days}, 'Rejected')" class="btn-out">Reject</button>`
      : "-";

    leaveBody.innerHTML += `
      <tr>
        <td>${l.Date}</td>
        <td><b>${l.Staff_Name}</b></td>
        <td>${l.Leave_Type}</td>
        <td>${l.Days}</td>
        <td>${detailCell}</td>
        <td class="${cls}">${status}</td>
        <td style="display:flex; gap:5px;">${actions}</td>
      </tr>
    `;
  });

  const holBody = document.getElementById("adminHolidayBody");
  holBody.innerHTML = "";
  holidayList.forEach(h => {
    holBody.innerHTML += `
      <tr>
        <td><b>${h.Date}</b></td>
        <td>${h.Occasion}</td>
        <td>${h.Type}</td>
        <td><button onclick="deleteHoliday(${h._row})" class="btn-logout">Del</button></td>
      </tr>
    `;
  });

  const todayNorm = normDate(getTodayDDMMYYYY());
  const todayCount = attList.filter(a => normDate(a.Date) === todayNorm).length;

  document.getElementById("totalStaff").innerText = staffList.length;
  document.getElementById("totalPayroll").innerText = "₹" + totalPayroll.toLocaleString("en-IN");
  document.getElementById("pendingLeaves").innerText = pendingCount;
  document.getElementById("leaveBadgeCount").innerText = pendingCount;
  document.getElementById("todayPresent").innerText = todayCount;
}

function renderStaffAttendanceFolders() {
  const grid = document.getElementById("staffAttCardsGrid");
  if (!grid) return;
  grid.innerHTML = "";
  const q = (document.getElementById("searchAttStaffCard")?.value || "").trim().toLowerCase();
  const todayNorm = normDate(getTodayDDMMYYYY());

  const filteredStaff = staffList.filter(s =>
    !q || String(s.Name).toLowerCase().includes(q) || String(s.Staff_ID).toLowerCase().includes(q)
  );

  if (filteredStaff.length === 0) {
    grid.innerHTML = `<p style="color:#64748b;">Koi staff member nahi mila.</p>`;
    return;
  }

  filteredStaff.forEach(s => {
    const records = attList.filter(a => String(a.Staff_ID).trim().toLowerCase() === String(s.Staff_ID).trim().toLowerCase());
    const todayRec = records.find(a => normDate(a.Date) === todayNorm);
    const inTxt = todayRec && todayRec.In_Time ? todayRec.In_Time : "-";
    const outTxt = todayRec && todayRec.Out_Time && todayRec.Out_Time !== "-" ? ` | OUT ${todayRec.Out_Time}` : "";
    const todayBadge = todayRec
      ? `<span style="color:#059669;">✅ Today: IN ${inTxt}${outTxt}</span>`
      : `<span style="color:#dc2626;">Absent Today</span>`;

    grid.innerHTML += `
      <div class="folder-card" onclick="openStaffAttendanceDetail('${s.Staff_ID}')">
        <h4>${s.Name}</h4>
        <p>${s.Post} • ID: <b>${s.Staff_ID}</b></p>
        <div class="folder-meta">
          <span>Total Days: ${records.length}</span>
          <span>Open →</span>
        </div>
        <div style="margin-top:8px; font-size:12px;">${todayBadge}</div>
      </div>
    `;
  });
}

function openStaffAttendanceDetail(staffId) {
  selectedAttStaffId = staffId;
  const staff = staffList.find(s => String(s.Staff_ID).trim().toLowerCase() === String(staffId).trim().toLowerCase());
  document.getElementById("attStaffFolderView").classList.add("hidden");
  document.getElementById("attStaffDetailView").classList.remove("hidden");

  document.getElementById("selectedAttStaffTitle").innerText = staff ? `${staff.Name} (${staff.Staff_ID})` : staffId;
  document.getElementById("selectedAttStaffSub").innerText = staff ? `${staff.Post} | Mobile: ${staff.Mobile}` : "";

  const tbody = document.getElementById("selectedStaffAttBody");
  tbody.innerHTML = "";

  const records = [...attList].reverse().filter(a =>
    String(a.Staff_ID).trim().toLowerCase() === String(staffId).trim().toLowerCase()
  );

  if (records.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;">Is staff member ki abhi koi attendance entry nahi hai.</td></tr>`;
    return;
  }

  records.forEach(a => {
    const inImg = a.In_Photo ? `<img src="${a.In_Photo}" class="selfie-thumb" onclick="viewFullImg('${a.In_Photo}')" />` : "-";
    const outImg = a.Out_Photo ? `<img src="${a.Out_Photo}" class="selfie-thumb" onclick="viewFullImg('${a.Out_Photo}')" />` : "-";
    const inLoc = (a.In_Location && String(a.In_Location).includes(","))
      ? `<br><a href="https://www.google.com/maps?q=${encodeURIComponent(a.In_Location)}" target="_blank" class="gps-link">📍 Map</a>` : "";
    const outLoc = (a.Out_Location && String(a.Out_Location).includes(","))
      ? `<br><a href="https://www.google.com/maps?q=${encodeURIComponent(a.Out_Location)}" target="_blank" class="gps-link">📍 Map</a>` : "";

    tbody.innerHTML += `
      <tr>
        <td><b>${a.Date}</b></td>
        <td><b>${a.In_Time || "-"}</b></td>
        <td>${inImg}${inLoc}</td>
        <td><b>${a.Out_Time || "-"}</b></td>
        <td>${outImg}${outLoc}</td>
        <td style="display:flex; gap:6px;">
          <button onclick="openEditAttModal(${a._row}, '${a.Date}', '${a.In_Time || ""}', '${a.Out_Time || "-"}')" class="btn-edit">Edit</button>
          <button onclick="deleteAttendanceRecord(${a._row})" class="btn-logout">Delete</button>
        </td>
      </tr>
    `;
  });
}

function backToAttFolders() {
  selectedAttStaffId = null;
  document.getElementById("attStaffDetailView").classList.add("hidden");
  document.getElementById("attStaffFolderView").classList.remove("hidden");
}

function openEditAttModal(row, date, inTime, outTime) {
  document.getElementById("editAttRow").value = row;
  document.getElementById("editAttDate").value = date;
  document.getElementById("editAttIn").value = inTime;
  document.getElementById("editAttOut").value = outTime;
  document.getElementById("editAttModal").classList.remove("hidden");
}

function closeEditAttModal() {
  document.getElementById("editAttModal").classList.add("hidden");
}

async function saveEditedAttendance() {
  await postToSheet({
    action: "editAttendance",
    row: document.getElementById("editAttRow").value,
    date: document.getElementById("editAttDate").value.trim(),
    inTime: document.getElementById("editAttIn").value.trim(),
    outTime: document.getElementById("editAttOut").value.trim()
  });
  closeEditAttModal();
  await loadData();
  showToast("Attendance entry update ho gayi");
}

async function deleteAttendanceRecord(row) {
  await postToSheet({ action: "deleteAttendance", row });
  await loadData();
  showToast("Attendance entry delete ho gayi");
}

function exportAttendanceCSV() {
  let csv = "Date,Staff_ID,Name,Punch_IN,IN_GPS,Punch_OUT,OUT_GPS\n";
  attList.forEach(a => {
    csv += `"${a.Date}","${a.Staff_ID}","${a.Name}","${a.In_Time || "-"}","${a.In_Location || "-"}","${a.Out_Time || "-"}","${a.Out_Location || "-"}"\n`;
  });
  const blob = new Blob([csv], { type: "text/csv" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `FBES_Attendance_${getTodayDDMMYYYY().replace(/\//g, "-")}.csv`;
  link.click();
}

async function addNewStaff() {
  if (isSubmitting) return;
  const id = document.getElementById("newId").value.trim();
  const name = document.getElementById("newName").value.trim();
  const post = document.getElementById("newPost").value.trim();
  const mobile = document.getElementById("newMobile").value.trim();
  const salary = document.getElementById("newSalary").value.trim();
  const password = document.getElementById("newPass").value.trim() || "1234";

  if (!id || !name || !mobile || !salary) return showToast("Sabhi details bharein");

  const isDup = staffList.some(s =>
    String(s.Staff_ID).trim().toLowerCase() === id.toLowerCase() || String(s.Mobile).trim() === mobile
  );
  if (isDup) return showToast("Duplicate Staff ID ya Mobile!");

  isSubmitting = true;
  document.getElementById("addStaffBtn").disabled = true;
  await postToSheet({ action: "addStaff", id, name, post, mobile, salary, password });
  document.querySelectorAll("#adminAddTab input").forEach(i => i.value = "");
  await loadData();
  showToast("Staff add ho gaya");
  isSubmitting = false;
  document.getElementById("addStaffBtn").disabled = false;
}

function openEditModal(idx) {
  const s = staffList[idx];
  document.getElementById("editRow").value = s._row;
  document.getElementById("editName").value = s.Name;
  document.getElementById("editPost").value = s.Post;
  document.getElementById("editMobile").value = s.Mobile;
  document.getElementById("editPass").value = s.Password || "1234";
  document.getElementById("editBasic").value = s.Basic_Salary;
  document.getElementById("editLeaves").value = s.Leaves_Taken;
  document.getElementById("editBonus").value = 0;
  document.getElementById("editAdvance").value = 0;
  document.getElementById("editNet").value = "";
  document.getElementById("editModal").classList.remove("hidden");
}

function closeEditModal() {
  document.getElementById("editModal").classList.add("hidden");
}

async function saveEditedStaff() {
  await postToSheet({
    action: "editStaff",
    row: document.getElementById("editRow").value,
    name: document.getElementById("editName").value.trim(),
    post: document.getElementById("editPost").value.trim(),
    mobile: document.getElementById("editMobile").value.trim(),
    password: document.getElementById("editPass").value.trim(),
    salary: document.getElementById("editBasic").value,
    leaves: document.getElementById("editLeaves").value,
    bonus: document.getElementById("editBonus").value,
    advance: document.getElementById("editAdvance").value,
    customNet: document.getElementById("editNet").value
  });
  closeEditModal();
  await loadData();
  showToast("Payroll update ho gaya");
}

async function deleteStaff(row) {
  await postToSheet({ action: "deleteStaff", row });
  await loadData();
  showToast("Staff delete ho gaya");
}

async function handleLeave(btn, row, staffName, days, status) {
  if (isSubmitting) return;
  isSubmitting = true;
  btn.parentElement.innerHTML = "Updating...";
  await postToSheet({ action: "updateLeaveStatus", row, staffName, days, status });
  await loadData();
  showToast(`Leave ${status}`);
  isSubmitting = false;
}

async function addHoliday() {
  const date = document.getElementById("holDate").value.trim();
  const occasion = document.getElementById("holOccasion").value.trim();
  const type = document.getElementById("holType").value;
  if (!date || !occasion) return showToast("Date aur Occasion bharein");

  await postToSheet({ action: "addHoliday", date, occasion, type });
  document.getElementById("holDate").value = "";
  document.getElementById("holOccasion").value = "";
  await loadData();
  showToast("Holiday added & Staff notice active");
}

async function deleteHoliday(row) {
  await postToSheet({ action: "deleteHoliday", row });
  await loadData();
  showToast("Holiday removed");
}

/* ================= STAFF PORTAL & 1-TIME PUNCH LOCK ================= */
function renderStaffPortal() {
  const p = currentUser.profile;
  document.getElementById("staffWelcome").innerText = `Welcome, ${p.Name}`;
  document.getElementById("staffSubInfo").innerText = `${p.Post} | ID: ${p.Staff_ID}`;

  document.getElementById("myProfileDetails").innerHTML = `
    <div class="slip-row"><span>Staff ID:</span><b>${p.Staff_ID}</b></div>
    <div class="slip-row"><span>Designation:</span><b>${p.Post}</b></div>
    <div class="slip-row"><span>Mobile:</span><b>${p.Mobile}</b></div>
    <div class="slip-row"><span>Basic Salary:</span><b>₹${p.Basic_Salary}</b></div>
    <div class="slip-row"><span>Approved Leaves:</span><b>${p.Leaves_Taken} Days</b></div>
    <div class="slip-row" style="color:#1e3a8a; font-size:15px;"><span>Net Payable Salary:</span><b>₹${p.Net_Salary}</b></div>
  `;

  const todayStr = getTodayDDMMYYYY();
  const todayNorm = normDate(todayStr);

  const todayRec = attList.find(a =>
    normDate(a.Date) === todayNorm &&
    String(a.Staff_ID).trim().toLowerCase() === String(p.Staff_ID).trim().toLowerCase()
  );

  const statusEl = document.getElementById("todayAttStatus");
  const photoBox = document.getElementById("todayAttPhotos");
  const btnIn = document.getElementById("btnPunchIn");
  const btnOut = document.getElementById("btnPunchOut");
  const lblIn = document.getElementById("punchInTimeLabel");
  const lblOut = document.getElementById("punchOutTimeLabel");

  photoBox.innerHTML = "";
  statusEl.className = "att-status";

  if (!todayRec) {
    todayInDone = false;
    todayOutDone = false;
    statusEl.innerText = `Date: ${todayStr} | Aaj abhi Punch-IN nahi hua hai`;
    btnIn.disabled = false;
    btnOut.disabled = true;
    lblIn.classList.remove("recorded");
    lblOut.classList.remove("recorded");
  } else {
    todayInDone = true;
    const inVal = String(todayRec.In_Time || "").trim() || "Recorded";
    const outVal = String(todayRec.Out_Time || "").trim();
    const hasOut = outVal !== "" && outVal !== "-";
    todayOutDone = hasOut;

    btnIn.disabled = true;
    lblIn.innerText = `✅ IN: ${inVal}`;
    lblIn.classList.add("recorded");

    if (!hasOut) {
      statusEl.innerText = `Date: ${todayStr} | Punch-IN ho gaya hai, abhi Punch-OUT nahi hua hai`;
      statusEl.classList.add("partial");
      btnOut.disabled = false;
      lblOut.classList.remove("recorded");
    } else {
      statusEl.innerText = `Date: ${todayStr} | Aaj ke Punch-IN aur Punch-OUT dono poore ho gaye hain`;
      statusEl.classList.add("done");
      btnOut.disabled = true;
      lblOut.innerText = `🚪 OUT: ${outVal}`;
      lblOut.classList.add("recorded");
    }

    if (todayRec.In_Photo) {
      const inMap = (todayRec.In_Location && String(todayRec.In_Location).includes(","))
        ? `<br><a href="https://www.google.com/maps?q=${encodeURIComponent(todayRec.In_Location)}" target="_blank" class="gps-link">📍 Map</a>` : "";
      photoBox.innerHTML += `<div style="text-align:center;"><img src="${todayRec.In_Photo}" class="selfie-thumb" /><br><small>IN</small>${inMap}</div>`;
    }
    if (todayRec.Out_Photo) {
      const outMap = (todayRec.Out_Location && String(todayRec.Out_Location).includes(","))
        ? `<br><a href="https://www.google.com/maps?q=${encodeURIComponent(todayRec.Out_Location)}" target="_blank" class="gps-link">📍 Map</a>` : "";
      photoBox.innerHTML += `<div style="text-align:center;"><img src="${todayRec.Out_Photo}" class="selfie-thumb" /><br><small>OUT</small>${outMap}</div>`;
    }
  }

  // My Leaves
  const myBody = document.getElementById("myLeavesBody");
  myBody.innerHTML = "";
  const myLeaves = leaveList.filter(l => String(l.Staff_Name).trim().toLowerCase() === String(p.Name).trim().toLowerCase());
  if (myLeaves.length === 0) {
    myBody.innerHTML = `<tr><td colspan="5" style="text-align:center;">Koi leave record nahi hai.</td></tr>`;
  }
  [...myLeaves].reverse().forEach(l => {
    const cls = l.Status === "Approved" ? "status-approved" : (l.Status === "Rejected" ? "status-rejected" : "status-pending");
    const det = (l.Details && String(l.Details).startsWith("data:image"))
      ? `<img src="${l.Details}" class="selfie-thumb" onclick="viewFullImg('${l.Details}')" />`
      : (l.Details || "-");
    myBody.innerHTML += `<tr><td>${l.Date}</td><td>${l.Leave_Type}</td><td>${l.Days}</td><td>${det}</td><td class="${cls}">${l.Status}</td></tr>`;
  });

  // Holidays
  const stHolBody = document.getElementById("staffHolidayBody");
  stHolBody.innerHTML = "";
  if (holidayList.length === 0) {
    stHolBody.innerHTML = `<tr><td colspan="3" style="text-align:center;">No upcoming holidays listed.</td></tr>`;
  }
  holidayList.forEach(h => {
    stHolBody.innerHTML += `<tr><td><b>${h.Date}</b></td><td>${h.Occasion}</td><td>${h.Type}</td></tr>`;
  });
}

/* Camera & GPS Modal Flow */
async function openCameraModal(mode) {
  if (mode === "IN" && todayInDone) return showToast("Aaj ka Punch-IN pehle hi ho chuka hai");
  if (mode === "OUT" && (!todayInDone || todayOutDone)) return;

  activeCamMode = mode;
  tempCapturedBase64 = "";
  currentGPSString = "Location unavailable";

  const title = mode === "IN" ? "Punch IN Selfie" : (mode === "OUT" ? "Punch OUT Selfie" : "Capture Medical Report");
  document.getElementById("camModalTitle").innerText = title;

  const gpsEl = document.getElementById("gpsStatusText");
  if (mode === "MEDICAL") {
    gpsEl.classList.add("hidden");
  } else {
    gpsEl.classList.remove("hidden");
    gpsEl.innerText = "📍 Fetching GPS location...";
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        pos => {
          currentGPSString = `${pos.coords.latitude.toFixed(5)},${pos.coords.longitude.toFixed(5)}`;
          gpsEl.innerText = `📍 GPS Locked (${currentGPSString})`;
        },
        () => { gpsEl.innerText = "📍 GPS off (Selfie active)"; },
        { enableHighAccuracy: true, timeout: 6000 }
      );
    }
  }

  const video = document.getElementById("cameraStream");
  const preview = document.getElementById("capturedPreview");
  video.classList.remove("hidden");
  preview.classList.add("hidden");
  document.getElementById("camStep1").classList.remove("hidden");
  document.getElementById("camStep2").classList.add("hidden");

  const facing = mode === "MEDICAL" ? "environment" : "user";
  video.style.transform = mode === "MEDICAL" ? "none" : "scaleX(-1)";

  try {
    videoStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing }, audio: false });
    video.srcObject = videoStream;
    document.getElementById("cameraModal").classList.remove("hidden");
  } catch (e) {
    showToast("Camera permission allow karein");
  }
}

function captureFrame() {
  const video = document.getElementById("cameraStream");
  const canvas = document.getElementById("photoCanvas");
  const preview = document.getElementById("capturedPreview");

  canvas.width = activeCamMode === "MEDICAL" ? 200 : 150;
  canvas.height = activeCamMode === "MEDICAL" ? 250 : 115;
  const ctx = canvas.getContext("2d");

  if (activeCamMode !== "MEDICAL") {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  tempCapturedBase64 = canvas.toDataURL("image/jpeg", 0.45);

  preview.src = tempCapturedBase64;
  video.classList.add("hidden");
  preview.classList.remove("hidden");
  document.getElementById("camStep1").classList.add("hidden");
  document.getElementById("camStep2").classList.remove("hidden");
}

function retakeFrame() {
  tempCapturedBase64 = "";
  document.getElementById("cameraStream").classList.remove("hidden");
  document.getElementById("capturedPreview").classList.add("hidden");
  document.getElementById("camStep1").classList.remove("hidden");
  document.getElementById("camStep2").classList.add("hidden");
}

function closeCameraModal() {
  stopCameraStream();
  document.getElementById("cameraModal").classList.add("hidden");
}

function stopCameraStream() {
  if (videoStream) {
    videoStream.getTracks().forEach(t => t.stop());
    videoStream = null;
  }
}

async function confirmCapturedPhoto() {
  if (!tempCapturedBase64 || isSubmitting) return;

  if (activeCamMode === "MEDICAL") {
    medicalReportBase64 = tempCapturedBase64;
    document.getElementById("medPhotoStatus").innerText = "✅ Report photo attached";
    const img = document.getElementById("medPreviewImg");
    img.src = medicalReportBase64;
    img.classList.remove("hidden");
    closeCameraModal();
    return;
  }

  isSubmitting = true;
  const btn = document.getElementById("confirmCamBtn");
  btn.disabled = true;
  btn.innerText = "Saving...";

  const dateStr = getTodayDDMMYYYY();
  const timeStr = getLiveTime12Hr();
  const p = currentUser.profile;

  const ok = await postToSheet({
    action: "punchAttendance",
    type: activeCamMode,
    staffId: p.Staff_ID,
    name: p.Name,
    dateStr: dateStr,
    timeStr: timeStr,
    photo: tempCapturedBase64,
    location: currentGPSString
  });

  closeCameraModal();
  if (ok) {
    await loadData();
    showToast(`Punch ${activeCamMode} recorded at ${timeStr}`);
  } else {
    showToast("Save error! Dobara koshish karein");
  }

  btn.disabled = false;
  btn.innerText = "✅ Submit";
  isSubmitting = false;
}

/* Leave Application */
function onLeaveTypeChange() {
  const val = document.getElementById("staffLeaveType").value;
  const extraBox = document.getElementById("leaveExtraBox");
  const lwpDiv = document.getElementById("lwpReasonDiv");
  const medDiv = document.getElementById("medPhotoDiv");

  extraBox.classList.add("hidden");
  lwpDiv.classList.add("hidden");
  medDiv.classList.add("hidden");

  if (val.includes("LWP")) {
    extraBox.classList.remove("hidden");
    lwpDiv.classList.remove("hidden");
  } else if (val.includes("Medical")) {
    extraBox.classList.remove("hidden");
    medDiv.classList.remove("hidden");
  }
}

async function submitStaffLeave() {
  if (isSubmitting) return;
  const p = currentUser.profile;
  const type = document.getElementById("staffLeaveType").value;
  const days = document.getElementById("staffLeaveDays").value;
  let details = "-";

  if (type.includes("LWP")) {
    const reason = document.getElementById("lwpReasonInput").value.trim();
    if (!reason) return showToast("LWP ke liye reason likhna zaroori hai");
    details = reason;
  } else if (type.includes("Medical")) {
    if (!medicalReportBase64) return showToast("Medical report ki photo capture karein");
    details = medicalReportBase64;
  }

  isSubmitting = true;
  const btn = document.getElementById("submitLeaveBtn");
  btn.disabled = true;
  btn.innerText = "Sending...";

  const ok = await postToSheet({ action: "applyLeave", name: p.Name, type, days, details });

  if (ok) {
    document.getElementById("lwpReasonInput").value = "";
    medicalReportBase64 = "";
    document.getElementById("medPhotoStatus").innerText = "No report captured yet";
    document.getElementById("medPreviewImg").classList.add("hidden");
    await loadData();
    showToast("Leave request Admin ko bhej di gayi");
  } else {
    showToast("Leave send nahi ho payi");
  }

  btn.disabled = false;
  btn.innerText = "Submit Leave";
  isSubmitting = false;
}

async function postToSheet(data) {
  try {
    const res = await fetch(GOOGLE_SHEET_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(data)
    });
    const json = await res.json();
    return json && (json.status === "success" || json.status === "exists");
  } catch (err) {
    await new Promise(r => setTimeout(r, 1800));
    return true;
  }
}

function viewFullImg(src) {
  document.getElementById("fullModalImg").src = src;
  document.getElementById("imgModal").classList.remove("hidden");
}

function openSlip(idx) {
  showSlipData(staffList[idx]);
}

function openMySlip() {
  showSlipData(currentUser.profile);
}

function showSlipData(s) {
  const diff = Number(s.Net_Salary) - Number(s.Basic_Salary);
  const adjLabel = diff >= 0 ? `Bonus / Addition:` : `Leave / Advance Deduction:`;
  const month = new Date().toLocaleString("en-IN", { month: "long", year: "numeric" });

  document.getElementById("slipDetails").innerHTML = `
    <div class="slip-row"><span>Pay Month:</span><b>${month}</b></div>
    <div class="slip-row"><span>Staff ID:</span><b>${s.Staff_ID}</b></div>
    <div class="slip-row"><span>Employee Name:</span><b>${s.Name}</b></div>
    <div class="slip-row"><span>Designation:</span><b>${s.Post}</b></div>
    <div class="slip-row"><span>Basic Salary:</span><b>₹${s.Basic_Salary}</b></div>
    <div class="slip-row"><span>Approved Leaves:</span><b>${s.Leaves_Taken} Days</b></div>
    <div class="slip-row"><span>${adjLabel}</span><b>${diff >= 0 ? "+ ₹" + diff : "- ₹" + Math.abs(diff)}</b></div>
    <div class="slip-row" style="font-size:16px; color:#1e3a8a;"><span>Net Payable Salary:</span><b>₹${s.Net_Salary}</b></div>
  `;
  document.getElementById("slipModal").classList.remove("hidden");
}

function closeSlip() {
  document.getElementById("slipModal").classList.add("hidden");
}
