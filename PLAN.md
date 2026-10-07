# Schema: DBML Diagram Viewer MVP

An independent, highly customized Next.js App Router application built from scratch to view, inspect, and explore database schemas defined in DBML (Database Markup Language).

---

## 1. Overview & Core Goals

The goal of this application is to provide a fluid, developer-grade diagram visualization experience for DBML schemas. While referencing architectural context from the sibling project `schema-creator`, this project is built entirely clean and standalone, focusing on an intuitive, responsive canvas workspace with zero account requirements and 100% client-side privacy.

### The 6 Core MVP Functionalities
1. **Tables**: Draggable table cards featuring schema names, table identifiers, field lists, data types, primary keys, nullability, unique flags, and handle ports.
2. **Links (Relationships & Crow's Foot Symbols)**: Interactive connections between referenced fields, smooth-step bezier routing, dynamic side selection, self-referential loop support, and authentic **Crow's Foot ERD symbols** (One to One, One and Only One / Mandatory `||`, Zero or One / Optional `O|`, One or More / Mandatory `>|`, Zero or Many / Optional `>O`, Many `>`), with toggleable classic numeric mode (`1`, `*`) in Settings.
3. **Table Notes**: In-card note previews (collapsible via settings) and full note rendering within the schema explorer inspector.
4. **Field Notes**: Field-level documentation indicators (`MessageSquareText`), tooltip previews, and deep-dive inspection with metadata.
5. **Table Color Header**: Support for DBML `[headercolor: #hex]`, with automated WCAG luminance contrast calculation for readable text (`#142320` or `#ffffff`).
6. **Line Link Play Button & Zoom Percentage**:
   - Floating interactive controls appearing when relationship lines are hovered.
   - Dual-directional play buttons pointing to connected tables.
   - Smooth animated camera navigation/centering onto the target table.
   - Configurable zoom percentage:
     - Visibility threshold zoom % (only show controls when zoom is sufficient).
     - Target jump zoom % (applied when redirecting to the target table).
     - Inline quick-adjustment selector directly in the hover toolbar and in Settings.

---

## 2. Project Architecture & Tech Stack

- **Framework**: Next.js 16 (App Router, Turbopack, React 19)
- **Diagram Canvas**: `@xyflow/react` (React Flow v12) with custom node and edge renderers
- **DBML Parser**: `@dbml/core` running on a local API route (`/api/parse`) for robust AST extraction
- **Editor**: `@uiw/react-codemirror` with custom DBML syntax highlighting rules
- **Layout Engine**: `@dagrejs/dagre` for automated hierarchical graph layout
- **Styling**: Vanilla CSS Design System with CSS variables, DM Sans, IBM Plex Mono, and smooth micro-animations
- **Persistence**: Local browser storage (`localStorage`) preserving source code, table coordinates, and user preferences

---

## 3. Project Structure

```
Schema/
├── package.json               # Project manifest, dependencies, scripts
├── tsconfig.json              # TypeScript compiler configuration
├── next.config.ts             # Next.js build and Turbopack options
├── eslint.config.mjs          # Code quality and linting configuration
├── PLAN.md                    # Project roadmap, MVP specifications & architecture
│
└── src/
    ├── app/
    │   ├── api/
    │   │   └── parse/
    │   │       └── route.ts   # Next.js Route Handler: parses DBML using @dbml/core
    │   ├── globals.css        # Core design system tokens, layout, and component styles
    │   ├── icon.svg           # Application SVG favicon
    │   ├── layout.tsx         # Root layout with font imports and metadata
    │   └── page.tsx           # Entry page rendering the Workspace client component
    │
    ├── components/
    │   ├── workspace.tsx      # Main state coordinator: canvas, sidebar, editor, persistence
    │   ├── diagram.tsx        # React Flow wrapper: nodes, edges, zoom controls, minimap
    │   ├── table-node.tsx     # Custom React Flow table card node renderer
    │   ├── relationship-edge.tsx # Custom React Flow edge with hover play & zoom controls
    │   ├── explorer.tsx       # Searchable sidebar with table list, relationships & inspector
    │   ├── source-editor.tsx  # CodeMirror DBML code editor with syntax highlighting
    │   └── settings-dialog.tsx# Modal dialog for visibility zoom, jump zoom & preferences
    │
    └── lib/
        ├── schema.ts          # Core TypeScript interfaces, constants, and utilities
        ├── parse-dbml.ts      # DBML parser integration and schema normalization
        ├── parse-dbml.test.ts # Unit tests for parser, edge cases, and storage decoding
        ├── layout.ts          # Dagre automated graph layout calculations
        ├── sample.ts          # Default commerce database schema example
        └── storage.ts         # LocalStorage persistence, migration, and validation
```

---

## 4. Component & Module Breakdown

### `src/lib/schema.ts`
- Defines core data models: `SchemaTable`, `SchemaField`, `SchemaRelation`, `Endpoint`, `ViewerSettings`.
- Exposes utility functions: `tableHeight()`, `displayTableName()`, `handleId()`, and `headerTextColor()`.
- Calculates WCAG relative luminance to set contrasting header text colors dynamically.

### `src/lib/parse-dbml.ts`
- Parses DBML strings via `@dbml/core`.
- Normalizes schema models, extracting primary keys, indexes, composite keys, and notes.
- Extracts `headercolor` and relationship endpoints while handling aliases and qualified schema names.
- Translates syntax errors into line/column coordinates for the editor.

### `src/components/table-node.tsx`
- Renders draggable table nodes with color-coded headers.
- Displays field rows with primary key icons, foreign key icons, data types, and note indicators.
- Emits inspection events when clicking table headers or specific fields.

### `src/components/relationship-edge.tsx`
- Computes smooth step and curved bezier lines connecting table handles.
- Detects hover state and renders an `EdgeToolbar` containing:
  - Play button directing to source table.
  - Play button directing to target table.
  - Quick zoom selector adjusting destination zoom %.
- Renders endpoint cardinality indicators (`1`, `*`, `>`).

### `src/components/diagram.tsx`
- Integrates React Flow canvas, Background dots, MiniMap, and custom Canvas Controls.
- Uses `applyNodeChanges` to maintain node dimensions and ensure smooth 60fps dragging.
- Manages auto-layout updates and canvas zoom/pan viewport transitions.

### `src/components/explorer.tsx`
- Searchable list of all tables and relationships with live filtering.
- Inspector pane displaying deep-dive details for selected tables, fields, and connections.
- Direct navigation buttons jumping from inspector into related tables.

### `src/components/source-editor.tsx`
- CodeMirror editor with custom keyword, string, comment, and attribute highlighting.
- Syntax error callout banner pointing to error lines.
- Apply button syncing code changes directly to the diagram.

### `src/components/settings-dialog.tsx`
- Controls for `visibilityZoom` (minimum zoom required for play button appearance).
- Controls for `jumpZoom` (zoom level applied when navigating to a table).
- Toggles for table note previews and diagram minimap.

---

## 5. Execution & Validation Plan

1. **Parser & Unit Testing**:
   - Validate parsing of complex DBML constructs: composite keys, custom schemas, inline references, multi-line notes.
   - Command: `npm test` (5/5 passing).

2. **Type Safety & Build Verification**:
   - Verify strict TypeScript compilation with zero errors: `npm run typecheck`.
   - Verify production bundle compilation: `npm run build`.

3. **User Flow Validation**:
   - Import/drop custom `.dbml` files up to 2 MB.
   - Drag tables to arrange diagram; test automated layout button.
   - Inspect table and field notes in the side panel.
   - Hover relationship lines to inspect and test the play button redirect and zoom settings.
   - Test offline persistence across page reloads.
