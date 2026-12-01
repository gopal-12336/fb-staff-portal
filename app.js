let currentRole = "admin";
let staffList = [];
let leaveList = [];

function login() {
  const user = document.getElementById("username").value.trim().toLowerCase();
  const pass = document.getElementById("password").value.trim();

  if (user === "admin" && pass === "gsps123") {
    currentRole = "admin";
  } else if (user === "staff" && pass === "1234") {
    currentRole = "staff";
  } else {
    alert("Galat User ID ya Password! Demo ke liye admin / gsps123 daalein.");
    return;
  }

  document.getElementById("loginBox").classList.add("hidden");
  document.getElementById("dashboard").classList.remove("hidden");
  document.getElementById("roleBadge").innerText = currentRole === "admin" ? "Principal / Admin" : "Staff View";

  document.querySelectorAll(".admin-only").forEach(el => {
    el.style.display = currentRole === "admin" ? "" : "none";
  });

  loadData();
}

function logout() {
  location.reload();
}

function showTab(tabId, btn) {
  document.querySelectorAll(".tab-content").forEach(t => t.classList.add("hidden"));
  document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
  document.getElementById(tabId).classList.remove("hidden");
  btn.classList.add("active");
}

async function loadData() {
  try {
    const res = await fetch(GOOGLE_SHEET_URL);
    const data = await res.json();
    staffList = data.staff || [];
    leaveList = data.leaves || [];
    renderStaff();
    renderLeaves();
  } catch (err) {
    alert("Google Sheet se data load nahi ho paya. sheet-config.js mein URL check karein.");
  }
}

function renderStaff() {
  const tbody = document.getElementById("staffTableBody");
  const select = document.getElementById("leaveStaffName");
  tbody.innerHTML = "";
  select.innerHTML = "";

  let totalPayroll = 0;

  if (staffList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;">Abhi koi staff add nahi hai. "+ Add New Staff" se add karein.</td></tr>`;
  }

  staffList.forEach((s, index) => {
    totalPayroll += Number(s.Net_Salary || 0);
    tbody.innerHTML += `
      <tr>
        <td><b>${s.Staff_ID}</b></td>
        <td>${s.Name}</td>
        <td>${s.Post}</td>
        <td>${s.Mobile}</td>
        <td>₹${s.Basic_Salary}</td>
        <td>${s.Leaves_Taken} Days</td>
        <td><b>₹${s.Net_Salary}</b></td>
        <td><button onclick="openSlip(${index})">Slip</button></td>
      </tr>
    `;
    select.innerHTML += `<option value="${s.Name}">${s.Name} (${s.Post})</option>`;
  });

  document.getElementById("totalStaff").innerText = staffList.length;
  document.getElementById("totalPayroll").innerText = "₹" + totalPayroll.toLocaleString("en-IN");
}

function renderLeaves() {
  const tbody = document.getElementById("leaveTableBody");
  tbody.innerHTML = "";
  let pendingCount = 0;

  if (leaveList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;">Koi leave record nahi hai.</td></tr>`;
  }

  leaveList.forEach((l, index) => {
    if (l.Status === "Pending") pendingCount++;
    const statusClass = l.Status === "Approved" ? "status-approved" : "status-pending";
    const actionBtn = (currentRole === "admin" && l.Status === "Pending")
      ? `<button onclick="approveLeave(${index + 2}, '${l.Staff_Name}', ${l.Days})">Approve</button>`
      : "-";

    tbody.innerHTML += `
      <tr>
        <td>${l.Date}</td>
        <td><b>${l.Staff_Name}</b></td>
        <td>${l.Leave_Type}</td>
        <td>${l.Days}</td>
        <td class="${statusClass}">${l.Status}</td>
        <td class="admin-only">${actionBtn}</td>
      </tr>
    `;
  });

  document.getElementById("pendingLeaves").innerText = pendingCount;
}

async function addNewStaff() {
  const payload = {
    action: "addStaff",
    id: document.getElementById("newId").value.trim(),
    name: document.getElementById("newName").value.trim(),
    post: document.getElementById("newPost").value.trim(),
    mobile: document.getElementById("newMobile").value.trim(),
    salary: document.getElementById("newSalary").value.trim()
  };

  if (!payload.id || !payload.name || !payload.salary) {
    alert("Staff ID, Name aur Salary bharna zaroori hai!");
    return;
  }

  await postToSheet(payload);
  alert("Staff Google Sheet mein save ho gaya!");
  document.querySelectorAll("#addStaffTab input").forEach(i => i.value = "");
  loadData();
}

async function submitLeave() {
  const payload = {
    action: "applyLeave",
    name: document.getElementById("leaveStaffName").value,
    type: document.getElementById("leaveType").value,
    days: document.getElementById("leaveDays").value
  };

  if (!payload.name) {
    alert("Pehle staff add karein!");
    return;
  }

  await postToSheet(payload);
  alert("Leave request submit ho gayi!");
  loadData();
}

async function approveLeave(rowIndex, staffName, days) {
  await postToSheet({
    action: "approveLeave",
    rowIndex: rowIndex,
    staffName: staffName,
    days: days
  });
  alert("Leave approved aur salary update ho gayi!");
  loadData();
}

async function postToSheet(data) {
  await fetch(GOOGLE_SHEET_URL, {
    method: "POST",
    mode: "no-cors",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  });
  await new Promise(r => setTimeout(r, 1500));
}

function openSlip(index) {
  const s = staffList[index];
  const deduction = Number(s.Basic_Salary) - Number(s.Net_Salary);
  const month = new Date().toLocaleString("en-IN", { month: "long", year: "numeric" });

  document.getElementById("slipDetails").innerHTML = `
    <div class="slip-row"><span>Pay Month:</span><b>${month}</b></div>
    <div class="slip-row"><span>Staff ID:</span><b>${s.Staff_ID}</b></div>
    <div class="slip-row"><span>Employee Name:</span><b>${s.Name}</b></div>
    <div class="slip-row"><span>Designation:</span><b>${s.Post}</b></div>
    <div class="slip-row"><span>Basic Salary:</span><b>₹${s.Basic_Salary}</b></div>
    <div class="slip-row"><span>Leaves Taken:</span><b>${s.Leaves_Taken} Days</b></div>
    <div class="slip-row"><span>Leave Deduction:</span><b>- ₹${deduction}</b></div>
    <div class="slip-row" style="font-size:16px; color:#1e3a8a;"><span>Net Payable Salary:</span><b>₹${s.Net_Salary}</b></div>
  `;
  document.getElementById("slipModal").classList.remove("hidden");
}

function closeSlip() {
  document.getElementById("slipModal").classList.add("hidden");
}
