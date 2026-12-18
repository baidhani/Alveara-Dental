import { useRef } from "react";
import type { KeyboardEvent, ReactNode } from "react";

export interface PlanSection {
  id: string;
  label: string;
  /** The panel's content. It is drawn only once the section has been selected (see `mounted`), and then stays mounted (hidden when not selected). */
  content: ReactNode;
}

interface Props {
  /** Unique per plan: every id inside is built from it, so two plans on one page never share an id. */
  idBase: string;
  /** The tablist's accessible name, e.g. "Sections of Gum health plan". */
  label: string;
  sections: PlanSection[];
  selected: string;
  onSelect: (id: string) => void;
  /** The sections whose panels exist: a panel that loads data is mounted on its first selection, never on a focus move (ALV-N038 AC-5). */
  mounted: ReadonlySet<string>;
  /** Hides the tab row and the panels without unmounting them (the patient-copy preview is shown in their place, ALV-N038 OD-3). */
  hidden?: boolean;
}

/**
 * ALV-N038 (U-012): the sections of one treatment plan as WAI-ARIA tabs with MANUAL activation. Only the selected tab is in the Tab order; Left/Right move focus
 * (wrapping) and Home/End go to the first and last tab, without selecting anything; Enter, Space or a click selects. A tab that receives focus is scrolled into view, so
 * a tab row that scrolls sideways on a narrow screen never hides the focused tab. Panels already shown stay mounted and are only hidden, so what was opened in them survives.
 */
export function PlanSectionTabs({ idBase, label, sections, selected, onSelect, mounted, hidden = false }: Props) {
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const tabId = (id: string) => `${idBase}-tab-${id}`;
  const panelId = (id: string) => `${idBase}-panel-${id}`;

  function focusTab(index: number) {
    const el = tabs.current[(index + sections.length) % sections.length];
    if (!el) return;
    el.focus();
    el.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const move: Record<string, number | undefined> = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: sections.length - 1 };
    const target = move[e.key];
    if (target === undefined) return;
    e.preventDefault();
    focusTab(target);
  }

  return (
    <div className="alv-tp__sections" hidden={hidden}>
      <div className="alv-tabs alv-tp__tabs" role="tablist" aria-label={label}>
        {sections.map((s, i) => {
          const isSelected = s.id === selected;
          return (
            <button key={s.id} ref={(el) => { tabs.current[i] = el; }} type="button" role="tab" id={tabId(s.id)} className="alv-tab"
              aria-selected={isSelected} aria-controls={panelId(s.id)} tabIndex={isSelected ? 0 : -1}
              onClick={() => onSelect(s.id)} onKeyDown={(e) => onKeyDown(e, i)}
              onFocus={(e) => e.currentTarget.scrollIntoView?.({ block: "nearest", inline: "nearest" })}>
              {s.label}
            </button>
          );
        })}
      </div>
      {sections.map((s) => (
        <div key={s.id} role="tabpanel" id={panelId(s.id)} aria-labelledby={tabId(s.id)} tabIndex={0} className="alv-tp__panel" hidden={s.id !== selected}>
          {mounted.has(s.id) ? s.content : null}
        </div>
      ))}
    </div>
  );
}
