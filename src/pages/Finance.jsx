
import { useEffect, useState } from 'react';

const STORAGE_KEY = 'scanty-hub-finance';

export default function Finance() {
  const [entries, setEntries] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    } catch {
      return [];
    }
  });

  const [type, setType] = useState('income');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('General');

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  }, [entries]);

  const income = entries
    .filter(item => item.type === 'income')
    .reduce((sum, item) => sum + item.amount, 0);

  const expenses = entries
    .filter(item => item.type === 'expense')
    .reduce((sum, item) => sum + item.amount, 0);

  function addEntry(event) {
    event.preventDefault();

    const numericAmount = Number(amount);

    if (!description.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      return;
    }

    setEntries(previous => [
      {
        id: crypto.randomUUID(),
        type,
        amount: numericAmount,
        description: description.trim(),
        category,
        date: new Date().toISOString()
      },
      ...previous
    ]);

    setAmount('');
    setDescription('');
  }

  function deleteEntry(id) {
    setEntries(previous => previous.filter(item => item.id !== id));
  }

  return (
    <section>
      <h1 className="page-title">Money Tracker</h1>
      <p className="page-subtitle">
        Track your income, expenses and balance in Ghana cedis.
      </p>

      <div className="finance-summary">
        <div className="finance-card">
          <span>Total Income</span>
          <strong>GH₵ {income.toFixed(2)}</strong>
        </div>

        <div className="finance-card">
          <span>Total Expenses</span>
          <strong>GH₵ {expenses.toFixed(2)}</strong>
        </div>

        <div className="finance-card">
          <span>Balance</span>
          <strong>GH₵ {(income - expenses).toFixed(2)}</strong>
        </div>
      </div>

      <form className="finance-form" onSubmit={addEntry}>
        <h2>Add Transaction</h2>

        <select value={type} onChange={event => setType(event.target.value)}>
          <option value="income">Income</option>
          <option value="expense">Expense</option>
        </select>

        <input
          type="number"
          min="0.01"
          step="0.01"
          value={amount}
          onChange={event => setAmount(event.target.value)}
          placeholder="Amount in GHS"
          required
        />

        <input
          value={description}
          onChange={event => setDescription(event.target.value)}
          placeholder="Description"
          required
        />

        <input
          value={category}
          onChange={event => setCategory(event.target.value)}
          placeholder="Category"
        />

        <button type="submit">Add Transaction</button>
      </form>

      <div className="transaction-list">
        <h2>Transactions</h2>

        {entries.length === 0 ? (
          <p>No transactions yet.</p>
        ) : (
          entries.map(item => (
            <article className="transaction-item" key={item.id}>
              <div>
                <strong>{item.description}</strong>
                <p>{item.category} · {new Date(item.date).toLocaleDateString()}</p>
              </div>

              <strong>
                {item.type === 'income' ? '+' : '-'}
                GH₵ {item.amount.toFixed(2)}
              </strong>

              <button type="button" onClick={() => deleteEntry(item.id)}>
                Delete
              </button>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
