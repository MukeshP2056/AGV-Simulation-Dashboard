/* ================= ZONE COORDINATES ================= */
const ZONE_COORDS = {
    A: [
        [13,2],[13,3],[13,4],[12,2],[12,3],[12,4],
        [13,6],[13,7],[13,8],[12,6],[12,7],[12,8]
    ],
    B: [
        [10,2],[10,3],[10,4],[9,2],[9,3],[9,4],
        [10,6],[10,7],[10,8],[9,6],[9,7],[9,8]
    ],
    C: [
        [6,2],[6,3],[6,4],[5,2],[5,3],[5,4],
        [6,6],[6,7],[6,8],[5,6],[5,7],[5,8]
    ],
    D: [
        [3,2],[3,3],[3,4],[2,2],[2,3],[2,4],
        [3,6],[3,7],[3,8],[2,6],[2,7],[2,8]
    ]
};

/* ================= DOM ELEMENTS ================= */
const zoneSelect = document.getElementById("zone");
const rackSelect = document.getElementById("rack");
const rowSelect  = document.getElementById("prow");
const colSelect  = document.getElementById("pcol");

/* ================= STATE ================= */
let inventoryData = [];

/* ================= INIT ================= */
window.addEventListener("load", async () => {
    await loadInventory();
    updateRackOptions();
});

zoneSelect.addEventListener("change", updateRackOptions);

/* ================= LOAD INVENTORY ================= */
async function loadInventory() {
    try {
        const res = await fetch("/api/inventory");
        inventoryData = await res.json();

        const tbody = document.querySelector("#inventoryTable tbody");
        tbody.innerHTML = "";

        if (inventoryData.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="7" style="color:#777;">No inventory available</td>
                </tr>`;
            return;
        }

        inventoryData.forEach(item => {
            const tr = document.createElement("tr");

            tr.innerHTML = `
                <td>${item.id}</td>
                <td>${item.product_name}</td>
                <td>${item.quantity}</td>
                <td>${item.zone}</td>
                <td>${item.rack}</td>
                <td>(${item.row_loc}, ${item.col_loc})</td>
                <td>
                    <input type="number" id="qty_${item.id}" value="${item.quantity}" min="1">
                    <button class="update-btn" onclick="updateQty(${item.id})">
                        Update
                    </button>
                    <button class="delete-btn" onclick="deleteItem(${item.id}, this)">
                        🗑 Delete
                    </button>
                </td>
            `;

            tbody.appendChild(tr);
        });

    } catch (err) {
        alert("❌ Failed to load inventory");
        console.error(err);
    }
}

/* ================= UPDATE ROW & COLUMN ================= */
function updateRackOptions() {
    const zone = zoneSelect.value;
    const coords = ZONE_COORDS[zone];

    const occupied = inventoryData
        .filter(item => item.zone === zone)
        .map(item => `${item.row_loc},${item.col_loc}`);

    rowSelect.innerHTML = "";
    colSelect.innerHTML = "";

    const rows = [...new Set(coords.map(c => c[0]))].sort((a, b) => b - a);
    const cols = [...new Set(coords.map(c => c[1]))].sort((a, b) => a - b);

    rows.forEach(r => {
        const opt = document.createElement("option");
        opt.value = r;
        opt.textContent = r;

        const rowFull = cols.every(c => occupied.includes(`${r},${c}`));
        if (rowFull) opt.disabled = true;

        rowSelect.appendChild(opt);
    });

    if (rowSelect.options.length > 0) {
        rowSelect.selectedIndex = 0;
        updateColumnOptions();
    }

    rowSelect.onchange = updateColumnOptions;
}

/* ================= UPDATE COLUMN BASED ON ROW ================= */
function updateColumnOptions() {
    const zone = zoneSelect.value;
    const row  = rowSelect.value;

    colSelect.innerHTML = "";

    if (!row) return;

    const occupied = inventoryData
        .filter(item => item.zone === zone)
        .map(item => `${item.row_loc},${item.col_loc}`);

    const cols = ZONE_COORDS[zone]
        .filter(c => c[0] == row)
        .map(c => c[1])
        .sort((a, b) => a - b);

    cols.forEach(c => {
        const opt = document.createElement("option");
        opt.value = c;
        opt.textContent = c;

        if (occupied.includes(`${row},${c}`)) {
            opt.disabled = true;
            opt.textContent += " ❌";
        }

        colSelect.appendChild(opt);
    });

    if (colSelect.options.length > 0) {
        colSelect.selectedIndex = 0;
    }
}

/* ================= ADD PRODUCT ================= */
async function addProduct() {
    const name = document.getElementById("pname").value.trim();
    const qty  = document.getElementById("pqty").value;
    const zone = zoneSelect.value;
    const rack = rackSelect.value;
    const row  = rowSelect.value;
    const col  = colSelect.value;

    if (!name || !qty || !row || !col) {
        alert("❌ Please fill all fields!");
        return;
    }

    try {
        const res = await fetch("/api/inventory", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                product_name: name,
                quantity: +qty,
                zone,
                rack,
                row_loc: +row,
                col_loc: +col
            })
        });

        const data = await res.json();

        if (!res.ok) {
            alert("❌ ERROR: " + data.error);
            return;
        }

        alert("✅ Product Added Successfully!");
        document.getElementById("pname").value = "";
        document.getElementById("pqty").value = "";

        await loadInventory();
        updateRackOptions();

    } catch (err) {
        alert("❌ Failed to add product");
        console.error(err);
    }
}

/* ================= UPDATE QUANTITY ================= */
async function updateQty(id) {
    const newQty = document.getElementById(`qty_${id}`).value;

    if (newQty <= 0) {
        alert("❌ Quantity must be greater than zero");
        return;
    }

    const res = await fetch(`/api/inventory/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantity: +newQty })
    });

    const data = await res.json();

    if (!res.ok) {
        alert("❌ ERROR: " + data.error);
        return;
    }

    alert("✔ Quantity Updated");
    await loadInventory();
    updateRackOptions();
}

/* ================= DELETE ITEM ================= */
async function deleteItem(id, btn) {
    const confirmDelete = confirm("⚠ Are you sure you want to delete this item?");
    if (!confirmDelete) return;

    btn.disabled = true;
    btn.textContent = "Deleting...";

    try {
        const res = await fetch(`/api/inventory/${id}`, {
            method: "DELETE"
        });

        const data = await res.json();

        if (!res.ok) {
            alert("❌ ERROR: " + data.error);
            btn.disabled = false;
            btn.textContent = "🗑 Delete";
            return;
        }

        alert("🗑 Item Deleted Successfully!");
        await loadInventory();
        updateRackOptions();

    } catch (err) {
        alert("❌ Delete failed");
        console.error(err);
        btn.disabled = false;
        btn.textContent = "🗑 Delete";
    }
}