"use client";

import { useLinkStatus } from "next/link";

import { useCutucarEnquanto } from "@/lib/use-transicao-vigiada";

export function VigiaDoLink() {
  useCutucarEnquanto(useLinkStatus().pending);
  return null;
}
