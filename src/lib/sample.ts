export const SAMPLE_NAME = "commerce.dbml";

export const SAMPLE_SOURCE = `// A little commerce, a lot of connections.
// Select a table to explore its notes.
// Hover a relationship to jump between tables.

Project commerce {
  database_type: 'PostgreSQL'
  Note: 'A small commerce database, ready to explore.'
}

Enum order_status {
  pending
  paid
  shipped
  cancelled
}

Table customers [headercolor: #b9ddd1] {
  id uuid [pk, note: 'A permanent, unique customer identifier.']
  name varchar(120) [not null]
  email varchar(255) [not null, unique, note: 'One account per email address.']
  created_at timestamp [default: \`now()\`]

  Note: 'The people behind every order. Customer profiles are shared across purchases and saved addresses.'
}

Table orders [headercolor: #bdd1ee] {
  id uuid [pk]
  customer_id uuid [not null, ref: > customers.id]
  status order_status [not null, default: 'pending']
  total decimal(10,2) [note: 'Order total in USD, including shipping.']
  placed_at timestamp [default: \`now()\`]

  Note: 'Every order belongs to a customer. Prices are captured at checkout so order history stays accurate.'
}

Table order_items [headercolor: #dccbed] {
  id uuid [pk]
  order_id uuid [not null, ref: > orders.id]
  product_id uuid [not null, ref: > products.id]
  quantity integer [not null, default: 1, note: 'Number of units purchased. Must be greater than zero.']
  unit_price decimal(10,2) [not null, note: 'Price at purchase, independent of the current catalog price.']

  Note: 'The individual products in an order, with their quantity and price at the time of purchase.'
}

Table products [headercolor: #ecd6b3] {
  id uuid [pk]
  category_id uuid [ref: > categories.id]
  name varchar(180) [not null]
  price decimal(10,2) [not null, note: 'Current unit price in USD, before tax.']
  sku varchar(64) [unique]
  in_stock boolean [default: true]

  Note: 'The product catalog. A unique SKU makes each product easy to track.'
}

Table categories [headercolor: #eac8c2] {
  id uuid [pk]
  name varchar(80) [not null]
  slug varchar(80) [unique]

  Note: 'A simple way to organize the catalog into browsable collections.'
}

Table addresses [headercolor: #c9d8b5] {
  id uuid [pk]
  customer_id uuid [not null, ref: > customers.id]
  street varchar(255) [not null]
  city varchar(120) [not null]
  country char(2) [note: 'ISO 3166-1 alpha-2 country code.']

  Note: 'Saved shipping destinations. A customer can have more than one address.'
}
`;

export const STARTER_SOURCE = `// Personal Local Schema (Private · Not Shared)
// Add tables via the Explorer (+ button) or edit DBML directly.

Table items [headercolor: #b9ddd1] {
  id uuid [pk, note: 'Primary identifier']
  name varchar(120) [not null]
  status varchar(40) [not null, default: 'active']
  created_at timestamp [default: \`now()\`]

  Note: 'Starter table for your personal schema.'
}
`;

export const BLANK_SOURCE = `// Personal Local Schema (Private · Not Shared)
// Click "+ New Table" in the left Explorer or write DBML in the editor to start modeling.
`;

