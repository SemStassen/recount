import { Button } from "@recount/ui/button";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({ component: App });

function App() {
  return (
    <main>
      <Button>Test</Button>
    </main>
  );
}
