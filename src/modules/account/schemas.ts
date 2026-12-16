import { z } from "zod";

export const profileSchema = z.object({
  name: z.string().trim().min(2, "Poné tu nombre.").max(80, "Máximo 80 caracteres."),
  email: z.string().trim().toLowerCase().email("Revisá el mail."),
  currentPassword: z.string().min(1, "Poné tu contraseña actual para confirmar."),
});

export const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Poné tu contraseña actual."),
    newPassword: z
      .string()
      .min(10, "Tiene que tener al menos 10 caracteres.")
      .max(128, "Máximo 128 caracteres."),
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "No coincide con la nueva contraseña.",
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ["newPassword"],
    message: "Tiene que ser distinta de la actual.",
  });
