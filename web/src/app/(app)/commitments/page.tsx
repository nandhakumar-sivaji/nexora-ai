import type { Metadata } from "next";
import { CommitmentList } from "@/features/commitments/commitment-list";

export const metadata: Metadata = { title: "Commitments" };

export default function CommitmentsPage() {
  return <CommitmentList />;
}
