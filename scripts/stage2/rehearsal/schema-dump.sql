-- ALV-N028 S2-G (contract R02 3.11): a canonical dump of a database's schema, one line per object property, for comparing an upgraded database with a
-- fresh head database (scripts/stage2/rehearsalChecks.mjs schema). Run with sqlcmd -y 0 (the check skips header and dash lines). Read-only. Object names use the database collation; the *_desc catalog columns (Latin1_General_CI_AS_KS_WS) are converted to it, so CONCAT never mixes collations.
-- Covered: tables, columns (type, length, precision, scale, nullability, collation, identity, computed text, default text), primary keys, unique and other
-- indexes (key columns in order with direction, included columns, filter, uniqueness), check constraints (definition, enabled, trusted), foreign keys
-- (columns, referenced columns, actions, enabled, trusted), triggers (table, kind, disabled, full definition hash), views, procedures and functions
-- (definition hash), sequences. A system-generated name (DF__/PK__/UQ__/CK__/FK__ with a random suffix) is replaced by its kind and object, so two
-- databases built the same way compare equal; every name a migration gives is compared as is.
SET NOCOUNT ON;

DECLARE @sys TABLE (object_id int PRIMARY KEY, canonical nvarchar(400));
INSERT INTO @sys (object_id, canonical)
SELECT o.object_id, CASE WHEN o.is_ms_shipped = 0 AND o.name LIKE N'[A-Z][A-Z][_][_]%[_][_]%' AND o.name LIKE N'%[_][_][0-9A-F][0-9A-F][0-9A-F][0-9A-F]%'
    THEN LEFT(o.name, 2) + N'(system name on ' + OBJECT_NAME(o.parent_object_id) + N')' ELSE o.name END
FROM sys.objects o WHERE o.type IN ('D', 'PK', 'UQ', 'C', 'F');

SELECT CONCAT(N'T|', s.name, N'.', t.name) FROM sys.tables t JOIN sys.schemas s ON s.schema_id = t.schema_id WHERE t.is_ms_shipped = 0;

SELECT CONCAT(N'C|', t.name, N'|', c.name, N'|', TYPE_NAME(c.user_type_id), N'|', c.max_length, N'|', c.precision, N'|', c.scale, N'|null=', c.is_nullable,
    N'|', ISNULL(c.collation_name, N'-'), N'|identity=', c.is_identity, N'|computed=', ISNULL(cc.definition, N'-'), N'|default=', ISNULL(dc.definition, N'-'),
    N'|default name=', ISNULL(ds.canonical, N'-'))
FROM sys.columns c JOIN sys.tables t ON t.object_id = c.object_id
LEFT JOIN sys.computed_columns cc ON cc.object_id = c.object_id AND cc.column_id = c.column_id
LEFT JOIN sys.default_constraints dc ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id
LEFT JOIN @sys ds ON ds.object_id = dc.object_id
WHERE t.is_ms_shipped = 0;

SELECT CONCAT(N'I|', t.name, N'|', ISNULL(ks.canonical, i.name), N'|', i.type_desc COLLATE DATABASE_DEFAULT, N'|unique=', i.is_unique, N'|pk=', i.is_primary_key, N'|uqc=', i.is_unique_constraint,
    N'|filter=', ISNULL(i.filter_definition, N'-'), N'|disabled=', i.is_disabled,
    N'|keys=', (SELECT STRING_AGG(CONCAT(c.name, CASE WHEN ic.is_descending_key = 1 THEN N' DESC' ELSE N'' END), N',') WITHIN GROUP (ORDER BY ic.key_ordinal)
               FROM sys.index_columns ic JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
               WHERE ic.object_id = i.object_id AND ic.index_id = i.index_id AND ic.key_ordinal > 0),
    N'|include=', ISNULL((SELECT STRING_AGG(c.name, N',') WITHIN GROUP (ORDER BY c.name)
               FROM sys.index_columns ic JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
               WHERE ic.object_id = i.object_id AND ic.index_id = i.index_id AND ic.is_included_column = 1), N'-'))
FROM sys.indexes i JOIN sys.tables t ON t.object_id = i.object_id
LEFT JOIN sys.key_constraints k ON k.parent_object_id = i.object_id AND k.unique_index_id = i.index_id
LEFT JOIN @sys ks ON ks.object_id = k.object_id
WHERE t.is_ms_shipped = 0 AND i.type > 0;

SELECT CONCAT(N'K|', t.name, N'|', ISNULL(s.canonical, k.name), N'|', k.definition, N'|disabled=', k.is_disabled, N'|trusted=', 1 - k.is_not_trusted)
FROM sys.check_constraints k JOIN sys.tables t ON t.object_id = k.parent_object_id LEFT JOIN @sys s ON s.object_id = k.object_id;

SELECT CONCAT(N'F|', t.name, N'|', ISNULL(s.canonical, f.name), N'|', OBJECT_NAME(f.referenced_object_id),
    N'|', (SELECT STRING_AGG(CONCAT(COL_NAME(fc.parent_object_id, fc.parent_column_id), N'->', COL_NAME(fc.referenced_object_id, fc.referenced_column_id)), N',')
           WITHIN GROUP (ORDER BY fc.constraint_column_id) FROM sys.foreign_key_columns fc WHERE fc.constraint_object_id = f.object_id),
    N'|delete=', f.delete_referential_action_desc COLLATE DATABASE_DEFAULT, N'|update=', f.update_referential_action_desc COLLATE DATABASE_DEFAULT, N'|disabled=', f.is_disabled, N'|trusted=', 1 - f.is_not_trusted)
FROM sys.foreign_keys f JOIN sys.tables t ON t.object_id = f.parent_object_id LEFT JOIN @sys s ON s.object_id = f.object_id;

SELECT CONCAT(N'TR|', OBJECT_NAME(tr.parent_id), N'|', tr.name, N'|instead_of=', tr.is_instead_of_trigger, N'|disabled=', tr.is_disabled,
    N'|events=', (SELECT STRING_AGG(te.type_desc COLLATE DATABASE_DEFAULT, N',') WITHIN GROUP (ORDER BY te.type_desc) FROM sys.trigger_events te WHERE te.object_id = tr.object_id),
    N'|sha256=', CONVERT(char(64), HASHBYTES('SHA2_256', CAST(OBJECT_DEFINITION(tr.object_id) AS nvarchar(max))), 2))
FROM sys.triggers tr WHERE tr.parent_class = 1;

SELECT CONCAT(N'M|', o.type_desc COLLATE DATABASE_DEFAULT, N'|', o.name, N'|sha256=', CONVERT(char(64), HASHBYTES('SHA2_256', CAST(OBJECT_DEFINITION(o.object_id) AS nvarchar(max))), 2))
FROM sys.objects o WHERE o.type IN ('V', 'P', 'FN', 'IF', 'TF') AND o.is_ms_shipped = 0;

SELECT CONCAT(N'S|', q.name, N'|', TYPE_NAME(q.user_type_id), N'|start=', CAST(q.start_value AS nvarchar(40)), N'|increment=', CAST(q.increment AS nvarchar(40)),
    N'|cycle=', q.is_cycling)
FROM sys.sequences q;
