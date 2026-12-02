/**
 * ============================================================================
 * Cloud Resource Management System (CRMS) - Application Controller
 * ============================================================================
 * Implements all 8 functional modules aligned with DFD Level 0, 1, and 2:
 *   1.0 User Authentication (Login, Register, Logout, Validation)
 *   2.0 Resource Management (Create, Read, Update, Delete + Quota Checks)
 *   3.0 Resource Monitoring (Live Telemetry, Utilization Charts)
 *   4.0 Storage Management (Volume CRUD & Capacity Validation)
 *   5.0 Reports & Administration (Quotas, Users, Date-based Reports, CSV)
 * ============================================================================
 */

let appState = createEmptyState();
let currentView = "dashboard";
let pendingDeleteAction = null;

// Chart.js instances (destroyed before re-rendering to avoid canvas reuse errors)
const charts = {
  dashboardAlloc: null,
  monitorLine: null,
  monitorBar: null,
  reportDate: null,
  reportStorage: null
};

// ============================================================================
// UTILITY HELPERS
// ============================================================================

function getCurrentUser() {
  return appState.users.find((u) => u.id === appState.currentUserId) || null;
}

function isAdmin() {
  const user = getCurrentUser();
  return user && user.role === "admin";
}

function showToast(message, type = "success") {
  const container = document.getElementById("toastContainer");
  const bgClass =
    type === "success" ? "text-bg-success" :
    type === "danger" ? "text-bg-danger" :
    type === "warning" ? "text-bg-warning" : "text-bg-primary";

  const toastEl = document.createElement("div");
  toastEl.className = `toast align-items-center ${bgClass} border-0`;
  toastEl.setAttribute("role", "alert");
  toastEl.innerHTML = `
    <div class="d-flex">
      <div class="toast-body small fw-semibold">${escapeHtml(message)}</div>
      <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
    </div>
  `;
  container.appendChild(toastEl);
  if (window.bootstrap && window.bootstrap.Toast) {
    const toast = new bootstrap.Toast(toastEl, { delay: 3200 });
    toast.show();
    toastEl.addEventListener("hidden.bs.toast", () => toastEl.remove());
  } else {
    toastEl.classList.add("show");
    setTimeout(() => toastEl.remove(), 3200);
  }
}

function showInlineError(elId, message) {
  const el = document.getElementById(elId);
  if (!el) return;
  if (message) {
    el.textContent = message;
    el.classList.remove("d-none");
  } else {
    el.textContent = "";
    el.classList.add("d-none");
  }
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getStatusBadge(status) {
  if (status === "Running") {
    return '<span class="badge-status badge-running"><i class="bi bi-circle-fill" style="font-size:0.45rem;"></i> Running</span>';
  }
  if (status === "Error") {
    return '<span class="badge-status badge-error"><i class="bi bi-exclamation-triangle-fill"></i> Error</span>';
  }
  return '<span class="badge-status badge-stopped"><i class="bi bi-stop-circle-fill"></i> Stopped</span>';
}

function getUserUsage(userId) {
  const userResources = appState.resources.filter((r) => r.ownerId === userId);
  return {
    count: userResources.length,
    cpu: userResources.reduce((sum, r) => sum + Number(r.cpu), 0),
    ram: userResources.reduce((sum, r) => sum + Number(r.ram), 0),
    storage: userResources.reduce((sum, r) => sum + Number(r.storage), 0)
  };
}

function getSystemAllocated() {
  return {
    cpu: appState.resources.reduce((sum, r) => sum + Number(r.cpu), 0),
    ram: appState.resources.reduce((sum, r) => sum + Number(r.ram), 0),
    storage: appState.resources.reduce((sum, r) => sum + Number(r.storage), 0)
  };
}

function getVisibleResources() {
  const user = getCurrentUser();
  if (!user) return [];
  if (user.role === "admin") return appState.resources;
  return appState.resources.filter((r) => r.ownerId === user.id);
}

function getVisibleStorages() {
  const user = getCurrentUser();
  if (!user) return [];
  if (user.role === "admin") return appState.storages;
  return appState.storages.filter((s) => s.ownerId === user.id);
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// ============================================================================
// MODULE 1: USER REGISTRATION, LOGIN & LOGOUT (DFD 1.0)
// ============================================================================

function initAuthEvents() {
  const tabLogin = document.getElementById("tabLoginBtn");
  const tabReg = document.getElementById("tabRegisterBtn");
  const loginForm = document.getElementById("loginForm");
  const regForm = document.getElementById("registerForm");

  tabLogin.addEventListener("click", () => {
    tabLogin.classList.add("active");
    tabReg.classList.remove("active");
    regForm.classList.add("d-none");
    regForm.classList.remove("auth-form-animate");
    loginForm.classList.remove("d-none", "auth-form-animate");
    void loginForm.offsetWidth;
    loginForm.classList.add("auth-form-animate");
    showInlineError("loginError", "");
  });

  tabReg.addEventListener("click", () => {
    tabReg.classList.add("active");
    tabLogin.classList.remove("active");
    loginForm.classList.add("d-none");
    loginForm.classList.remove("auth-form-animate");
    regForm.classList.remove("d-none", "auth-form-animate");
    void regForm.offsetWidth;
    regForm.classList.add("auth-form-animate");
    showInlineError("registerError", "");
  });

  // Login Submit
  loginForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const email = document.getElementById("loginEmail").value.trim().toLowerCase();
    const password = document.getElementById("loginPassword").value;

    if (!email || !password) {
      return showInlineError("loginError", "Please enter both email and password.");
    }
    if (!isValidEmail(email)) {
      return showInlineError("loginError", "Please enter a valid email address.");
    }

    const user = appState.users.find(
      (u) => u.email.toLowerCase() === email && u.password === password
    );
    if (!user) {
      return showInlineError("loginError", "Invalid email or password. Please try again.");
    }
    if (user.status === "Disabled") {
      return showInlineError("loginError", "This account has been disabled by an administrator.");
    }

    appState.currentUserId = user.id;
    saveAppState(appState);
    showInlineError("loginError", "");
    loginForm.reset();
    enterApp();
    showToast(`Welcome back, ${user.name}!`);
  });

  // Registration Submit
  regForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("regName").value.trim();
    const email = document.getElementById("regEmail").value.trim().toLowerCase();
    const password = document.getElementById("regPassword").value;

    if (!name) return showInlineError("registerError", "Please enter your full name.");
    if (!email || !isValidEmail(email)) {
      return showInlineError("registerError", "Please enter a valid email address.");
    }
    if (!password || password.length < 6) {
      return showInlineError("registerError", "Password must be at least 6 characters long.");
    }
    if (appState.users.some((u) => u.email.toLowerCase() === email)) {
      return showInlineError("registerError", "An account with this email already exists.");
    }

    const newUser = {
      id: `USR-${String(appState.nextUserSeq++).padStart(3, "0")}`,
      name,
      email,
      password,
      role: "user",
      status: "Active",
      quota: { cpu: 16, ram: 32, storage: 500 },
      createdAt: new Date().toISOString().slice(0, 10)
    };

    appState.users.push(newUser);
    appState.currentUserId = newUser.id;
    saveAppState(appState);
    showInlineError("registerError", "");
    regForm.reset();
    enterApp();
    showToast("Registration successful! Redirected to dashboard.");
  });

  // Logout
  const handleLogout = () => {
    appState.currentUserId = null;
    saveAppState(appState);
    document.getElementById("appSection").classList.add("d-none");
    document.getElementById("authSection").classList.remove("d-none");
    showToast("You have been logged out.", "primary");
  };

  document.getElementById("sidebarLogoutBtn").addEventListener("click", handleLogout);
  document.getElementById("topbarLogoutBtn").addEventListener("click", handleLogout);
}

// ============================================================================
// NAVIGATION & VIEW ROUTING
// ============================================================================

function enterApp() {
  const user = getCurrentUser();
  if (!user) return;

  document.getElementById("authSection").classList.add("d-none");
  document.getElementById("appSection").classList.remove("d-none");

  document.getElementById("topbarUserName").textContent = user.name;
  const roleBadge = document.getElementById("topbarUserRole");
  roleBadge.textContent = user.role.toUpperCase();
  roleBadge.className = user.role === "admin"
    ? "badge bg-danger-subtle text-danger"
    : "badge bg-primary-subtle text-primary";

  // Toggle role-based navigation and columns
  document.querySelectorAll(".admin-only-nav").forEach((el) => {
    el.classList.toggle("d-none", !isAdmin());
  });
  document.querySelectorAll(".user-only-nav, .user-only-btn").forEach((el) => {
    el.classList.toggle("d-none", isAdmin());
  });
  document.querySelectorAll(".admin-only-col").forEach((el) => {
    el.classList.toggle("d-none", !isAdmin());
  });

  navigateTo("dashboard");
}

function navigateTo(viewName) {
  // Guard admin-only and user-only views
  if (["quota", "reports", "users"].includes(viewName) && !isAdmin()) {
    showToast("Unauthorized operation.", "danger");
    return;
  }
  if (viewName === "create-resource" && isAdmin()) {
    showToast("Administrators manage users and quotas and do not provision personal resources.", "warning");
    return;
  }

  currentView = viewName;

  // Update active sidebar link
  document.querySelectorAll(".sidebar-link[data-view]").forEach((link) => {
    link.classList.toggle("active", link.getAttribute("data-view") === viewName);
  });

  // Show target view section
  document.querySelectorAll(".app-view").forEach((sec) => {
    sec.classList.add("d-none");
  });
  const target = document.getElementById(`view-${viewName}`);
  if (target) target.classList.remove("d-none");

  // Update Topbar Title
  const titles = {
    "dashboard": ["Dashboard", "System overview and quick statistics"],
    "resources": ["Resources", "Manage virtual machines and cloud instances"],
    "create-resource": ["Create Resource", "DFD 2.0: Allocate new cloud compute instance"],
    "storage": ["Storage Management", "DFD 4.0: Provision and attach storage volumes"],
    "monitoring": ["Resource Monitoring", "DFD 3.0: Real-time utilization & telemetry"],
    "quota": ["Quota Management", "Admin: Assign CPU, RAM & Storage quotas"],
    "reports": ["Reports & Analytics", "DFD 5.0: Usage, user, storage & date-based reports"],
    "users": ["User Management", "Admin: View and manage registered accounts"],
    "settings": ["Settings", "Account preferences and demo controls"]
  };
  const [title, sub] = titles[viewName] || ["CRMS", ""];
  document.getElementById("pageTitle").textContent = title;
  document.getElementById("pageSubtitle").textContent = sub;

  // Close mobile sidebar if open
  document.getElementById("sidebar").classList.remove("open");
  document.getElementById("sidebarBackdrop").classList.remove("show");

  renderCurrentView();
}

function renderCurrentView() {
  switch (currentView) {
    case "dashboard": renderDashboard(); break;
    case "resources": renderResourcesTable(); break;
    case "create-resource": renderCreateResourceQuota(); break;
    case "storage": renderStorageView(); break;
    case "monitoring": renderMonitoringView(); break;
    case "quota": renderQuotaView(); break;
    case "reports": renderReportsView(); break;
    case "users": renderUsersView(); break;
    case "settings": renderSettingsView(); break;
  }
}

// ============================================================================
// DASHBOARD RENDERING
// ============================================================================

function renderDashboard() {
  const user = getCurrentUser();
  const resources = getVisibleResources();
  const storages = getVisibleStorages();
  const running = resources.filter((r) => r.status === "Running");
  const totalStorageProv = storages.reduce((s, v) => s + Number(v.capacity), 0);
  const totalStorageUsed = storages.reduce((s, v) => s + Number(v.used), 0);

  const avgCpu = running.length
    ? Math.round(running.reduce((s, r) => s + r.cpuUsage, 0) / running.length)
    : 0;
  const avgRam = running.length
    ? Math.round(running.reduce((s, r) => s + r.ramUsage, 0) / running.length)
    : 0;

  document.getElementById("dashTotalResources").textContent = resources.length;
  document.getElementById("dashRunningResources").textContent = running.length;
  document.getElementById("dashTotalStorage").textContent = `${totalStorageProv} GB`;
  document.getElementById("dashStorageUsed").textContent = `${totalStorageUsed} GB`;
  document.getElementById("dashCpuUsage").textContent = `${avgCpu}%`;
  document.getElementById("dashRamUsage").textContent = `${avgRam}%`;

  // Admin Available Cluster Resources Panel
  const adminBanner = document.getElementById("adminDashboardBanner");
  if (isAdmin()) {
    adminBanner.classList.remove("d-none");
    const sysAlloc = getSystemAllocated();
    const freeCpu = Math.max(0, SYSTEM_CAPACITY.totalCpu - sysAlloc.cpu);
    const freeRam = Math.max(0, SYSTEM_CAPACITY.totalRam - sysAlloc.ram);
    const freeStorage = Math.max(0, SYSTEM_CAPACITY.totalStorage - sysAlloc.storage);
    const managedUsers = appState.users.filter((u) => u.role !== "admin");
    const activeUsers = managedUsers.filter((u) => u.status === "Active").length;

    document.getElementById("adminAvailCpu").textContent = `${freeCpu} / ${SYSTEM_CAPACITY.totalCpu} Cores`;
    document.getElementById("adminAvailCpuBar").style.width = `${Math.round((freeCpu / SYSTEM_CAPACITY.totalCpu) * 100)}%`;
    document.getElementById("adminAvailRam").textContent = `${freeRam} / ${SYSTEM_CAPACITY.totalRam} GB`;
    document.getElementById("adminAvailRamBar").style.width = `${Math.round((freeRam / SYSTEM_CAPACITY.totalRam) * 100)}%`;
    document.getElementById("adminAvailStorage").textContent = `${freeStorage} / ${SYSTEM_CAPACITY.totalStorage} GB`;
    document.getElementById("adminAvailStorageBar").style.width = `${Math.round((freeStorage / SYSTEM_CAPACITY.totalStorage) * 100)}%`;
    document.getElementById("adminAvailUsers").textContent = `${activeUsers} / ${managedUsers.length} Active`;
  } else {
    adminBanner.classList.add("d-none");
  }

  // Recent Resources Table
  const tbody = document.getElementById("dashRecentTableBody");
  tbody.innerHTML = resources.length
    ? resources.slice(0, 5).map((r) => {
      const owner = appState.users.find((u) => u.id === r.ownerId);
      const ownerCell = isAdmin() ? `<td class="small text-muted">${escapeHtml(owner ? owner.name : "Unknown")}</td>` : "";
      return `
      <tr>
        <td class="fw-semibold text-primary">${escapeHtml(r.id)}</td>
        <td>${escapeHtml(r.name)}</td>
        ${ownerCell}
        <td><span class="badge bg-light text-dark border">${escapeHtml(r.type)}</span></td>
        <td class="small text-muted">${r.cpu} CPU &bull; ${r.ram} GB &bull; ${r.storage} GB</td>
        <td>${getStatusBadge(r.status)}</td>
      </tr>`;
    }).join("")
    : `<tr><td colspan="${isAdmin() ? 6 : 5}" class="text-center text-muted py-4">No cloud resources yet.${isAdmin() ? "" : ' Click "Create Resource" to get started.'}</td></tr>`;

  // Allocation Doughnut Chart (Cluster-wide for Admin, Personal Quota for User)
  const alloc = isAdmin() ? getSystemAllocated() : getUserUsage(user.id);
  const maxCpu = isAdmin() ? SYSTEM_CAPACITY.totalCpu : user.quota.cpu;
  const maxRam = isAdmin() ? SYSTEM_CAPACITY.totalRam : user.quota.ram;
  const ctx = document.getElementById("dashboardAllocationChart").getContext("2d");
  if (charts.dashboardAlloc) charts.dashboardAlloc.destroy();
  charts.dashboardAlloc = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: ["Allocated CPU (Cores)", "Free CPU (Cores)", "Allocated RAM (GB)", "Free RAM (GB)"],
      datasets: [{
        data: [
          alloc.cpu,
          Math.max(0, maxCpu - alloc.cpu),
          alloc.ram,
          Math.max(0, maxRam - alloc.ram)
        ],
        backgroundColor: ["#2563eb", "#dbeafe", "#0ea5e9", "#e0f2fe"],
        borderWidth: 1
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "bottom", labels: { boxWidth: 12, font: { size: 11 } } } }
    }
  });
}

// ============================================================================
// MODULE 2, 4, 5: RESOURCE CRUD (Create, Read, Update, Delete)
// ============================================================================

function renderCreateResourceQuota() {
  const user = getCurrentUser();
  const usage = getUserUsage(user.id);
  const sysAlloc = getSystemAllocated();

  const remCpu = Math.max(0, user.quota.cpu - usage.cpu);
  const remRam = Math.max(0, user.quota.ram - usage.ram);
  const remStorage = Math.max(0, user.quota.storage - usage.storage);

  document.getElementById("createQuotaSummary").innerHTML = `
    <div class="mb-3">
      <div class="d-flex justify-content-between small mb-1">
        <span>CPU Cores</span><strong>${usage.cpu} / ${user.quota.cpu} used</strong>
      </div>
      <div class="progress" style="height: 7px;">
        <div class="progress-bar" style="width: ${Math.min(100, (usage.cpu / user.quota.cpu) * 100)}%"></div>
      </div>
      <div class="form-text">Remaining: ${remCpu} Cores</div>
    </div>
    <div class="mb-3">
      <div class="d-flex justify-content-between small mb-1">
        <span>RAM (GB)</span><strong>${usage.ram} / ${user.quota.ram} GB</strong>
      </div>
      <div class="progress" style="height: 7px;">
        <div class="progress-bar bg-info" style="width: ${Math.min(100, (usage.ram / user.quota.ram) * 100)}%"></div>
      </div>
      <div class="form-text">Remaining: ${remRam} GB</div>
    </div>
    <div class="mb-3">
      <div class="d-flex justify-content-between small mb-1">
        <span>Storage (GB)</span><strong>${usage.storage} / ${user.quota.storage} GB</strong>
      </div>
      <div class="progress" style="height: 7px;">
        <div class="progress-bar bg-warning" style="width: ${Math.min(100, (usage.storage / user.quota.storage) * 100)}%"></div>
      </div>
      <div class="form-text">Remaining: ${remStorage} GB</div>
    </div>
    <hr />
    <div class="small text-muted">
      <strong>Cluster Free Pool:</strong><br />
      CPU: ${SYSTEM_CAPACITY.totalCpu - sysAlloc.cpu} Cores &bull;
      RAM: ${SYSTEM_CAPACITY.totalRam - sysAlloc.ram} GB &bull;
      Storage: ${SYSTEM_CAPACITY.totalStorage - sysAlloc.storage} GB
    </div>
  `;
}

function initResourceEvents() {
  // DFD 2.0: Create Resource Submit
  document.getElementById("createResourceForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const user = getCurrentUser();
    const name = document.getElementById("resName").value.trim();
    const type = document.getElementById("resType").value;
    const cpu = Number(document.getElementById("resCpu").value);
    const ram = Number(document.getElementById("resRam").value);
    const storage = Number(document.getElementById("resStorage").value);
    const os = document.getElementById("resOs").value;
    const status = document.getElementById("resInitialStatus").value;

    // DFD 2.3: Validate Configuration
    if (!name) return showInlineError("createResourceError", "Please enter a resource name.");
    if (!Number.isInteger(cpu) || cpu < 1 || cpu > 64) {
      return showInlineError("createResourceError", "Invalid CPU value. Enter between 1 and 64 cores.");
    }
    if (!Number.isInteger(ram) || ram < 1 || ram > 128) {
      return showInlineError("createResourceError", "Invalid RAM value.");
    }
    if (!Number.isInteger(storage) || storage < 10 || storage > 2000) {
      return showInlineError("createResourceError", "Invalid Storage value. Minimum 10 GB required.");
    }
    if (appState.resources.some((r) => r.name.toLowerCase() === name.toLowerCase())) {
      return showInlineError("createResourceError", "Duplicate resource name. Please choose another name.");
    }

    // DFD 2.4: Check Availability (Cluster & User Quota)
    const sysAlloc = getSystemAllocated();
    const usage = getUserUsage(user.id);
    const exceedsCluster =
      sysAlloc.cpu + cpu > SYSTEM_CAPACITY.totalCpu ||
      sysAlloc.ram + ram > SYSTEM_CAPACITY.totalRam ||
      sysAlloc.storage + storage > SYSTEM_CAPACITY.totalStorage;
    const exceedsQuota =
      usage.cpu + cpu > user.quota.cpu ||
      usage.ram + ram > user.quota.ram ||
      usage.storage + storage > user.quota.storage;

    if (exceedsCluster || exceedsQuota) {
      return showInlineError("createResourceError", "Insufficient available resources.");
    }

    // DFD 2.5 & 2.6: Allocate & Store Resource Data
    const prefix = type === "VM" ? "VM" : type === "Container" ? "CT" : type === "Database" ? "DB" : "LB";
    const newId = `${prefix}-${appState.nextResourceSeq++}`;

    const newResource = {
      id: newId,
      name,
      type,
      cpu,
      ram,
      storage,
      os,
      status,
      ownerId: user.id,
      cpuUsage: status === "Running" ? Math.floor(20 + Math.random() * 45) : 0,
      ramUsage: status === "Running" ? Math.floor(25 + Math.random() * 40) : 0,
      storageUsage: Math.floor(15 + Math.random() * 30),
      networkMbps: status === "Running" ? Math.floor(10 + Math.random() * 35) : 0,
      createdAt: new Date().toISOString().slice(0, 10)
    };

    appState.resources.unshift(newResource);
    saveAppState(appState);
    showInlineError("createResourceError", "");
    document.getElementById("createResourceForm").reset();
    showToast(`Resource ${newId} (${name}) created successfully!`);
    navigateTo("resources");
  });

  // Search & Filter on Resources Page
  document.getElementById("resourceSearchInput").addEventListener("input", renderResourcesTable);
  document.getElementById("resourceStatusFilter").addEventListener("change", renderResourcesTable);

  // Module 4: Edit Resource Form Submit
  document.getElementById("editResourceForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const id = document.getElementById("editResId").value;
    const res = appState.resources.find((r) => r.id === id);
    if (!res) {
      return showInlineError("editResourceError", "Resource not found.");
    }

    const name = document.getElementById("editResName").value.trim();
    const cpu = Number(document.getElementById("editResCpu").value);
    const ram = Number(document.getElementById("editResRam").value);
    const storage = Number(document.getElementById("editResStorage").value);
    const os = document.getElementById("editResOs").value;
    const status = document.getElementById("editResStatus").value;

    if (!name) return showInlineError("editResourceError", "Please enter a resource name.");
    if (!Number.isInteger(cpu) || cpu < 1) return showInlineError("editResourceError", "Invalid CPU value.");
    if (!Number.isInteger(ram) || ram < 1) return showInlineError("editResourceError", "Invalid RAM value.");
    if (!Number.isInteger(storage) || storage < 10) return showInlineError("editResourceError", "Invalid Storage value.");

    const sysAlloc = getSystemAllocated();
    if (
      sysAlloc.cpu - res.cpu + cpu > SYSTEM_CAPACITY.totalCpu ||
      sysAlloc.ram - res.ram + ram > SYSTEM_CAPACITY.totalRam ||
      sysAlloc.storage - res.storage + storage > SYSTEM_CAPACITY.totalStorage
    ) {
      return showInlineError("editResourceError", "Insufficient available resources.");
    }

    res.name = name;
    res.cpu = cpu;
    res.ram = ram;
    res.storage = storage;
    res.os = os;
    res.status = status;
    if (status === "Stopped") {
      res.cpuUsage = 0;
      res.ramUsage = 0;
      res.networkMbps = 0;
    } else if (status === "Running" && res.cpuUsage === 0) {
      res.cpuUsage = 42;
      res.ramUsage = 38;
      res.networkMbps = 22;
    }

    saveAppState(appState);
    bootstrap.Modal.getInstance(document.getElementById("editResourceModal")).hide();
    showToast(`Resource ${res.id} updated successfully!`);
    renderResourcesTable();
  });

  // Confirm Delete Button
  document.getElementById("confirmDeleteBtn").addEventListener("click", () => {
    if (typeof pendingDeleteAction === "function") {
      pendingDeleteAction();
      pendingDeleteAction = null;
    }
    bootstrap.Modal.getInstance(document.getElementById("confirmDeleteModal")).hide();
  });
}

function renderResourcesTable() {
  const query = document.getElementById("resourceSearchInput").value.trim().toLowerCase();
  const statusFilter = document.getElementById("resourceStatusFilter").value;

  const filtered = getVisibleResources().filter((r) => {
    const matchesQuery =
      !query ||
      r.id.toLowerCase().includes(query) ||
      r.name.toLowerCase().includes(query) ||
      r.type.toLowerCase().includes(query);
    const matchesStatus = statusFilter === "ALL" || r.status === statusFilter;
    return matchesQuery && matchesStatus;
  });

  const tbody = document.getElementById("resourcesTableBody");
  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="${isAdmin() ? 9 : 8}" class="text-center text-muted py-4">No matching cloud resources found.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map((r) => {
    const owner = appState.users.find((u) => u.id === r.ownerId);
    const ownerCell = isAdmin() ? `<td class="small text-muted">${escapeHtml(owner ? owner.name : "Unknown")}</td>` : "";
    return `
    <tr>
      <td class="fw-semibold text-primary">${escapeHtml(r.id)}</td>
      <td class="fw-medium">${escapeHtml(r.name)}</td>
      ${ownerCell}
      <td><span class="badge bg-light text-dark border">${escapeHtml(r.type)}</span></td>
      <td>${r.cpu} CPU</td>
      <td>${r.ram} GB</td>
      <td>${r.storage} GB</td>
      <td>${getStatusBadge(r.status)}</td>
      <td class="text-end text-nowrap">
        <button class="btn btn-outline-success btn-sm me-1" data-action="jobs-res" data-id="${escapeHtml(r.id)}" title="Run Jobs">
          <i class="bi bi-cpu"></i> Jobs
        </button>
        <button class="btn btn-outline-secondary btn-sm me-1" data-action="view-res" data-id="${escapeHtml(r.id)}" title="View">
          <i class="bi bi-eye"></i> View
        </button>
        <button class="btn btn-outline-primary btn-sm me-1" data-action="edit-res" data-id="${escapeHtml(r.id)}" title="Edit">
          <i class="bi bi-pencil"></i> Edit
        </button>
        <button class="btn btn-outline-danger btn-sm" data-action="delete-res" data-id="${escapeHtml(r.id)}" title="Delete">
          <i class="bi bi-trash"></i> Delete
        </button>
      </td>
    </tr>`;
  }).join("");
}

function openViewResourceModal(id) {
  const res = appState.resources.find((r) => r.id === id);
  if (!res) return showToast("Resource not found.", "danger");

  const owner = appState.users.find((u) => u.id === res.ownerId);
  document.getElementById("viewResourceBody").innerHTML = `
    <dl class="row mb-0 small">
      <dt class="col-4 text-muted">Resource ID</dt><dd class="col-8 fw-bold">${escapeHtml(res.id)}</dd>
      <dt class="col-4 text-muted">Name</dt><dd class="col-8">${escapeHtml(res.name)}</dd>
      <dt class="col-4 text-muted">Type</dt><dd class="col-8">${escapeHtml(res.type)}</dd>
      <dt class="col-4 text-muted">Operating System</dt><dd class="col-8">${escapeHtml(res.os)}</dd>
      <dt class="col-4 text-muted">Configuration</dt><dd class="col-8">${res.cpu} CPU &bull; ${res.ram} GB RAM &bull; ${res.storage} GB Storage</dd>
      <dt class="col-4 text-muted">Status</dt><dd class="col-8">${getStatusBadge(res.status)}</dd>
      <dt class="col-4 text-muted">Owner</dt><dd class="col-8">${escapeHtml(owner ? owner.name : "System")}</dd>
      <dt class="col-4 text-muted">Created On</dt><dd class="col-8">${escapeHtml(res.createdAt)}</dd>
    </dl>
  `;
  new bootstrap.Modal(document.getElementById("viewResourceModal")).show();
}

function openEditResourceModal(id) {
  const res = appState.resources.find((r) => r.id === id);
  if (!res) return showToast("Resource not found.", "danger");

  showInlineError("editResourceError", "");
  document.getElementById("editResId").value = res.id;
  document.getElementById("editResName").value = res.name;
  document.getElementById("editResCpu").value = res.cpu;
  document.getElementById("editResRam").value = res.ram;
  document.getElementById("editResStorage").value = res.storage;
  document.getElementById("editResOs").value = res.os;
  document.getElementById("editResStatus").value = res.status;

  new bootstrap.Modal(document.getElementById("editResourceModal")).show();
}

function requestDeleteResource(id) {
  const res = appState.resources.find((r) => r.id === id);
  if (!res) return showToast("Resource not found.", "danger");

  const user = getCurrentUser();
  if (!isAdmin() && res.ownerId !== user.id) {
    return showToast("Unauthorized operation.", "danger");
  }

  document.getElementById("confirmDeleteMessage").innerHTML =
    `Are you sure you want to delete resource <strong>${escapeHtml(res.id)} (${escapeHtml(res.name)})</strong>? This action cannot be undone.`;

  pendingDeleteAction = () => {
    const idx = appState.resources.findIndex((r) => r.id === id);
    if (idx === -1) return showToast("Resource not found.", "danger");
    appState.resources.splice(idx, 1);
    // Detach any storage volumes linked to this resource
    appState.storages.forEach((v) => {
      if (v.attachedResourceId === id) v.attachedResourceId = "";
    });
    saveAppState(appState);
    renderResourcesTable();
    showToast("Resource deleted successfully");
  };

  new bootstrap.Modal(document.getElementById("confirmDeleteModal")).show();
}

// ============================================================================
// MODULE 6: STORAGE MANAGEMENT (DFD 4.0)
// ============================================================================

function initStorageEvents() {
  document.getElementById("openCreateStorageBtn").addEventListener("click", () => {
    openStorageModal(null);
  });

  document.getElementById("storageForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const editId = document.getElementById("storageEditId").value;
    const name = document.getElementById("storageName").value.trim();
    const type = document.getElementById("storageType").value;
    const capacity = Number(document.getElementById("storageCapacity").value);
    const used = Number(document.getElementById("storageUsed").value);
    const attachedResourceId = document.getElementById("storageAttached").value;

    if (!name) return showInlineError("storageFormError", "Please enter a storage volume name.");
    if (!Number.isFinite(capacity) || capacity < 10) {
      return showInlineError("storageFormError", "Invalid storage capacity. Minimum 10 GB required.");
    }
    if (!Number.isFinite(used) || used < 0 || used > capacity) {
      return showInlineError("storageFormError", "Storage capacity exceeded.");
    }

    const totalCurrent = appState.storages.reduce((s, v) => s + Number(v.capacity), 0);
    const existing = editId ? appState.storages.find((v) => v.id === editId) : null;
    const projectedTotal = totalCurrent - (existing ? existing.capacity : 0) + capacity;

    if (projectedTotal > SYSTEM_CAPACITY.totalStorage) {
      return showInlineError("storageFormError", "Storage capacity exceeded.");
    }

    if (existing) {
      existing.name = name;
      existing.type = type;
      existing.capacity = capacity;
      existing.used = used;
      existing.attachedResourceId = attachedResourceId;
      showToast(`Storage ${existing.id} updated successfully!`);
    } else {
      const newVol = {
        id: `STR-${appState.nextStorageSeq++}`,
        name,
        type,
        capacity,
        used,
        attachedResourceId,
        ownerId: getCurrentUser().id,
        createdAt: new Date().toISOString().slice(0, 10)
      };
      appState.storages.unshift(newVol);
      showToast(`Storage ${newVol.id} created successfully!`);
    }

    saveAppState(appState);
    bootstrap.Modal.getInstance(document.getElementById("storageModal")).hide();
    renderStorageView();
  });
}

function openStorageModal(editId) {
  showInlineError("storageFormError", "");
  const attachedSelect = document.getElementById("storageAttached");
  attachedSelect.innerHTML =
    '<option value="">-- Unattached --</option>' +
    getVisibleResources().map((r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(r.id)} (${escapeHtml(r.name)})</option>`).join("");

  if (editId) {
    const vol = appState.storages.find((v) => v.id === editId);
    if (!vol) return showToast("Storage volume not found.", "danger");
    document.getElementById("storageModalTitle").textContent = `Edit Storage (${vol.id})`;
    document.getElementById("storageEditId").value = vol.id;
    document.getElementById("storageName").value = vol.name;
    document.getElementById("storageType").value = vol.type;
    document.getElementById("storageCapacity").value = vol.capacity;
    document.getElementById("storageUsed").value = vol.used;
    attachedSelect.value = vol.attachedResourceId || "";
  } else {
    document.getElementById("storageModalTitle").textContent = "Create Storage Volume";
    document.getElementById("storageEditId").value = "";
    document.getElementById("storageForm").reset();
    document.getElementById("storageCapacity").value = 100;
    document.getElementById("storageUsed").value = 0;
  }

  new bootstrap.Modal(document.getElementById("storageModal")).show();
}

function renderStorageView() {
  const storages = getVisibleStorages();
  const totalCap = storages.reduce((s, v) => s + Number(v.capacity), 0);
  const totalUsed = storages.reduce((s, v) => s + Number(v.used), 0);
  const available = Math.max(0, totalCap - totalUsed);

  document.getElementById("storageTotalCard").textContent = `${totalCap} GB`;
  document.getElementById("storageUsedCard").textContent = `${totalUsed} GB`;
  document.getElementById("storageAvailableCard").textContent = `${available} GB`;

  const tbody = document.getElementById("storageTableBody");
  if (!storages.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4">No storage volumes provisioned.</td></tr>';
    return;
  }

  tbody.innerHTML = storages.map((v) => `
    <tr>
      <td class="fw-semibold text-primary">${escapeHtml(v.id)}</td>
      <td class="fw-medium">${escapeHtml(v.name)}</td>
      <td><span class="badge bg-light text-dark border">${escapeHtml(v.type)}</span></td>
      <td>${v.capacity} GB</td>
      <td>${v.used} GB (${Math.round((v.used / v.capacity) * 100)}%)</td>
      <td>${v.attachedResourceId ? `<span class="badge bg-primary-subtle text-primary">${escapeHtml(v.attachedResourceId)}</span>` : '<span class="text-muted small">Unattached</span>'}</td>
      <td class="text-end text-nowrap">
        <button class="btn btn-outline-info btn-sm me-1" data-action="files-storage" data-id="${escapeHtml(v.id)}">
          <i class="bi bi-folder2-open"></i> Files
        </button>
        <button class="btn btn-outline-primary btn-sm me-1" data-action="edit-storage" data-id="${escapeHtml(v.id)}">
          <i class="bi bi-pencil"></i> Edit
        </button>
        <button class="btn btn-outline-danger btn-sm" data-action="delete-storage" data-id="${escapeHtml(v.id)}">
          <i class="bi bi-trash"></i> Delete
        </button>
      </td>
    </tr>
  `).join("");
}

function requestDeleteStorage(id) {
  const vol = appState.storages.find((v) => v.id === id);
  if (!vol) return showToast("Storage volume not found.", "danger");

  document.getElementById("confirmDeleteMessage").innerHTML =
    `Delete storage volume <strong>${escapeHtml(vol.id)} (${escapeHtml(vol.name)})</strong>?`;

  pendingDeleteAction = () => {
    appState.storages = appState.storages.filter((v) => v.id !== id);
    saveAppState(appState);
    renderStorageView();
    showToast("Storage volume deleted successfully.");
  };
  new bootstrap.Modal(document.getElementById("confirmDeleteModal")).show();
}

// ============================================================================
// MODULE 3: RESOURCE MONITORING (DFD 3.0)
// ============================================================================

function initMonitoringEvents() {
  document.getElementById("monitorResourceSelect").addEventListener("change", updateMonitoringCharts);
  document.getElementById("refreshMonitoringBtn").addEventListener("click", () => {
    appState.resources.forEach((r) => {
      if (r.status === "Running") {
        r.cpuUsage = Math.max(15, Math.min(95, r.cpuUsage + Math.floor(Math.random() * 15 - 7)));
        r.ramUsage = Math.max(15, Math.min(92, r.ramUsage + Math.floor(Math.random() * 11 - 5)));
        r.networkMbps = Math.max(5, Math.min(120, r.networkMbps + Math.floor(Math.random() * 12 - 6)));
      }
    });
    saveAppState(appState);
    updateMonitoringCharts();
    showToast("Telemetry refreshed.", "primary");
  });
}

function renderMonitoringView() {
  const visible = getVisibleResources();
  const select = document.getElementById("monitorResourceSelect");
  const prev = select.value;
  select.innerHTML = visible.length
    ? visible.map((r) =>
      `<option value="${escapeHtml(r.id)}">${escapeHtml(r.id)} - ${escapeHtml(r.name)} (${escapeHtml(r.status)})</option>`
    ).join("")
    : '<option value="">No resources available</option>';
  if (prev && visible.some((r) => r.id === prev)) {
    select.value = prev;
  }
  updateMonitoringCharts();
}

function updateMonitoringCharts() {
  const visible = getVisibleResources();
  const selectedId = document.getElementById("monitorResourceSelect").value;
  const res = visible.find((r) => r.id === selectedId) || visible[0] || {
    id: "None",
    status: "Stopped",
    cpuUsage: 0,
    ramUsage: 0,
    storageUsage: 0,
    networkMbps: 0
  };

  document.getElementById("monCpuVal").textContent = `${res.cpuUsage}%`;
  document.getElementById("monCpuBar").style.width = `${res.cpuUsage}%`;
  document.getElementById("monRamVal").textContent = `${res.ramUsage}%`;
  document.getElementById("monRamBar").style.width = `${res.ramUsage}%`;
  document.getElementById("monStorageVal").textContent = `${res.storageUsage}%`;
  document.getElementById("monStorageBar").style.width = `${res.storageUsage}%`;
  document.getElementById("monNetVal").textContent = `${res.networkMbps} Mbps`;
  document.getElementById("monStatusBadge").innerHTML = getStatusBadge(res.status);

  // Line Chart: Simulated 6-point time series ending at current metrics
  const labels = ["10m ago", "8m ago", "6m ago", "4m ago", "2m ago", "Now"];
  const cpuSeries = res.status === "Running"
    ? [Math.max(5, res.cpuUsage - 10), Math.max(5, res.cpuUsage - 4), Math.min(98, res.cpuUsage + 5), Math.max(5, res.cpuUsage - 2), Math.min(98, res.cpuUsage + 3), res.cpuUsage]
    : [0, 0, 0, 0, 0, res.cpuUsage];
  const ramSeries = res.status === "Running"
    ? [Math.max(5, res.ramUsage - 6), Math.max(5, res.ramUsage - 3), Math.min(98, res.ramUsage + 2), res.ramUsage, Math.min(98, res.ramUsage + 1), res.ramUsage]
    : [0, 0, 0, 0, 0, res.ramUsage];

  const lineCtx = document.getElementById("monitoringLineChart").getContext("2d");
  if (charts.monitorLine) charts.monitorLine.destroy();
  charts.monitorLine = new Chart(lineCtx, {
    type: "line",
    data: {
      labels,
      datasets: [
        { label: "CPU %", data: cpuSeries, borderColor: "#2563eb", backgroundColor: "rgba(37,99,235,0.1)", fill: true, tension: 0.3 },
        { label: "RAM %", data: ramSeries, borderColor: "#0ea5e9", backgroundColor: "rgba(14,165,233,0.08)", fill: true, tension: 0.3 }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: { y: { beginAtZero: true, max: 100 } }
    }
  });

  // Bar Chart: Current Breakdown
  const barCtx = document.getElementById("monitoringBarChart").getContext("2d");
  if (charts.monitorBar) charts.monitorBar.destroy();
  charts.monitorBar = new Chart(barCtx, {
    type: "bar",
    data: {
      labels: ["CPU (%)", "RAM (%)", "Storage (%)", "Network (Mbps)"],
      datasets: [{
        label: res.id,
        data: [res.cpuUsage, res.ramUsage, res.storageUsage, res.networkMbps],
        backgroundColor: ["#2563eb", "#0ea5e9", "#f59e0b", "#10b981"],
        borderRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true, max: 120 } }
    }
  });
}

// ============================================================================
// MODULE 7: QUOTA MANAGEMENT (ADMIN ONLY)
// ============================================================================

function initQuotaEvents() {
  document.getElementById("quotaForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const userId = document.getElementById("quotaUserId").value;
    const user = appState.users.find((u) => u.id === userId);
    if (!user) return showInlineError("quotaFormError", "User not found.");

    const cpu = Number(document.getElementById("quotaCpuInput").value);
    const ram = Number(document.getElementById("quotaRamInput").value);
    const storage = Number(document.getElementById("quotaStorageInput").value);

    if (cpu < 1 || ram < 1 || storage < 10) {
      return showInlineError("quotaFormError", "Invalid quota values.");
    }

    // Prevent total assigned quotas from exceeding physical cluster capacity
    const otherCpu = appState.users.filter((u) => u.id !== userId).reduce((s, u) => s + u.quota.cpu, 0);
    const otherRam = appState.users.filter((u) => u.id !== userId).reduce((s, u) => s + u.quota.ram, 0);
    const otherStorage = appState.users.filter((u) => u.id !== userId).reduce((s, u) => s + u.quota.storage, 0);

    if (
      otherCpu + cpu > SYSTEM_CAPACITY.totalCpu ||
      otherRam + ram > SYSTEM_CAPACITY.totalRam ||
      otherStorage + storage > SYSTEM_CAPACITY.totalStorage
    ) {
      return showInlineError("quotaFormError", "Insufficient available resources.");
    }

    user.quota = { cpu, ram, storage };
    saveAppState(appState);
    bootstrap.Modal.getInstance(document.getElementById("quotaModal")).hide();
    renderQuotaView();
    showToast(`Quota updated for ${user.name}.`);
  });
}

function renderQuotaView() {
  const standardUsers = appState.users.filter((u) => u.role !== "admin");
  const totalAssignedCpu = standardUsers.reduce((s, u) => s + u.quota.cpu, 0);
  const totalAssignedRam = standardUsers.reduce((s, u) => s + u.quota.ram, 0);
  const totalAssignedStorage = standardUsers.reduce((s, u) => s + u.quota.storage, 0);

  document.getElementById("quotaSystemRemainingText").textContent =
    `Unallocated Cluster Pool: ${SYSTEM_CAPACITY.totalCpu - totalAssignedCpu} CPU | ${SYSTEM_CAPACITY.totalRam - totalAssignedRam} GB RAM | ${SYSTEM_CAPACITY.totalStorage - totalAssignedStorage} GB Storage`;

  document.getElementById("quotaTableBody").innerHTML = standardUsers.map((u) => {
    const used = getUserUsage(u.id);
    const remCpu = Math.max(0, u.quota.cpu - used.cpu);
    const remRam = Math.max(0, u.quota.ram - used.ram);
    const remStorage = Math.max(0, u.quota.storage - used.storage);

    return `
      <tr>
        <td>
          <div class="fw-semibold">${escapeHtml(u.name)}</div>
          <div class="small text-muted">${escapeHtml(u.email)}</div>
        </td>
        <td>${u.quota.cpu} Cores</td>
        <td>${u.quota.ram} GB</td>
        <td>${u.quota.storage} GB</td>
        <td class="small">${used.cpu} CPU &bull; ${used.ram} GB &bull; ${used.storage} GB</td>
        <td class="small text-success fw-semibold">${remCpu} CPU &bull; ${remRam} GB &bull; ${remStorage} GB</td>
        <td class="text-end">
          <button class="btn btn-outline-primary btn-sm" data-action="edit-quota" data-id="${escapeHtml(u.id)}">
            <i class="bi bi-sliders me-1"></i> Edit Quota
          </button>
        </td>
      </tr>
    `;
  }).join("");
}

function openQuotaModal(userId) {
  const user = appState.users.find((u) => u.id === userId);
  if (!user) return;
  showInlineError("quotaFormError", "");
  document.getElementById("quotaUserId").value = user.id;
  document.getElementById("quotaUserLabel").textContent = `${user.name} (${user.role.toUpperCase()})`;
  document.getElementById("quotaCpuInput").value = user.quota.cpu;
  document.getElementById("quotaRamInput").value = user.quota.ram;
  document.getElementById("quotaStorageInput").value = user.quota.storage;
  new bootstrap.Modal(document.getElementById("quotaModal")).show();
}

// ============================================================================
// MODULE 8: ADMIN REPORTS & USER MANAGEMENT (DFD 5.0)
// ============================================================================

function initReportsEvents() {
  document.getElementById("applyReportFilterBtn").addEventListener("click", renderReportsView);
  document.getElementById("exportReportCsvBtn").addEventListener("click", exportReportCsv);
}

function renderReportsView() {
  const startDate = document.getElementById("reportStartDate").value;
  const endDate = document.getElementById("reportEndDate").value;

  const filteredLogs = appState.usageLogs.filter((log) => {
    if (startDate && log.date < startDate) return false;
    if (endDate && log.date > endDate) return false;
    return true;
  });

  // Date-based Usage Chart
  const dateCtx = document.getElementById("reportDateChart").getContext("2d");
  if (charts.reportDate) charts.reportDate.destroy();
  charts.reportDate = new Chart(dateCtx, {
    type: "line",
    data: {
      labels: filteredLogs.map((l) => l.date),
      datasets: [
        { label: "Avg CPU %", data: filteredLogs.map((l) => l.cpuAvg), borderColor: "#2563eb", tension: 0.3 },
        { label: "Avg RAM %", data: filteredLogs.map((l) => l.ramAvg), borderColor: "#10b981", tension: 0.3 }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: { y: { beginAtZero: true, max: 100 } }
    }
  });

  // Storage Utilization Chart
  const storCtx = document.getElementById("reportStorageChart").getContext("2d");
  if (charts.reportStorage) charts.reportStorage.destroy();
  charts.reportStorage = new Chart(storCtx, {
    type: "bar",
    data: {
      labels: appState.storages.map((s) => s.name),
      datasets: [
        { label: "Used (GB)", data: appState.storages.map((s) => s.used), backgroundColor: "#f59e0b" },
        { label: "Free (GB)", data: appState.storages.map((s) => Math.max(0, s.capacity - s.used)), backgroundColor: "#e2e8f0" }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } }
    }
  });

  // Resource Usage Report Table
  document.getElementById("reportResourceTableBody").innerHTML = appState.resources.map((r) => `
    <tr>
      <td><strong>${escapeHtml(r.id)}</strong> <span class="text-muted small">${escapeHtml(r.name)}</span></td>
      <td>${r.cpuUsage}%</td>
      <td>${r.ramUsage}%</td>
      <td>${r.storageUsage}%</td>
      <td>${getStatusBadge(r.status)}</td>
    </tr>
  `).join("");

  // User Resource Report Table
  document.getElementById("reportUserTableBody").innerHTML = appState.users.map((u) => {
    const used = getUserUsage(u.id);
    return `
      <tr>
        <td>${escapeHtml(u.name)}</td>
        <td>${used.count}</td>
        <td>${used.cpu} / ${u.quota.cpu}</td>
        <td>${used.ram} / ${u.quota.ram} GB</td>
        <td>${used.storage} / ${u.quota.storage} GB</td>
      </tr>
    `;
  }).join("");
}

function exportReportCsv() {
  const rows = [
    ["Resource ID", "Name", "Type", "CPU", "RAM (GB)", "Storage (GB)", "Status", "CPU Usage %", "RAM Usage %"]
  ];
  appState.resources.forEach((r) => {
    rows.push([r.id, r.name, r.type, r.cpu, r.ram, r.storage, r.status, r.cpuUsage, r.ramUsage]);
  });
  const csvContent = rows.map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `crms_usage_report_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast("CSV report exported successfully.");
}

function renderUsersView() {
  const currentUser = getCurrentUser();
  document.getElementById("usersTableBody").innerHTML = appState.users.map((u) => `
    <tr>
      <td class="fw-semibold text-primary">${escapeHtml(u.id)}</td>
      <td>${escapeHtml(u.name)}</td>
      <td>${escapeHtml(u.email)}</td>
      <td><span class="badge ${u.role === "admin" ? "bg-danger-subtle text-danger" : "bg-primary-subtle text-primary"}">${u.role.toUpperCase()}</span></td>
      <td><span class="badge ${u.status === "Active" ? "bg-success-subtle text-success" : "bg-secondary-subtle text-secondary"}">${escapeHtml(u.status)}</span></td>
      <td class="small text-muted">${escapeHtml(u.createdAt)}</td>
      <td class="text-end">
        ${u.id !== currentUser.id ? `
          <button class="btn btn-outline-secondary btn-sm" data-action="toggle-user-status" data-id="${escapeHtml(u.id)}">
            ${u.status === "Active" ? "Disable" : "Enable"}
          </button>
        ` : '<span class="small text-muted">Current Admin</span>'}
      </td>
    </tr>
  `).join("");
}

// ============================================================================
// SETTINGS VIEW
// ============================================================================

function renderSettingsView() {
  const user = getCurrentUser();
  document.getElementById("settingsName").value = user.name;
  document.getElementById("settingsEmail").value = user.email;
  document.getElementById("settingsNewPassword").value = "";
}

function initSettingsEvents() {
  document.getElementById("settingsProfileForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const user = getCurrentUser();
    const newName = document.getElementById("settingsName").value.trim();
    const newPass = document.getElementById("settingsNewPassword").value;

    if (!newName) return showToast("Name cannot be empty.", "danger");
    if (newPass && newPass.length < 6) {
      return showToast("New password must be at least 6 characters.", "danger");
    }

    user.name = newName;
    if (newPass) user.password = newPass;
    saveAppState(appState);
    document.getElementById("topbarUserName").textContent = user.name;
    document.getElementById("settingsNewPassword").value = "";
    showToast("Profile settings saved.");
  });
}

// ============================================================================
// INITIALIZATION & EVENT DELEGATION
// ============================================================================

document.addEventListener("DOMContentLoaded", async () => {
  // Attach all UI event listeners immediately so buttons always respond
  initAuthEvents();
  initResourceEvents();
  initStorageEvents();
  initMonitoringEvents();
  initQuotaEvents();
  initReportsEvents();
  initSettingsEvents();
  initJobsAndFilesEvents();

  const loaded = await loadAppState();
  if (loaded) {
    appState = loaded;
  } else {
    showToast("Cannot connect to PostgreSQL backend (/api/state).", "danger");
  }

  // Sidebar & Quick Navigation Links
  document.querySelectorAll(".sidebar-link[data-view]").forEach((link) => {
    link.addEventListener("click", () => navigateTo(link.getAttribute("data-view")));
  });
  document.addEventListener("click", (e) => {
    const navBtn = e.target.closest("[data-nav]");
    if (navBtn) {
      navigateTo(navBtn.getAttribute("data-nav"));
      return;
    }
    const actionBtn = e.target.closest("[data-action]");
    if (!actionBtn) return;

    const action = actionBtn.getAttribute("data-action");
    const id = actionBtn.getAttribute("data-id");

    if (action === "view-res") openViewResourceModal(id);
    else if (action === "jobs-res") openVmJobsModal(id);
    else if (action === "edit-res") openEditResourceModal(id);
    else if (action === "files-storage") openStorageFilesModal(id);
    else if (action === "delete-res") requestDeleteResource(id);
    else if (action === "edit-storage") openStorageModal(id);
    else if (action === "delete-storage") requestDeleteStorage(id);
    else if (action === "edit-quota") openQuotaModal(id);
    else if (action === "toggle-user-status") {
      const targetUser = appState.users.find((u) => u.id === id);
      if (targetUser) {
        targetUser.status = targetUser.status === "Active" ? "Disabled" : "Active";
        saveAppState(appState);
        renderUsersView();
        showToast(`User ${targetUser.name} is now ${targetUser.status}.`);
      }
    }
  });

  // Mobile sidebar toggle
  const sidebar = document.getElementById("sidebar");
  const backdrop = document.getElementById("sidebarBackdrop");
  document.getElementById("mobileMenuBtn").addEventListener("click", () => {
    sidebar.classList.toggle("open");
    backdrop.classList.toggle("show");
  });
  backdrop.addEventListener("click", () => {
    sidebar.classList.remove("open");
    backdrop.classList.remove("show");
  });

  // Restore session if user is already logged in
  if (getCurrentUser()) {
    enterApp();
  }
});

// ============================================================================
// CLOUD FILE UPLOAD (POSTGRESQL) & VM WORKLOAD JOBS
// ============================================================================

const JOB_PRESETS = {
  web: { label: "Web App Hosting", cpu: 15, ram: 12, net: 18 },
  etl: { label: "Data Processing / ETL", cpu: 35, ram: 28, net: 10 },
  ml: { label: "ML Model Training", cpu: 55, ram: 42, net: 25 },
  backup: { label: "Database Backup", cpu: 20, ram: 15, net: 40 }
};

function recalculateResourceTelemetry(res) {
  if (res.status !== "Running") {
    res.cpuUsage = 0;
    res.ramUsage = 0;
    res.networkMbps = 0;
    return;
  }
  const jobs = Array.isArray(res.activeJobs) ? res.activeJobs : [];
  const baseCpu = 18;
  const baseRam = 22;
  const baseNet = 8;
  res.cpuUsage = Math.min(98, baseCpu + jobs.reduce((s, j) => s + j.cpu, 0));
  res.ramUsage = Math.min(98, baseRam + jobs.reduce((s, j) => s + j.ram, 0));
  res.networkMbps = Math.min(150, baseNet + jobs.reduce((s, j) => s + j.net, 0));
}

function openVmJobsModal(resourceId) {
  const res = appState.resources.find((r) => r.id === resourceId);
  if (!res) return showToast("Resource not found.", "danger");
  showInlineError("vmJobsError", "");
  document.getElementById("jobsResourceId").value = res.id;
  document.getElementById("vmJobsTitle").textContent = `Workload Jobs — ${res.id} (${res.name})`;
  renderVmJobsList(res);
  new bootstrap.Modal(document.getElementById("vmJobsModal")).show();
}

function renderVmJobsList(res) {
  const jobs = Array.isArray(res.activeJobs) ? res.activeJobs : [];
  const listEl = document.getElementById("vmActiveJobsList");
  if (!jobs.length) {
    listEl.innerHTML = '<div class="text-muted py-2">No active workload jobs running on this resource.</div>';
    return;
  }
  listEl.innerHTML = jobs.map((j, idx) => `
    <div class="d-flex justify-content-between align-items-center border rounded p-2 mb-2">
      <div>
        <div class="fw-semibold">${escapeHtml(j.label)}</div>
        <div class="text-muted" style="font-size:0.75rem;">+${j.cpu}% CPU &bull; +${j.ram}% RAM &bull; +${j.net} Mbps</div>
      </div>
      <button type="button" class="btn btn-outline-danger btn-sm" onclick="stopVmJob('${escapeHtml(res.id)}', ${idx})">
        Stop
      </button>
    </div>
  `).join("");
}

window.stopVmJob = function(resourceId, jobIdx) {
  const res = appState.resources.find((r) => r.id === resourceId);
  if (!res || !Array.isArray(res.activeJobs)) return;
  res.activeJobs.splice(jobIdx, 1);
  recalculateResourceTelemetry(res);
  saveAppState(appState);
  renderVmJobsList(res);
  if (currentView === "monitoring") updateMonitoringCharts();
  if (currentView === "dashboard") renderDashboard();
  showToast("Workload job stopped.");
};

async function openStorageFilesModal(storageId) {
  const vol = appState.storages.find((v) => v.id === storageId);
  if (!vol) return showToast("Storage volume not found.", "danger");
  showInlineError("storageFilesError", "");
  document.getElementById("filesStorageId").value = vol.id;
  document.getElementById("cloudFileInput").value = "";
  document.getElementById("storageFilesTitle").textContent = `Cloud Files — ${vol.id} (${vol.name})`;
  await refreshStorageFilesList(vol.id);
  new bootstrap.Modal(document.getElementById("storageFilesModal")).show();
}

async function refreshStorageFilesList(storageId) {
  const tbody = document.getElementById("storageFilesTableBody");
  tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-3">Loading files from PostgreSQL...</td></tr>';
  try {
    const res = await fetch(`/api/files?storage_id=${encodeURIComponent(storageId)}`, { cache: "no-store" });
    const data = await res.json();
    const files = data.files || [];
    if (!files.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-3">No files or photos uploaded to this volume yet.</td></tr>';
      return;
    }
    tbody.innerHTML = files.map((f) => {
      const isImg = (f.content_type || "").startsWith("image/");
      const sizeKb = Math.max(1, Math.round(f.size_bytes / 1024));
      return `
        <tr>
          <td>
            ${isImg ? `<img src="/api/files/${f.id}" alt="" style="width:32px;height:32px;object-fit:cover;border-radius:4px;margin-right:8px;">` : '<i class="bi bi-file-earmark me-2 text-secondary"></i>'}
            <span class="fw-medium">${escapeHtml(f.filename)}</span>
          </td>
          <td class="small text-muted">${escapeHtml(f.content_type)}</td>
          <td class="small">${sizeKb} KB</td>
          <td class="small text-muted">${escapeHtml(f.uploaded_at || "")}</td>
          <td class="text-end text-nowrap">
            <a href="/api/files/${f.id}" target="_blank" class="btn btn-outline-primary btn-sm me-1">Open</a>
            <button type="button" class="btn btn-outline-danger btn-sm" onclick="deleteCloudFile(${f.id}, '${escapeHtml(storageId)}', ${f.size_bytes})">Delete</button>
          </td>
        </tr>
      `;
    }).join("");
  } catch (err) {
    tbody.innerHTML = '<tr><td colspan="5" class="text-center text-danger py-3">Failed to load files.</td></tr>';
  }
}

window.deleteCloudFile = async function(fileId, storageId, sizeBytes) {
  try {
    await fetch(`/api/files/${fileId}`, { method: "DELETE" });
    const vol = appState.storages.find((v) => v.id === storageId);
    if (vol) {
      const footprintGb = Math.max(0.5, Number((sizeBytes / (1024 * 1024)).toFixed(2)));
      vol.used = Math.max(0, Number((Number(vol.used) - footprintGb).toFixed(2)));
      saveAppState(appState);
      renderStorageView();
    }
    await refreshStorageFilesList(storageId);
    showToast("File deleted from cloud storage.");
  } catch (err) {
    showToast("Failed to delete file.", "danger");
  }
};

function initJobsAndFilesEvents() {
  document.getElementById("startVmJobBtn").addEventListener("click", () => {
    const resId = document.getElementById("jobsResourceId").value;
    const res = appState.resources.find((r) => r.id === resId);
    if (!res) return;
    if (res.status !== "Running") {
      return showInlineError("vmJobsError", "Cannot run job: resource must be Running.");
    }
    const preset = JOB_PRESETS[document.getElementById("vmJobPresetSelect").value];
    if (!Array.isArray(res.activeJobs)) res.activeJobs = [];
    res.activeJobs.push({ ...preset });
    recalculateResourceTelemetry(res);
    saveAppState(appState);
    showInlineError("vmJobsError", "");
    renderVmJobsList(res);
    if (currentView === "monitoring") updateMonitoringCharts();
    if (currentView === "dashboard") renderDashboard();
    showToast(`Started "${preset.label}" on ${res.id}.`);
  });

  document.getElementById("uploadCloudFileBtn").addEventListener("click", () => {
    const storageId = document.getElementById("filesStorageId").value;
    const vol = appState.storages.find((v) => v.id === storageId);
    const input = document.getElementById("cloudFileInput");
    const file = input.files[0];
    if (!vol) return;
    if (!file) return showInlineError("storageFilesError", "Please select a file or photo to upload.");

    const footprintGb = Math.max(0.5, Number((file.size / (1024 * 1024)).toFixed(2)));
    if (Number(vol.used) + footprintGb > Number(vol.capacity)) {
      return showInlineError("storageFilesError", "Storage capacity exceeded.");
    }

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const resp = await fetch("/api/files", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            storage_id: vol.id,
            owner_id: getCurrentUser().id,
            filename: file.name,
            content_type: file.type || "application/octet-stream",
            data_base64: reader.result
          })
        });
        if (!resp.ok) throw new Error("Upload failed");
        vol.used = Number((Number(vol.used) + footprintGb).toFixed(2));
        await saveAppState(appState);
        input.value = "";
        showInlineError("storageFilesError", "");
        renderStorageView();
        await refreshStorageFilesList(vol.id);
        showToast(`Uploaded "${file.name}" to PostgreSQL storage.`);
      } catch (err) {
        showInlineError("storageFilesError", "Failed to upload file to PostgreSQL.");
      }
    };
    reader.readAsDataURL(file);
  });
}
