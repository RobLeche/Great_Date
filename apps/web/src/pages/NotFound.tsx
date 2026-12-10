import { Link } from "react-router-dom";
import { DateMark } from "../components/Logo";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <DateMark size={64} className="mx-auto" />
      <h1 className="mt-4 text-4xl">Wrong turn</h1>
      <p className="mt-2 text-base-content/70">This page doesn't exist. The good news: your next date still can.</p>
      <Link to="/plan" className="btn btn-primary mt-6">Plan My Date</Link>
    </div>
  );
}
