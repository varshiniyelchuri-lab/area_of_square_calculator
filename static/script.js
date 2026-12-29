/**
 * Client-side JavaScript for Area of Square Calculator
 * Handles validation feedback, Fetch API calls to Flask backend,
 * dynamic SVG label updates, and history management.
 *
 * NOTE: Area calculation strictly occurs on the Python Flask server.
 * JavaScript only sends input and renders server responses.
 */

(() => {
  "use strict";

  const NUMERIC_PATTERN = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;

  // DOM Elements
  const calcForm = document.getElementById("calcForm");
  const sideInput = document.getElementById("sideLength");
  const inputWrapper = document.getElementById("inputWrapper");
  const errorBox = document.getElementById("errorBox");
  const errorMessage = document.getElementById("errorMessage");
  const calculateBtn = document.getElementById("calculateBtn");
  const calculateBtnText = document.getElementById("calculateBtnText");
  const btnSpinner = document.getElementById("btnSpinner");
  const btnCalcIcon = document.getElementById("btnCalcIcon");
  const clearBtn = document.getElementById("clearBtn");
  const sampleChips = document.querySelectorAll(".sample-chip");

  // Server status
  const serverStatus = document.getElementById("serverStatus");
  const serverStatusText = document.getElementById("serverStatusText");

  // Workflow steps
  const stepClient = document.getElementById("stepClient");
  const stepServer = document.getElementById("stepServer");
  const stepDb = document.getElementById("stepDb");

  // Result display
  const resultDisplay = document.getElementById("resultDisplay");
  const responseBadge = document.getElementById("responseBadge");
  const areaValue = document.getElementById("areaValue");
  const areaUnit = document.getElementById("areaUnit");
  const resultSubtext = document.getElementById("resultSubtext");
  const metricSide = document.getElementById("metricSide");
  const metricFormula = document.getElementById("metricFormula");
  const metricArea = document.getElementById("metricArea");
  const resultMeta = document.getElementById("resultMeta");
  const metaRecordId = document.getElementById("metaRecordId");
  const metaTimestamp = document.getElementById("metaTimestamp");

  // SVG labels
  const labelTop = document.getElementById("labelTop");
  const labelLeft = document.getElementById("labelLeft");
  const labelCenterArea = document.getElementById("labelCenterArea");
  const labelCenterUnit = document.getElementById("labelCenterUnit");
  const labelBottom = document.getElementById("labelBottom");

  // History elements
  const historyCount = document.getElementById("historyCount");
  const refreshHistoryBtn = document.getElementById("refreshHistoryBtn");
  const clearHistoryBtn = document.getElementById("clearHistoryBtn");
  const confirmClearGroup = document.getElementById("confirmClearGroup");
  const confirmClearBtn = document.getElementById("confirmClearBtn");
  const cancelClearBtn = document.getElementById("cancelClearBtn");
  const historyTableWrapper = document.getElementById("historyTableWrapper");
  const historyTableBody = document.getElementById("historyTableBody");
  const historyEmptyState = document.getElementById("historyEmptyState");
  const historyError = document.getElementById("historyError");
  const historyErrorText = document.getElementById("historyErrorText");

  // Toast
  const toastEl = document.getElementById("toast");
  let toastTimer = null;

  // Helpers
  function showToast(message, type = "default") {
    toastEl.textContent = message;
    toastEl.className = `toast ${type}`;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 3200);
  }

  function setServerStatus(state, label) {
    serverStatus.className = `status-pill ${state}`;
    serverStatusText.textContent = label;
  }

  function showError(message) {
    errorMessage.textContent = message;
    errorBox.hidden = false;
    inputWrapper.classList.add("has-error");
  }

  function clearError() {
    errorMessage.textContent = "";
    errorBox.hidden = true;
    inputWrapper.classList.remove("has-error");
  }

  function setLoading(isLoading) {
    calculateBtn.disabled = isLoading;
    btnSpinner.hidden = !isLoading;
    btnCalcIcon.hidden = isLoading;
    calculateBtnText.textContent = isLoading ? "Calculating..." : "Calculate Area";
  }

  function resetWorkflowSteps() {
    [stepClient, stepServer, stepDb].forEach((el) => el.classList.remove("active"));
  }

  function activateStep(stepEl) {
    stepEl.classList.add("active");
  }

  function truncateSvgText(text, maxLength = 12) {
    if (text.length <= maxLength) {
      return text;
    }
    return `${text.slice(0, maxLength - 1)}…`;
  }

  /**
   * Client-side pre-validation for immediate UX feedback.
   * The Flask server independently performs the same validation.
   */
  function validateInput(rawText) {
    const value = rawText.trim();
    if (!value) {
      return "Side length cannot be empty. Please enter a positive number.";
    }
    if (!NUMERIC_PATTERN.test(value)) {
      return "Invalid characters detected. Please enter a valid positive number (e.g., 5 or 7.5).";
    }
    const num = Number(value);
    if (!Number.isFinite(num)) {
      return "Please enter a finite positive number.";
    }
    if (num < 0) {
      return "Negative values are not allowed. Side length must be greater than zero.";
    }
    if (num === 0) {
      return "Zero is not allowed. Side length must be greater than zero.";
    }
    if (num > 1_000_000_000) {
      return "Side length is too large. Please enter a value less than or equal to 1,000,000,000.";
    }
    return "";
  }

  function resetResultCard() {
    responseBadge.textContent = "Awaiting Input";
    responseBadge.classList.remove("saved");
    areaValue.textContent = "—";
    areaUnit.textContent = "square units";
    resultSubtext.innerHTML =
      "Enter a positive side length and click <strong>Calculate Area</strong>.";
    metricSide.textContent = "—";
    metricFormula.textContent = "A = s²";
    metricArea.textContent = "—";
    resultMeta.hidden = true;

    // Reset SVG illustration labels
    labelTop.textContent = "s";
    labelLeft.textContent = "s";
    labelCenterArea.textContent = "A = s²";
    labelCenterUnit.textContent = "square units";
    labelBottom.textContent = "Equal sides: Top = Bottom = Left = Right";
    resetWorkflowSteps();
  }

  function renderServerResult(data, httpStatus) {
    // Re-trigger pop animation
    resultDisplay.classList.remove("highlight");
    void resultDisplay.offsetWidth;
    resultDisplay.classList.add("highlight");

    responseBadge.textContent = `HTTP ${httpStatus} · Saved #${data.id}`;
    responseBadge.classList.add("saved");

    areaValue.textContent = data.area_display;
    areaUnit.textContent = "square units";
    resultSubtext.textContent = `For a square with side length ${data.side_display}, the server calculated ${data.unit_text}.`;

    metricSide.textContent = data.side_display;
    metricFormula.textContent = data.formula;
    metricArea.textContent = data.area_display;

    metaRecordId.textContent = `DB Record #${data.id}`;
    metaTimestamp.textContent = `Calculated at ${data.calculated_at}`;
    resultMeta.hidden = false;

    // Update SVG Square Illustration with server-returned values
    const shortSide = truncateSvgText(data.side_display, 9);
    const shortArea = truncateSvgText(data.area_display, 12);
    labelTop.textContent = `s = ${shortSide}`;
    labelLeft.textContent = `s = ${shortSide}`;
    labelCenterArea.textContent = shortArea;
    labelCenterUnit.textContent = "sq. units";
    labelBottom.textContent = `All 4 sides equal ${data.side_display} units`;
  }

  function updateHistoryCount(count) {
    historyCount.textContent = count === 1 ? "1 record" : `${count} records`;
    clearHistoryBtn.disabled = count === 0;
    if (count === 0) {
      hideClearConfirmation();
    }
  }

  function renderHistoryTable(records, highlightId = null) {
    historyError.hidden = true;
    historyTableBody.innerHTML = "";
    updateHistoryCount(records.length);

    if (!records.length) {
      historyTableWrapper.hidden = true;
      historyEmptyState.hidden = false;
      return;
    }

    historyEmptyState.hidden = true;
    historyTableWrapper.hidden = false;

    const fragment = document.createDocumentFragment();
    records.forEach((item) => {
      const tr = document.createElement("tr");
      if (highlightId !== null && item.id === highlightId) {
        tr.classList.add("new-row");
      }

      const tdId = document.createElement("td");
      tdId.className = "cell-id";
      tdId.textContent = `#${item.id}`;

      const tdSide = document.createElement("td");
      tdSide.className = "cell-side";
      tdSide.textContent = item.side_display;

      const tdFormula = document.createElement("td");
      tdFormula.className = "cell-formula";
      tdFormula.textContent = `${item.side_display} × ${item.side_display}`;

      const tdArea = document.createElement("td");
      const areaPill = document.createElement("span");
      areaPill.className = "area-pill";
      areaPill.textContent = item.area_display;
      tdArea.appendChild(areaPill);

      const tdTime = document.createElement("td");
      tdTime.className = "cell-time";
      tdTime.textContent = item.calculated_at;

      const tdAction = document.createElement("td");
      tdAction.className = "col-action";
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn-delete-row";
      delBtn.title = `Delete record #${item.id}`;
      delBtn.setAttribute("aria-label", `Delete calculation #${item.id}`);
      delBtn.innerHTML = `
        <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path fill-rule="evenodd" d="M8.75 1A2.75 2.75 0 006 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 10.23 1.482l.149-.022.841 10.518A2.75 2.75 0 007.596 19h4.807a2.75 2.75 0 002.742-2.53l.841-10.52.149.023a.75.75 0 00.23-1.482A41.03 41.03 0 0014 4.193V3.75A2.75 2.75 0 0011.25 1h-2.5zM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4zM8.58 7.72a.75.75 0 00-1.5.06l.3 7.5a.75.75 0 101.5-.06l-.3-7.5zm4.34.06a.75.75 0 10-1.5-.06l-.3 7.5a.75.75 0 101.5.06l.3-7.5z" clip-rule="evenodd" />
        </svg>
      `;
      delBtn.addEventListener("click", () => deleteHistoryItem(item.id));
      tdAction.appendChild(delBtn);

      tr.append(tdId, tdSide, tdFormula, tdArea, tdTime, tdAction);
      fragment.appendChild(tr);
    });

    historyTableBody.appendChild(fragment);
  }

  function showClearConfirmation() {
    clearHistoryBtn.hidden = true;
    confirmClearGroup.hidden = false;
  }

  function hideClearConfirmation() {
    clearHistoryBtn.hidden = false;
    confirmClearGroup.hidden = true;
  }

  // API Calls
  async function checkServerHealth() {
    try {
      const response = await fetch("/api/health", { method: "GET" });
      if (!response.ok) {
        throw new Error("Server returned an unhealthy status.");
      }
      const data = await response.json();
      if (data.status === "ok" && data.database === "connected") {
        setServerStatus("online", "Server Connected · SQLite Ready");
      } else {
        setServerStatus("offline", "Database Issue Detected");
      }
    } catch {
      setServerStatus("offline", "Server Disconnected");
    }
  }

  async function loadHistory(highlightId = null) {
    try {
      const response = await fetch("/api/history", { method: "GET" });
      const payload = await response.json().catch(() => null);

      if (!response.ok || !payload || !payload.success) {
        throw new Error(
          (payload && payload.error) || "Unable to retrieve calculation history."
        );
      }

      renderHistoryTable(payload.data || [], highlightId);
    } catch (err) {
      historyErrorText.textContent = err.message || "Failed to connect to the server.";
      historyError.hidden = false;
    }
  }

  async function handleCalculateSubmit(event) {
    event.preventDefault();
    clearError();

    const rawValue = sideInput.value;
    const validationError = validateInput(rawValue);
    if (validationError) {
      showError(validationError);
      sideInput.focus();
      return;
    }

    setLoading(true);
    resetWorkflowSteps();
    activateStep(stepClient);

    try {
      const response = await fetch("/api/calculate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ side_length: rawValue.trim() }),
      });

      activateStep(stepServer);

      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload || !payload.success) {
        const message =
          (payload && payload.error) ||
          "Server could not process the request. Please try again.";
        showError(message);
        resetWorkflowSteps();
        return;
      }

      activateStep(stepDb);
      renderServerResult(payload.data, response.status);
      setServerStatus("online", "Server Connected · SQLite Ready");
      showToast(`Area calculated (${payload.data.unit_text}) and saved.`, "success");
      await loadHistory(payload.data.id);
    } catch {
      setServerStatus("offline", "Server Disconnected");
      showError("Unable to reach the Flask server. Make sure app.py is running.");
      resetWorkflowSteps();
      showToast("Connection error: server unreachable.", "error");
    } finally {
      setLoading(false);
    }
  }

  async function deleteHistoryItem(calcId) {
    try {
      const response = await fetch(`/api/history/${calcId}`, {
        method: "DELETE",
      });
      const payload = await response.json().catch(() => null);

      if (!response.ok || !payload || !payload.success) {
        throw new Error(
          (payload && payload.error) || `Unable to delete record #${calcId}.`
        );
      }

      showToast(`Deleted calculation #${calcId}.`, "default");
      await loadHistory();
    } catch (err) {
      showToast(err.message || "Failed to delete record.", "error");
    }
  }

  async function clearAllHistory() {
    confirmClearBtn.disabled = true;
    try {
      const response = await fetch("/api/history", { method: "DELETE" });
      const payload = await response.json().catch(() => null);

      if (!response.ok || !payload || !payload.success) {
        throw new Error(
          (payload && payload.error) || "Unable to clear calculation history."
        );
      }

      hideClearConfirmation();
      showToast("Calculation history cleared.", "default");
      await loadHistory();
    } catch (err) {
      showToast(err.message || "Failed to clear history.", "error");
    } finally {
      confirmClearBtn.disabled = false;
    }
  }

  // Event Listeners
  calcForm.addEventListener("submit", handleCalculateSubmit);

  sideInput.addEventListener("input", () => {
    if (!errorBox.hidden) {
      clearError();
    }
  });

  clearBtn.addEventListener("click", () => {
    sideInput.value = "";
    clearError();
    resetResultCard();
    sideInput.focus();
  });

  sampleChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      sideInput.value = chip.dataset.value || "";
      clearError();
      sideInput.focus();
    });
  });

  refreshHistoryBtn.addEventListener("click", async () => {
    refreshHistoryBtn.disabled = true;
    await checkServerHealth();
    await loadHistory();
    refreshHistoryBtn.disabled = false;
    showToast("History refreshed from SQLite database.", "default");
  });

  clearHistoryBtn.addEventListener("click", showClearConfirmation);
  cancelClearBtn.addEventListener("click", hideClearConfirmation);
  confirmClearBtn.addEventListener("click", clearAllHistory);

  // Initial Load
  checkServerHealth();
  loadHistory();
})();
