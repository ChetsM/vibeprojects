const STORAGE_KEY = "routeflow-pharmacy-state-v1";
const PHARMACY_HUB = { x: 120, y: 320, name: "Central Pharmacy" };

const drivers = [
  { id: "drv-1", name: "Maya Brooks", color: "#0f766e", phone: "(201) 555-0143", startTime: "09:00" },
  { id: "drv-2", name: "Jordan Patel", color: "#d97706", phone: "(973) 555-0170", startTime: "09:15" },
  { id: "drv-3", name: "Luis Romero", color: "#2563eb", phone: "(551) 555-0132", startTime: "10:00" }
];

const sampleDeliveries = [
  ["Harper Lee - RX1001", "18 Hudson Ave, Jersey City, NJ", "urgent", "14:00", 5, "Needs signature", "drv-1"],
  ["Tariq Ahmad - RX1002", "152 Park St, Bloomfield, NJ", "routine", "15:30", 6, "Call on arrival", "drv-2"],
  ["Rosa Kim - RX1003", "9 River Rd, Edgewater, NJ", "cold-chain", "13:15", 7, "Keep refrigerated", "drv-1"],
  ["Emma Price - RX1004", "244 Orange St, Newark, NJ", "routine", "16:30", 5, "Front desk dropoff", "drv-2"],
  ["Miguel Santos - RX1005", "775 Broad Ave, Ridgefield, NJ", "urgent", "12:45", 4, "Leave with caregiver", "drv-3"],
  ["Priya Shah - RX1006", "62 Summit Ave, Hackensack, NJ", "routine", "17:00", 5, "Ring twice", "drv-3"]
];

const state = loadState();

const form = document.getElementById("deliveryForm");
const driverCards = document.getElementById("driverCards");
const pendingManifestTable = document.getElementById("pendingManifestTable");
const deliveredManifestTable = document.getElementById("deliveredManifestTable");
const statsGrid = document.getElementById("statsGrid");
const routeMap = document.getElementById("routeMap");
const legend = document.getElementById("legend");
const optimizeBtn = document.getElementById("optimizeBtn");
const loadSampleBtn = document.getElementById("loadSampleBtn");
const emptyStateTemplate = document.getElementById("emptyStateTemplate");
const parseLabelBtn = document.getElementById("parseLabelBtn");
const plannerDriverSelect = document.getElementById("plannerDriverId");
const plannerEndTime = document.getElementById("plannerEndTime");
const planDriverBtn = document.getElementById("planDriverBtn");
const plannerPrompt = document.getElementById("plannerPrompt");
const captureManifestTable = document.getElementById("captureManifestTable");
const navTabs = Array.from(document.querySelectorAll(".nav-tab"));
const viewSections = Array.from(document.querySelectorAll(".view-section"));
const roleButtons = Array.from(document.querySelectorAll(".role-btn"));
const driverContextLabel = document.getElementById("driverContextLabel");
const activeDriverId = document.getElementById("activeDriverId");
const trackingDriverTitle = document.getElementById("trackingDriverTitle");
const sidebarActions = document.querySelector(".sidebar-actions");
const plannerSelectionList = document.getElementById("plannerSelectionList");
const plannerAssignedList = document.getElementById("plannerAssignedList");

boot();

function boot() {
  populatePlannerDriverSelect();
  populateActiveDriverSelect();
  hydrateSessionDefaults();
  bindEvents();
  if (!state.deliveries.length) {
    hydrateSampleData();
  }
  optimizeAllRoutes();
  render();
}

function bindEvents() {
  form.addEventListener("submit", handleSubmit);
  parseLabelBtn.addEventListener("click", handleLabelParse);
  roleButtons.forEach((button) => {
    button.addEventListener("click", () => setRole(button.dataset.role));
  });
  navTabs.forEach((tab) => {
    tab.addEventListener("click", () => setActiveView(tab.dataset.view));
  });
  activeDriverId.addEventListener("change", () => {
    state.activeDriverId = activeDriverId.value;
    persistState();
    render();
  });
  plannerDriverSelect.addEventListener("change", () => {
    state.plannerSelections = getPlannerSelectedIds();
    persistState();
    render();
  });
  optimizeBtn.addEventListener("click", () => {
    state.plannerMessage = "";
    optimizeAllRoutes();
    render();
  });
  loadSampleBtn.addEventListener("click", () => {
    hydrateSampleData(true);
    state.plannerMessage = "";
    optimizeAllRoutes();
    render();
  });
  planDriverBtn.addEventListener("click", () => {
    planDriverDay(plannerDriverSelect.value, plannerEndTime.value);
    optimizeAllRoutes();
    render();
  });
}

function handleSubmit(event) {
  event.preventDefault();
  const data = new FormData(form);
  const delivery = createDelivery({
    patientName: data.get("patientName"),
    address: data.get("address"),
    priority: data.get("priority"),
    promisedTime: data.get("promisedTime"),
    serviceMinutes: Number(data.get("serviceMinutes")),
    notes: data.get("notes"),
    status: data.get("status")
  });
  state.deliveries.unshift(delivery);
  state.plannerMessage = "";
  optimizeAllRoutes();
  persistState();
  form.reset();
  document.getElementById("promisedTime").value = "15:00";
  document.getElementById("serviceMinutes").value = 6;
  render();
}

function populatePlannerDriverSelect() {
  plannerDriverSelect.innerHTML = drivers
    .map((driver) => `<option value="${driver.id}">${driver.name}</option>`)
    .join("");
}

function populateActiveDriverSelect() {
  activeDriverId.innerHTML = drivers
    .map((driver) => `<option value="${driver.id}">${driver.name}</option>`)
    .join("");
}

function hydrateSessionDefaults() {
  if (!state.currentRole) {
    state.currentRole = "dispatcher";
  }
  if (!state.activeDriverId) {
    state.activeDriverId = drivers[0].id;
  }
  if (!Array.isArray(state.plannerSelections)) {
    state.plannerSelections = [];
  }
  activeDriverId.value = state.activeDriverId;
}

function hydrateSampleData(reset = false) {
  if (reset) {
    state.deliveries = [];
  }
  if (state.deliveries.length && !reset) {
    return;
  }
  state.deliveries = sampleDeliveries.map(([patientName, address, priority, promisedTime, serviceMinutes, notes, driverId]) =>
    createDelivery({ patientName, address, priority, promisedTime, serviceMinutes, notes, driverId })
  );
  persistState();
}

function createDelivery({ patientName, address, priority, promisedTime, serviceMinutes, notes, status }) {
  const coords = pseudoGeocode(address);
  return {
    id: crypto.randomUUID(),
    patientName,
    address,
    priority,
    promisedTime,
    serviceMinutes,
    notes,
    driverId: null,
    coords,
    status: status || "pending",
    sequence: null,
    eta: null,
    distanceMiles: 0,
    completedAt: null
  };
}

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) {
    return { deliveries: [], plannerMessage: "", currentRole: "dispatcher", activeDriverId: drivers[0].id };
  }
  try {
    const parsed = JSON.parse(saved);
    return {
      deliveries: parsed.deliveries || [],
      plannerMessage: parsed.plannerMessage || "",
      currentRole: parsed.currentRole || "dispatcher",
      activeDriverId: parsed.activeDriverId || drivers[0].id,
      plannerSelections: parsed.plannerSelections || []
    };
  } catch {
    return { deliveries: [], plannerMessage: "", currentRole: "dispatcher", activeDriverId: drivers[0].id, plannerSelections: [] };
  }
}

function persistState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function optimizeAllRoutes() {
  const driverGroups = groupByDriver(state.deliveries);

  drivers.forEach((driver) => {
    const deliveries = driverGroups.get(driver.id) || [];
    if (!deliveries.length) {
      return;
    }

    const prioritized = prioritizeDeliveries(deliveries);

    const route = twoOpt(nearestNeighbor(PHARMACY_HUB, prioritized));
    let runningMinutes = timeToMinutes(driver.startTime);
    let previousPoint = PHARMACY_HUB;

    route.forEach((stop, index) => {
      const travelMiles = distanceMiles(previousPoint, stop.coords);
      const travelMinutes = Math.max(4, Math.round((travelMiles / 24) * 60));
      runningMinutes += travelMinutes;
      stop.eta = minutesToTime(runningMinutes);
      stop.distanceMiles = Number(travelMiles.toFixed(1));
      stop.sequence = index + 1;
      runningMinutes += stop.serviceMinutes;
      previousPoint = stop.coords;
    });
  });

  persistState();
}

function groupByDriver(deliveries) {
  const map = new Map();
  deliveries.forEach((delivery) => {
    if (!delivery.driverId) {
      delivery.sequence = null;
      delivery.eta = null;
      delivery.distanceMiles = 0;
      return;
    }
    if (!map.has(delivery.driverId)) {
      map.set(delivery.driverId, []);
    }
    map.get(delivery.driverId).push(delivery);
  });
  return map;
}

function nearestNeighbor(origin, stops) {
  const remaining = stops.slice();
  const route = [];
  let current = origin;

  while (remaining.length) {
    let bestIndex = 0;
    let bestDistance = Infinity;

    remaining.forEach((stop, index) => {
      const score = distanceMiles(current, stop.coords) - priorityBoost(stop.priority);
      if (score < bestDistance) {
        bestDistance = score;
        bestIndex = index;
      }
    });

    const [next] = remaining.splice(bestIndex, 1);
    route.push(next);
    current = next.coords;
  }

  return route;
}

function twoOpt(route) {
  if (route.length < 4) {
    return route;
  }

  let improved = true;
  let bestRoute = route.slice();

  while (improved) {
    improved = false;
    for (let i = 1; i < bestRoute.length - 2; i += 1) {
      for (let j = i + 1; j < bestRoute.length - 1; j += 1) {
        const candidate = bestRoute.slice();
        const swapped = candidate.slice(i, j + 1).reverse();
        candidate.splice(i, swapped.length, ...swapped);

        if (routeDistance(candidate) < routeDistance(bestRoute)) {
          bestRoute = candidate;
          improved = true;
        }
      }
    }
  }

  return bestRoute;
}

function routeDistance(route) {
  let total = distanceMiles(PHARMACY_HUB, route[0].coords);
  for (let index = 1; index < route.length; index += 1) {
    total += distanceMiles(route[index - 1].coords, route[index].coords);
  }
  return total;
}

function distanceMiles(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy) / 18;
}

function priorityRank(priority) {
  return { urgent: 0, "cold-chain": 1, routine: 2 }[priority];
}

function priorityBoost(priority) {
  return { urgent: 3.2, "cold-chain": 2.1, routine: 0 }[priority];
}

function timeToMinutes(value) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function minutesToTime(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function pseudoGeocode(address) {
  let seed = 0;
  for (let index = 0; index < address.length; index += 1) {
    seed = (seed * 31 + address.charCodeAt(index)) % 2147483647;
  }
  return {
    x: 260 + (seed % 650),
    y: 90 + (Math.floor(seed / 1000) % 430)
  };
}

function render() {
  renderRoleShell();
  renderLegend();
  renderStats();
  renderPlannerPrompt();
  renderPlannerSelection();
  renderPlannerAssigned();
  renderDriverCards();
  renderTrackingTables();
  renderCaptureQueue();
  renderMap();
}

function setActiveView(viewId) {
  navTabs.forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.view === viewId);
  });
  viewSections.forEach((section) => {
    section.classList.toggle("active", section.id === viewId);
  });
}

function setRole(role) {
  state.currentRole = role;
  if (role === "driver") {
    setActiveView("trackingView");
  } else if (!getVisibleTabs().some((tab) => tab.dataset.view === getCurrentViewId())) {
    setActiveView("captureView");
  }
  persistState();
  render();
}

function renderRoleShell() {
  roleButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.role === state.currentRole);
  });

  const isDriver = state.currentRole === "driver";
  driverContextLabel.classList.toggle("hidden", !isDriver);
  sidebarActions.classList.toggle("hidden", isDriver);

  navTabs.forEach((tab) => {
    const roles = (tab.dataset.roles || "").split(",");
    const visible = roles.includes(state.currentRole);
    tab.classList.toggle("hidden", !visible);
  });

  const currentView = getCurrentViewId();
  const visibleTabs = getVisibleTabs();
  if (!visibleTabs.some((tab) => tab.dataset.view === currentView)) {
    setActiveView(visibleTabs[0].dataset.view);
  }

  trackingDriverTitle.textContent = isDriver ? "My Route And Progress" : "Driver Workloads";
}

function getCurrentViewId() {
  const activeSection = viewSections.find((section) => section.classList.contains("active"));
  return activeSection ? activeSection.id : "captureView";
}

function getVisibleTabs() {
  return navTabs.filter((tab) => !tab.classList.contains("hidden"));
}

function renderLegend() {
  legend.innerHTML = drivers
    .map(
      (driver) => `
        <span class="legend-chip">
          <span class="swatch" style="background:${driver.color}"></span>
          ${driver.name}
        </span>
      `
    )
    .join("");
}

function renderStats() {
  const completed = state.deliveries.filter((delivery) => delivery.status === "delivered").length;
  const miles = state.deliveries.reduce((sum, delivery) => sum + (delivery.distanceMiles || 0), 0);
  const urgent = state.deliveries.filter((delivery) => delivery.priority === "urgent").length;
  const lateRisk = state.deliveries.filter((delivery) => delivery.eta && timeToMinutes(delivery.eta) > timeToMinutes(delivery.promisedTime)).length;
  const unassigned = state.deliveries.filter((delivery) => !delivery.driverId).length;

  statsGrid.innerHTML = [
    ["Total Stops", state.deliveries.length],
    ["Completed", completed],
    ["Route Miles", miles.toFixed(1)],
    ["Late Risk", lateRisk || 0],
    ["Urgent Orders", urgent],
    ["Unassigned", unassigned],
    ["Active Drivers", new Set(state.deliveries.filter((delivery) => delivery.driverId).map((delivery) => delivery.driverId)).size]
  ]
    .map(
      ([label, value]) => `
        <article class="stat-card">
          <p>${label}</p>
          <strong>${value}</strong>
        </article>
      `
    )
    .join("");
}

function renderPlannerPrompt() {
  if (state.plannerMessage) {
    plannerPrompt.innerHTML = state.plannerMessage;
    return;
  }

  const remaining = getRemainingDeliveries();
  if (!remaining.length) {
    plannerPrompt.innerHTML = `
      <div class="planner-note">
        All pending deliveries are assigned. You can still optimize routes or mark stops as completed.
      </div>
    `;
    return;
  }

  const urgentRemaining = remaining.filter((delivery) => delivery.priority === "urgent").length;
  plannerPrompt.innerHTML = `
    <div class="planner-note warn">
      ${remaining.length} deliveries are still waiting for assignment${urgentRemaining ? `, including ${urgentRemaining} urgent stop${urgentRemaining === 1 ? "" : "s"}` : ""}.
      Select a driver above to continue planning the day.
    </div>
  `;
}

function renderDriverCards() {
  if (!state.deliveries.length) {
    driverCards.innerHTML = emptyStateTemplate.innerHTML;
    return;
  }

  const relevantDrivers = state.currentRole === "driver"
    ? drivers.filter((driver) => driver.id === state.activeDriverId)
    : drivers;

  const markup = relevantDrivers
    .map((driver) => {
      const stops = state.deliveries
        .filter((delivery) => delivery.driverId === driver.id)
        .sort((a, b) => (a.sequence || 999) - (b.sequence || 999));
      const completed = stops.filter((stop) => stop.status === "delivered").length;
      const miles = stops.reduce((sum, stop) => sum + (stop.distanceMiles || 0), 0).toFixed(1);

      return `
        <article class="driver-card">
          <div class="driver-header">
            <div>
              <h3>${driver.name}</h3>
              <p>${driver.phone}</p>
            </div>
            <span class="pill route" style="background:${toAlpha(driver.color, 0.14)}; color:${driver.color}">
              ${stops.length ? `${completed}/${stops.length} delivered` : "No route yet"}
            </span>
          </div>
          <div class="driver-kpis">
            <span class="pill route">Stops ${stops.length}</span>
            <span class="pill route">Miles ${miles}</span>
            <span class="pill route">Shift ${driver.startTime}</span>
          </div>
        </article>
      `;
    })
    .join("");

  driverCards.innerHTML = markup;
}

function renderTrackingTables() {
  renderPendingManifest();
  renderDeliveredManifest();
}

function renderPendingManifest() {
  if (!state.deliveries.length) {
    pendingManifestTable.innerHTML = emptyStateTemplate.innerHTML;
    return;
  }

  const deliveries = getTrackingDeliveries()
    .filter((delivery) => delivery.status !== "delivered")
    .sort(sortManifest);

  if (!deliveries.length) {
    pendingManifestTable.innerHTML = `
      <div class="empty-state">
        <h3>No pending deliveries</h3>
        <p>Pending stops will appear here in their optimized delivery order.</p>
      </div>
    `;
    return;
  }

  pendingManifestTable.innerHTML = deliveries
    .map((delivery) => {
      const driver = drivers.find((item) => item.id === delivery.driverId);
      const isLateRisk = delivery.eta && timeToMinutes(delivery.eta) > timeToMinutes(delivery.promisedTime);
      const actionButtons = state.currentRole === "driver"
        ? `
            <button class="small-btn" data-action="start" data-id="${delivery.id}">Mark En Route</button>
            <button class="small-btn warn" data-action="deliver" data-id="${delivery.id}">Mark Delivered</button>
          `
        : `
            <button class="small-btn" data-action="start" data-id="${delivery.id}">Mark En Route</button>
            <button class="small-btn warn" data-action="deliver" data-id="${delivery.id}">Mark Delivered</button>
            <button class="small-btn ghost" data-action="remove" data-id="${delivery.id}">Remove Stop</button>
          `;
      return `
        <article class="manifest-row">
          <div class="manifest-meta">
            <div>
              <h3>#${delivery.sequence || "-"} ${delivery.patientName}</h3>
              <p>${delivery.address}</p>
            </div>
            <div>
              <span class="status-dot ${delivery.status}"></span>
              <span>${formatStatus(delivery.status)}</span>
            </div>
          </div>
          <div class="manifest-flags">
            <span class="pill ${delivery.priority}">${formatPriority(delivery.priority)}</span>
            <span class="pill ${driver ? "route" : "unassigned"}">${driver ? driver.name : "Unassigned"}</span>
            <span class="pill route">ETA ${delivery.eta || "--:--"}</span>
            <span class="pill route">Promise ${delivery.promisedTime}</span>
            ${isLateRisk ? '<span class="pill urgent">Late Risk</span>' : ""}
          </div>
          <p>${delivery.notes || "No special instructions."}</p>
          <div class="manifest-actions">
            ${actionButtons}
          </div>
        </article>
      `;
    })
    .join("");

  pendingManifestTable.querySelectorAll("button").forEach((button) => {
    button.addEventListener("click", () => handleManifestAction(button.dataset.action, button.dataset.id));
  });
}

function renderDeliveredManifest() {
  if (!state.deliveries.length) {
    deliveredManifestTable.innerHTML = emptyStateTemplate.innerHTML;
    return;
  }

  const deliveries = getTrackingDeliveries()
    .filter((delivery) => delivery.status === "delivered")
    .sort((a, b) => {
      if (a.completedAt && b.completedAt) {
        return a.completedAt.localeCompare(b.completedAt);
      }
      return (a.sequence || 999) - (b.sequence || 999);
    });

  if (!deliveries.length) {
    deliveredManifestTable.innerHTML = `
      <div class="empty-state">
        <h3>No delivered prescriptions yet</h3>
        <p>Completed deliveries will move here once the driver marks them delivered.</p>
      </div>
    `;
    return;
  }

  deliveredManifestTable.innerHTML = deliveries
    .map((delivery) => {
      const driver = drivers.find((item) => item.id === delivery.driverId);
      return `
        <article class="manifest-row">
          <div class="manifest-meta">
            <div>
              <h3>#${delivery.sequence || "-"} ${delivery.patientName}</h3>
              <p>${delivery.address}</p>
            </div>
            <div>
              <span class="status-dot delivered"></span>
              <span>Delivered</span>
            </div>
          </div>
          <div class="manifest-flags">
            <span class="pill ${delivery.priority}">${formatPriority(delivery.priority)}</span>
            <span class="pill ${driver ? "route" : "unassigned"}">${driver ? driver.name : "Unassigned"}</span>
            <span class="pill route">Completed ${formatCompletedAt(delivery.completedAt)}</span>
            <span class="pill route">Promised ${delivery.promisedTime}</span>
          </div>
          <p>${delivery.notes || "No special instructions."}</p>
        </article>
      `;
    })
    .join("");
}

function renderPlannerSelection() {
  const driverId = plannerDriverSelect.value;
  const selectedIds = new Set(state.plannerSelections || []);
  const deliveries = state.deliveries
    .filter((delivery) => delivery.status !== "delivered")
    .filter((delivery) => !delivery.driverId || delivery.driverId === driverId)
    .sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority) || timeToMinutes(a.promisedTime) - timeToMinutes(b.promisedTime));

  if (!deliveries.length) {
    plannerSelectionList.innerHTML = emptyStateTemplate.innerHTML;
    return;
  }

  plannerSelectionList.innerHTML = deliveries
    .map((delivery) => `
      <article class="planner-stop">
        <div class="planner-stop-selector">
          <input type="checkbox" data-delivery-select="${delivery.id}" ${selectedIds.has(delivery.id) || delivery.driverId === driverId ? "checked" : ""}>
          <div>
            <header>
              <div>
                <h3>${delivery.patientName}</h3>
                <p>${delivery.address}</p>
              </div>
              <span class="pill ${delivery.priority}">${formatPriority(delivery.priority)}</span>
            </header>
            <p>Promise ${delivery.promisedTime} - Service ${delivery.serviceMinutes} min${delivery.driverId === driverId ? " - Already on this driver" : ""}</p>
          </div>
        </div>
      </article>
    `)
    .join("");

  plannerSelectionList.querySelectorAll("[data-delivery-select]").forEach((checkbox) => {
    checkbox.addEventListener("change", () => {
      state.plannerSelections = getPlannerSelectedIds();
      persistState();
      renderPlannerAssigned();
    });
  });
}

function renderPlannerAssigned() {
  const driverId = plannerDriverSelect.value;
  const deliveries = state.deliveries
    .filter((delivery) => delivery.driverId === driverId)
    .sort((a, b) => (a.sequence || 999) - (b.sequence || 999));

  if (!deliveries.length) {
    plannerAssignedList.innerHTML = `
      <div class="empty-state">
        <h3>No allocated deliveries yet</h3>
        <p>Select pending prescriptions for this driver, then click plan to allocate and optimize them here.</p>
      </div>
    `;
    return;
  }

  plannerAssignedList.innerHTML = deliveries
    .map((delivery) => `
      <article class="planner-stop">
        <header>
          <div>
            <h3>#${delivery.sequence || "-"} ${delivery.patientName}</h3>
            <p>${delivery.address}</p>
          </div>
          <span class="pill route">ETA ${delivery.eta || "--:--"}</span>
        </header>
        <div class="manifest-flags">
          <span class="pill ${delivery.priority}">${formatPriority(delivery.priority)}</span>
          <span class="pill route">Promise ${delivery.promisedTime}</span>
          <span class="pill route">Miles ${delivery.distanceMiles || 0}</span>
        </div>
        <p>${delivery.notes || "No special instructions."}</p>
      </article>
    `)
    .join("");
}

function renderCaptureQueue() {
  if (!state.deliveries.length) {
    captureManifestTable.innerHTML = emptyStateTemplate.innerHTML;
    return;
  }

  const deliveries = state.deliveries
    .slice()
    .sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority) || timeToMinutes(a.promisedTime) - timeToMinutes(b.promisedTime));

  captureManifestTable.innerHTML = deliveries
    .map((delivery) => {
      const driver = drivers.find((item) => item.id === delivery.driverId);
      return `
        <article class="manifest-row">
          <div class="manifest-meta">
            <div>
              <h3>${delivery.patientName}</h3>
              <p>${delivery.address}</p>
            </div>
            <div>
              <span class="status-dot ${delivery.status}"></span>
              <span>${formatStatus(delivery.status)}</span>
            </div>
          </div>
          <div class="manifest-flags">
            <span class="pill ${delivery.priority}">${formatPriority(delivery.priority)}</span>
            <span class="pill ${driver ? "route" : "unassigned"}">${driver ? driver.name : "Waiting For Planning"}</span>
            <span class="pill route">Promise ${delivery.promisedTime}</span>
          </div>
          <p>${delivery.notes || "No special instructions."}</p>
        </article>
      `;
    })
    .join("");
}

function getTrackingDeliveries() {
  if (state.currentRole === "driver") {
    return state.deliveries.filter((delivery) => delivery.driverId === state.activeDriverId);
  }
  return state.deliveries.slice();
}

function handleManifestAction(action, id) {
  const delivery = state.deliveries.find((item) => item.id === id);
  if (!delivery) {
    return;
  }

  if (action === "start" && delivery.status === "pending") {
    delivery.status = "en-route";
  }

  if (action === "deliver") {
    delivery.status = "delivered";
    delivery.completedAt = new Date().toISOString();
  }

  if (action === "remove") {
    state.deliveries = state.deliveries.filter((item) => item.id !== id);
    state.plannerMessage = "";
    state.plannerSelections = (state.plannerSelections || []).filter((item) => item !== id);
    optimizeAllRoutes();
  }

  persistState();
  render();
}

function handleLabelParse() {
  const rawText = document.getElementById("labelText").value.trim();
  if (!rawText) {
    state.plannerMessage = `
      <div class="planner-note warn">
        Paste the scanned label text first, then RouteFlow will pull out the patient, address, priority, and promised time.
      </div>
    `;
    persistState();
    render();
    return;
  }

  const parsed = parseLabelText(rawText);
  if (parsed.patientName) {
    document.getElementById("patientName").value = parsed.patientName;
  }
  if (parsed.address) {
    document.getElementById("address").value = parsed.address;
  }
  if (parsed.priority) {
    document.getElementById("priority").value = parsed.priority;
  }
  if (parsed.promisedTime) {
    document.getElementById("promisedTime").value = parsed.promisedTime;
  }
  if (parsed.serviceMinutes) {
    document.getElementById("serviceMinutes").value = parsed.serviceMinutes;
  }
  if (parsed.notes) {
    document.getElementById("notes").value = parsed.notes;
  }

  state.plannerMessage = `
    <div class="planner-note">
      Label text was read into the form. Review the fields and save the delivery stop.
    </div>
  `;
  persistState();
  render();
}

function parseLabelText(text) {
  const normalized = text.replace(/\r/g, "");
  const lines = normalized.split("\n").map((line) => line.trim()).filter(Boolean);
  const data = {};

  lines.forEach((line) => {
    const lower = line.toLowerCase();
    if (lower.startsWith("patient:") || lower.startsWith("name:")) {
      data.patientName = line.split(":").slice(1).join(":").trim();
    }
    if (lower.startsWith("rx:") && data.patientName) {
      data.patientName = `${data.patientName} - RX${line.split(":").slice(1).join(":").trim()}`;
    }
    if (lower.startsWith("address:")) {
      data.address = line.split(":").slice(1).join(":").trim();
    }
    if (lower.startsWith("priority:")) {
      const value = line.split(":").slice(1).join(":").trim().toLowerCase();
      if (value.includes("urgent")) {
        data.priority = "urgent";
      } else if (value.includes("cold")) {
        data.priority = "cold-chain";
      } else {
        data.priority = "routine";
      }
    }
    if (lower.startsWith("promise:") || lower.startsWith("promised by:") || lower.startsWith("time:")) {
      const value = line.split(":").slice(1).join(":").trim();
      const timeMatch = value.match(/(\d{1,2}):(\d{2})/);
      if (timeMatch) {
        data.promisedTime = `${timeMatch[1].padStart(2, "0")}:${timeMatch[2]}`;
      }
    }
    if (lower.startsWith("notes:") || lower.startsWith("instructions:")) {
      data.notes = line.split(":").slice(1).join(":").trim();
    }
    if (lower.startsWith("service:")) {
      const numberMatch = line.match(/(\d+)/);
      if (numberMatch) {
        data.serviceMinutes = Number(numberMatch[1]);
      }
    }
  });

  if (!data.patientName && lines[0]) {
    data.patientName = lines[0];
  }

  if (!data.address) {
    const addressLine = lines.find((line) => /\d+/.test(line) && line.includes(","));
    if (addressLine) {
      data.address = addressLine;
    }
  }

  return data;
}

function planDriverDay(driverId, endTime) {
  const driver = drivers.find((item) => item.id === driverId);
  if (!driver) {
    return;
  }

  const selectedIds = new Set((state.plannerSelections || []).length ? state.plannerSelections : getPlannerSelectedIds());
  const alreadyAssigned = state.deliveries.filter((delivery) => delivery.driverId === driverId && delivery.status !== "delivered");
  const selectedPending = state.deliveries.filter((delivery) =>
    selectedIds.has(delivery.id) && delivery.status !== "delivered" && (!delivery.driverId || delivery.driverId === driverId)
  );
  const planningPool = prioritizeDeliveries([
    ...new Map([...alreadyAssigned, ...selectedPending].map((delivery) => [delivery.id, delivery])).values()
  ]);

  planningPool.forEach((delivery) => {
    delivery.driverId = null;
    delivery.sequence = null;
    delivery.eta = null;
    delivery.distanceMiles = 0;
  });

  let runningMinutes = timeToMinutes(driver.startTime);
  const endMinutes = timeToMinutes(endTime);
  let previousPoint = PHARMACY_HUB;
  let sequence = 1;
  const assigned = [];

  const optimizedCandidates = twoOpt(nearestNeighbor(PHARMACY_HUB, planningPool));
  const finalCandidates = prioritizeDeliveries(optimizedCandidates);

  finalCandidates.forEach((delivery) => {
    const travelMiles = distanceMiles(previousPoint, delivery.coords);
    const travelMinutes = Math.max(4, Math.round((travelMiles / 24) * 60));
    const arrival = runningMinutes + travelMinutes;
    const finish = arrival + delivery.serviceMinutes;

    if (finish <= endMinutes) {
      delivery.driverId = driverId;
      delivery.sequence = sequence;
      delivery.eta = minutesToTime(arrival);
      delivery.distanceMiles = Number(travelMiles.toFixed(1));
      previousPoint = delivery.coords;
      runningMinutes = finish;
      sequence += 1;
      assigned.push(delivery);
    }
  });

  optimizeAllRoutes();
  const remainingCount = getRemainingDeliveries().length;
  state.plannerSelections = [];
  state.plannerMessage = `
    <div class="planner-note">
      ${driver.name} was assigned ${assigned.length} stop${assigned.length === 1 ? "" : "s"} through ${endTime}.
    </div>
    ${
      remainingCount
        ? `<div class="planner-note warn">${remainingCount} deliveries still need coverage. Select another driver to continue assigning the remaining prescriptions.</div>`
        : `<div class="planner-note">No deliveries are left unassigned for today.</div>`
    }
  `;
  persistState();
}

function getRemainingDeliveries() {
  return state.deliveries.filter((delivery) => !delivery.driverId && delivery.status !== "delivered");
}

function getPlannerSelectedIds() {
  return Array.from(document.querySelectorAll("[data-delivery-select]:checked")).map((input) => input.getAttribute("data-delivery-select"));
}

function formatCompletedAt(value) {
  if (!value) {
    return "--:--";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function prioritizeDeliveries(deliveries) {
  return deliveries
    .slice()
    .sort((a, b) => {
      const priorityGap = priorityRank(a.priority) - priorityRank(b.priority);
      if (priorityGap !== 0) {
        return priorityGap;
      }
      return timeToMinutes(a.promisedTime) - timeToMinutes(b.promisedTime);
    });
}

function renderMap() {
  const width = 1000;
  const height = 640;
  const gridLines = [];

  for (let x = 80; x < width; x += 120) {
    gridLines.push(`<line x1="${x}" y1="20" x2="${x}" y2="${height - 20}" stroke="rgba(22,32,34,0.08)" stroke-width="1" />`);
  }
  for (let y = 40; y < height; y += 100) {
    gridLines.push(`<line x1="20" y1="${y}" x2="${width - 20}" y2="${y}" stroke="rgba(22,32,34,0.08)" stroke-width="1" />`);
  }

  const routes = drivers
    .map((driver) => {
      const stops = state.deliveries
        .filter((delivery) => delivery.driverId === driver.id)
        .sort((a, b) => (a.sequence || 999) - (b.sequence || 999));
      if (!stops.length) {
        return "";
      }

      const points = [PHARMACY_HUB, ...stops.map((stop) => stop.coords)];
      const polyline = points.map((point) => `${point.x},${point.y}`).join(" ");

      const markers = stops
        .map(
          (stop) => `
            <g>
              <circle cx="${stop.coords.x}" cy="${stop.coords.y}" r="18" fill="${driver.color}" />
              <circle cx="${stop.coords.x}" cy="${stop.coords.y}" r="12" fill="rgba(255,255,255,0.88)" />
              <text x="${stop.coords.x}" y="${stop.coords.y + 5}" text-anchor="middle" class="map-label">${stop.sequence}</text>
              <text x="${stop.coords.x + 24}" y="${stop.coords.y - 14}" class="map-caption">${escapeHtml(stop.patientName)}</text>
            </g>
          `
        )
        .join("");

      return `
        <polyline
          points="${polyline}"
          fill="none"
          stroke="${driver.color}"
          stroke-width="6"
          stroke-linecap="round"
          stroke-linejoin="round"
          opacity="0.8"
        />
        ${markers}
      `;
    })
    .join("");

  routeMap.innerHTML = `
    <rect x="0" y="0" width="${width}" height="${height}" fill="transparent"></rect>
    ${gridLines.join("")}
    <circle cx="${PHARMACY_HUB.x}" cy="${PHARMACY_HUB.y}" r="28" fill="#162022"></circle>
    <circle cx="${PHARMACY_HUB.x}" cy="${PHARMACY_HUB.y}" r="18" fill="#f7fffd"></circle>
    <text x="${PHARMACY_HUB.x}" y="${PHARMACY_HUB.y + 6}" text-anchor="middle" class="map-label">RX</text>
    <text x="${PHARMACY_HUB.x + 40}" y="${PHARMACY_HUB.y - 18}" class="map-label">${PHARMACY_HUB.name}</text>
    ${routes}
  `;
}

function sortManifest(a, b) {
  const statusOrder = { "en-route": 0, pending: 1, delivered: 2 };
  return statusOrder[a.status] - statusOrder[b.status] || (a.sequence || 999) - (b.sequence || 999);
}

function formatPriority(priority) {
  return priority === "cold-chain" ? "Cold Chain" : priority.charAt(0).toUpperCase() + priority.slice(1);
}

function formatStatus(status) {
  return status === "en-route" ? "En Route" : status.charAt(0).toUpperCase() + status.slice(1);
}

function toAlpha(hex, alpha) {
  const bigint = parseInt(hex.slice(1), 16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function escapeHtml(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
