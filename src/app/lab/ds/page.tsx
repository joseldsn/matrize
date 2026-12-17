import { notFound } from "next/navigation";

import { Galeria } from "./galeria";

export const dynamic = "force-dynamic";
export const metadata = { title: "Componentes" };

export default function PaginaLabDs() {
  if (process.env.NODE_ENV === "production" && process.env.MATRIZE_LAB !== "1") notFound();
  return <Galeria />;
}
