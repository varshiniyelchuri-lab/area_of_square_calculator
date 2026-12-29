"""SQLite database helper module for the Area of Square Calculator."""

import os
import sqlite3
from datetime import datetime
from typing import Dict, List, Optional

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "square_area.db")


def get_connection() -> sqlite3.Connection:
    """Create and return a SQLite connection with dictionary-like row access."""
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    """Initialize the square_area.db database and create required table."""
    with get_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS square_calculations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                side_length REAL NOT NULL,
                area REAL NOT NULL,
                calculated_at TEXT NOT NULL
            )
            """
        )
        conn.commit()


def format_number(value: float) -> str:
    """Format a floating-point number cleanly without unnecessary trailing zeros."""
    if value == int(value) and abs(value) < 1e15:
        return f"{int(value):,}"
    if value != 0 and abs(value) < 1e-10:
        return f"{value:.12g}"
    text = f"{value:.10f}".rstrip("0").rstrip(".")
    if text == "-0":
        return "0"
    if "." in text:
        int_part, dec_part = text.split(".", 1)
        if abs(value) < 1e15:
            return f"{int(int_part):,}.{dec_part}"
        return text
    return f"{int(text):,}" if abs(value) < 1e15 else text


def serialize_row(row: sqlite3.Row) -> Dict[str, object]:
    """Convert a database row into a JSON-serializable dictionary."""
    side_val = float(row["side_length"])
    area_val = float(row["area"])
    side_display = format_number(side_val)
    area_display = format_number(area_val)

    return {
        "id": row["id"],
        "side_length": int(side_val) if side_val.is_integer() and abs(side_val) < 1e15 else side_val,
        "area": int(area_val) if area_val.is_integer() and abs(area_val) < 1e15 else area_val,
        "side_display": side_display,
        "area_display": area_display,
        "formula": f"{side_display} × {side_display} = {area_display}",
        "unit_text": f"{area_display} square units",
        "calculated_at": row["calculated_at"],
    }


def save_calculation(side_length: float, area: float) -> Dict[str, object]:
    """Insert a new square area calculation into the database and return it."""
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_connection() as conn:
        cursor = conn.execute(
            """
            INSERT INTO square_calculations (side_length, area, calculated_at)
            VALUES (?, ?, ?)
            """,
            (side_length, area, timestamp),
        )
        conn.commit()
        new_id = cursor.lastrowid
        row = conn.execute(
            """
            SELECT id, side_length, area, calculated_at
            FROM square_calculations
            WHERE id = ?
            """,
            (new_id,),
        ).fetchone()

    return serialize_row(row)


def get_all_calculations() -> List[Dict[str, object]]:
    """Retrieve all calculation records ordered from newest to oldest."""
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT id, side_length, area, calculated_at
            FROM square_calculations
            ORDER BY id DESC
            """
        ).fetchall()

    return [serialize_row(row) for row in rows]


def delete_calculation(calc_id: int) -> bool:
    """Delete a single calculation by ID. Returns True if a row was deleted."""
    with get_connection() as conn:
        cursor = conn.execute(
            "DELETE FROM square_calculations WHERE id = ?",
            (calc_id,),
        )
        conn.commit()
        return cursor.rowcount > 0


def clear_all_calculations() -> int:
    """Delete all calculations from history. Returns number of deleted rows."""
    with get_connection() as conn:
        cursor = conn.execute("DELETE FROM square_calculations")
        conn.commit()
        return cursor.rowcount


def check_database() -> Optional[str]:
    """Verify database connectivity and return None if healthy, or error string."""
    try:
        with get_connection() as conn:
            conn.execute("SELECT 1").fetchone()
        return None
    except sqlite3.Error as exc:
        return str(exc)
