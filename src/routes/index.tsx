import { createFileRoute } from "@tanstack/react-router";
import { ArjanApp } from "@/components/arjan-app";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return <ArjanApp />;
}
