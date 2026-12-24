import React from 'react';
import { Link } from 'react-router-dom';

export const NotFoundPage: React.FC = () => (
  <div className="mx-auto max-w-lg px-4 py-24 text-center">
    <p className="font-mono text-sm font-semibold text-indigo-600 dark:text-indigo-400">404</p>
    <h1 className="mt-2 text-3xl font-bold text-slate-900 dark:text-white">Page not found</h1>
    <p className="mt-2 text-sm text-slate-500">The page you are looking for doesn&apos;t exist in FileNest.</p>
    <div className="mt-6 flex justify-center gap-3">
      <Link to="/" className="btn-secondary">Go Home</Link>
      <Link to="/tools" className="btn-primary">All Tools</Link>
    </div>
  </div>
);
