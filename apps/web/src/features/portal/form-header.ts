import { createContext } from "react";

export const PortalFormHeader = createContext<((open: boolean) => void) | null>(null);
