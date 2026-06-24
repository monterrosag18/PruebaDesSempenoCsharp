const ADMIN_EMAIL = "admin@rental.local";
const ADMIN_CODE = "admin2026";
const SYSTEM_OWNER_EMAIL = "owner@rental.local";
const SYSTEM_GUEST_EMAIL = "guest@rental.local";

const roles = { Guest: 1, Owner: 2, Admin: 3 };
const imagePool = [
  "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1493809842364-78817add7ffb?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1560448204-603b3fc33ddc?auto=format&fit=crop&w=900&q=80"
];

const state = {
  users: [],
  session: null,
  publicProperties: [],
  allProperties: [],
  currentView: null
};

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0
});

document.addEventListener("DOMContentLoaded", async () => {
  bindPublicEvents();
  bindAuthEvents();

  try {
    await ensureWorkspaceData();
    await loadPublicCatalog();
    restoreSession();
  } catch (error) {
    console.error(error);
    showToast(error.message || "Unable to start the application");
  }
});

function bindPublicEvents() {
  document.getElementById("openLoginButton").addEventListener("click", openLogin);
  document.getElementById("heroLoginButton").addEventListener("click", openLogin);
  document.getElementById("openRegisterButton").addEventListener("click", openRegister);
  document.getElementById("heroSearchButton").addEventListener("click", () => {
    document.getElementById("catalogSection").scrollIntoView({ behavior: "smooth" });
  });
  document.getElementById("publicSearchForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    await loadPublicCatalog();
  });
}

function bindAuthEvents() {
  document.getElementById("loginForm").addEventListener("submit", signIn);
  document.getElementById("registerForm").addEventListener("submit", registerAccount);
  document.getElementById("logoutButton").addEventListener("click", signOut);
}

async function ensureWorkspaceData() {
  state.users = await api("/api/users");
  const admin = await ensureUser("Platform Admin", ADMIN_EMAIL, roles.Admin);
  const owner = await ensureUser("Primary Owner", SYSTEM_OWNER_EMAIL, roles.Owner);
  const guest = await ensureUser("Verified Guest", SYSTEM_GUEST_EMAIL, roles.Guest);

  if (kycName(guest.kycStatus) !== "Approved") {
    await api("/api/kyc/validate", {
      method: "POST",
      body: {
        userId: guest.id,
        firstName: "Verified",
        lastName: "Guest",
        documentNumber: `DOC-${guest.id.slice(0, 8)}`,
        birthDate: "1993-04-12",
        confidenceScore: 0.96
      }
    });
  }

  await ensureOwnerInventory(owner.id);
  state.users = await api("/api/users");
  return { admin, owner, guest };
}

async function ensureUser(fullName, email, role) {
  const existing = state.users.find((user) => user.email.toLowerCase() === email.toLowerCase());
  if (existing) return existing;

  const created = await api("/api/users", {
    method: "POST",
    body: { fullName, email, role }
  });
  state.users.push(created);
  return created;
}

async function ensureOwnerInventory(ownerId) {
  const properties = await api("/api/properties?city=Medellin&includeInactive=true");
  const ownerProperties = properties.filter((property) => property.ownerId === ownerId);
  const seed = [
    {
      title: "Poblado skyline apartment",
      description: "Modern furnished stay with balcony, workspace, and city views.",
      city: "Medellin",
      country: "Colombia",
      address: "El Poblado",
      pricePerNight: 250000
    },
    {
      title: "Laureles calm loft",
      description: "Quiet loft close to cafes, restaurants, and metro access.",
      city: "Medellin",
      country: "Colombia",
      address: "Laureles",
      pricePerNight: 180000
    },
    {
      title: "Envigado garden studio",
      description: "Compact residential studio for remote work and short stays.",
      city: "Medellin",
      country: "Colombia",
      address: "Envigado",
      pricePerNight: 165000
    }
  ];

  for (const item of seed) {
    if (ownerProperties.some((property) => property.title === item.title)) continue;
    await api("/api/properties", {
      method: "POST",
      body: { ownerId, ...item }
    });
  }
}

async function loadPublicCatalog() {
  const params = new URLSearchParams({
    city: document.getElementById("publicCityInput").value.trim(),
    checkInDate: document.getElementById("publicCheckInInput").value,
    checkOutDate: document.getElementById("publicCheckOutInput").value
  });
  state.publicProperties = await api(`/api/properties?${params}`);
  renderPublicCatalog();
}

function renderPublicCatalog() {
  const grid = document.getElementById("publicPropertyGrid");
  if (!state.publicProperties.length) {
    grid.innerHTML = emptyRow("No stays available", "Try a different city or date range.");
    return;
  }

  grid.innerHTML = state.publicProperties.map((property, index) => propertyCard(property, index, {
    primaryText: "Sign in to book",
    secondaryText: "Save later"
  })).join("");

  grid.querySelectorAll("[data-public-book]").forEach((button) => {
    button.addEventListener("click", () => {
      openLogin();
      document.getElementById("loginRoleInput").value = "Guest";
    });
  });
  grid.querySelectorAll("[data-public-save]").forEach((button) => {
    button.addEventListener("click", () => {
      openLogin();
      document.getElementById("loginRoleInput").value = "Guest";
    });
  });
}

function openLogin() {
  document.getElementById("loginDialog").showModal();
}

function openRegister() {
  document.getElementById("registerDialog").showModal();
}

async function signIn(event) {
  event.preventDefault();
  const email = document.getElementById("loginEmailInput").value.trim().toLowerCase();
  const role = document.getElementById("loginRoleInput").value;
  const code = document.getElementById("loginCodeInput").value.trim();
  const user = state.users.find((item) =>
    item.email.toLowerCase() === email && roleName(item.role) === role);

  if (!user) {
    showToast("Account not found for the selected role");
    return;
  }

  if (role === "Admin" && (email !== ADMIN_EMAIL || code !== ADMIN_CODE)) {
    showToast("Invalid admin credentials");
    return;
  }

  setSession(user);
  document.getElementById("loginDialog").close();
}

async function registerAccount(event) {
  event.preventDefault();
  const fullName = document.getElementById("registerNameInput").value.trim();
  const email = document.getElementById("registerEmailInput").value.trim().toLowerCase();
  const role = Number(document.getElementById("registerRoleInput").value);

  try {
    const user = await api("/api/users", {
      method: "POST",
      body: { fullName, email, role }
    });
    state.users.push(user);
    setSession(user);
    document.getElementById("registerDialog").close();
    showToast("Account created");
  } catch (error) {
    showToast(error.message);
  }
}

function restoreSession() {
  const sessionId = localStorage.getItem("rentalPlatformSessionId");
  const user = state.users.find((item) => item.id === sessionId);
  if (user) {
    setSession(user);
    return;
  }
  showPublic();
}

function setSession(user) {
  state.session = user;
  localStorage.setItem("rentalPlatformSessionId", user.id);
  showApp();
}

function signOut() {
  state.session = null;
  localStorage.removeItem("rentalPlatformSessionId");
  showPublic();
}

function showPublic() {
  document.getElementById("publicApp").classList.remove("hidden");
  document.getElementById("authApp").classList.add("hidden");
}

async function showApp() {
  document.getElementById("publicApp").classList.add("hidden");
  document.getElementById("authApp").classList.remove("hidden");
  await refreshAppData();
  configureRoleShell();
}

async function refreshAppData() {
  state.users = await api("/api/users");
  state.session = state.users.find((user) => user.id === state.session.id) || state.session;
  state.allProperties = await api("/api/properties?includeInactive=true");
}

function configureRoleShell() {
  const role = roleName(state.session.role);
  document.getElementById("appRoleTitle").textContent = `${role} workspace`;
  document.getElementById("appUserLabel").textContent = state.session.email;
  document.getElementById("appTitle").textContent = getRoleTitle(role);
  document.getElementById("appSubtitle").textContent = getRoleSubtitle(role);

  const nav = getNavigation(role);
  document.getElementById("appNav").innerHTML = nav.map((item, index) =>
    `<button type="button" class="${index === 0 ? "active" : ""}" data-route="${item.route}">${item.label}</button>`
  ).join("");

  document.querySelectorAll("#appNav button").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll("#appNav button").forEach((item) => item.classList.remove("active"));
      button.classList.add("active");
      renderRoute(button.dataset.route);
    });
  });

  renderRoute(nav[0].route);
}

function getNavigation(role) {
  if (role === "Guest") {
    return [
      { route: "guest-search", label: "Find stays" },
      { route: "guest-trips", label: "My trips" },
      { route: "guest-kyc", label: "KYC" },
      { route: "guest-activity", label: "Activity" }
    ];
  }

  if (role === "Owner") {
    return [
      { route: "owner-overview", label: "Dashboard" },
      { route: "owner-inventory", label: "Inventory" },
      { route: "owner-bookings", label: "Bookings" },
      { route: "owner-reports", label: "Reports" }
    ];
  }

  return [
    { route: "admin-overview", label: "Overview" },
    { route: "admin-users", label: "Users" },
    { route: "admin-properties", label: "Properties" },
    { route: "admin-defense", label: "Defense" }
  ];
}

async function renderRoute(route) {
  state.currentView = route;
  if (route === "guest-search") return renderGuestSearch();
  if (route === "guest-trips") return renderGuestTrips();
  if (route === "guest-kyc") return renderGuestKyc();
  if (route === "guest-activity") return renderGuestActivity();
  if (route === "owner-overview") return renderOwnerOverview();
  if (route === "owner-inventory") return renderOwnerInventory();
  if (route === "owner-bookings") return renderOwnerBookings();
  if (route === "owner-reports") return renderOwnerReports();
  if (route === "admin-overview") return renderAdminOverview();
  if (route === "admin-users") return renderAdminUsers();
  if (route === "admin-properties") return renderAdminProperties();
  if (route === "admin-defense") return renderAdminDefense();
}

async function renderGuestSearch() {
  const content = document.getElementById("appContent");
  content.innerHTML = `
    <section class="panel">
      <h2>Find available stays</h2>
      <form class="form-grid" id="guestSearchForm">
        <label>City<input id="guestCityInput" value="Medellin"></label>
        <label>Check-in<input id="guestCheckInInput" type="date" value="2026-07-01"></label>
        <label>Check-out<input id="guestCheckOutInput" type="date" value="2026-07-05"></label>
        <button type="submit">Search</button>
      </form>
    </section>
    <section class="section-block compact-block">
      <div class="property-grid" id="guestPropertyGrid"></div>
    </section>
  `;

  document.getElementById("guestSearchForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    await loadGuestSearchResults();
  });
  await loadGuestSearchResults();
}

async function loadGuestSearchResults() {
  const params = new URLSearchParams({
    city: document.getElementById("guestCityInput").value.trim(),
    checkInDate: document.getElementById("guestCheckInInput").value,
    checkOutDate: document.getElementById("guestCheckOutInput").value
  });
  const properties = await api(`/api/properties?${params}`);
  const grid = document.getElementById("guestPropertyGrid");
  grid.innerHTML = properties.length
    ? properties.map((property, index) => propertyCard(property, index, { primaryText: "Book", secondaryText: "Favorite" })).join("")
    : emptyRow("No stays available", "Try another date range.");

  grid.querySelectorAll("[data-public-book]").forEach((button) => {
    button.addEventListener("click", () => bookProperty(button.dataset.publicBook));
  });
  grid.querySelectorAll("[data-public-save]").forEach((button) => {
    button.addEventListener("click", () => saveFavorite(button.dataset.publicSave));
  });
}

async function bookProperty(propertyId) {
  const checkInDate = document.getElementById("guestCheckInInput").value;
  const checkOutDate = document.getElementById("guestCheckOutInput").value;
  try {
    const booking = await api("/api/bookings", {
      method: "POST",
      body: { propertyId, guestId: state.session.id, checkInDate, checkOutDate }
    });
    showToast(`Booking confirmed: ${money.format(booking.totalPrice)}`);
  } catch (error) {
    showToast(error.message);
  }
}

async function saveFavorite(propertyId) {
  try {
    await api("/api/favorites", {
      method: "POST",
      body: { userId: state.session.id, propertyId }
    });
    showToast("Property saved");
  } catch (error) {
    showToast(error.message);
  }
}

async function renderGuestTrips() {
  const bookings = await api(`/api/bookings/guest/${state.session.id}`);
  document.getElementById("appContent").innerHTML = `
    <section class="panel">
      <h2>My trips</h2>
      <div class="stack-list">
        ${bookings.length ? bookings.map(bookingRow).join("") : emptyRow("No bookings yet", "Search and book an available stay.")}
      </div>
    </section>
  `;
}

function renderGuestKyc() {
  document.getElementById("appContent").innerHTML = `
    <section class="two-col">
      <div class="panel">
        <h2>KYC validation</h2>
        <p>Current status: <strong>${kycName(state.session.kycStatus)}</strong></p>
        <form class="stack-form" id="kycForm">
          <label>First name<input id="kycFirstName" value="${escapeHtml(firstName(state.session.fullName))}" required></label>
          <label>Last name<input id="kycLastName" value="${escapeHtml(lastName(state.session.fullName))}" required></label>
          <label>Document number<input id="kycDocument" value="CC-${state.session.id.slice(0, 8)}" required></label>
          <label>Birth date<input id="kycBirthDate" type="date" value="1993-04-12" required></label>
          <label>Confidence score<input id="kycConfidence" type="number" min="0" max="1" step="0.01" value="0.96"></label>
          <button type="submit">Submit KYC</button>
        </form>
      </div>
      <div class="panel">
        <h2>Why this matters</h2>
        <div class="stack-list">
          ${infoRow("Risk barrier", "A guest cannot confirm a booking until KYC is approved.")}
          ${infoRow("Auditable provider", "The MVP stores provider name, confidence score, and final status.")}
          ${infoRow("Replaceable integration", "The simulated provider can later become OCR/AI without changing booking rules.")}
        </div>
      </div>
    </section>
  `;

  document.getElementById("kycForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    await api("/api/kyc/validate", {
      method: "POST",
      body: {
        userId: state.session.id,
        firstName: document.getElementById("kycFirstName").value.trim(),
        lastName: document.getElementById("kycLastName").value.trim(),
        documentNumber: document.getElementById("kycDocument").value.trim(),
        birthDate: document.getElementById("kycBirthDate").value,
        confidenceScore: Number(document.getElementById("kycConfidence").value)
      }
    });
    await refreshAppData();
    renderGuestKyc();
    showToast("KYC submitted");
  });
}

async function renderGuestActivity() {
  const [favorites, notifications] = await Promise.all([
    api(`/api/favorites/user/${state.session.id}`),
    api(`/api/notifications/user/${state.session.id}`)
  ]);
  document.getElementById("appContent").innerHTML = `
    <section class="two-col">
      <div class="panel">
        <h2>Favorites</h2>
        <div class="stack-list">
          ${favorites.length ? favorites.map(favoriteRow).join("") : emptyRow("No favorites", "Save properties from search.")}
        </div>
      </div>
      <div class="panel">
        <h2>Notifications</h2>
        <div class="stack-list">
          ${notifications.length ? notifications.map(notificationRow).join("") : emptyRow("No notifications", "Booking alerts appear here.")}
        </div>
      </div>
    </section>
  `;

  document.querySelectorAll("[data-remove-favorite]").forEach((button) => {
    button.addEventListener("click", async () => {
      await api(`/api/favorites/${button.dataset.removeFavorite}`, { method: "DELETE" });
      await renderGuestActivity();
      showToast("Favorite removed");
    });
  });
  document.querySelectorAll("[data-read-notification]").forEach((button) => {
    button.addEventListener("click", async () => {
      await api(`/api/notifications/${button.dataset.readNotification}/read`, { method: "PATCH" });
      await renderGuestActivity();
      showToast("Notification read");
    });
  });
}

async function renderOwnerOverview() {
  let dashboard;
  try {
    dashboard = await ownerDashboard();
  } catch (error) {
    document.getElementById("appContent").innerHTML = `
      <section class="panel">
        <h2>Owner dashboard</h2>
        ${emptyRow("No owner inventory yet", "Create your first property from the Inventory view to activate metrics and exports.")}
      </section>
    `;
    return;
  }

  document.getElementById("appContent").innerHTML = `
    <section class="dashboard-grid">
      ${metric("Properties", dashboard.totalProperties)}
      ${metric("Confirmed bookings", dashboard.confirmedBookings)}
      ${metric("Occupied nights", dashboard.occupiedNights)}
      ${metric("Total income", money.format(dashboard.totalIncome))}
      ${metric("Occupancy", `${dashboard.occupancyRate}%`)}
      ${metric("Avg. night", money.format(dashboard.averageIncomePerOccupiedNight))}
    </section>
    <section class="panel">
      <h2>Property performance</h2>
      ${performanceTable(dashboard.properties)}
    </section>
  `;
}

function renderOwnerInventory() {
  const ownerProperties = state.allProperties.filter((property) => property.ownerId === state.session.id);
  document.getElementById("appContent").innerHTML = `
    <section class="two-col">
      <div class="panel">
        <h2>Publish or edit property</h2>
        <form class="form-grid" id="propertyForm">
          <input id="propertyId" type="hidden">
          <label>Title<input id="propertyTitle" required></label>
          <label>City<input id="propertyCity" required value="Medellin"></label>
          <label>Country<input id="propertyCountry" value="Colombia"></label>
          <label>Address<input id="propertyAddress" required></label>
          <label>Price per night<input id="propertyPrice" type="number" min="1" value="190000" required></label>
          <label class="checkbox-label"><input id="propertyActive" type="checkbox" checked> Active</label>
          <label class="full-span">Description<textarea id="propertyDescription" rows="3" required></textarea></label>
          <button type="submit">Save property</button>
          <button id="clearPropertyButton" class="secondary-button" type="button">Clear</button>
        </form>
      </div>
      <div class="panel">
        <h2>My inventory</h2>
        <div class="stack-list">
          ${ownerProperties.length ? ownerProperties.map(ownerPropertyRow).join("") : emptyRow("No properties", "Create your first property.")}
        </div>
      </div>
    </section>
  `;

  document.getElementById("propertyForm").addEventListener("submit", saveOwnerProperty);
  document.getElementById("clearPropertyButton").addEventListener("click", clearOwnerPropertyForm);
  document.querySelectorAll("[data-edit-property]").forEach((button) => {
    button.addEventListener("click", () => fillOwnerPropertyForm(button.dataset.editProperty));
  });
}

async function saveOwnerProperty(event) {
  event.preventDefault();
  const id = document.getElementById("propertyId").value;
  const body = {
    title: document.getElementById("propertyTitle").value.trim(),
    description: document.getElementById("propertyDescription").value.trim(),
    city: document.getElementById("propertyCity").value.trim(),
    country: document.getElementById("propertyCountry").value.trim(),
    address: document.getElementById("propertyAddress").value.trim(),
    pricePerNight: Number(document.getElementById("propertyPrice").value),
    isActive: document.getElementById("propertyActive").checked
  };

  if (id) {
    await api(`/api/properties/${id}`, { method: "PUT", body });
    showToast("Property updated");
  } else {
    await api("/api/properties", { method: "POST", body: { ownerId: state.session.id, ...body } });
    showToast("Property created");
  }
  await refreshAppData();
  renderOwnerInventory();
}

function fillOwnerPropertyForm(id) {
  const property = state.allProperties.find((item) => item.id === id);
  if (!property) return;
  document.getElementById("propertyId").value = property.id;
  document.getElementById("propertyTitle").value = property.title;
  document.getElementById("propertyDescription").value = property.description;
  document.getElementById("propertyCity").value = property.city;
  document.getElementById("propertyCountry").value = property.country;
  document.getElementById("propertyAddress").value = property.address;
  document.getElementById("propertyPrice").value = property.pricePerNight;
  document.getElementById("propertyActive").checked = property.isActive;
}

function clearOwnerPropertyForm() {
  document.getElementById("propertyForm").reset();
  document.getElementById("propertyId").value = "";
  document.getElementById("propertyCity").value = "Medellin";
  document.getElementById("propertyCountry").value = "Colombia";
  document.getElementById("propertyPrice").value = 190000;
}

async function renderOwnerBookings() {
  const ownerProperties = state.allProperties.filter((property) => property.ownerId === state.session.id);
  const first = ownerProperties[0];
  document.getElementById("appContent").innerHTML = `
    <section class="panel">
      <h2>Bookings by property</h2>
      <label>Property<select id="ownerBookingSelect">${ownerProperties.map((property) => `<option value="${property.id}">${escapeHtml(property.title)}</option>`).join("")}</select></label>
      <div class="stack-list" id="ownerBookingList"></div>
    </section>
  `;

  document.getElementById("ownerBookingSelect").addEventListener("change", loadOwnerBookingList);
  if (first) await loadOwnerBookingList();
  else document.getElementById("ownerBookingList").innerHTML = emptyRow("No properties", "Create inventory first.");
}

async function loadOwnerBookingList() {
  const id = document.getElementById("ownerBookingSelect").value;
  const bookings = await api(`/api/bookings/property/${id}`);
  document.getElementById("ownerBookingList").innerHTML = bookings.length
    ? bookings.map(bookingRow).join("")
    : emptyRow("No bookings", "Confirmed bookings for this property appear here.");
}

function renderOwnerReports() {
  document.getElementById("appContent").innerHTML = `
    <section class="two-col">
      <div class="panel">
        <h2>Report period</h2>
        <form class="stack-form" id="reportForm">
          <label>From<input id="reportFrom" type="date" value="2026-07-01"></label>
          <label>To<input id="reportTo" type="date" value="2026-07-31"></label>
          <button type="submit">View dashboard</button>
          <button id="downloadExcelButton" type="button" class="secondary-button">Download Excel</button>
        </form>
      </div>
      <div id="reportOutput"></div>
    </section>
  `;
  document.getElementById("reportForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const dashboard = await ownerDashboard(document.getElementById("reportFrom").value, document.getElementById("reportTo").value);
      document.getElementById("reportOutput").innerHTML = `<section class="panel">${performanceTable(dashboard.properties)}</section>`;
    } catch (error) {
      document.getElementById("reportOutput").innerHTML = `<section class="panel">${emptyRow("Report unavailable", error.message)}</section>`;
    }
  });
  document.getElementById("downloadExcelButton").addEventListener("click", downloadOwnerExcel);
}

async function downloadOwnerExcel() {
  const from = document.getElementById("reportFrom").value;
  const to = document.getElementById("reportTo").value;
  const response = await fetch(`/api/reports/owner/${state.session.id}/bookings-export?${new URLSearchParams({ from, to })}`);
  if (!response.ok) {
    showToast(await readError(response));
    return;
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `bookings-${from.replaceAll("-", "")}-${to.replaceAll("-", "")}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function ownerDashboard(from = "2026-07-01", to = "2026-07-31") {
  return api(`/api/reports/owner/${state.session.id}/dashboard?${new URLSearchParams({ from, to })}`);
}

function renderAdminOverview() {
  const counts = countRoles();
  document.getElementById("appContent").innerHTML = `
    <section class="dashboard-grid">
      ${metric("Users", state.users.length)}
      ${metric("Guests", counts.Guest)}
      ${metric("Owners", counts.Owner)}
      ${metric("Admins", counts.Admin)}
      ${metric("Properties", state.allProperties.length)}
      ${metric("Active inventory", state.allProperties.filter((property) => property.isActive).length)}
    </section>
    <section class="panel">
      <h2>Admin access</h2>
      <div class="stack-list">
        ${infoRow("Fixed admin", `${ADMIN_EMAIL} with access code ${ADMIN_CODE}.`)}
        ${infoRow("Scope", "Admin can inspect platform users and inventory through the current API surface.")}
        ${infoRow("Production note", "Real authorization should move to JWT or ASP.NET Identity, not client-side checks.")}
      </div>
    </section>
  `;
}

function renderAdminUsers() {
  document.getElementById("appContent").innerHTML = `
    <section class="panel">
      <h2>Users</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>KYC</th></tr></thead>
          <tbody>${state.users.map((user) => `<tr><td>${escapeHtml(user.fullName)}</td><td>${escapeHtml(user.email)}</td><td>${roleName(user.role)}</td><td>${kycName(user.kycStatus)}</td></tr>`).join("")}</tbody>
        </table>
      </div>
    </section>
  `;
}

function renderAdminProperties() {
  document.getElementById("appContent").innerHTML = `
    <section class="panel">
      <h2>Properties</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Title</th><th>City</th><th>Owner</th><th>Price</th><th>Status</th></tr></thead>
          <tbody>${state.allProperties.map((property) => `<tr><td>${escapeHtml(property.title)}</td><td>${escapeHtml(property.city)}</td><td>${property.ownerId}</td><td>${money.format(property.pricePerNight)}</td><td>${property.isActive ? "Active" : "Inactive"}</td></tr>`).join("")}</tbody>
        </table>
      </div>
    </section>
  `;
}

function renderAdminDefense() {
  const points = [
    ["Landing first", "Visitors browse availability before account creation, matching deferred authentication."],
    ["Role-separated UI", "Guest, Owner, and Admin do not share the same screen or responsibilities."],
    ["Backend-owned rules", "Booking, KYC, overlap prevention, and reporting are enforced by API endpoints."],
    ["MVP auth boundary", "The front routes by role, while real production security belongs in JWT/Identity."],
    ["Backoffice inventory", "Owner/Admin can inspect inactive properties through includeInactive=true."],
    ["Report integrity", "Excel export is generated server-side from confirmed bookings."]
  ];
  document.getElementById("appContent").innerHTML = `
    <section class="panel">
      <h2>Defense points</h2>
      <div class="info-grid">${points.map(([title, text]) => `<article><strong>${title}</strong><span>${text}</span></article>`).join("")}</div>
    </section>
  `;
}

function propertyCard(property, index, actions) {
  return `
    <article class="property-card">
      <img src="${imagePool[index % imagePool.length]}" alt="${escapeHtml(property.title)}">
      <div class="property-body">
        <div>
          <h3>${escapeHtml(property.title)}</h3>
          <div class="card-meta">${escapeHtml(property.address)}, ${escapeHtml(property.city)}</div>
        </div>
        <p>${escapeHtml(property.description)}</p>
        <div class="pill-row">
          <span class="pill">${money.format(property.pricePerNight)} / night</span>
          <span class="pill success">Available</span>
        </div>
        <div class="row-actions">
          <button type="button" data-public-book="${property.id}">${actions.primaryText}</button>
          <button type="button" class="secondary-button" data-public-save="${property.id}">${actions.secondaryText}</button>
        </div>
      </div>
    </article>
  `;
}

function ownerPropertyRow(property) {
  return `
    <article class="list-row">
      <h4>${escapeHtml(property.title)}</h4>
      <span class="muted">${escapeHtml(property.address)}, ${escapeHtml(property.city)}</span>
      <div class="pill-row">
        <span class="pill">${money.format(property.pricePerNight)}</span>
        <span class="pill ${property.isActive ? "success" : "warning"}">${property.isActive ? "Active" : "Inactive"}</span>
      </div>
      <div class="row-actions">
        <button type="button" class="secondary-button" data-edit-property="${property.id}">Edit</button>
      </div>
    </article>
  `;
}

function bookingRow(booking) {
  return `
    <article class="list-row">
      <h4>${booking.checkInDate} to ${booking.checkOutDate}</h4>
      <span class="muted">Check-in ${formatTime(booking.checkInTime)} / Check-out ${formatTime(booking.checkOutTime)}</span>
      <div class="pill-row">
        <span class="pill success">${statusName(booking.status)}</span>
        <span class="pill">${money.format(booking.totalPrice)}</span>
      </div>
    </article>
  `;
}

function favoriteRow(favorite) {
  return `
    <article class="list-row">
      <h4>${escapeHtml(favorite.propertyTitle)}</h4>
      <span class="muted">${escapeHtml(favorite.city)}, ${escapeHtml(favorite.country)}</span>
      <div class="pill-row"><span class="pill">${money.format(favorite.pricePerNight)}</span></div>
      <button type="button" class="secondary-button" data-remove-favorite="${favorite.id}">Remove</button>
    </article>
  `;
}

function notificationRow(notification) {
  return `
    <article class="list-row">
      <h4>${escapeHtml(notification.title)}</h4>
      <span class="muted">${escapeHtml(notification.message)}</span>
      <div class="pill-row">
        <span class="pill">${statusName(notification.type)}</span>
        <span class="pill ${notification.isRead ? "success" : "warning"}">${notification.isRead ? "Read" : "Unread"}</span>
      </div>
      ${notification.isRead ? "" : `<button type="button" class="secondary-button" data-read-notification="${notification.id}">Mark read</button>`}
    </article>
  `;
}

function performanceTable(properties) {
  return `
    <div class="table-wrap">
      <table>
        <thead><tr><th>Property</th><th>City</th><th>Bookings</th><th>Nights</th><th>Income</th><th>Occupancy</th></tr></thead>
        <tbody>${properties.map((property) => `<tr><td>${escapeHtml(property.title)}</td><td>${escapeHtml(property.city)}</td><td>${property.confirmedBookings}</td><td>${property.occupiedNights}</td><td>${money.format(property.income)}</td><td>${property.occupancyRate}%</td></tr>`).join("")}</tbody>
      </table>
    </div>
  `;
}

function metric(label, value) {
  return `<article class="metric-card"><span>${label}</span><strong>${value}</strong></article>`;
}

function infoRow(title, text) {
  return `<article class="list-row"><h4>${escapeHtml(title)}</h4><span class="muted">${escapeHtml(text)}</span></article>`;
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    method: options.method || "GET",
    headers: options.body ? { "Content-Type": "application/json" } : undefined,
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  if (response.status === 204) return null;
  if (!response.ok) throw new Error(await readError(response));

  const contentType = response.headers.get("content-type") || "";
  return contentType.includes("application/json") ? response.json() : response.text();
}

async function readError(response) {
  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json") ? await response.json() : await response.text();
  if (typeof payload === "object" && payload !== null) return payload.title || payload.detail || JSON.stringify(payload);
  const text = String(payload || "").trim();
  if (response.status >= 500 || text.includes("System.") || text.includes("HEADERS")) return "The server returned an internal error. Check the API logs.";
  return text || `Request failed with status ${response.status}`;
}

function roleName(value) {
  if (typeof value === "string") return value;
  if (value === 1) return "Guest";
  if (value === 2) return "Owner";
  if (value === 3) return "Admin";
  return String(value);
}

function kycName(value) {
  if (typeof value === "string") return value;
  return ["NotStarted", "Pending", "Approved", "Rejected", "ReviewRequired"][value] || "NotStarted";
}

function statusName(value) {
  if (typeof value === "string") return value;
  return { 1: "Pending", 2: "Confirmed", 3: "Cancelled", 4: "Completed", 5: "BookingConfirmed" }[value] || String(value);
}

function countRoles() {
  return state.users.reduce((acc, user) => {
    acc[roleName(user.role)] += 1;
    return acc;
  }, { Guest: 0, Owner: 0, Admin: 0 });
}

function getRoleTitle(role) {
  if (role === "Guest") return "Guest booking workspace";
  if (role === "Owner") return "Owner operations workspace";
  return "Admin control workspace";
}

function getRoleSubtitle(role) {
  if (role === "Guest") return "Search, KYC, bookings, favorites, and notifications.";
  if (role === "Owner") return "Inventory, bookings, dashboard metrics, and Excel reports.";
  return "Users, platform inventory, and technical defense visibility.";
}

function firstName(name) {
  return name.split(" ")[0] || name;
}

function lastName(name) {
  return name.split(" ").slice(1).join(" ") || "Guest";
}

function formatTime(value) {
  return value ? value.slice(0, 5) : "";
}

function emptyRow(title, text) {
  return `<article class="list-row"><h4>${escapeHtml(title)}</h4><span class="muted">${escapeHtml(text)}</span></article>`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("visible");
  window.clearTimeout(showToast.timeout);
  showToast.timeout = window.setTimeout(() => toast.classList.remove("visible"), 3300);
}
