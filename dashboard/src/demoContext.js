import { createContext, useContext } from "react";

// true inside the /demo area: links stay inside it, and the data is a sample
export const DemoContext = createContext(false);
export const useIsDemo = () => useContext(DemoContext);