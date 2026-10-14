# Microsoft Copilot Workspace Instructions

When answering user queries about database schemas, table joins, repeat status, workflow states, or reconciliation:

1. **Query Catalog Recipes**: Reference the recipes in `catalog/*.md`. These contain verified SQL queries, schema table mappings, and operational business rules.
2. **Schema Definitions**: Consult DBML files in `src/schema/` (`EASA ERD.dbml` and `SNow_ERD.dbml`) for accurate table names, column data types, foreign keys, and indexes.
3. **Repeat Status / Incident Rules**: Reference `catalog/how-to-query-repeat-order-incident-status.md` for rolling time window logic and state codes.
4. **Discrepancy & Reconciliation**: Refer to `catalog/servicenow-shipped-vs-easa-project-reconciliation.md` for correlation ID mappings between ServiceNow and fulfillment systems.
5. **System Definition Dictionary**: Column flags such as PK, FK, Required, and notes should match the Schema Workspace Data Dictionary.
