# How to Query Repeat Order / Incident Status

- **ID:** `cat-repeat-status`
- **Category:** Status Mapping
- **Tags:** status, repeat, servicenow, incidents
- **Involved Tables:** `incident`, `sys_user`
- **Involved Fields:** `incident.number`, `incident.state`, `incident.caller_id`, `incident.sys_created_on`
- **Last Updated:** 2026-10-14 08:48:15

## Objective & Description
Identifies repeat or recurring tickets and evaluates resolution states across ServiceNow incident management tables.

### Business Rules
- A ticket is deemed a 'repeat' if the same caller logged another ticket within a rolling 30-day window.
- Tracks both `state` (overall operational state) and `incident_state` (sub-state code).

### Visual Diagram Mapping
Refer to the `incident` and `sys_user` tables in the ERD to see the caller foreign key reference (`incident.caller_id -> sys_user.sys_id`).

## SQL Query Recipe
```sql
-- Query repeat incidents and their current workflow state
SELECT 
    inc.number AS incident_number,
    inc.short_description,
    inc.state AS current_state,
    inc.incident_state,
    inc.caller_id,
    inc.sys_created_on,
    inc.resolved_at,
    COUNT(prev.sys_id) AS repeat_count
FROM incident inc
LEFT JOIN incident prev 
    ON prev.caller_id = inc.caller_id 
    AND prev.sys_created_on < inc.sys_created_on
    AND prev.sys_created_on >= datetime(inc.sys_created_on, '-30 days')
WHERE inc.category = 'Order Processing'
   OR inc.short_description LIKE '%repeat%'
GROUP BY inc.number, inc.short_description, inc.state, inc.incident_state, inc.caller_id, inc.sys_created_on, inc.resolved_at
HAVING COUNT(prev.sys_id) > 0
ORDER BY repeat_count DESC, inc.sys_created_on DESC;
```

## Public Team Notes & Guidelines
Use SQLite `datetime(..., '-30 days')` or SQL Server `DATEADD(day, -30, ...)` depending on the target database environment.

Images or architecture diagrams can be referenced here using Markdown `![Workflow Diagram](/diagrams/repeat-flow.png)`.

---
*Synchronized automatically from Schema Workspace Knowledge Base for Microsoft Copilot and team reference.*
