// ALV-N028 G9: the five procedure codes of R05 E8 (raw log 818), created in stage 1 (stage-01b.spec.ts S01.016080) and planned, completed and billed by later
// stages (R05 rows 675-676: L3000 on tooth 14 takes the catalog fee 180.00; L4000 crown). R05 keeps L1000, L3000 and L4000; L2000, L5000 and the crown's
// fee are chosen here (assumption logged in the G9 evidence). Not a test file.

export const CATALOG = [
  { code: "L1000", description: "Exam", category: "Diagnostic", scope: "WholeMouth", fee: 75 },
  { code: "L2000", description: "Adult cleaning", category: "Preventive", scope: "WholeMouth", fee: 110 },
  { code: "L3000", description: "Composite filling", category: "Restorative", scope: "ToothSurface", dentition: "Permanent", fee: 180 },
  { code: "L4000", description: "Crown", category: "Prosthodontic", scope: "Tooth", dentition: "Permanent", fee: 950 },
  { code: "L5000", description: "Extraction", category: "OralSurgery", scope: "Tooth", dentition: "Both", fee: 200 },
] as const;
