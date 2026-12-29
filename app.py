"""Flask backend for Area of Square Calculator Using Client-Server Architecture."""

import math
import os
import re
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Tuple

from flask import Flask, jsonify, render_template, request

from database import (
    check_database,
    clear_all_calculations,
    delete_calculation,
    get_all_calculations,
    init_db,
    save_calculation,
)

app = Flask(__name__)

# Automatically initialize the SQLite database when the app loads
# (supports both `python app.py` and `gunicorn app:app` on Render).
init_db()

# Allow standard decimal numbers (with optional leading sign for specific error messaging).
NUMERIC_PATTERN = re.compile(r"^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$")
MAX_SIDE_LENGTH = Decimal("1000000000")  # 1e9 -> area up to 1e18 (safe finite range)
DECIMAL_PRECISION = Decimal("0.0000000001")  # 10 decimal places for normal magnitudes


def format_decimal(value: Decimal) -> str:
    """Format a Decimal cleanly with commas and no trailing zeros."""
    normalized = value.normalize()
    if normalized != 0 and abs(normalized) >= Decimal("0.0001"):
        normalized = normalized.quantize(DECIMAL_PRECISION, rounding=ROUND_HALF_UP).normalize()
    fixed = format(normalized, "f")
    if fixed == "-0":
        return "0"
    if "." in fixed:
        int_part, dec_part = fixed.split(".", 1)
        dec_part = dec_part.rstrip("0")
        int_formatted = f"{int(int_part):,}"
        return f"{int_formatted}.{dec_part}" if dec_part else int_formatted
    return f"{int(fixed):,}"


def validate_side_length(raw_value: object) -> Tuple[Decimal, str]:
    """Validate incoming side_length value and return (Decimal, error_message)."""
    if raw_value is None:
        return Decimal(0), "Please enter a side length."

    if isinstance(raw_value, bool) or isinstance(raw_value, (list, dict)):
        return Decimal(0), "Invalid input. Please enter a valid positive numeric value."

    text = str(raw_value).strip()
    if not text:
        return Decimal(0), "Side length cannot be empty. Please enter a positive number."

    if not NUMERIC_PATTERN.match(text):
        return (
            Decimal(0),
            "Invalid characters detected. Please enter a valid positive number (e.g., 5 or 7.5).",
        )

    try:
        side = Decimal(text)
    except InvalidOperation:
        return Decimal(0), "Invalid numeric value. Please enter a valid positive number."

    if not side.is_finite():
        return Decimal(0), "Please enter a finite positive number."

    if side < 0:
        return (
            Decimal(0),
            "Negative values are not allowed. Side length must be greater than zero.",
        )

    if side == 0:
        return Decimal(0), "Zero is not allowed. Side length must be greater than zero."

    if side > MAX_SIDE_LENGTH:
        return (
            Decimal(0),
            "Side length is too large. Please enter a value less than or equal to 1,000,000,000.",
        )

    return side, ""


@app.route("/")
def index():
    """Render the main calculator interface from templates/index.html."""
    return render_template("index.html")


@app.route("/api/health", methods=["GET"])
def health():
    """Health check endpoint confirming server and SQLite database status."""
    db_error = check_database()
    if db_error:
        return (
            jsonify(
                {
                    "status": "error",
                    "database": "disconnected",
                    "message": "Database connection failed.",
                }
            ),
            500,
        )
    return jsonify({"status": "ok", "database": "connected"}), 200


@app.route("/api/calculate", methods=["POST"])
def calculate():
    """Receive side length, validate, compute area on the server, save, and return JSON."""
    if not request.is_json:
        return (
            jsonify(
                {
                    "success": False,
                    "error": "Invalid request format. Please send JSON data.",
                }
            ),
            400,
        )

    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return (
            jsonify(
                {
                    "success": False,
                    "error": "Malformed JSON payload. Expected an object with 'side_length'.",
                }
            ),
            400,
        )

    side, error_msg = validate_side_length(payload.get("side_length"))
    if error_msg:
        return jsonify({"success": False, "error": error_msg}), 400

    # Server-side calculation: Area of Square = Side × Side (A = s²)
    area = side * side

    side_float = float(side)
    area_float = float(area)
    if not (math.isfinite(side_float) and math.isfinite(area_float)):
        return (
            jsonify(
                {
                    "success": False,
                    "error": "Calculated area exceeds the supported numeric range.",
                }
            ),
            400,
        )

    try:
        record = save_calculation(side_float, area_float)
    except Exception:
        app.logger.exception("Failed to save calculation to SQLite database.")
        return (
            jsonify(
                {
                    "success": False,
                    "error": "A database error occurred while saving the calculation.",
                }
            ),
            500,
        )

    # Use Decimal-exact formatted strings in the response so values like 0.3 × 0.3 = 0.09
    # are always crisp and accurate.
    side_display = format_decimal(side)
    area_display = format_decimal(area)
    record["side_display"] = side_display
    record["area_display"] = area_display
    record["formula"] = f"{side_display} × {side_display} = {area_display}"
    record["unit_text"] = f"{area_display} square units"

    return (
        jsonify(
            {
                "success": True,
                "message": "Area calculated and saved successfully.",
                "data": record,
            }
        ),
        201,
    )


@app.route("/api/history", methods=["GET"])
def get_history():
    """Return all saved calculations from the SQLite database."""
    try:
        records = get_all_calculations()
        return jsonify({"success": True, "count": len(records), "data": records}), 200
    except Exception:
        app.logger.exception("Failed to fetch calculation history.")
        return (
            jsonify(
                {
                    "success": False,
                    "error": "Unable to load calculation history from the database.",
                }
            ),
            500,
        )


@app.route("/api/history/<int:calc_id>", methods=["DELETE"])
def remove_history_item(calc_id: int):
    """Delete a single calculation record by ID."""
    try:
        deleted = delete_calculation(calc_id)
        if not deleted:
            return (
                jsonify(
                    {
                        "success": False,
                        "error": f"Calculation record #{calc_id} was not found.",
                    }
                ),
                404,
            )
        return (
            jsonify(
                {
                    "success": True,
                    "message": f"Calculation #{calc_id} deleted.",
                }
            ),
            200,
        )
    except Exception:
        app.logger.exception("Failed to delete calculation record %s.", calc_id)
        return (
            jsonify(
                {
                    "success": False,
                    "error": "Unable to delete the calculation record.",
                }
            ),
            500,
        )


@app.route("/api/history", methods=["DELETE"])
def clear_history():
    """Delete all saved calculation records from the database."""
    try:
        removed_count = clear_all_calculations()
        return (
            jsonify(
                {
                    "success": True,
                    "message": f"Cleared {removed_count} calculation record(s).",
                    "removed_count": removed_count,
                }
            ),
            200,
        )
    except Exception:
        app.logger.exception("Failed to clear calculation history.")
        return (
            jsonify(
                {
                    "success": False,
                    "error": "Unable to clear calculation history.",
                }
            ),
            500,
        )


@app.errorhandler(404)
def handle_not_found(error):
    """Return JSON for unknown API routes, otherwise friendly text."""
    if request.path.startswith("/api/"):
        return jsonify({"success": False, "error": "API endpoint not found."}), 404
    return render_template("index.html"), 404


@app.errorhandler(405)
def handle_method_not_allowed(error):
    """Return JSON for disallowed HTTP methods on API routes."""
    if request.path.startswith("/api/"):
        return (
            jsonify({"success": False, "error": "HTTP method not allowed."}),
            405,
        )
    return "Method Not Allowed", 405


@app.errorhandler(500)
def handle_server_error(error):
    """Return JSON for unexpected server errors on API routes."""
    if request.path.startswith("/api/"):
        return (
            jsonify(
                {
                    "success": False,
                    "error": "An internal server error occurred. Please try again.",
                }
            ),
            500,
        )
    return "Internal Server Error", 500


if __name__ == "__main__":
    init_db()
    port = int(os.environ.get("PORT", 5000))
    debug_mode = os.environ.get("FLASK_DEBUG", "0") == "1"
    app.run(host="0.0.0.0", port=port, debug=debug_mode)
