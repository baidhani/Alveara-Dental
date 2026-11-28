import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button } from "../../components/Button";
import type { WidgetLoad } from "./useWidgetLoad";

export const FAILED_TEXT = "This could not be loaded.";
export const PRACTICE_TIME_UNAVAILABLE = "Practice time is unavailable, so today's items cannot be shown.";

/**
 * ALV-N027 Amendment A3 R02 section 3.6: the frame every dashboard widget shares - a titled region, its loading / failed (with Retry) / empty / loaded states and its link.
 * `unavailable` is the CR-4 state: no request was made because the practice day is unknown.
 */
export function DashboardWidget<T>({ title, link, linkText, load, retry, unavailable, isEmpty, emptyText, children }: {
  title: string;
  link: string;
  linkText: string;
  load: WidgetLoad<T> | null;
  retry: () => void;
  unavailable?: boolean;
  isEmpty: (data: T) => boolean;
  emptyText: string;
  children: (data: T) => ReactNode;
}) {
  let body: ReactNode;
  if (unavailable || load === null) body = <p>{PRACTICE_TIME_UNAVAILABLE}</p>;
  else if (load.kind === "loading") body = <p role="status">Loading…</p>;
  else if (load.kind === "failed") body = <><p role="alert">{FAILED_TEXT}</p><Button onClick={retry}>Retry</Button></>;
  else body = isEmpty(load.data) ? <p>{emptyText}</p> : children(load.data);

  return (
    <section className="alv-dashboard-widget" role="region" aria-label={title}>
      <h2 className="alv-dashboard-widget__title">{title}</h2>
      {body}
      <Link to={link}>{linkText}</Link>
    </section>
  );
}
