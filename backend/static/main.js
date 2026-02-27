const gridEl = document.getElementById("grid");
const statusBox = document.getElementById("statusBox");
const pickupInput = document.getElementById("pickup");
const deliveryInput = document.getElementById("delivery");

let GRID = [];
let ROWS = 0;
let COLS = 0;

/* ================= ZONES ================= */
const ZONES = {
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

/* ================= PICKUP POINTS ================= */
const pickupPoints = [
  [12,3],[12,7],
  [9,3],[9,7],
  [5,3],[5,7],
  [2,3],[2,7]
];

/* ================= DELIVERY POINTS ================= */
const deliveryPoints = [
  [1,18],
  [7,18]
];

/* ================= MOVING OBSTACLE PATH ================= */
const movingObstaclePath = [
  [3,10],[3,11],[3,12],[3,13],[3,14],
  [4,14],[5,14],[6,14],[7,14],
  [7,13],[8,13],[9,13],[10,13],[11,13],
  [11,12],[11,11],[11,10],
  [10,10],[9,10],[9,9],[8,9],
  [7,9],[7,10],[6,10],[5,10],[4,10],
  [3,10]
];

let movingObstacleEl = null;
let obstacleIndex = 0;

/* ================= FETCH GRID ================= */
async function fetchGrid() {
  const res = await fetch("/api/grid");
  GRID = await res.json();
  ROWS = GRID.length;
  COLS = GRID[0].length;
}

/* ================= RENDER GRID ================= */
function renderGrid() {
  gridEl.innerHTML = "";
  gridEl.style.gridTemplateColumns = `repeat(${COLS}, 40px)`;

  for (let vr = ROWS - 1; vr >= 0; vr--) {
    for (let c = 0; c < COLS; c++) {
      const cell = document.createElement("div");
      cell.className = "cell";

      if (GRID[vr][c] === 1) cell.classList.add("wall");

      const userRow = ROWS - vr;
      const userCol = c + 1;
      cell.textContent = `${userRow},${userCol}`;

      /* ZONES */
      Object.entries(ZONES).forEach(([zone, coords]) => {
        coords.forEach(([r, col]) => {
          if (r === userRow && col === userCol) {
            cell.style.background =
              zone === "A" ? "#fde68a" :
              zone === "B" ? "#bfdbfe" :
              zone === "C" ? "#bbf7d0" :
              "#fecaca";
          }
        });
      });

      /* PICKUP */
      pickupPoints.forEach(([r, col]) => {
        if (r === userRow && col === userCol) {
          cell.style.outline = "3px solid #16a34a";
          cell.style.fontWeight = "bold";
        }
      });

      /* DELIVERY */
      deliveryPoints.forEach(([r, col]) => {
        if (r === userRow && col === userCol) {
          cell.style.background = "#fb923c";
          cell.style.fontWeight = "bold";
        }
      });

      gridEl.appendChild(cell);
    }
  }

  requestAnimationFrame(() => {
    renderAgvs();
    initMovingObstacle();
  });
}

/* ================= AGVS ================= */
const agvs = [
  { id: 1, row: 2, col: 18, color: "#2563eb", el: null },
  { id: 2, row: 4, col: 18, color: "#16a34a", el: null },
  { id: 3, row: 6, col: 18, color: "#dc2626", el: null }
];

function renderAgvs() {
  agvs.forEach(agv => {
    if (!agv.el) {
      const el = document.createElement("div");
      el.className = "agv";
      el.textContent = `A${agv.id}`;
      el.style.background = agv.color;
      gridEl.appendChild(el);
      agv.el = el;
    }
    placeAgv(agv);
  });
}

function placeAgv(agv) {
  const domRow = ROWS - agv.row;
  const domCol = agv.col - 1;
  const index = domRow * COLS + domCol;
  const cell = gridEl.children[index];
  if (!cell) return;

  const cr = cell.getBoundingClientRect();
  const gr = gridEl.getBoundingClientRect();

  agv.el.style.left = cr.left - gr.left + cr.width / 2 + "px";
  agv.el.style.top  = cr.top  - gr.top  + cr.height / 2 + "px";
}

/* ================= MOVING OBSTACLE ================= */
function initMovingObstacle() {
  if (!movingObstacleEl) {
    movingObstacleEl = document.createElement("div");
    movingObstacleEl.className = "agv";
    movingObstacleEl.style.background = "#000";
    movingObstacleEl.textContent = "";
    gridEl.appendChild(movingObstacleEl);
  }
  moveObstacle();
}

async function moveObstacle() {
  while (true) {
    const [r, c] = movingObstaclePath[obstacleIndex];
    placeDynamic(movingObstacleEl, r, c);
    obstacleIndex = (obstacleIndex + 1) % movingObstaclePath.length;
    await new Promise(res => setTimeout(res, 3500));
  }
}

function placeDynamic(el, row, col) {
  const domRow = ROWS - row;
  const domCol = col - 1;
  const index = domRow * COLS + domCol;
  const cell = gridEl.children[index];
  if (!cell) return;

  const cr = cell.getBoundingClientRect();
  const gr = gridEl.getBoundingClientRect();

  el.style.left = cr.left - gr.left + cr.width / 2 + "px";
  el.style.top  = cr.top  - gr.top  + cr.height / 2 + "px";
}

/* ================= ORDERS ================= */
document.getElementById("createOrder").onclick = () => {
  statusBox.textContent =
    `Order → Pickup ${pickupInput.value} → Delivery ${deliveryInput.value}`;
};

document.getElementById("resetBtn").onclick = () => {
  statusBox.textContent = "System Reset";
};

/* ================= INIT ================= */
(async function init() {
  await fetchGrid();
  renderGrid();
})();