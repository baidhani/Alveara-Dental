/**
 * ALV-N027 slice 5 Part B (F-134): a page tells the bell that one of its own actions changed the caller's notifications, so the bell asks the server again at
 * once instead of at its next minute. The signal carries NO data - no id, count, name or text: the bell always reads the counts from the server. Send it only
 * after the server operation has succeeded; a refused or failed action sends nothing.
 */
const EVENT = "alveara:notifications-changed";

export function signalNotificationsChanged(): void {
  window.dispatchEvent(new Event(EVENT));
}

/** Listens for the signal; returns the function that stops listening (call it when the component unmounts). */
export function onNotificationsChanged(listener: () => void): () => void {
  const handler = () => listener();
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}
