"use server";

import { redirect } from "next/navigation";
import { signOutCustomer } from "@/modules/otp/actions";

/** "Salir" de la tarjeta: borra la sesión del cliente en este celular. */
export async function salirDeLaTarjeta() {
  await signOutCustomer();
  redirect("/tarjeta");
}
