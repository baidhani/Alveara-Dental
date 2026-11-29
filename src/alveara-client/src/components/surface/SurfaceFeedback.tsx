import { createContext, useContext } from "react";
import type { ReactNode } from "react";

/**
 * ALV-N027 S3-11 (Amendment A4 R03 P-4, found in F2c): some screens report a failed save on the PAGE (a status line saying "Not saved: ..." and the shared conflict banner
 * with its Reload), from one runner that every form on the screen uses. While a modal surface is open the page is inert, so that report would sit behind the backdrop
 * and Reload could not be reached. Such a screen wraps its tree in <SurfaceFeedbackProvider value={...}> with the failure it is showing (null when there is none); every
 * modal surface opened inside it draws the same report at the top of its body. Context passes through the portal, so nothing else has to be wired.
 */
const SurfaceFeedbackContext = createContext<ReactNode>(null);

export const SurfaceFeedbackProvider = SurfaceFeedbackContext.Provider;

export function useSurfaceFeedback(): ReactNode {
  return useContext(SurfaceFeedbackContext);
}
