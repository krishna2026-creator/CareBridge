import React from 'react';
import { 
  Stethoscope, 
  HandHeart, 
  Activity, 
  Pill, 
  PersonStanding, 
  Video, 
  ShieldCheck, 
  ChevronRight, 
  CheckCircle2 
} from 'lucide-react';
import { motion } from 'motion/react';
import { CareService } from '../types';
import { useLanguage } from '../context/LanguageContext';

interface ServiceCardProps {
  service: CareService;
  onBook: (service: CareService) => void;
  onQuickCall: (service: CareService) => void;
}

export const ServiceCard: React.FC<ServiceCardProps> = ({ service, onBook }) => {
  const { t } = useLanguage();

  const getLocalizedTitleAndDesc = () => {
    switch (service.id) {
      case 'nurse-daily':
        return { title: t.nurseTitle, desc: t.nurseDesc };
      case 'bedside-companion':
        return { title: t.attendantTitle, desc: t.attendantDesc };
      case 'home-diagnostics':
        return { title: t.labTestsTitle, desc: t.labTestsDesc };
      case 'medicine-delivery':
        return { title: t.medsTitle, desc: t.medsDesc };
      case 'physio-session':
        return { title: t.physioTitle, desc: t.physioDesc };
      case 'doctor-geriatric':
        return { title: t.doctorTitle, desc: t.doctorDesc };
      default:
        return { title: service.title, desc: service.shortDesc };
    }
  };

  const localized = getLocalizedTitleAndDesc();

  const renderIcon = () => {
    switch (service.icon) {
      case 'stethoscope':
        return <Stethoscope className="h-5 w-5 text-teal-600 dark:text-teal-400" />;
      case 'hand-heart':
        return <HandHeart className="h-5 w-5 text-blue-600 dark:text-blue-400" />;
      case 'activity':
        return <Activity className="h-5 w-5 text-purple-600 dark:text-purple-400" />;
      case 'pill':
        return <Pill className="h-5 w-5 text-amber-600 dark:text-amber-400" />;
      case 'person-standing':
        return <PersonStanding className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />;
      case 'video':
        return <Video className="h-5 w-5 text-rose-600 dark:text-rose-400" />;
      default:
        return <ShieldCheck className="h-5 w-5 text-teal-600 dark:text-teal-400" />;
    }
  };

  const getAccentStyles = () => {
    switch (service.accentColor) {
      case 'blue':
        return {
          bgBox: 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400',
          badge: 'bg-blue-50 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800',
          btnText: 'text-blue-600 hover:text-blue-800 dark:text-blue-400'
        };
      case 'purple':
        return {
          bgBox: 'bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400',
          badge: 'bg-purple-50 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800',
          btnText: 'text-purple-600 hover:text-purple-800 dark:text-purple-400'
        };
      case 'amber':
        return {
          bgBox: 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400',
          badge: 'bg-amber-50 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
          btnText: 'text-amber-700 hover:text-amber-900 dark:text-amber-400'
        };
      case 'emerald':
        return {
          bgBox: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400',
          badge: 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
          btnText: 'text-emerald-700 hover:text-emerald-900 dark:text-emerald-400'
        };
      case 'rose':
        return {
          bgBox: 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400',
          badge: 'bg-rose-50 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800',
          btnText: 'text-rose-700 hover:text-rose-900 dark:text-rose-400'
        };
      case 'teal':
      default:
        return {
          bgBox: 'bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400',
          badge: 'bg-teal-50 dark:bg-teal-950/80 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800',
          btnText: 'text-teal-600 hover:text-teal-800 dark:text-teal-400'
        };
    }
  };

  const styles = getAccentStyles();

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-30px' }}
      whileHover={{ y: -2 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      id={`service-card-${service.id}`}
      onClick={() => onBook(service)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onBook(service);
        }
      }}
      className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200/90 dark:border-slate-800 hover:border-teal-500/80 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between group focus:outline-none focus:ring-2 focus:ring-teal-500/30"
    >
      <div>
        <div className="flex items-start justify-between gap-3 mb-3.5">
          <div className={`w-10 h-10 rounded-lg ${styles.bgBox} flex items-center justify-center transition-transform group-hover:scale-105 shadow-2xs`}>
            {renderIcon()}
          </div>
          <span className={`text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${styles.badge}`}>
            {service.badge}
          </span>
        </div>

        <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mb-1.5 group-hover:text-teal-700 dark:group-hover:text-teal-400 transition-colors">
          {localized.title}
        </h3>
        <p className="text-slate-600 dark:text-slate-400 leading-relaxed text-xs sm:text-sm mb-3.5 line-clamp-2">
          {localized.desc}
        </p>

        {/* Highlights preview */}
        <div className="space-y-1.5 pt-2.5 border-t border-slate-100 dark:border-slate-800/80">
          {service.highlights.slice(0, 2).map((item, idx) => (
            <div key={idx} className="flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-400">
              <CheckCircle2 className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400 flex-shrink-0 mt-0.5" />
              <span className="line-clamp-1">{item}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-5 pt-3.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
        <span className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm">
          {service.priceFormatted}
        </span>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 dark:text-teal-400 group-hover:translate-x-0.5 transition-transform">
          {t.bookNow} <ChevronRight className="h-3.5 w-3.5" />
        </span>
      </div>
    </motion.div>
  );
};
