import { useEffect, useState } from "react";
import { ConfigEntityPanel } from "../../components/ConfigEntityPanel";
import type { FormValues } from "../../components/ConfigEntityPanel";
import {
  createAppointmentType, createLocation, createOperatory, listAppointmentTypes, listLocations, listOperatories,
  setAppointmentTypeActive, setLocationActive, setOperatoryActive, updateAppointmentType, updateLocation, updateOperatory,
} from "../../services/configApi";
import type { AppointmentTypeRecord, LocationRecord, OperatoryRecord } from "../../services/configApi";
import { useSaveGuard } from "../../components/SaveGuardContext";

/** ALV-N034: natural-key match used by the wizard's save check (the server's uniqueness ignores case). */
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

interface TabProps {
  onDirtyChange: (dirty: boolean) => void;
}

const PERMISSION = "ManagePracticeConfiguration";

/** Operatories hang off the single active location, so adding one is blocked (with the reason) until it exists. */
export function OperatoriesTab({ onDirtyChange }: TabProps) {
  const [hasActiveLocation, setHasActiveLocation] = useState<boolean | null>(null);
  const guard = useSaveGuard();

  useEffect(() => {
    let cancelled = false;
    listLocations(false)
      .then((rows) => !cancelled && setHasActiveLocation(rows.length > 0))
      .catch(() => !cancelled && setHasActiveLocation(null)); // unknown: let the server decide on submit
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <ConfigEntityPanel<OperatoryRecord>
      noun="operatory"
      nounPlural="operatories"
      permission={PERMISSION}
      onDirtyChange={onDirtyChange}
      createDisabledReason={hasActiveLocation === false ? "Create an active location on the Practice tab before adding operatories." : undefined}
      fields={[{ name: "name", label: "Operatory name", type: "text", required: true, maxLength: 120 }]}
      columns={[{ header: "Name", render: (r) => r.name }]}
      load={listOperatories}
      create={(v: FormValues) => guard(() => createOperatory(v.name.trim()), () => ({ kind: "create", noun: "operatory", label: v.name.trim(), submitted: { name: v.name.trim() },
        reload: () => listOperatories(true), find: (rows) => rows.find((r) => sameName(r.name, v.name)) }))}
      update={(row, v) => guard(() => updateOperatory(row.id, v.name.trim(), row.rowVersion), () => ({ kind: "update", noun: "operatory", label: row.name, submitted: { name: v.name.trim() },
        reload: () => listOperatories(true), find: (rows) => rows.find((r) => r.id === row.id) }))}
      setActive={(row, active) => setOperatoryActive(row.id, active, row.rowVersion)}
      toValues={(r) => ({ name: r.name })}
      searchText={(r) => r.name}
    />
  );
}

export function AppointmentTypesTab({ onDirtyChange }: TabProps) {
  const guard = useSaveGuard();
  return (
    <ConfigEntityPanel<AppointmentTypeRecord>
      noun="appointment type"
      nounPlural="appointment types"
      permission={PERMISSION}
      onDirtyChange={onDirtyChange}
      fields={[
        { name: "name", label: "Appointment type name", type: "text", required: true, maxLength: 120 },
        { name: "duration", label: "Default duration (minutes)", type: "number", required: true, min: 5, max: 480, step: 5, hint: "5 to 480 minutes, in steps of 5." },
      ]}
      columns={[
        { header: "Name", render: (r) => r.name },
        { header: "Default duration", render: (r) => `${r.defaultDurationMinutes} min` },
      ]}
      load={listAppointmentTypes}
      create={(v) => guard(() => createAppointmentType(v.name.trim(), Number(v.duration)), () => ({ kind: "create", noun: "appointment type", label: v.name.trim(),
        submitted: { name: v.name.trim(), defaultDurationMinutes: Number(v.duration) }, reload: () => listAppointmentTypes(true), find: (rows) => rows.find((r) => sameName(r.name, v.name)) }))}
      update={(row, v) => guard(() => updateAppointmentType(row.id, v.name.trim(), Number(v.duration), row.rowVersion), () => ({ kind: "update", noun: "appointment type", label: row.name,
        submitted: { name: v.name.trim(), defaultDurationMinutes: Number(v.duration) }, reload: () => listAppointmentTypes(true), find: (rows) => rows.find((r) => r.id === row.id) }))}
      setActive={(row, active) => setAppointmentTypeActive(row.id, active, row.rowVersion)}
      toValues={(r) => ({ name: r.name, duration: String(r.defaultDurationMinutes) })}
      searchText={(r) => r.name}
    />
  );
}

export function LocationPanel({ onDirtyChange }: TabProps) {
  const guard = useSaveGuard();
  return (
    <ConfigEntityPanel<LocationRecord>
      noun="location"
      nounPlural="locations"
      permission={PERMISSION}
      onDirtyChange={onDirtyChange}
      fields={[{ name: "name", label: "Location name", type: "text", required: true, maxLength: 120, hint: "First release supports one active location." }]}
      columns={[{ header: "Name", render: (r) => r.name }]}
      load={listLocations}
      create={(v) => guard(() => createLocation(v.name.trim()), () => ({ kind: "create", noun: "location", label: v.name.trim(), submitted: { name: v.name.trim() },
        reload: () => listLocations(true), find: (rows) => rows.find((r) => sameName(r.name, v.name)) }))}
      update={(row, v) => guard(() => updateLocation(row.id, v.name.trim(), row.rowVersion), () => ({ kind: "update", noun: "location", label: row.name, submitted: { name: v.name.trim() },
        reload: () => listLocations(true), find: (rows) => rows.find((r) => r.id === row.id) }))}
      setActive={(row, active) => setLocationActive(row.id, active, row.rowVersion)}
      toValues={(r) => ({ name: r.name })}
      searchText={(r) => r.name}
    />
  );
}
