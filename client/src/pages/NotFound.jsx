import { Link } from "react-router-dom";
import { EmptyState } from "../components/StatusMessage";

export default function NotFound() {
  return (
    <main className="page">
      <h1>Page not found</h1>
      <EmptyState>
        That page does not exist. <Link to="/">Go to the home page</Link>.
      </EmptyState>
    </main>
  );
}
