# ServiceNow Shipped vs EASA Project Reconciliation

- **ID:** `cat-shipped-mismatch`
- **Category:** Reconciliation
- **Tags:** reconciliation, easa, servicenow, projects, shipping
- **Involved Tables:** `pm_project`, `easa_projects`
- **Involved Fields:** `pm_project.u_shipping_status`, `pm_project.correlation_id`, `easa_projects.status`
- **Last Updated:** 2026-10-14 08:48:15

## Objective & Description
Discrepancy check between ServiceNow Project (`pm_project`) records where delivery/shipping status is marked as 'Shipped', while EASA project delivery remains 'Pending' or unfulfilled.

### Objective
Highlight integration lag or missing webhook callbacks between the ServiceNow integration layer and EASA fulfillment.

## SQL Query Recipe
```sql
-- ServiceNow pm_project vs EASA project delivery discrepancy check
SELECT 
    sn.number AS snow_project_number,
    sn.u_tracking_number,
    sn.u_shipping_status AS snow_shipping_status,
    sn.u_shipped_date AS snow_shipped_date,
    ea.id AS easa_project_id,
    ea.status AS easa_current_status,
    ea.last_sync_time
FROM pm_project sn
INNER JOIN easa_projects ea 
    ON sn.correlation_id = ea.external_reference_id
WHERE sn.u_shipping_status = 'Shipped'
  AND ea.status != 'Delivered'
ORDER BY sn.u_shipped_date DESC;
```

## Public Team Notes & Guidelines
Ensure `correlation_id` is populated in ServiceNow; if empty, match on project title and customer ID.

---
*Synchronized automatically from Schema Workspace Knowledge Base for Microsoft Copilot and team reference.*
