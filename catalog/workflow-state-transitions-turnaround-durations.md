# Workflow State Transitions & Turnaround Durations

- **ID:** `cat-state-transitions`
- **Category:** Metrics
- **Tags:** metrics, audit, state, sla
- **Involved Tables:** `metric_instance`, `task`
- **Involved Fields:** `metric_instance.value`, `metric_instance.duration_seconds`, `task.number`
- **Last Updated:** 2026-10-14 08:48:15

## Objective & Description
Calculates time spent in each operational state using ServiceNow Metric Instances (`metric_instance`) or Audit logs.

### Purpose
Identifies SLA bottlenecks where tickets linger in 'Awaiting Customer' or 'Pending Vendor' status.

## SQL Query Recipe
```sql
-- Audit record query for state changes and turnaround duration
SELECT 
    m.id AS metric_id,
    m.id_value AS ticket_number,
    m.field AS tracked_field,
    m.value AS state_entered,
    m.start AS entered_at,
    m.end AS exited_at,
    m.duration_seconds
FROM metric_instance m
WHERE m.definition = 'State Duration'
  AND m.start >= datetime('now', '-7 days')
ORDER BY m.id_value, m.start ASC;
```

## Public Team Notes & Guidelines
Metric instance tables grow rapidly; always include a date boundary index check.

---
*Synchronized automatically from Schema Workspace Knowledge Base for Microsoft Copilot and team reference.*
