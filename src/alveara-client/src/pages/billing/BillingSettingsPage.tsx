import { useCallback, useEffect, useState } from "react";
import { ErrorState, LoadingState } from "../../components/StatePatterns";
import { isPaymentMethodList, listPaymentMethods } from "../../services/billingApi";
import type { PaymentMethod } from "../../services/billingApi";
import { PaymentMethodsSettings } from "./PaymentMethodsSettings";
import "../diagnosis/Diagnosis.css";
import "./Billing.css";

/**
 * ALV-N027 slice 4 (N27-S4-02, F-193): the practice's billing settings, in the Practice setup menu group. Payment methods used to be managed from every
 * patient's Billing tab; they are a practice setting, so they are managed here instead. The route needs ManageBilling (the permission that edits them);
 * the server's payment-method endpoints are unchanged (reading needs ViewBilling, adding and stopping one needs ManageBilling). The methods panel is the
 * same component as before, so adding, the "already exists" answer and stopping a method behave exactly as they did on the Billing tab.
 * A failed load says it could not load; it never shows an empty list as if the practice had no methods.
 */
export function BillingSettingsPage() {
  const [methods, setMethods] = useState<PaymentMethod[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const load = useCallback((signal?: AbortSignal) => {
    listPaymentMethods(true, signal)
      .then((m) => { if (isPaymentMethodList(m)) { setMethods(m); setFailed(false); } else setFailed(true); })
      .catch(() => { if (!signal?.aborted) setFailed(true); });
  }, []);
  useEffect(() => { const c = new AbortController(); load(c.signal); return () => c.abort(); }, [load]);

  if (failed && methods === null) return <ErrorState title="Could not load the billing settings" description="Check your connection and reload the page." />;
  if (methods === null) return <LoadingState label="Loading the billing settings…" />;

  return (
    <section className="alv-clinical alv-dx alv-bill" aria-labelledby="alv-billing-settings-title">
      <h1 id="alv-billing-settings-title" className="alv-workspace__section-title">Billing settings</h1>
      <p className="alv-clinical__meta">
        The payment methods the practice records payments under. The four built-in methods are always available. A method you add is one of those four kinds for reporting; a method you stop using is no longer
        offered for new payments, and the payments already recorded under it keep showing it. A method is never deleted or renamed.
      </p>
      {/* U-098: no default text; the live region stays mounted so the messages from actions in this visit are announced */}
      <p className="alv-clinical__status" role="status" aria-live="polite">{status}</p>
      <PaymentMethodsSettings methods={methods} onChanged={(m, text) => { setMethods(m); setStatus(text); }} />
    </section>
  );
}
