import { z } from "zod";

const email = z.email("Enter a valid email address.").max(320);
const password = z
  .string()
  .min(10, "Use at least 10 characters.")
  .max(128, "Use at most 128 characters.");
const required = (message: string, max = 120) => z.string().trim().min(1, message).max(max);

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password.").max(128),
});
export const registerSchema = z.object({
  full_name: required("Enter your name."),
  organization_name: z.string().trim().min(2, "Enter your organization's name.").max(120),
  email,
  password,
});
export const guestRegisterSchema = registerSchema.omit({ organization_name: true });
export const emailSchema = z.object({ email });
export const newPasswordSchema = z.object({ password });
export const organizationSchema = z.object({
  name: z.string().trim().min(2, "Use at least 2 characters.").max(120),
});
export const changePasswordSchema = z.object({
  current_password: z.string().min(1, "Enter your current password.").max(128),
  new_password: password,
});

export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;
