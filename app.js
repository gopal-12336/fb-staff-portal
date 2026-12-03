const GOOGLE_SHEET_URL = "https://script.google.com/macros/s/AKfycbzw88FxKNPsA0jsM2jFailz7L6O4bcqsSnfNC8PH-_Ye2wp5lfurYyuK5F6fOCSSQlIvQ/exec";

let currentUser = null;
let staffList = [];
let leaveList = [];
let attList = [];

let videoStream = null;
let activeCamMode = ""; // "IN", "OUT", or "MEDICAL"
let tempCapturedBase64 = "";
let medicalReportBase64 = "";
let isSubmitting = false;

function showToast(msg) {
  const t = document.getElementById("toast");
  t.innerText = msg;
  t.classList.remove("hidden");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => t.classList.add("hidden"), 2600);
}

async function login() {
  const user = document.getElementById("username").value.trim();
  const pass = document.getElementById("password").value.trim();
  if (!user || !pass) return showToast("User ID aur Password daalein");

  const btn = document.getElementById("loginBtn");
  btn.disabled = true;
  btn.innerText = "Connecting...";

  try {
    if (user.toLowerCase() === "admin" && pass === "gsps123") {
      currentUser = { role: "admin" };
      document.getElementById("loginBox").classList.add("hidden");
      document.getElementById("adminDashboard").classList.remove("hidden");
      await loadData();
      return;
    }

    const res = await fetch(GOOGLE_SHEET_URL);
    const data = await res.json();
    staffList = data.staff || [];
    leaveList = data.leaves || [];
    attList = data.attendance || [];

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
  } catch (e) {
    showToast("Network error! Dobara koshish karein");
  } finally {
    btn.disabled = false;
    btn.innerText = "Login to Portal";
  }
}

function logout() {
  stopCameraStream();
  location.reload();
}

function showTab(tabId, btn) {
  document.querySelectorAll(".tab-content").forEach(t => t.classList.add("hidden"));
  document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
  document.getElementById(tabId).classList.remove("hidden");
  btn.classList.add("active");
}

async function loadData() {
  const res = await fetch(GOOGLE_SHEET_URL);
  const data = await res.json();
  staffList = data.staff || [];
  leaveList = data.leaves || [];
  attList = data.attendance || [];

  if (currentUser.role === "admin") {
    renderAdminDashboard();
  } else {
    currentUser.profile = staffList.find(s => String(s.Staff_ID) === String(currentUser.profile.Staff_ID)) || currentUser.profile;
    renderStaffPortal();
  }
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

  // Attendance Table
  const attBody = document.getElementById("adminAttBody");
  attBody.innerHTML = "";
  const today = new Date().toLocaleDateString('en-IN');
  let todayCount = 0;

  [...attList].reverse().forEach(a => {
    if (String(a.Date) === today) todayCount++;
    const inImg = a.In_Photo ? `<img src="${a.In_Photo}" class="selfie-thumb" onclick="viewFullImg('${a.In_Photo}')" />` : "-";
    const outImg = a.Out_Photo ? `<img src="${a.Out_Photo}" class="selfie-thumb" onclick="viewFullImg('${a.Out_Photo}')" />` : "-";
    attBody.innerHTML += `
      <tr>
        <td>${a.Date}</td>
        <td><b>${a.Staff_ID}</b></td>
        <td>${a.Name}</td>
        <td><b>${a.In_Time}</b></td>
        <td>${inImg}</td>
        <td><b>${a.Out_Time || "-"}</b></td>
        <td>${outImg}</td>
      </tr>
    `;
  });

  // Leaves Table (Instant Approve / Reject)
  const leaveBody = document.getElementById("adminLeaveBody");
  leaveBody.innerHTML = "";
  let pendingCount = 0;

  leaveList.forEach(l => {
    if (l.Status === "Pending") pendingCount++;
    const cls = l.Status === "Approved" ? "status-approved" : (l.Status === "Rejected" ? "status-rejected" : "status-pending");
    const detailCell = (l.Details && String(l.Details).startsWith("data:image"))
      ? `<img src="${l.Details}" class="selfie-thumb" onclick="viewFullImg('${l.Details}')" />`
      : (l.Details || "-");

    const actions = l.Status === "Pending"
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
        <td class="${cls}">${l.Status}</td>
        <td style="display:flex; gap:5px;">${actions}</td>
      </tr>
    `;
  });

  document.getElementById("totalStaff").innerText = staffList.length;
  document.getElementById("totalPayroll").innerText = "₹" + totalPayroll.toLocaleString("en-IN");
  document.getElementById("pendingLeaves").innerText = pendingCount;
  document.getElementById("todayPresent").innerText = todayCount;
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
  document.getElementById("editNet").value = s.Net_Salary;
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
    customNet: document.getElementById("editNet").value
  });
  closeEditModal();
  await loadData();
  showToast("Details update ho gayi");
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

/* ================= STAFF PORTAL & SMART CAMERA ================= */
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

  // Today's Attendance Lock & Display
  const today = new Date().toLocaleDateString('en-IN');
  const todayRec = attList.find(a => String(a.Date) === today && String(a.Staff_ID) === String(p.Staff_ID));
  const statusEl = document.getElementById("todayAttStatus");
  const photoBox = document.getElementById("todayAttPhotos");
  const btnIn = document.getElementById("btnPunchIn");
  const btnOut = document.getElementById("btnPunchOut");

  photoBox.innerHTML = "";
  if (!todayRec) {
    statusEl.innerText = `Date: ${today} | Aaj abhi Punch-IN nahi hua hai`;
    btnIn.disabled = false;
    btnOut.disabled = true;
  } else {
    const hasOut = todayRec.Out_Time && todayRec.Out_Time !== "-";
    statusEl.innerText = `Date: ${today} | IN: ${todayRec.In_Time} | OUT: ${hasOut ? todayRec.Out_Time : "Pending"}`;
    btnIn.disabled = true;
    btnOut.disabled = hasOut;

    if (todayRec.In_Photo) {
      photoBox.innerHTML += `<div style="text-align:center;"><img src="${todayRec.In_Photo}" class="selfie-thumb" /><br><small>IN</small></div>`;
    }
    if (todayRec.Out_Photo) {
      photoBox.innerHTML += `<div style="text-align:center;"><img src="${todayRec.Out_Photo}" class="selfie-thumb" /><br><small>OUT</small></div>`;
    }
  }

  // My Leaves
  const myBody = document.getElementById("myLeavesBody");
  myBody.innerHTML = "";
  const myLeaves = leaveList.filter(l => String(l.Staff_Name).trim() === String(p.Name).trim());
  if (myLeaves.length === 0) {
    myBody.innerHTML = `<tr><td colspan="5" style="text-align:center;">Koi leave record nahi hai.</td></tr>`;
  }
  myLeaves.forEach(l => {
    const cls = l.Status === "Approved" ? "status-approved" : (l.Status === "Rejected" ? "status-rejected" : "status-pending");
    const det = (l.Details && String(l.Details).startsWith("data:image"))
      ? `<img src="${l.Details}" class="selfie-thumb" onclick="viewFullImg('${l.Details}')" />`
      : (l.Details || "-");
    myBody.innerHTML += `<tr><td>${l.Date}</td><td>${l.Leave_Type}</td><td>${l.Days}</td><td>${det}</td><td class="${cls}">${l.Status}</td></tr>`;
  });
}

/* Camera Modal Flow: Open -> Click Photo -> Recapture / Submit */
async function openCameraModal(mode) {
  activeCamMode = mode;
  tempCapturedBase64 = "";

  const title = mode === "IN" ? "Punch IN Selfie" : (mode === "OUT" ? "Punch OUT Selfie" : "Capture Medical Report");
  document.getElementById("camModalTitle").innerText = title;

  const video = document.getElementById("cameraStream");
  const preview = document.getElementById("capturedPreview");
  video.classList.remove("hidden");
  preview.classList.add("hidden");
  document.getElementById("camStep1").classList.remove("hidden");
  document.getElementById("camStep2").classList.add("hidden");

  // Front camera for selfie, Back camera for Medical Report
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

  canvas.width = activeCamMode === "MEDICAL" ? 260 : 180;
  canvas.height = activeCamMode === "MEDICAL" ? 320 : 140;
  const ctx = canvas.getContext("2d");

  if (activeCamMode !== "MEDICAL") {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  tempCapturedBase64 = canvas.toDataURL("image/jpeg", 0.55);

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

  // Instant Punch IN / OUT Submit
  isSubmitting = true;
  const btn = document.getElementById("confirmCamBtn");
  btn.disabled = true;
  btn.innerText = "Saving...";

  const now = new Date();
  const dateStr = now.toLocaleDateString('en-IN');
  const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const p = currentUser.profile;

  await postToSheet({
    action: "punchAttendance",
    type: activeCamMode,
    staffId: p.Staff_ID,
    name: p.Name,
    dateStr: dateStr,
    timeStr: timeStr,
    photo: tempCapturedBase64
  });

  closeCameraModal();
  await loadData();
  showToast(`Punch ${activeCamMode} recorded at ${timeStr}`);
  btn.disabled = false;
  btn.innerText = "✅ Submit";
  isSubmitting = false;
}

/* Leave Type Change: LWP Reason / Medical Camera */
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

  await postToSheet({ action: "applyLeave", name: p.Name, type, days, details });

  document.getElementById("lwpReasonInput").value = "";
  medicalReportBase64 = "";
  document.getElementById("medPhotoStatus").innerText = "No report captured yet";
  document.getElementById("medPreviewImg").classList.add("hidden");

  await loadData();
  showToast("Leave request submit ho gayi");
  btn.disabled = false;
  isSubmitting = false;
}

/* ================= HELPERS ================= */
async function postToSheet(data) {
  await fetch(GOOGLE_SHEET_URL, {
    method: "POST",
    mode: "no-cors",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  });
  await new Promise(r => setTimeout(r, 1200));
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
  const deduction = Number(s.Basic_Salary) - Number(s.Net_Salary);
  const month = new Date().toLocaleString("en-IN", { month: "long", year: "numeric" });

  document.getElementById("slipDetails").innerHTML = `
    <div class="slip-row"><span>Pay Month:</span><b>${month}</b></div>
    <div class="slip-row"><span>Staff ID:</span><b>${s.Staff_ID}</b></div>
    <div class="slip-row"><span>Employee Name:</span><b>${s.Name}</b></div>
    <div class="slip-row"><span>Designation:</span><b>${s.Post}</b></div>
    <div class="slip-row"><span>Basic Salary:</span><b>₹${s.Basic_Salary}</b></div>
    <div class="slip-row"><span>Leaves Taken:</span><b>${s.Leaves_Taken} Days</b></div>
    <div class="slip-row"><span>Deduction / Adj.:</span><b>₹${deduction}</b></div>
    <div class="slip-row" style="font-size:16px; color:#1e3a8a;"><span>Net Payable Salary:</span><b>₹${s.Net_Salary}</b></div>
  `;
  document.getElementById("slipModal").classList.remove("hidden");
}

function closeSlip() {
  document.getElementById("slipModal").classList.add("hidden");
}
