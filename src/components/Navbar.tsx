import { CalendarCheck2, Droplets } from 'lucide-react';
import type { AppMode } from '../types/healthcare';

interface NavbarProps {
  activeMode: AppMode;
  onModeChange: (mode: AppMode) => void;
  criticalBloodCount: number;
}

export default function Navbar({
  activeMode,
  onModeChange,
  criticalBloodCount,
}: NavbarProps) {
  return (
    <header className="sm:sticky sm:top-0 z-30 bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 py-3 sm:py-0 sm:h-16">
          {/* Brand Wordmark */}
          <button
            type="button"
            onClick={() => onModeChange('appointments')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 rounded-md"
          >
            <span
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-sky-700 text-white shrink-0"
              aria-hidden="true"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="w-4 h-4"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 5v14" />
                <path d="M5 12h14" />
              </svg>
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              CareLink
            </span>
          </button>

          {/* Two-Tab Mode Switcher */}
          <nav
            aria-label="Primary application mode"
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200/80 w-full sm:w-auto"
          >
            <button
              type="button"
              onClick={() => onModeChange('appointments')}
              aria-current={activeMode === 'appointments' ? 'page' : undefined}
              className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
                activeMode === 'appointments'
                  ? 'bg-white text-sky-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarCheck2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Book Hospital Appointment</span>
            </button>

            <button
              type="button"
              onClick={() => onModeChange('blood')}
              aria-current={activeMode === 'blood' ? 'page' : undefined}
              className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 ${
                activeMode === 'blood'
                  ? 'bg-white text-red-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Droplets
                className={`w-4 h-4 shrink-0 ${
                  activeMode === 'blood' ? 'text-red-600' : 'text-red-500/80'
                }`}
                aria-hidden="true"
              />
              <span>Urgent Blood &amp; Donation</span>
              {criticalBloodCount > 0 && (
                <span
                  className={`font-mono text-xs tabular-nums ${
                    activeMode === 'blood' ? 'text-red-700 font-semibold' : 'text-red-600 font-medium'
                  }`}
                  aria-label={`${criticalBloodCount} critical requests`}
                >
                  ({criticalBloodCount})
                </span>
              )}
            </button>
          </nav>
        </div>
      </div>
    </header>
  );
}
