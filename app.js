const GOOGLE_SHEET_URL = "https://script.google.com/macros/s/AKfycbzw88FxKNPsA0jsM2jFailz7L6O4bcqsSnfNC8PH-_Ye2wp5lfurYyuK5F6fOCSSQlIvQ/exec";

let currentUser = null;
let staffList = [];
let leaveList = [];
let attList = [];
let videoStream = null;

async function login() {
  const user = document.getElementById("username").value.trim();
  const pass = document.getElementById("password").value.trim();

  if (!user || !pass) return alert("User ID aur Password daalein!");

  // Admin Login
  if (user.toLowerCase() === "admin" && pass === "gsps123") {
    currentUser = { role: "admin" };
    document.getElementById("loginBox").classList.add("hidden");
    document.getElementById("adminDashboard").classList.remove("hidden");
    await loadData();
    return;
  }

  // Individual Staff Login from Google Sheet
  try {
    const res = await fetch(GOOGLE_SHEET_URL);
    const data = await res.json();
    staffList = data.staff || [];
    leaveList = data.leaves || [];
    attList = data.attendance || [];

    const matched = staffList.find(s =>
      String(s.Staff_ID).toLowerCase() === user.toLowerCase() &&
      String(s.Password || "1234") === pass
    );

    if (!matched) {
      alert("Galat Staff ID ya Password! Admin se apni Staff ID aur Password confirm karein.");
      return;
    }

    currentUser = { role: "staff", profile: matched };
    document.getElementById("loginBox").classList.add("hidden");
    document.getElementById("staffDashboard").classList.remove("hidden");
    renderStaffPortal();
  } catch (err) {
    alert("Server se connect nahi ho paya. Dobara koshish karein.");
  }
}

function logout() {
  if (videoStream) videoStream.getTracks().forEach(t => t.stop());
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
    currentUser.profile = staffList.find(s => s.Staff_ID === currentUser.profile.Staff_ID) || currentUser.profile;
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
          <button onclick="deleteStaff(${s._row}, '${s.Name}')" class="btn-logout">Del</button>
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
    const inImg = a.In_Photo ? `<img src="${a.In_Photo}" class="selfie-thumb" />` : "-";
    const outImg = a.Out_Photo ? `<img src="${a.Out_Photo}" class="selfie-thumb" />` : "-";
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

  // Leaves Table (Approve / Reject Only)
  const leaveBody = document.getElementById("adminLeaveBody");
  leaveBody.innerHTML = "";
  let pendingCount = 0;

  leaveList.forEach(l => {
    if (l.Status === "Pending") pendingCount++;
    const cls = l.Status === "Approved" ? "status-approved" : (l.Status === "Rejected" ? "status-rejected" : "status-pending");
    const actions = l.Status === "Pending"
      ? `<button onclick="handleLeave(${l._row}, '${l.Staff_Name}', ${l.Days}, 'Approved')" class="btn-in">Approve</button>
         <button onclick="handleLeave(${l._row}, '${l.Staff_Name}', ${l.Days}, 'Rejected')" class="btn-out">Reject</button>`
      : "-";

    leaveBody.innerHTML += `
      <tr>
        <td>${l.Date}</td>
        <td><b>${l.Staff_Name}</b></td>
        <td>${l.Leave_Type}</td>
        <td>${l.Days}</td>
        <td class="${cls}">${l.Status}</td>
        <td>${actions}</td>
      </tr>
    `;
  });

  document.getElementById("totalStaff").innerText = staffList.length;
  document.getElementById("totalPayroll").innerText = "₹" + totalPayroll.toLocaleString("en-IN");
  document.getElementById("pendingLeaves").innerText = pendingCount;
  document.getElementById("todayPresent").innerText = todayCount;
}

async function addNewStaff() {
  const id = document.getElementById("newId").value.trim();
  const name = document.getElementById("newName").value.trim();
  const post = document.getElementById("newPost").value.trim();
  const mobile = document.getElementById("newMobile").value.trim();
  const salary = document.getElementById("newSalary").value.trim();
  const password = document.getElementById("newPass").value.trim() || "1234";

  if (!id || !name || !mobile || !salary) return alert("Sabhi zaroori details bharein!");

  // Frontend Duplicate Check
  const isDup = staffList.some(s =>
    String(s.Staff_ID).toLowerCase() === id.toLowerCase() || String(s.Mobile) === mobile
  );
  if (isDup) return alert("⚠️ Duplicate Entry! Yeh Staff ID ya Mobile Number pehle se registered hai.");

  await postToSheet({ action: "addStaff", id, name, post, mobile, salary, password });
  alert("Naya staff successfully add ho gaya!");
  document.querySelectorAll("#adminAddTab input").forEach(i => i.value = "");
  loadData();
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
  alert("Staff details aur salary update ho gayi!");
  loadData();
}

async function deleteStaff(row, name) {
  if (!confirm(`Kya aap ${name} ka record permanently delete karna chahte hain?`)) return;
  await postToSheet({ action: "deleteStaff", row });
  alert("Staff delete ho gaya!");
  loadData();
}

async function handleLeave(row, staffName, days, status) {
  await postToSheet({ action: "updateLeaveStatus", row, staffName, days, status });
  alert(`Leave ${status} kar di gayi!`);
  loadData();
}

/* ================= STAFF PORTAL & LIVE CAMERA ================= */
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

  // Today's Attendance Status
  const today = new Date().toLocaleDateString('en-IN');
  const todayRec = attList.find(a => String(a.Date) === today && String(a.Staff_ID) === String(p.Staff_ID));
  const statusEl = document.getElementById("todayAttStatus");

  if (!todayRec) {
    statusEl.innerText = `Date: ${today} | Status: Not Punched In Yet`;
  } else {
    statusEl.innerText = `Date: ${today} | IN: ${todayRec.In_Time} | OUT: ${todayRec.Out_Time || "Pending"}`;
  }

  // My Leaves
  const myBody = document.getElementById("myLeavesBody");
  myBody.innerHTML = "";
  const myLeaves = leaveList.filter(l => l.Staff_Name === p.Name);
  if (myLeaves.length === 0) {
    myBody.innerHTML = `<tr><td colspan="4" style="text-align:center;">Koi leave request nahi hai.</td></tr>`;
  }
  myLeaves.forEach(l => {
    const cls = l.Status === "Approved" ? "status-approved" : (l.Status === "Rejected" ? "status-rejected" : "status-pending");
    myBody.innerHTML += `<tr><td>${l.Date}</td><td>${l.Leave_Type}</td><td>${l.Days}</td><td class="${cls}">${l.Status}</td></tr>`;
  });
}

async function startCamera() {
  try {
    videoStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
    document.getElementById("cameraStream").srcObject = videoStream;
  } catch (e) {
    alert("Camera permission allow karein taaki live attendance photo li ja sake.");
  }
}

function captureCompactSelfie() {
  const video = document.getElementById("cameraStream");
  if (!video.srcObject) return null;
  const canvas = document.getElementById("photoCanvas");
  // Google Sheet cell limit (50k chars) ke andar rakhne ke liye chhota crisp frame
  canvas.width = 160;
  canvas.height = 120;
  const ctx = canvas.getContext("2d");
  ctx.translate(160, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0, 160, 120);
  return canvas.toDataURL("image/jpeg", 0.55);
}

async function markAttendance(type) {
  const photo = captureCompactSelfie();
  if (!photo) return alert("⚠️ Pehle 'Start Camera' dabakar apna chehra camera ke samne rakhein!");

  const p = currentUser.profile;
  await postToSheet({
    action: "punchAttendance",
    type: type,
    staffId: p.Staff_ID,
    name: p.Name,
    photo: photo
  });
  alert(`✅ Punch ${type} live selfie ke saath darj ho gaya!`);
  loadData();
}

async function submitStaffLeave() {
  const p = currentUser.profile;
  const type = document.getElementById("staffLeaveType").value;
  const days = document.getElementById("staffLeaveDays").value;
  await postToSheet({ action: "applyLeave", name: p.Name, type, days });
  alert("Leave request Admin ko bhej di gayi hai!");
  loadData();
}

/* ================= SHARED HELPERS ================= */
async function postToSheet(data) {
  await fetch(GOOGLE_SHEET_URL, {
    method: "POST",
    mode: "no-cors",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  });
  await new Promise(r => setTimeout(r, 1600));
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
