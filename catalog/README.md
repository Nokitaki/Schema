# Schema Query Catalog & Knowledge Base

This catalog serves as the central playbook and recipe library for querying schema databases (e.g. ServiceNow, EASA).
It is automatically synchronized from the Schema Workspace UI and indexed by Microsoft Copilot Chat (`@workspace`).

## Available Query Recipes

| Recipe | Category | Involved Tables | Description |
| :--- | :--- | :--- | :--- |
| [How to Query Repeat Order / Incident Status](./how-to-query-repeat-order-incident-status.md) | `Status Mapping` | incident, sys_user | Identifies repeat or recurring tickets and evaluates resolution states across ServiceNow incident ma... |
| [ServiceNow Shipped vs EASA Project Reconciliation](./servicenow-shipped-vs-easa-project-reconciliation.md) | `Reconciliation` | pm_project, easa_projects | Discrepancy check between ServiceNow Project (`pm_project`) records where delivery/shipping status i... |
| [Workflow State Transitions & Turnaround Durations](./workflow-state-transitions-turnaround-durations.md) | `Metrics` | metric_instance, task | Calculates time spent in each operational state using ServiceNow Metric Instances (`metric_instance`... |

---
*Updated automatically on 2026-10-22T08:23:41.080Z*
