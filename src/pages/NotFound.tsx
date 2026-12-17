import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="flex min-h-[55vh] flex-col items-center justify-center text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-navy-50 text-navy-500">
        <Compass size={26} aria-hidden />
      </span>
      <h1 className="mt-4 font-display text-2xl font-semibold text-navy-900">Page not found</h1>
      <p className="mt-1.5 max-w-sm text-sm text-slate-500">
        The page you are looking for does not exist in the admin dashboard.
      </p>
      <Link to="/dashboard" className="btn-primary mt-5">
        Back to dashboard
      </Link>
    </div>
  );
}
