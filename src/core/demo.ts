import { data } from "./data";

// Los textos de ayuda con datos de ejemplo (código 123456) solo se muestran en la demo.
export const DEMO_CODE = "123456";
export const showDemoHints = () => data.kind === "demo" || process.env.NEXT_PUBLIC_DEMO_HINTS === "1";
