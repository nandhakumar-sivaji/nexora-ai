import type { Metadata } from "next";
import { ProjectDetail } from "@/features/projects/project-detail";

export const metadata: Metadata = { title: "Project" };

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  return <ProjectDetail id={(await params).id} />;
}
