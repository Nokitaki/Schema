# DBML (Database Markup Language) Guide & Syntax Reference

This guide provides a comprehensive reference on DBML syntax, explaining how to define schemas, tables, fields, and relationships, as well as clarifying which features are **official DBML standards** versus **custom enhancements** built into this viewer application.

---

## 1. Official DBML vs. Viewer Enhancements

A common question is: **Were the relationship syntaxes customized by us, or are they built into DBML?**

> **The relationship syntax (`>`, `<`, `-`, `<>`, inline `[ref: ...]`, and standalone `Ref: ...`) is 100% official standard DBML**, defined by the open-source DBML specification (maintained by Holistics / dbdocs.io) and parsed using `@dbml/core`.

Here is the exact distinction:

| Feature | Standard DBML | Custom Viewer Enhancement | Description |
| :--- | :---: | :---: | :--- |
| **Relationship Operators (`>`, `<`, `-`, `<>`)** | **Yes** | No | Standard DBML cardinality symbols. |
| **Standalone `Ref:` & Inline `[ref: ...]`** | **Yes** | No | Standard DBML syntax for foreign keys. |
| **Referential Actions (`delete: cascade`)** | **Yes** | No | Standard DBML constraint actions. |
| **Composite Foreign Keys `Ref: a.(x, y) > b.(x, y)`** | **Yes** | No | Standard DBML multi-column reference format. |
| **Field Constraints (`[pk]`, `[not null]`, etc.)** | **Yes** | No | Standard DBML column attributes. |
| **Crow's Foot ERD Symbols (`||`, `O|`, `>|`, `>O`)** | No | **Yes** | The viewer interprets DBML cardinalities + column nullability (`not null` / `pk`) to render standard Crow's Foot markers on canvas lines. |
| **`[headercolor: #hex]` Setting** | Extension | **Yes** | The viewer reads `headercolor` in table settings and dynamically recolors the table card header with automatic readable text contrast. |
| **Relationship Play Navigation** | No | **Yes** | Hovering an edge provides directional jump buttons that center the canvas on the connected table. |
| **Interactive Color Picker** | No | **Yes** | Clicking the color swatch on a table card updates the DBML code in real time. |

---

## 2. Relationship Syntax Reference

DBML supports two ways to declare relationships: **Standalone** and **Inline**.

### 2.1 The 4 Relationship Operators

| Operator | Meaning | Conceptual Example | What it says |
| :---: | :--- | :--- | :--- |
| `>` | **Many-to-One** | `orders.user_id > users.id` | Many orders belong to 1 user. |
| `<` | **One-to-Many** | `users.id < orders.user_id` | 1 user has many orders. |
| `-` | **One-to-One** | `profiles.user_id - users.id` | 1 profile belongs to exactly 1 user. |
| `<>` | **Many-to-Many** | `products.id <> tags.id` | Many products associate with many tags. |

---

### 2.2 Standalone `Ref` Definition

Standalone references are written outside of table blocks (usually at the bottom of the file).

#### Basic Reference
```dbml
Ref: orders.user_id > users.id
```

#### Named Reference (Constraint Name)
```dbml
Ref fk_orders_customer: orders.customer_id > customers.id
```

#### Composite (Multi-Column) Foreign Key
Wrap composite columns in parentheses `(...)`:
```dbml
Ref: order_items.(order_id, item_id) > orders.(id, item_id)
```

#### Referential Actions (`delete` and `update`)
Supported actions: `cascade`, `restrict`, `set null`, `set default`, `no action`.
```dbml
Ref: orders.user_id > users.id [delete: cascade, update: no action]
```

#### Grouped `Ref` Block
Define multiple references without repeating the `Ref:` prefix:
```dbml
Ref {
  orders.customer_id > customers.id
  order_items.order_id > orders.id
  profiles.user_id - users.id
}
```

---

### 2.3 Inline `ref` Definition

You can embed the foreign key directly inside the column declaration using `[ref: ...]`:

```dbml
Table orders {
  id int [pk, increment]
  customer_id int [ref: > customers.id]                   // Many-to-one
  payment_profile_id int [unique, ref: - profiles.id]    // One-to-one
}
```

With referential actions inline:
```dbml
Table order_items {
  id int [pk]
  order_id int [ref: > orders.id, delete: cascade]
}
```

---

## 3. Mandatory vs. Optional Syntax (Modality)

In DBML, **there are no special arrow symbols for mandatory or optional**. 

Instead, **Mandatory vs. Optional is controlled directly by the column's nullability constraints** (`[not null]` vs. omitting `not null`):

### 3.1 Syntax Rules

| Requirement | Column Syntax | Resulting ERD Symbol | Meaning |
| :--- | :--- | :---: | :--- |
| **Mandatory** | Add `[not null]` or `[pk]` | **`||`** or **`>|`** | A related record is strictly required. |
| **Optional** | Omit `not null` *(nullable by default)* | **`O|`** or **`>O`** | The foreign key can be empty / `NULL`. |

---

### 3.2 Code Comparison Examples

#### A. Mandatory Relationship (`One or More >|` or `One and Only One ||`)
When a foreign key **cannot be null** (meaning the parent record is strictly required):

```dbml
Table orders {
  id int [pk]                             // Mandatory (||): Primary key is always not null
  user_id int [not null, ref: > users.id] // Mandatory (>|): [not null] makes this mandatory
}
```
> Because `user_id` has `[not null]`, the ERD draws **`>|` (One or More / Mandatory Many)**.

#### B. Optional Relationship (`Zero or Many >O` or `Zero or One O|`)
When a foreign key **can be null** (e.g. an order that doesn't have an assigned sales rep yet, or a user without a manager):

```dbml
Table orders {
  id int [pk]
  sales_rep_id int [ref: > reps.id]        // Optional (>O): No 'not null', so column is nullable
}
```
> Because `sales_rep_id` is nullable (no `not null`), the ERD draws **`>O` (Zero or Many / Optional Many)**.

---

### 3.3 Summary Matrix

| Cardinality | Column Nullability | Visual Crow's Foot | Label in Details Card |
| :---: | :--- | :---: | :--- |
| **One (`-` or `1`)** | `[pk]` or `[not null]` | **`||`** | **One and Only One (Mandatory)** |
| **One (`-` or `1`)** | *Nullable (default)* | **`O|`** | **Zero or One (Optional)** |
| **Many (`>` or `*`)** | `[not null]` | **`>|`** | **One or More (Mandatory)** |
| **Many (`>` or `*`)** | *Nullable (default)* | **`>O`** | **Zero or Many (Optional)** |

---

## 4. Tables and Columns Syntax Reference

### 4.1 Table Definition

```dbml
// Standard table
Table users {
  id int [pk]
  username varchar [not null]
}

// Table with schema namespace
Table auth.credentials {
  user_id int [pk]
  password_hash varchar [not null]
}

// Table with alias
Table transactions as txn {
  id int [pk]
}

// Table with notes and custom header color
Table accounts [headercolor: #8C9EFF, note: 'Core customer accounts table'] {
  id varchar [pk]
  name varchar
}
```

### 4.2 Column Definition Syntax

Syntax: `column_name data_type [attributes]`

```dbml
Table demo {
  // Primary key and auto-increment
  id integer [pk, increment]

  // Not null and unique constraints
  email varchar(255) [not null, unique]

  // Default values
  status varchar [default: 'active']
  created_at timestamp [default: `now()`]

  // Notes/Documentation on columns
  discount_rate decimal [note: 'Percentage between 0.00 and 1.00']

  // Combined settings
  tenant_id uuid [not null, ref: > tenants.id, note: 'Multi-tenant partition key']
}
```

### 4.3 Table Indexes & Composite Keys

You can specify primary keys, composite keys, and unique indexes inside an `indexes` block:

```dbml
Table order_items {
  order_id int
  product_id int
  quantity int

  indexes {
    (order_id, product_id) [pk]              // Composite primary key
    order_id [name: 'idx_order_items_order'] // Custom named index
    (product_id, quantity) [unique]          // Composite unique index
  }
}
```

---

## 5. Viewer-Specific Features

### 5.1 Custom Table Header Color
Add `[headercolor: #hex]` to the table definition header:
```dbml
Table orders [headercolor: #10b981] {
  id int [pk]
}
```
* **Interactive Editing**: Click on the colored circle next to any table name on the canvas or in the inspector to open the color picker and swatch palette. The color changes in the DBML code automatically.
* **Smart Contrast**: The viewer automatically determines whether the table header text should be dark or white for optimal contrast (WCAG standards).

### 5.2 Relationship Line Play Navigation
* **Hovering any relationship line** reveals interactive directional buttons:
  * Click the arrow button pointing toward Table A to smoothly pan/center the canvas to Table A.
  * Click the arrow button pointing toward Table B to smoothly pan/center the canvas to Table B.
* **Zoom Settings**:
  * **Visibility Threshold**: Controls the minimum zoom level needed before line play buttons appear.
  * **Jump Zoom %**: Controls the magnification applied when clicking to navigate to a connected table.

### 5.3 Draggable Details Card
* Click any table, field, or relationship line to view rich metadata in the floating inspector.
* Drag the card using its header bar anywhere on the screen.
* Click the reset icon (`RotateCcw`) to return the card to the top-right default position.
* Toggle the card on or off using the Eye icon in the top toolbar.

---

## 6. Complete Example Schema

Here is a full, working DBML schema demonstrating tables, header colors, notes, composite keys, and all 4 relationship types:

```dbml
// ==========================================
// E-COMMERCE DEMO SCHEMA
// ==========================================

Table users [headercolor: #3b82f6, note: 'Registered customer accounts'] {
  id int [pk, increment]
  username varchar [not null, unique]
  email varchar [not null, unique]
  created_at timestamp [default: `now()`]
}

Table profiles [headercolor: #8b5cf6, note: 'Extended user personal info'] {
  id int [pk]
  user_id int [unique, not null, ref: - users.id, note: '1-to-1 link to users']
  bio text
  avatar_url varchar
}

Table orders [headercolor: #10b981, note: 'Customer purchase orders'] {
  id int [pk, increment]
  user_id int [not null, ref: > users.id]
  total_amount decimal(10, 2) [not null, default: 0.00]
  status varchar [not null, default: 'pending']
  created_at timestamp [default: `now()`]
}

Table order_items [headercolor: #f59e0b, note: 'Items belonging to an order'] {
  id int [pk, increment]
  order_id int [not null]
  product_id int [not null]
  quantity int [not null, default: 1]
  price decimal(10, 2) [not null]
}

Table products [headercolor: #06b6d4, note: 'Catalog products'] {
  id int [pk, increment]
  sku varchar [not null, unique]
  name varchar [not null]
  price decimal(10, 2) [not null]
}

Table tags [headercolor: #ec4899, note: 'Categorization tags'] {
  id int [pk, increment]
  name varchar [not null, unique]
}

// Standalone Relationships
Ref: orders.id < order_items.order_id [delete: cascade] // One-to-Many
Ref: order_items.product_id > products.id              // Many-to-One
Ref: products.id <> tags.id                            // Many-to-Many
```
