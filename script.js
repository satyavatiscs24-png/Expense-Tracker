// MoneyMate: Income and Expense Tracker
// Transactions are stored in localStorage, so they remain after a page refresh.

const STORAGE_KEY = "moneymate_transactions_v1";
const THEME_KEY = "moneymate_theme_v1";

// Get the HTML elements that JavaScript needs to work with.
const transactionForm = document.getElementById("transactionForm");
const descriptionInput = document.getElementById("description");
const amountInput = document.getElementById("amount");
const typeInput = document.getElementById("type");
const categoryInput = document.getElementById("category");
const dateInput = document.getElementById("date");
const formError = document.getElementById("formError");
const submitButton = document.getElementById("submitButton");
const cancelEditButton = document.getElementById("cancelEdit");

const totalIncomeElement = document.getElementById("totalIncome");
const totalExpenseElement = document.getElementById("totalExpense");
const balanceElement = document.getElementById("balance");
const transactionList = document.getElementById("transactionList");
const filterTypeInput = document.getElementById("filterType");
const searchInput = document.getElementById("searchInput");
const resultsCount = document.getElementById("resultsCount");
const categoryChart = document.getElementById("categoryChart");
const exportButton = document.getElementById("exportButton");
const themeToggle = document.getElementById("themeToggle");
const todayLabel = document.getElementById("todayLabel");

// Load previously saved transactions. If there are none, start with an empty array.
let transactions = loadTransactions();
let editingId = null;

// Format numbers as Indian Rupees.
const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2
});

function formatCurrency(amount) {
  return currencyFormatter.format(amount);
}

// Use a local date instead of UTC to avoid a date shifting in some time zones.
function getLocalDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDate(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

function loadTransactions() {
  try {
    const savedData = localStorage.getItem(STORAGE_KEY);
    const parsedData = savedData ? JSON.parse(savedData) : [];
    return Array.isArray(parsedData) ? parsedData : [];
  } catch (error) {
    console.error("Could not read saved transactions:", error);
    return [];
  }
}

function saveTransactions() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
}

// Calculate the totals from the transactions array.
function calculateTotals() {
  const income = transactions
    .filter((transaction) => transaction.type === "income")
    .reduce((total, transaction) => total + transaction.amount, 0);

  const expenses = transactions
    .filter((transaction) => transaction.type === "expense")
    .reduce((total, transaction) => total + transaction.amount, 0);

  return { income, expenses, balance: income - expenses };
}

// Update the three summary cards.
function updateSummary() {
  const totals = calculateTotals();
  totalIncomeElement.textContent = formatCurrency(totals.income);
  totalExpenseElement.textContent = formatCurrency(totals.expenses);
  balanceElement.textContent = formatCurrency(totals.balance);
}

// Create a DOM element safely and place text inside it.
function createTextElement(tagName, className, text) {
  const element = document.createElement(tagName);
  element.className = className;
  element.textContent = text;
  return element;
}

// Display transactions, applying the selected type and search filters.
function renderTransactions() {
  transactionList.replaceChildren();

  const selectedType = filterTypeInput.value;
  const searchTerm = searchInput.value.trim().toLowerCase();

  const filteredTransactions = transactions
    .filter((transaction) => selectedType === "all" || transaction.type === selectedType)
    .filter((transaction) =>
      `${transaction.description} ${transaction.category}`.toLowerCase().includes(searchTerm)
    )
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);

  if (filteredTransactions.length === 0) {
    const emptyState = document.createElement("div");
    emptyState.className = "empty-state";

    const title = createTextElement("strong", "", transactions.length === 0
      ? "No transactions yet"
      : "No matching transactions");
    const message = createTextElement("span", "", transactions.length === 0
      ? "Add your first income or expense using the form."
      : "Try changing your filter or search term.");

    emptyState.append(title, message);
    transactionList.appendChild(emptyState);
  } else {
    filteredTransactions.forEach((transaction) => {
      const row = document.createElement("article");
      row.className = "transaction-item";

      const main = document.createElement("div");
      main.className = "transaction-main";

      const symbol = createTextElement(
        "span",
        `transaction-symbol ${transaction.type}`,
        transaction.type === "income" ? "↗" : "↘"
      );

      const details = document.createElement("div");
      details.className = "transaction-details";
      details.append(
        createTextElement("div", "transaction-description", transaction.description),
        createTextElement(
          "div",
          "transaction-meta",
          `${transaction.category} · ${formatDate(transaction.date)}`
        )
      );
      main.append(symbol, details);

      const side = document.createElement("div");
      side.className = "transaction-side";
      const sign = transaction.type === "income" ? "+" : "−";
      side.appendChild(createTextElement(
        "div",
        `transaction-amount ${transaction.type}`,
        `${sign}${formatCurrency(transaction.amount)}`
      ));

      const actions = document.createElement("div");
      actions.className = "transaction-actions";

      const editButton = createTextElement("button", "action-button", "Edit");
      editButton.type = "button";
      editButton.setAttribute("aria-label", `Edit ${transaction.description}`);
      editButton.addEventListener("click", () => startEditing(transaction.id));

      const deleteButton = createTextElement("button", "action-button", "Delete");
      deleteButton.type = "button";
      deleteButton.setAttribute("aria-label", `Delete ${transaction.description}`);
      deleteButton.addEventListener("click", () => deleteTransaction(transaction.id));

      actions.append(editButton, deleteButton);
      side.appendChild(actions);
      row.append(main, side);
      transactionList.appendChild(row);
    });
  }

  resultsCount.textContent = `${filteredTransactions.length} of ${transactions.length} transaction(s)`;
}

// Build a simple CSS bar chart showing expenses grouped by category.
function renderCategoryChart() {
  categoryChart.replaceChildren();

  const expensesByCategory = transactions
    .filter((transaction) => transaction.type === "expense")
    .reduce((totals, transaction) => {
      totals[transaction.category] = (totals[transaction.category] || 0) + transaction.amount;
      return totals;
    }, {});

  const categories = Object.entries(expensesByCategory)
    .sort((a, b) => b[1] - a[1]);

  if (categories.length === 0) {
    categoryChart.appendChild(
      createTextElement("p", "empty-chart", "Add expense transactions to see your category summary.")
    );
    return;
  }

  const highestAmount = categories[0][1];

  categories.forEach(([category, amount]) => {
    const row = document.createElement("div");
    row.className = "chart-row";

    const label = createTextElement("span", "chart-category", category);
    const track = document.createElement("div");
    track.className = "chart-track";

    const fill = document.createElement("div");
    fill.className = "chart-fill";
    fill.style.width = `${(amount / highestAmount) * 100}%`;
    track.appendChild(fill);

    const value = createTextElement("span", "chart-value", formatCurrency(amount));
    row.append(label, track, value);
    categoryChart.appendChild(row);
  });
}

// Refresh every part of the dashboard after data changes.
function renderApp() {
  updateSummary();
  renderTransactions();
  renderCategoryChart();
}

// Check the form values before adding or updating a transaction.
function validateForm(description, amount, date) {
  if (!description.trim()) {
    return "Please enter a description.";
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    return "Amount must be a number greater than zero.";
  }

  if (!date) {
    return "Please select a date.";
  }

  if (date > getLocalDateString()) {
    return "Please choose today or an earlier date.";
  }

  return "";
}

// Add a new transaction or save changes to an existing one.
transactionForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const description = descriptionInput.value.trim();
  const amount = Number(amountInput.value);
  const type = typeInput.value;
  const category = categoryInput.value;
  const date = dateInput.value;

  const validationMessage = validateForm(description, amount, date);

  if (validationMessage) {
    formError.textContent = validationMessage;
    return;
  }

  formError.textContent = "";

  if (editingId !== null) {
    transactions = transactions.map((transaction) =>
      transaction.id === editingId
        ? { ...transaction, description, amount, type, category, date }
        : transaction
    );
    stopEditing();
  } else {
    const newTransaction = {
      id: (window.crypto && crypto.randomUUID)
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      description,
      amount,
      type,
      category,
      date,
      createdAt: Date.now()
    };

    transactions.push(newTransaction);
  }

  saveTransactions();
  transactionForm.reset();
  dateInput.value = getLocalDateString();
  renderApp();
});

// Put a selected transaction back into the form so the user can edit it.
function startEditing(id) {
  const transaction = transactions.find((item) => item.id === id);
  if (!transaction) return;

  editingId = id;
  descriptionInput.value = transaction.description;
  amountInput.value = transaction.amount;
  typeInput.value = transaction.type;
  categoryInput.value = transaction.category;
  dateInput.value = transaction.date;

  submitButton.textContent = "Save changes";
  cancelEditButton.classList.remove("hidden");
  formError.textContent = "";
  document.getElementById("formHeading").textContent = "Edit transaction";
  descriptionInput.focus();
}

// Return the form to its normal add-transaction state.
function stopEditing() {
  editingId = null;
  submitButton.textContent = "＋ Add transaction";
  cancelEditButton.classList.add("hidden");
  document.getElementById("formHeading").textContent = "Add transaction";
}

cancelEditButton.addEventListener("click", () => {
  transactionForm.reset();
  dateInput.value = getLocalDateString();
  formError.textContent = "";
  stopEditing();
});

// Delete a transaction after asking the user to confirm.
function deleteTransaction(id) {
  const transaction = transactions.find((item) => item.id === id);
  if (!transaction) return;

  const shouldDelete = window.confirm(`Delete "${transaction.description}"?`);
  if (!shouldDelete) return;

  transactions = transactions.filter((item) => item.id !== id);

  if (editingId === id) {
    transactionForm.reset();
    dateInput.value = getLocalDateString();
    stopEditing();
  }

  saveTransactions();
  renderApp();
}

// Re-render the list whenever a filter or search value changes.
filterTypeInput.addEventListener("change", renderTransactions);
searchInput.addEventListener("input", renderTransactions);

// Export all transactions as a CSV file that can be opened in spreadsheet apps.
exportButton.addEventListener("click", () => {
  if (transactions.length === 0) {
    window.alert("There are no transactions to export yet.");
    return;
  }

  const headers = ["Description", "Amount", "Type", "Category", "Date"];
  const rows = transactions.map((transaction) => [
    transaction.description,
    transaction.amount,
    transaction.type,
    transaction.category,
    transaction.date
  ]);

  // Quote CSV values safely, including values that contain commas or quotes.
  const csvCell = (value) => `"${String(value).replaceAll('"', '""')}"`;
  const csvContent = [headers, ...rows]
    .map((row) => row.map(csvCell).join(","))
    .join("\n");

  const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "moneymate-transactions.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
});

// Switch between light and dark themes and remember the choice.
function applyTheme(theme) {
  document.body.classList.toggle("dark", theme === "dark");
  themeToggle.textContent = theme === "dark" ? "☀" : "☾";
  themeToggle.setAttribute(
    "aria-label",
    theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
  );
}

themeToggle.addEventListener("click", () => {
  const nextTheme = document.body.classList.contains("dark") ? "light" : "dark";
  localStorage.setItem(THEME_KEY, nextTheme);
  applyTheme(nextTheme);
});

// Set today's date and show a friendly date in the header.
dateInput.value = getLocalDateString();
todayLabel.textContent = new Date().toLocaleDateString("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric"
});

// Apply the saved theme, then draw the dashboard.
applyTheme(localStorage.getItem(THEME_KEY) || "light");
renderApp();
