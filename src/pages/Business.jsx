
import { useState } from 'react';

export default function Business() {
  const [businessName, setBusinessName] = useState('');
  const [customer, setCustomer] = useState('');
  const [item, setItem] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [price, setPrice] = useState('');
  const [invoice, setInvoice] = useState(null);

  const total = Number(quantity) * Number(price);

  function createInvoice(event) {
    event.preventDefault();

    if (
      !businessName.trim() ||
      !customer.trim() ||
      !item.trim() ||
      Number(quantity) <= 0 ||
      Number(price) < 0
    ) return;

    setInvoice({
      businessName: businessName.trim(),
      customer: customer.trim(),
      item: item.trim(),
      quantity: Number(quantity),
      price: Number(price),
      total
    });
  }

  return (
    <section>
      <h1 className="page-title">Business Workspace</h1>
      <p className="page-subtitle">
        Create simple invoices and calculate your selling prices.
      </p>

      <form className="business-form" onSubmit={createInvoice}>
        <h2>Invoice Generator</h2>

        <input
          value={businessName}
          onChange={e => setBusinessName(e.target.value)}
          placeholder="Your business name"
          required
        />

        <input
          value={customer}
          onChange={e => setCustomer(e.target.value)}
          placeholder="Customer name"
          required
        />

        <input
          value={item}
          onChange={e => setItem(e.target.value)}
          placeholder="Product or service"
          required
        />

        <input
          type="number"
          min="1"
          value={quantity}
          onChange={e => setQuantity(e.target.value)}
          placeholder="Quantity"
          required
        />

        <input
          type="number"
          min="0"
          step="0.01"
          value={price}
          onChange={e => setPrice(e.target.value)}
          placeholder="Unit price (GHS)"
          required
        />

        <p>Invoice total: GH₵ {total.toFixed(2)}</p>

        <button type="submit">Generate Invoice</button>
      </form>

      {invoice && (
        <div className="invoice-preview">
          <h2>{invoice.businessName}</h2>
          <p>Customer: {invoice.customer}</p>
          <hr />
          <p>Item: {invoice.item}</p>
          <p>Quantity: {invoice.quantity}</p>
          <p>Unit price: GH₵ {invoice.price.toFixed(2)}</p>
          <h3>Total: GH₵ {invoice.total.toFixed(2)}</h3>
          <button type="button" onClick={() => window.print()}>
            Print Invoice
          </button>
        </div>
      )}
    </section>
  );
}
