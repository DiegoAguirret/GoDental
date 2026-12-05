// Cada sección de la página del consultorio es una «hoja» que sube sobre la anterior, con las esquinas de arriba
// redondeadas y un filo fino. Así el cambio de sección se ve claro incluso en pantallas de celular con poco
// contraste. Cada hoja necesita su propio fondo (si no, las esquinas no se ven).
export const SHEET = "relative -mt-8 rounded-t-[28px] shadow-[0_-1px_0_var(--color-line)] lg:-mt-12 lg:rounded-t-[44px]";
