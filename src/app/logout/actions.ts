"use server";

import { redirect } from "next/navigation";

import { signOut } from "@/auth";

export async function logoutAction() {
  await signOut({ redirect: false });
  redirect("/");
}

export async function trocarContaAction() {
  await signOut({ redirect: false });
  redirect("/login");
}
