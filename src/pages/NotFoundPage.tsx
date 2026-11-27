import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { LogoMark } from '@/components/ui/LogoMark';

export function NotFoundPage() {
  return (
    <div className="min-h-screen bg-ll-bg flex items-center justify-center p-6">
      <div className="ll-glass-card-strong max-w-md w-full p-8 text-center flex flex-col items-center gap-4">
        <LogoMark className="w-12 h-12" />
        <p className="font-mono text-xs font-semibold text-ll-primary-accessible">404 · PAGE NOT FOUND</p>
        <h1 className="font-display font-bold text-2xl text-ll-navy">This loop does not exist</h1>
        <p className="text-sm text-ll-muted">
          The page you tried to open isn&apos;t part of your LifeLoop AI workspace.
        </p>
        <Link
          to="/"
          className="ll-btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to LifeLoop AI
        </Link>
      </div>
    </div>
  );
}
