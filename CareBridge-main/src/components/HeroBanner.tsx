import React from 'react';
import { 
  ShieldCheck, 
  Clock, 
  CheckCircle,
  Sparkles,
  Award
} from 'lucide-react';
import { motion } from 'motion/react';
import { ServiceCategory } from '../types';
import { useLanguage } from '../context/LanguageContext';

interface HeroBannerProps {
  selectedCategory: ServiceCategory;
  onSelectCategory: (category: ServiceCategory) => void;
  onOpenCallHelp: () => void;
  cityName: string;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  selectedCategory,
  onSelectCategory,
  cityName
}) => {
  const { t } = useLanguage();

  const categories: { id: ServiceCategory; label: string }[] = [
    { id: 'all', label: t.catAll },
    { id: 'nursing', label: t.catNursing },
    { id: 'attendant', label: t.catAttendant },
    { id: 'diagnostics', label: t.catDiagnostics },
    { id: 'pharmacy', label: t.catPharmacy },
    { id: 'physio', label: t.catPhysio },
    { id: 'doctor', label: t.catDoctor },
  ];

  return (
    <section className="max-w-7xl mx-auto px-4 py-4 md:py-6 space-y-5">
      {/* 1. Main Welcoming Hero Card */}
      <motion.div 
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
        className="bg-slate-900 dark:bg-slate-900/90 rounded-2xl p-6 sm:p-8 md:p-10 text-white shadow-sm relative overflow-hidden border border-slate-800"
      >
        <div className="max-w-3xl relative z-10 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 bg-teal-500/15 px-3 py-1 rounded-full text-xs font-semibold border border-teal-400/30 text-teal-200">
              <ShieldCheck className="h-3.5 w-3.5 text-teal-300 flex-shrink-0" />
              {t.policeVerifiedBadge}
            </span>
            <span className="inline-flex items-center gap-1 bg-slate-800/80 px-2.5 py-1 rounded-full text-xs font-medium text-slate-300 border border-slate-700">
              <Clock className="h-3.5 w-3.5 text-teal-400" /> {t.nowServing} {cityName}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold leading-tight tracking-tight text-white">
            {t.heroHeading}
          </h1>

          <p className="text-slate-300 text-sm sm:text-base leading-relaxed max-w-2xl font-normal">
            {t.heroSubheading}
          </p>

          {/* Trust points */}
          <div className="pt-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm text-slate-300">
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-teal-400 flex-shrink-0" />
              <span>{t.seniorConcessionBadge}</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-teal-400 flex-shrink-0" />
              <span>{t.sameDayGuaranteed}</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-teal-400 flex-shrink-0" />
              <span>{t.familyUpdates}</span>
            </div>
          </div>
        </div>
      </motion.div>

      {/* 2. Category Filter Pills */}
      <div className="relative flex items-center gap-2 overflow-x-auto pb-1 pt-1 no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 scroll-smooth">
        {categories.map((cat) => {
          const isSelected = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              id={`categoryBtn_${cat.id}`}
              onClick={() => onSelectCategory(cat.id)}
              className={`relative whitespace-nowrap px-3.5 py-2 rounded-lg font-semibold text-xs sm:text-sm transition cursor-pointer min-h-[40px] flex items-center select-none ${
                isSelected
                  ? 'text-white bg-teal-600 shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-850 shadow-2xs'
              }`}
            >
              <span className="relative z-10">{cat.label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
