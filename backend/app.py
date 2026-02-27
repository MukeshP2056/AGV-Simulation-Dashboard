from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
from pathlib import Path
import threading
import time

from config import GRID, AGV_STARTS
from astar import astar

from models import (
    init_db,
    create_order,
    list_orders,
    update_order_status,
    add_product,
    list_products,
    update_product_qty,
    rack_location_exists,
    get_order_by_id,
    delete_product,
    delete_order
)

# --------------------------------
# APP SETUP
# --------------------------------
BASE_DIR = Path(__file__).parent
STATIC_DIR = BASE_DIR / "static"

app = Flask(__name__, static_folder=str(STATIC_DIR))
CORS(app)

# --------------------------------
# MULTI-AGV STATE
# --------------------------------
agv_lock = threading.Lock()

agvs = {
    1: {"id": 1, "r": AGV_STARTS[1][0], "c": AGV_STARTS[1][1], "status": "idle", "current_order": None},
    2: {"id": 2, "r": AGV_STARTS[2][0], "c": AGV_STARTS[2][1], "status": "idle", "current_order": None},
    3: {"id": 3, "r": AGV_STARTS[3][0], "c": AGV_STARTS[3][1], "status": "idle", "current_order": None}
}

# Initialize DB
init_db()

# --------------------------------
# STATIC ROUTES
# --------------------------------
@app.route("/")
def index():
    return send_from_directory(STATIC_DIR, "index.html")

@app.route("/erp")
def erp():
    return send_from_directory(STATIC_DIR, "erp.html")

@app.route("/inventory")
def inventory():
    return send_from_directory(STATIC_DIR, "inventory.html")

@app.route("/static/<path:filename>")
def static_files(filename):
    return send_from_directory(STATIC_DIR, filename)

# --------------------------------
# GRID & PATH
# --------------------------------
@app.route("/api/grid")
def api_grid():
    return jsonify(GRID)

@app.route("/api/plan", methods=["POST"])
def api_plan():
    data = request.json
    path = astar(GRID, tuple(data["start"]), tuple(data["goal"]))
    return jsonify({"path": path})

# --------------------------------
# INVENTORY APIs
# --------------------------------
@app.route("/api/inventory", methods=["GET"])
def inventory_list():
    return jsonify(list_products())

@app.route("/api/inventory", methods=["POST"])
def inventory_add():
    data = request.json

    if rack_location_exists(
        data["zone"],
        data["rack"],
        data["row_loc"],
        data["col_loc"]
    ):
        return jsonify({"error": "Rack already occupied"}), 400

    add_product(
        data["product_name"],
        int(data["quantity"]),
        data["zone"],
        data["rack"],
        int(data["row_loc"]),
        int(data["col_loc"])
    )

    return jsonify({"message": "Product added"}), 201

@app.route("/api/inventory/<int:pid>", methods=["PUT"])
def inventory_update(pid):
    update_product_qty(pid, int(request.json["quantity"]))
    return jsonify({"message": "Quantity updated"})

@app.route("/api/inventory/<int:pid>", methods=["DELETE"])
def inventory_delete(pid):
    if not delete_product(pid):
        return jsonify({"error": "Product not found"}), 404

    return jsonify({"message": "Product deleted successfully"}), 200

# --------------------------------
# ORDERS APIs
# --------------------------------
@app.route("/api/orders", methods=["GET"])
def orders_list():
    return jsonify(list_orders())

@app.route("/api/orders", methods=["POST"])
def orders_create():
    data = request.json
    order_id = create_order(data["pickup"], data["delivery"])
    return jsonify({"order_id": order_id})

# ✅ FIXED DELETE LOGIC
@app.route("/api/orders/<int:order_id>", methods=["DELETE"])
def orders_delete(order_id):

    order = get_order_by_id(order_id)

    if not order:
        return jsonify({"error": "Order not found"}), 404

    # ❌ Block ONLY running orders
    if order["status"] == "in_progress":
        return jsonify({"error": "Cannot delete running order"}), 400

    delete_order(order_id)
    return jsonify({"message": "Order deleted successfully"}), 200

# --------------------------------
# AGV STATUS (ERP USES THIS)
# --------------------------------
@app.route("/api/agv", methods=["GET"])
def agv_status():
    agv = list(agvs.values())[0]  # Primary AGV for dashboard
    return jsonify({
        "status": agv["status"],
        "r": agv["r"],
        "c": agv["c"],
        "current_order": agv["current_order"]
    })

# --------------------------------
# AGV SELECTION
# --------------------------------
def find_nearest_idle_agv(target):
    idle_agvs = [a for a in agvs.values() if a["status"] == "idle"]
    if not idle_agvs:
        return None

    return min(
        idle_agvs,
        key=lambda a: abs(a["r"] - target[0]) + abs(a["c"] - target[1])
    )

# --------------------------------
# AGV MOVEMENT ENGINE
# --------------------------------
def run_agv(agv_id, path_to_pickup, path_to_delivery, order_id):
    agv = agvs[agv_id]

    with agv_lock:
        agv["status"] = "moving"
        agv["current_order"] = order_id

    for r, c in path_to_pickup[1:]:
        with agv_lock:
            agv["r"] = r
            agv["c"] = c
        time.sleep(0.2)

    with agv_lock:
        agv["status"] = "loading"
    time.sleep(1)

    with agv_lock:
        agv["status"] = "moving"

    for r, c in path_to_delivery[1:]:
        with agv_lock:
            agv["r"] = r
            agv["c"] = c
        time.sleep(0.2)

    with agv_lock:
        agv["status"] = "unloading"
    time.sleep(1)

    with agv_lock:
        agv["status"] = "idle"
        agv["current_order"] = None

    update_order_status(order_id, "completed")

# --------------------------------
# EXECUTE ORDER
# --------------------------------
@app.route("/api/execute-order/<int:order_id>", methods=["POST"])
def execute_order(order_id):

    order = get_order_by_id(order_id)
    if not order:
        return jsonify({"error": "Order not found"}), 404

    if order["status"] != "pending":
        return jsonify({"error": "Order already processed"}), 400

    pickup = (order["pickup_r"], order["pickup_c"])
    delivery = (order["delivery_r"], order["delivery_c"])

    agv = find_nearest_idle_agv(pickup)
    if not agv:
        return jsonify({"error": "No idle AGVs"}), 400

    update_order_status(order_id, "in_progress")

    start = (agv["r"], agv["c"])
    path_to_pickup = astar(GRID, start, pickup)
    path_to_delivery = astar(GRID, pickup, delivery)

    if not path_to_pickup or not path_to_delivery:
        update_order_status(order_id, "failed")
        return jsonify({"error": "Path planning failed"}), 500

    threading.Thread(
        target=run_agv,
        args=(agv["id"], path_to_pickup, path_to_delivery, order_id),
        daemon=True
    ).start()

    return jsonify({
        "message": "Order assigned",
        "agv_id": agv["id"]
    })

# --------------------------------
# RUN SERVER
# --------------------------------
if __name__ == "__main__":
    app.run(debug=True)