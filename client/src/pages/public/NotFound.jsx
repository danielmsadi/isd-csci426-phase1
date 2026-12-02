import { Link } from "react-router-dom";
import { Compass } from "lucide-react";

export default function NotFound() {
  return (
    <div className="not-found">
      <Compass size={40} />
      <h1>Page not found</h1>
      <p className="muted">The page you are looking for does not exist or was moved.</p>
      <Link className="btn btn-primary" to="/">Back to home</Link>
    </div>
  );
}
