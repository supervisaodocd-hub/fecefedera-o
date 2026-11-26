import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';

/**
 * Renders modal content at document.body level so it can never be trapped
 * inside the Leaflet map's stacking context or overlapped by its panes.
 */
export function ModalPortal({ children }: { children: ReactNode }) {
	if (typeof document === 'undefined') return null;
	return createPortal(children, document.body);
}
