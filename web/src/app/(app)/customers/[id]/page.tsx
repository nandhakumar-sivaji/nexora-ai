import type { Metadata } from "next";
import { CustomerProfile } from "@/features/customers/customer-profile";

export const metadata: Metadata = { title: "Customer" };

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  return <CustomerProfile id={(await params).id} />;
}
