from threading import Lock
agv_lock = Lock()

# config.py

ROWS = 14
COLS = 18

# 0 = free
# 1 = obstacle

GRID = [[0 for _ in range(COLS)] for _ in range(ROWS)]

# ---- STATIC OBSTACLES (same as HTML) ----
obstacles = [
 (5,12),(5,15),(5,16),(4,15),(6,12),(6,11),(7,10),(9,15),
 (2,12),(1,12),(1,13),(11,11),(11,12),(10,11),(10,12),
 (10,13),(11,17),(12,17),(13,17),(13,16),(14,12),
 (14,10),(14,11)
]

for r, c in obstacles:
    GRID[r-1][c-1] = 1   # convert to 0-index

# USER COORDS (1-based, bottom-left)
AGV_STARTS_USER = {
    1: (18, 2),
    2: (18, 4),
    3: (18, 6)
}

# BACKEND COORDS (0-based, top-left)
AGV_STARTS = {
    k: (ROWS - r, c - 1)
    for k, (r, c) in AGV_STARTS_USER.items()
}