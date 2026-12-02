/**
 * ============================================================================
 * Cloud Resource Management System (CRMS) - PostgreSQL API Client
 * ============================================================================
 * Contains zero hardcoded user/resource data and zero localStorage usage.
 * All state is fetched from and persisted to PostgreSQL via /api/state.
 */

// Total physical / hypervisor cluster capacity available for allocation
const SYSTEM_CAPACITY = {
  totalCpu: 512,       // Total vCPU cores in cluster
  totalRam: 2048,      // Total RAM in GB
  totalStorage: 960000  // Total Storage in GB (2 TB)
};

/**
 * Empty state structure used only before the initial /api/state fetch resolves.
 */
function createEmptyState() {
  return {
    currentUserId: null,
    nextResourceSeq: 1001,
    nextStorageSeq: 2001,
    nextUserSeq: 1,
    users: [],
    resources: [],
    storages: [],
    usageLogs: []
  };
}

/**
 * Always fetches application state directly from PostgreSQL via /api/state.
 */
async function loadAppState() {
  try {
    const res = await fetch("/api/state", { cache: "no-store" });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const parsed = await res.json();
    if (!parsed || !Array.isArray(parsed.users) || !Array.isArray(parsed.resources)) {
      throw new Error("Invalid state payload returned from PostgreSQL.");
    }
    return parsed;
  } catch (err) {
    console.error("Failed to fetch state from PostgreSQL:", err);
    return null;
  }
}

/**
 * Persists application state directly to PostgreSQL via /api/state.
 */
async function saveAppState(state) {
  try {
    const res = await fetch("/api/state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(state)
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return true;
  } catch (err) {
    console.error("Failed to save state to PostgreSQL:", err);
    return false;
  }
}
