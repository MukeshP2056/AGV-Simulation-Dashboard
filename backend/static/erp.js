// =====================================
// ERP DASHBOARD CONTROLLER
// =====================================

const REFRESH_INTERVAL = 3000;

// ================= DELIVERY POINTS =================
const DELIVERY_POINTS = [
    [1, 18],
    [7, 18]
];

// =====================================
// ON PAGE LOAD
// =====================================
window.onload = () => {
    loadAll();
    loadWMSProducts();
    loadOrdersTable();
    loadDeliveryPoints();
    setInterval(refreshLiveData, REFRESH_INTERVAL);
};

function refreshLiveData() {
    loadAll();
    loadOrdersTable();
}

// =====================================
// LOAD ALL KPIs
// =====================================
function loadAll() {
    loadInventoryKPI();
    loadOrderCount();
    loadAgvStatus();
}

// =====================================
// INVENTORY KPI
// =====================================
async function loadInventoryKPI() {
    const el = document.getElementById("inventoryCount");

    try {
        const res = await fetch("/api/inventory");
        const data = await res.json();

        const totalQty = data.reduce(
            (sum, item) => sum + Number(item.quantity),
            0
        );

        el.innerText = `${totalQty} Units`;
        el.className = "kpi-value success";

    } catch {
        el.innerText = "Unavailable";
        el.className = "kpi-value error";
    }
}

// =====================================
// ORDERS KPI
// =====================================
async function loadOrderCount() {
    const el = document.getElementById("kpiOrders");

    try {
        const res = await fetch("/api/orders");
        const data = await res.json();

        const active = data.filter(
            o => o.status !== "completed" && o.status !== "failed"
        ).length;

        el.innerText = `${active} Active Orders`;

    } catch {
        el.innerText = "Unavailable";
    }
}

// =====================================
// AGV STATUS KPI
// =====================================
async function loadAgvStatus() {
    try {
        const res = await fetch("/api/agv");
        const data = await res.json();

        document.getElementById("kpiAgv").innerText =
            data.status.toUpperCase();

        document.getElementById("agvRow").innerText = data.r;
        document.getElementById("agvCol").innerText = data.c;
        document.getElementById("agvOrder").innerText =
            data.current_order || "None";

        const badge = document.getElementById("agvStatusBadge");
        badge.innerText = data.status.toUpperCase();
        badge.className = "status-badge " + data.status;

    } catch {
        document.getElementById("kpiAgv").innerText = "Unavailable";
    }
}

// =====================================
// SECTION SWITCHER
// =====================================
function showSection(sectionId) {
    document.querySelectorAll(".section").forEach(sec =>
        sec.classList.add("hidden")
    );

    document.getElementById(sectionId).classList.remove("hidden");

    if (sectionId === "orders") {
        loadOrdersTable();
        loadWMSProducts();
    }
}

// =====================================
// LOAD DELIVERY POINTS
// =====================================
function loadDeliveryPoints() {
    const select = document.getElementById("deliverySelect");
    if (!select) return;

    select.innerHTML = "";

    DELIVERY_POINTS.forEach((p, i) => {
        const opt = document.createElement("option");
        opt.value = JSON.stringify(p);
        opt.textContent = `Dock ${i + 1} → (${p[0]}, ${p[1]})`;
        select.appendChild(opt);
    });
}

// =====================================
// LOAD WMS PRODUCTS
// =====================================
async function loadWMSProducts() {
    const select = document.getElementById("pickupSelect");
    const info = document.getElementById("productInfo");

    if (!select) return;

    try {
        const res = await fetch("/api/inventory");
        const products = await res.json();

        select.innerHTML = "";

        const available = products.filter(p => p.quantity > 0);

        if (available.length === 0) {
            select.innerHTML = `<option>No stock available</option>`;
            info.innerHTML = "<p>No available inventory</p>";
            return;
        }

        available.forEach(p => {
            const option = document.createElement("option");

            option.value = JSON.stringify({
                row: p.row_loc,
                col: p.col_loc,
                qty: p.quantity,
                rack: p.rack,
                zone: p.zone,
                name: p.product_name
            });

            option.textContent =
                `${p.product_name} | Qty: ${p.quantity} | Zone ${p.zone} Rack ${p.rack}`;

            select.appendChild(option);
        });

        showSelectedProductInfo();

    } catch (err) {
        console.error("Inventory load error:", err);
    }
}

// =====================================
// SHOW PRODUCT DETAILS
// =====================================
function showSelectedProductInfo() {
    const select = document.getElementById("pickupSelect");
    const info = document.getElementById("productInfo");

    if (!select || !select.value) {
        info.innerHTML = "";
        return;
    }

    const data = JSON.parse(select.value);

    info.innerHTML = `
        <p><b>Product:</b> ${data.name}</p>
        <p><b>Available:</b> ${data.qty}</p>
        <p><b>Rack:</b> Zone ${data.zone} - Rack ${data.rack}</p>
        <p><b>Grid Location:</b> (${data.row}, ${data.col})</p>
    `;
}

// =====================================
// CREATE ORDER
// =====================================
async function createOrderERP() {
    const select = document.getElementById("pickupSelect");
    const deliverySelect = document.getElementById("deliverySelect");
    const msg = document.getElementById("orderMsg");

    const pickupData = JSON.parse(select.value);
    const [dr, dc] = JSON.parse(deliverySelect.value);

    const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            pickup: [pickupData.row, pickupData.col],
            delivery: [dr, dc]
        })
    });

    const data = await res.json();
    msg.innerText = `✅ Order Created (ID: ${data.order_id})`;
    msg.style.color = "green";

    loadOrdersTable();
}

// =====================================
// LOAD ORDERS TABLE (STATUS FIX ONLY)
// =====================================
async function loadOrdersTable() {
    const tbody = document.getElementById("ordersTable");

    const res = await fetch("/api/orders");
    const orders = await res.json();

    tbody.innerHTML = "";

    if (!orders.length) {
        tbody.innerHTML = `<tr><td colspan="5">No orders available</td></tr>`;
        return;
    }

    orders.forEach(order => {
        const tr = document.createElement("tr");

        tr.innerHTML = `
            <td>${order.id}</td>
            <td>(${order.pickup_r}, ${order.pickup_c})</td>
            <td>(${order.delivery_r}, ${order.delivery_c})</td>
            <td>${order.status}</td>
            <td>
                ${
                    order.status === "pending"
                    ? `
                        <button onclick="executeOrder(${order.id})">▶ Execute</button>
                        <button onclick="deleteOrder(${order.id})" class="danger-btn">
                            ❌ Delete
                        </button>
                    `
                    : order.status === "failed" || order.status === "completed"
                    ? `
                        <button onclick="deleteOrder(${order.id})" class="danger-btn">
                            ❌ Delete
                        </button>
                    `
                    : "—"
                }
            </td>
        `;

        tbody.appendChild(tr);
    });
}

// =====================================
// DELETE ORDER
// =====================================
async function deleteOrder(orderId) {
    if (!confirm(`Delete order #${orderId}?`)) return;

    await fetch(`/api/orders/${orderId}`, { method: "DELETE" });

    alert("✅ Order deleted");
    loadOrdersTable();
}

// =====================================
// EXECUTE ORDER
// =====================================
async function executeOrder(orderId) {
    await fetch(`/api/execute-order/${orderId}`, { method: "POST" });
    loadOrdersTable();
}