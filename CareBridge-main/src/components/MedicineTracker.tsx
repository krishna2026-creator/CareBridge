import React, { useState, useEffect } from 'react';
import { 
  Pill, 
  CheckCircle2, 
  Clock, 
  Plus, 
  Calendar, 
  Phone, 
  AlertCircle, 
  Volume2, 
  Users, 
  ShieldCheck, 
  HeartHandshake, 
  ShoppingBag, 
  Trash2, 
  X, 
  ChevronRight, 
  Check, 
  RotateCcw, 
  Activity, 
  Ambulance, 
  LogIn, 
  UserPlus, 
  Sparkles,
  Link as LinkIcon,
  Unlink
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Medicine, VitalRecord, Booking, CareService } from '../types';
import { api } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { SERVICES_DATA } from '../data/servicesData';
import { CatalogueStore } from './CatalogueStore';
import { CentralizedCatalogueBar } from './CentralizedCatalogueBar';

interface MedicineTrackerProps {
  onOpenSettings?: () => void;
  bookings?: Booking[];
  onOpenEmergency?: () => void;
  onOpenCallHelp?: () => void;
  onBookService?: (service: CareService) => void;
  onCancelBooking?: (bookingId: string) => void;
}

type TabView = 'today' | 'medicines' | 'appointments' | 'family' | 'store';

export const MedicineTracker: React.FC<MedicineTrackerProps> = ({ 
  onOpenSettings,
  bookings: propBookings,
  onOpenEmergency,
  onOpenCallHelp,
  onBookService,
  onCancelBooking
}) => {
  const { user, isAuthenticated, openAuthModal, linkFamilyCode, unlinkFamilyCode } = useAuth();
  
  // Navigation tab
  const [activeTab, setActiveTab] = useState<TabView>('today');
  
  // Data state
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [vitals, setVitals] = useState<VitalRecord[]>([]);
  const [localBookings, setLocalBookings] = useState<Booking[]>(propBookings || []);
  const [isLoading, setIsLoading] = useState(true);

  // Store category selection
  const [selectedStoreCategory, setSelectedStoreCategory] = useState<'all' | 'medicine' | 'fruits_veggies' | 'grocery'>('all');

  // Interactive feedback
  const [feedbackNotice, setFeedbackNotice] = useState<{ text: string; undoAction?: () => void } | null>(null);

  // Link family code state
  const [familyCodeInput, setFamilyCodeInput] = useState('');
  const [familyNotice, setFamilyNotice] = useState<string | null>(null);

  // Add Medicine modal state
  const [isAddMedOpen, setIsAddMedOpen] = useState(false);
  const [medName, setMedName] = useState('');
  const [medDosage, setMedDosage] = useState('1 Tablet');
  const [medTiming, setMedTiming] = useState<'Morning' | 'Afternoon' | 'Evening' | 'Night'>('Morning');
  const [medInstructions, setMedInstructions] = useState('');

  // Delete Medicine confirmation modal
  const [medToDelete, setMedToDelete] = useState<Medicine | null>(null);

  // Unlink Family confirmation modal
  const [showUnlinkModal, setShowUnlinkModal] = useState(false);

  // Synchronize bookings from prop if updated
  useEffect(() => {
    if (propBookings) {
      setLocalBookings(propBookings);
    }
  }, [propBookings]);

  // Load medicines, vitals, and bookings
  useEffect(() => {
    if (isAuthenticated) {
      loadData();
    }
  }, [isAuthenticated]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [medsData, vitalsData, bookingsData] = await Promise.all([
        api.getMedicines(),
        api.getVitals(),
        api.getBookings()
      ]);
      setMedicines(medsData);
      setVitals(vitalsData);
      if (!propBookings || propBookings.length === 0) {
        setLocalBookings(bookingsData);
      }
    } catch (e) {
      console.warn('Failed to load elder dashboard data', e);
    } finally {
      setIsLoading(false);
    }
  };

  const showNotification = (text: string, undoAction?: () => void) => {
    setFeedbackNotice({ text, undoAction });
    setTimeout(() => {
      setFeedbackNotice(null);
    }, 6000);
  };

  // 1. Toggle Medicine Taken
  const handleToggleTaken = async (id: string) => {
    const targetMed = medicines.find(m => m.id === id);
    if (!targetMed) return;

    const nextTaken = !targetMed.takenToday;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    // Optimistic local update
    setMedicines(prev => prev.map(m => {
      if (m.id === id) {
        return {
          ...m,
          takenToday: nextTaken,
          takenAt: nextTaken ? nowTime : undefined,
          streakDays: nextTaken ? m.streakDays + 1 : Math.max(0, m.streakDays - 1)
        };
      }
      return m;
    }));

    try {
      await api.toggleMedicine(id, nextTaken);
      if (nextTaken) {
        showNotification(`✓ You marked "${targetMed.name}" as taken.`, () => handleToggleTaken(id));
      } else {
        showNotification(`Marked "${targetMed.name}" as not taken yet.`);
      }
    } catch (e) {
      console.warn('Failed to update medicine status', e);
    }
  };

  // 2. Add New Medicine
  const handleAddMedicine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!medName.trim()) return;

    try {
      const newMed = await api.addMedicine({
        name: medName.trim(),
        dosage: medDosage.trim() || '1 Tablet',
        timing: medTiming,
        instructions: medInstructions.trim() || 'Take with a glass of water',
      });

      setMedicines(prev => [...prev, newMed]);
      setMedName('');
      setMedInstructions('');
      setIsAddMedOpen(false);
      showNotification(`✓ "${newMed.name}" was added to your daily schedule.`);
    } catch (e) {
      console.warn('Failed to add medicine', e);
    }
  };

  // 3. Confirm Delete Medicine
  const confirmDeleteMedicine = async () => {
    if (!medToDelete) return;
    const deleted = medToDelete;
    setMedicines(prev => prev.filter(m => m.id !== deleted.id));
    setMedToDelete(null);

    try {
      await api.deleteMedicine(deleted.id);
      showNotification(`"${deleted.name}" was removed from your schedule.`);
    } catch (e) {
      console.warn('Failed to delete medicine', e);
    }
  };

  // 4. Connect Family Code
  const handleConnectFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!familyCodeInput.trim()) {
      setFamilyNotice('Please enter a 6-character code from your family member.');
      return;
    }
    const res = await linkFamilyCode(familyCodeInput.trim());
    setFamilyNotice(res.message);
    setFamilyCodeInput('');
    setTimeout(() => setFamilyNotice(null), 5000);
  };

  const handleQuickDemoLinkFamily = async () => {
    const res = await linkFamilyCode('KIN-9241');
    setFamilyNotice(res.message);
    setTimeout(() => setFamilyNotice(null), 5000);
  };

  const handleConfirmUnlinkFamily = async () => {
    const res = await unlinkFamilyCode();
    setShowUnlinkModal(false);
    setFamilyNotice(res.message);
    setTimeout(() => setFamilyNotice(null), 5000);
  };

  // 5. Speech Synthesis / Read Schedule Aloud
  const handleReadScheduleAloud = () => {
    if (!('speechSynthesis' in window)) {
      alert('Speech audio is not available on this device.');
      return;
    }
    window.speechSynthesis.cancel();
    
    const pendingMeds = medicines.filter(m => !m.takenToday);
    const takenMeds = medicines.filter(m => m.takenToday);
    
    let speechText = `Hello ${user?.name ? user.name.split(' ')[0] : ''}. Here is your schedule for today. `;
    
    if (medicines.length === 0) {
      speechText += "You have no medicines scheduled for today. ";
    } else {
      speechText += `You have ${medicines.length} total medicines. `;
      if (pendingMeds.length === 0) {
        speechText += "All of your medicines for today are already marked as taken. Great job! ";
      } else {
        speechText += `You have ${pendingMeds.length} medicines waiting to be taken. `;
        pendingMeds.forEach(m => {
          speechText += `${m.name}, dosage ${m.dosage}, timing is ${m.timing}. `;
        });
      }
    }

    if (localBookings.length > 0) {
      const b = localBookings[0];
      speechText += `You also have an upcoming appointment: ${b.serviceTitle} with ${b.caregiverName || 'a visiting nurse'} scheduled for ${b.timeSlot}.`;
    }

    const utterance = new SpeechSynthesisUtterance(speechText);
    utterance.rate = 0.82; // Gentle, clear speaking pace for seniors
    utterance.pitch = 1.0;
    window.speechSynthesis.speak(utterance);
  };

  // Greetings based on time of day
  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 17) return 'Good Afternoon';
    return 'Good Evening';
  };

  const todayFormatted = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric'
  }).format(new Date());

  const takenCount = medicines.filter(m => m.takenToday).length;
  const totalMeds = medicines.length;
  const allMedsTaken = totalMeds > 0 && takenCount === totalMeds;

  // Group medicines by timing
  const morningMeds = medicines.filter(m => m.timing === 'Morning');
  const afternoonMeds = medicines.filter(m => m.timing === 'Afternoon');
  const eveningMeds = medicines.filter(m => m.timing === 'Evening');
  const nightMeds = medicines.filter(m => m.timing === 'Night');

  // =========================================================================
  // 1. UNAUTHENTICATED STATE: Clear, large, welcoming sign-in prompt
  // =========================================================================
  if (!isAuthenticated) {
    return (
      <div className="max-w-2xl mx-auto py-8 px-4" id="elderLoggedOutView">
        <div className="rounded-3xl p-8 sm:p-12 bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-800 shadow-md text-center space-y-6">
          <div className="w-20 h-20 rounded-3xl bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300 flex items-center justify-center mx-auto border-2 border-teal-200 dark:border-teal-800">
            <Pill className="h-10 w-10" />
          </div>
          <div className="space-y-3">
            <span className="text-sm font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
              Welcome to Kin Care
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
              Senior Daily Care Dashboard
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 font-medium max-w-lg mx-auto leading-relaxed">
              Please sign in to see your daily medicine schedule, home doctor visits, and stay connected with your family.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4 max-w-md mx-auto">
            <button
              type="button"
              id="elderSignInBtn"
              onClick={() => openAuthModal('login')}
              className="w-full min-h-[52px] px-6 py-3.5 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-base shadow-md transition cursor-pointer flex items-center justify-center gap-2"
            >
              <LogIn className="h-5 w-5" />
              <span>Sign In to My Account</span>
            </button>
            <button
              type="button"
              id="elderRegisterBtn"
              onClick={() => openAuthModal('signup')}
              className="w-full min-h-[52px] px-6 py-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-bold text-base border-2 border-slate-300 dark:border-slate-700 transition cursor-pointer flex items-center justify-center gap-2"
            >
              <UserPlus className="h-5 w-5" />
              <span>Create New Account</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. AUTHENTICATED ELDER DASHBOARD
  // =========================================================================
  return (
    <div className="space-y-6 pb-20 max-w-5xl mx-auto" id="elderDashboard">
      
      {/* ------------------------------------------------------------- */}
      {/* TOP NOTIFICATION / FEEDBACK BANNER (with undo option)         */}
      {/* ------------------------------------------------------------- */}
      <AnimatePresence>
        {feedbackNotice && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="p-4 sm:p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/90 border-2 border-emerald-400 dark:border-emerald-700 text-emerald-950 dark:text-emerald-100 flex items-center justify-between gap-3 shadow-md"
            role="status"
            aria-live="polite"
          >
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-6 w-6 text-emerald-700 dark:text-emerald-400 flex-shrink-0" />
              <span className="text-base sm:text-lg font-bold">{feedbackNotice.text}</span>
            </div>
            {feedbackNotice.undoAction && (
              <button
                type="button"
                onClick={() => {
                  feedbackNotice.undoAction?.();
                  setFeedbackNotice(null);
                }}
                className="px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border-2 border-emerald-600 text-emerald-800 dark:text-emerald-300 font-bold text-sm hover:bg-emerald-100 transition cursor-pointer whitespace-nowrap"
              >
                Undo
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ------------------------------------------------------------- */}
      {/* HEADER: WHO AM I? & TODAY'S DATE                              */}
      {/* ------------------------------------------------------------- */}
      <header className="rounded-3xl p-6 sm:p-8 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 shadow-sm transition-colors">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="px-3 py-1 rounded-full bg-teal-50 dark:bg-teal-950/80 border border-teal-300 dark:border-teal-700 text-teal-800 dark:text-teal-300 text-sm font-bold">
                {todayFormatted}
              </span>
              {user?.linkedFamilyCode ? (
                <span className="px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 text-sm font-bold flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Connected with Family ({user.linkedFamilyCode})</span>
                </span>
              ) : (
                <span className="px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-300 text-sm font-bold">
                  Family Not Connected
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
              {getGreeting()}, {user?.name ? user.name.split(' ')[0] : 'Dear Friend'}
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 font-medium max-w-xl leading-relaxed">
              Here is everything planned for you today. Take your time, and tap any item to see details.
            </p>
          </div>

          {/* Quick Audio & Help Buttons */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <button
              type="button"
              id="elderReadAloudBtn"
              onClick={handleReadScheduleAloud}
              className="min-h-[50px] px-5 py-3 rounded-2xl bg-amber-50 dark:bg-amber-950/80 border-2 border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-200 font-bold text-base hover:bg-amber-100 dark:hover:bg-amber-900/60 transition cursor-pointer flex items-center justify-center gap-2.5 shadow-2xs"
              aria-label="Read today's schedule aloud"
            >
              <Volume2 className="h-5 w-5 text-amber-700 dark:text-amber-400 flex-shrink-0" />
              <span>Read Aloud</span>
            </button>

            {onOpenCallHelp && (
              <button
                type="button"
                id="elderQuickHelpBtn"
                onClick={onOpenCallHelp}
                className="min-h-[50px] px-5 py-3 rounded-2xl bg-teal-50 dark:bg-teal-950/80 border-2 border-teal-300 dark:border-teal-700 text-teal-950 dark:text-teal-200 font-bold text-base hover:bg-teal-100 dark:hover:bg-teal-900/60 transition cursor-pointer flex items-center justify-center gap-2.5 shadow-2xs"
              >
                <Phone className="h-5 w-5 text-teal-700 dark:text-teal-400 flex-shrink-0" />
                <span>Need Help?</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ------------------------------------------------------------- */}
      {/* SIMPLE, LARGE TAB NAVIGATION                                  */}
      {/* ------------------------------------------------------------- */}
      <nav 
        aria-label="Elder Dashboard Sections"
        className="bg-white dark:bg-slate-900 p-2 sm:p-2.5 rounded-3xl border-2 border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-2 overflow-x-auto no-scrollbar"
      >
        {/* Tab 1: Today's Schedule */}
        <button
          type="button"
          id="elderTabToday"
          onClick={() => setActiveTab('today')}
          className={`flex-1 min-w-[150px] min-h-[52px] py-3 px-4 rounded-2xl font-bold text-sm sm:text-base flex items-center justify-center gap-2.5 transition cursor-pointer ${
            activeTab === 'today'
              ? 'bg-teal-700 dark:bg-teal-600 text-white shadow-md'
              : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Calendar className="h-5 w-5" />
          <span>Today's Schedule</span>
        </button>

        {/* Tab 2: My Medicines */}
        <button
          type="button"
          id="elderTabMedicines"
          onClick={() => setActiveTab('medicines')}
          className={`flex-1 min-w-[140px] min-h-[52px] py-3 px-4 rounded-2xl font-bold text-sm sm:text-base flex items-center justify-center gap-2.5 transition cursor-pointer ${
            activeTab === 'medicines'
              ? 'bg-teal-700 dark:bg-teal-600 text-white shadow-md'
              : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Pill className="h-5 w-5" />
          <span>My Medicines</span>
          {totalMeds > 0 && (
            <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${
              activeTab === 'medicines' ? 'bg-teal-900 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200'
            }`}>
              {totalMeds}
            </span>
          )}
        </button>

        {/* Tab 3: Appointments */}
        <button
          type="button"
          id="elderTabAppointments"
          onClick={() => setActiveTab('appointments')}
          className={`flex-1 min-w-[150px] min-h-[52px] py-3 px-4 rounded-2xl font-bold text-sm sm:text-base flex items-center justify-center gap-2.5 transition cursor-pointer ${
            activeTab === 'appointments'
              ? 'bg-teal-700 dark:bg-teal-600 text-white shadow-md'
              : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Clock className="h-5 w-5" />
          <span>Appointments</span>
          {localBookings.length > 0 && (
            <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${
              activeTab === 'appointments' ? 'bg-teal-900 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200'
            }`}>
              {localBookings.length}
            </span>
          )}
        </button>

        {/* Tab 4: Family & Help */}
        <button
          type="button"
          id="elderTabFamily"
          onClick={() => setActiveTab('family')}
          className={`flex-1 min-w-[140px] min-h-[52px] py-3 px-4 rounded-2xl font-bold text-sm sm:text-base flex items-center justify-center gap-2.5 transition cursor-pointer ${
            activeTab === 'family'
              ? 'bg-teal-700 dark:bg-teal-600 text-white shadow-md'
              : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Users className="h-5 w-5" />
          <span>Family & Help</span>
        </button>

        {/* Tab 5: Order Essentials */}
        <button
          type="button"
          id="elderTabStore"
          onClick={() => setActiveTab('store')}
          className={`flex-1 min-w-[150px] min-h-[52px] py-3 px-4 rounded-2xl font-bold text-sm sm:text-base flex items-center justify-center gap-2.5 transition cursor-pointer ${
            activeTab === 'store'
              ? 'bg-teal-700 dark:bg-teal-600 text-white shadow-md'
              : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <ShoppingBag className="h-5 w-5" />
          <span>Order Essentials</span>
        </button>
      </nav>

      {/* ------------------------------------------------------------- */}
      {/* TAB 1: TODAY'S SCHEDULE (The Core Routine)                    */}
      {/* ------------------------------------------------------------- */}
      {activeTab === 'today' && (
        <div className="space-y-6">
          {/* Daily Status Banner */}
          <div className="rounded-3xl p-6 bg-slate-50 dark:bg-slate-900/90 border-2 border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className={`w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0 ${
                allMedsTaken 
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' 
                  : 'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300'
              }`}>
                {allMedsTaken ? <CheckCircle2 className="h-8 w-8" /> : <Clock className="h-8 w-8" />}
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                  {allMedsTaken 
                    ? "All Medicines Taken for Today!" 
                    : `${takenCount} of ${totalMeds} Medicines Taken`}
                </h2>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 font-medium mt-0.5">
                  {allMedsTaken 
                    ? "You are completely up to date. Excellent work!" 
                    : "Tap 'Mark as Taken' on each medicine as you take it."}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsAddMedOpen(true)}
              className="min-h-[48px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm sm:text-base shadow-2xs transition cursor-pointer flex items-center gap-2 self-stretch sm:self-auto justify-center"
            >
              <Plus className="h-5 w-5" />
              <span>Add a Medicine</span>
            </button>
          </div>

          {/* Chronological Schedule Grouping */}
          <div className="space-y-6">
            
            {/* 1. Morning Routine */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-7 border-2 border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <span className="text-xl font-black text-slate-900 dark:text-white">
                  🌅 Morning (8:00 AM – 11:00 AM)
                </span>
              </div>

              {/* Any Morning Appointment */}
              {localBookings.filter(b => b.timeSlot.toLowerCase().includes('morning')).map(apt => (
                <div 
                  key={apt.id} 
                  className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-300 dark:border-amber-800 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <span className="text-xs font-black uppercase tracking-wider text-amber-800 dark:text-amber-300 px-2.5 py-0.5 rounded-md bg-amber-200/80 dark:bg-amber-900/60 inline-block mb-1">
                      Home Visit Scheduled
                    </span>
                    <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                      {apt.serviceTitle}
                    </h3>
                    <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 font-medium">
                      With: <strong>{apt.caregiverName || 'Assigned Nurse'}</strong> ({apt.timeSlot})
                    </p>
                    {apt.notes && (
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 italic">
                        Note: {apt.notes}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveTab('appointments')}
                    className="min-h-[48px] px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm sm:text-base transition cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Calendar className="h-4 w-4" />
                    <span>View Appointment Details</span>
                  </button>
                </div>
              ))}

              {/* Morning Medicines */}
              {morningMeds.length === 0 ? (
                <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 font-medium py-2">
                  No medicines scheduled for the morning.
                </p>
              ) : (
                <div className="space-y-3">
                  {morningMeds.map(med => renderMedicineCard(med))}
                </div>
              )}
            </div>

            {/* 2. Afternoon Routine */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-7 border-2 border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <span className="text-xl font-black text-slate-900 dark:text-white">
                  ☀️ Afternoon (12:00 PM – 3:00 PM)
                </span>
              </div>

              {/* Any Afternoon Appointment */}
              {localBookings.filter(b => b.timeSlot.toLowerCase().includes('afternoon')).map(apt => (
                <div 
                  key={apt.id} 
                  className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-300 dark:border-amber-800 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <span className="text-xs font-black uppercase tracking-wider text-amber-800 dark:text-amber-300 px-2.5 py-0.5 rounded-md bg-amber-200/80 dark:bg-amber-900/60 inline-block mb-1">
                      Home Visit Scheduled
                    </span>
                    <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                      {apt.serviceTitle}
                    </h3>
                    <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 font-medium">
                      With: <strong>{apt.caregiverName || 'Assigned Nurse'}</strong> ({apt.timeSlot})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('appointments')}
                    className="min-h-[48px] px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm sm:text-base transition cursor-pointer flex items-center justify-center gap-2"
                  >
                    <span>View Details</span>
                  </button>
                </div>
              ))}

              {afternoonMeds.length === 0 ? (
                <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 font-medium py-2">
                  No medicines scheduled for the afternoon.
                </p>
              ) : (
                <div className="space-y-3">
                  {afternoonMeds.map(med => renderMedicineCard(med))}
                </div>
              )}
            </div>

            {/* 3. Evening & Night Routine */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-7 border-2 border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <span className="text-xl font-black text-slate-900 dark:text-white">
                  🌙 Evening & Night (6:00 PM – 10:00 PM)
                </span>
              </div>

              {[...eveningMeds, ...nightMeds].length === 0 ? (
                <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 font-medium py-2">
                  No medicines scheduled for the evening or night.
                </p>
              ) : (
                <div className="space-y-3">
                  {[...eveningMeds, ...nightMeds].map(med => renderMedicineCard(med))}
                </div>
              )}
            </div>

          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* TAB 2: MY MEDICINES (Comprehensive Cabinet)                   */}
      {/* ------------------------------------------------------------- */}
      {activeTab === 'medicines' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-3xl border-2 border-slate-200 dark:border-slate-800 shadow-xs">
            <div>
              <h2 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
                <Pill className="h-6 w-6 text-teal-700 dark:text-teal-400" />
                <span>My Prescribed Medicines</span>
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 font-medium mt-1">
                All medicines prescribed for your daily routine. Tap 'Mark as Taken' once you take a dose.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsAddMedOpen(true)}
              className="min-h-[50px] px-6 py-3 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-base shadow-sm transition cursor-pointer flex items-center justify-center gap-2"
            >
              <Plus className="h-5 w-5" />
              <span>Add a Medicine</span>
            </button>
          </div>

          {medicines.length === 0 ? (
            <div className="rounded-3xl p-10 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 text-center space-y-4">
              <Pill className="h-12 w-12 text-slate-400 mx-auto" />
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                You have no medicines listed
              </h3>
              <p className="text-base text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                Add your doctor's prescriptions to receive reminders and let your family know you are well.
              </p>
              <button
                type="button"
                onClick={() => setIsAddMedOpen(true)}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-base transition cursor-pointer inline-flex items-center gap-2"
              >
                <Plus className="h-5 w-5" />
                <span>Add Your First Medicine</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {medicines.map(med => (
                <div 
                  key={med.id}
                  className={`p-5 rounded-3xl border-2 transition flex flex-col justify-between gap-4 ${
                    med.takenToday 
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800' 
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-xl font-black text-slate-900 dark:text-white">
                        {med.name}
                      </h3>
                      <span className="text-xs font-bold uppercase px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                        {med.timing}
                      </span>
                    </div>

                    <p className="text-base font-bold text-teal-800 dark:text-teal-300">
                      Dosage: {med.dosage}
                    </p>

                    <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 font-medium">
                      Instructions: {med.instructions}
                    </p>

                    {med.streakDays > 0 && (
                      <p className="text-xs sm:text-sm text-amber-700 dark:text-amber-400 font-bold">
                        🔥 Taken for {med.streakDays} consecutive days
                      </p>
                    )}
                  </div>

                  {/* Actions Bar */}
                  <div className="flex items-center gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => handleToggleTaken(med.id)}
                      className={`flex-1 min-h-[48px] py-2.5 px-4 rounded-xl font-bold text-base transition cursor-pointer flex items-center justify-center gap-2 ${
                        med.takenToday
                          ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                          : 'bg-teal-700 hover:bg-teal-800 text-white shadow-2xs'
                      }`}
                    >
                      <Check className="h-5 w-5" />
                      <span>{med.takenToday ? 'Taken Today ✓' : 'Mark as Taken'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setMedToDelete(med)}
                      className="min-h-[48px] min-w-[48px] p-2.5 rounded-xl border-2 border-slate-300 dark:border-slate-700 text-slate-500 hover:text-red-600 hover:border-red-300 dark:hover:border-red-800 transition cursor-pointer flex items-center justify-center"
                      title={`Remove ${med.name}`}
                      aria-label={`Remove ${med.name}`}
                    >
                      <Trash2 className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* TAB 3: APPOINTMENTS & HOME VISITS                             */}
      {/* ------------------------------------------------------------- */}
      {activeTab === 'appointments' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-3xl border-2 border-slate-200 dark:border-slate-800 shadow-xs">
            <div>
              <h2 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
                <Calendar className="h-6 w-6 text-teal-700 dark:text-teal-400" />
                <span>My Appointments & Home Visits</span>
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 font-medium mt-1">
                Visiting nurses, physical therapists, and diagnostic visits scheduled for your home.
              </p>
            </div>

            {onBookService && (
              <button
                type="button"
                onClick={() => onBookService(SERVICES_DATA[0])}
                className="min-h-[50px] px-6 py-3 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-base shadow-sm transition cursor-pointer flex items-center justify-center gap-2"
              >
                <Plus className="h-5 w-5" />
                <span>Book a Home Visit</span>
              </button>
            )}
          </div>

          {localBookings.length === 0 ? (
            <div className="rounded-3xl p-10 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 text-center space-y-4">
              <Calendar className="h-12 w-12 text-slate-400 mx-auto" />
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                You don't have any appointments scheduled
              </h3>
              <p className="text-base text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                Need a visiting hospital nurse, physical therapy at home, or diagnostic tests?
              </p>
              {onBookService && (
                <button
                  type="button"
                  onClick={() => onBookService(SERVICES_DATA[0])}
                  className="min-h-[48px] px-6 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-base transition cursor-pointer inline-flex items-center gap-2"
                >
                  <Plus className="h-5 w-5" />
                  <span>Request a Home Nurse</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {localBookings.map((booking) => (
                <div
                  key={booking.id}
                  className="rounded-3xl p-6 sm:p-7 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6"
                >
                  <div className="space-y-2 max-w-xl">
                    <div className="flex items-center gap-2">
                      <span className="px-3 py-1 rounded-full bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300 text-xs font-bold uppercase tracking-wider">
                        {booking.status === 'assigned' ? 'Confirmed & Assigned' : booking.status}
                      </span>
                      <span className="text-sm font-bold text-slate-500 dark:text-slate-400">
                        {booking.visitDate}
                      </span>
                    </div>

                    <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                      {booking.serviceTitle}
                    </h3>

                    <div className="text-base text-slate-700 dark:text-slate-300 font-medium space-y-1">
                      <p>
                        ⏰ Scheduled Time: <strong>{booking.timeSlot}</strong>
                      </p>
                      {booking.caregiverName && (
                        <p>
                          👩‍⚕️ Visiting Specialist: <strong>{booking.caregiverName}</strong>
                          {booking.caregiverRole && ` (${booking.caregiverRole})`}
                        </p>
                      )}
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        📍 Address: {booking.address}
                      </p>
                      {booking.notes && (
                        <p className="text-sm text-slate-600 dark:text-slate-400 italic">
                          Care Notes: {booking.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Actions for Appointment */}
                  <div className="flex flex-col sm:flex-row md:flex-col gap-3 min-w-[200px]">
                    {booking.caregiverPhone ? (
                      <a
                        href={`tel:${booking.caregiverPhone}`}
                        className="min-h-[48px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm sm:text-base transition cursor-pointer flex items-center justify-center gap-2 shadow-2xs"
                      >
                        <Phone className="h-4 w-4" />
                        <span>Call Specialist</span>
                      </a>
                    ) : (
                      onOpenCallHelp && (
                        <button
                          type="button"
                          onClick={onOpenCallHelp}
                          className="min-h-[48px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm sm:text-base transition cursor-pointer flex items-center justify-center gap-2"
                        >
                          <Phone className="h-4 w-4" />
                          <span>Help with Visit</span>
                        </button>
                      )
                    )}

                    {onCancelBooking && (
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Are you sure you want to cancel the visit for ${booking.serviceTitle}?`)) {
                            onCancelBooking(booking.id);
                            setLocalBookings(prev => prev.filter(b => b.id !== booking.id));
                            showNotification(`Cancelled visit for ${booking.serviceTitle}.`);
                          }
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/50 text-slate-600 dark:text-slate-400 font-bold text-sm transition cursor-pointer flex items-center justify-center"
                      >
                        Cancel Appointment
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* TAB 4: FAMILY & HELP (Prominent, Reassuring)                  */}
      {/* ------------------------------------------------------------- */}
      {activeTab === 'family' && (
        <div className="space-y-6">
          {/* SECTION A: EMERGENCY & HELP CONTACTS */}
          <div className="rounded-3xl p-6 sm:p-8 bg-gradient-to-br from-red-50 via-rose-50 to-slate-50 dark:from-red-950/40 dark:via-slate-900 dark:to-slate-900 border-2 border-red-200 dark:border-red-900/60 shadow-sm space-y-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-red-800 dark:text-red-300">
                Immediate Assistance
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mt-1">
                Need Help or Have a Question?
              </h2>
              <p className="text-base sm:text-lg text-slate-700 dark:text-slate-300 font-medium">
                Tap any button below to connect directly with assistance.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              {/* 1. Emergency 108 */}
              <button
                type="button"
                id="elderEmergencyBtn"
                onClick={onOpenEmergency}
                className="min-h-[70px] p-4 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-black text-base sm:text-lg shadow-md transition cursor-pointer flex items-center gap-3"
              >
                <div className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center flex-shrink-0">
                  <Ambulance className="h-7 w-7 text-white" />
                </div>
                <div className="text-left">
                  <span className="block leading-tight">Ambulance</span>
                  <span className="text-xs font-bold text-red-100 block">Dial 108 Dispatch</span>
                </div>
              </button>

              {/* 2. 24/7 Helpline */}
              <button
                type="button"
                id="elderHelplineBtn"
                onClick={onOpenCallHelp}
                className="min-h-[70px] p-4 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-black text-base sm:text-lg shadow-md transition cursor-pointer flex items-center gap-3"
              >
                <div className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center flex-shrink-0">
                  <Phone className="h-6 w-6 text-white" />
                </div>
                <div className="text-left">
                  <span className="block leading-tight">Nurse Helpline</span>
                  <span className="text-xs font-bold text-teal-100 block">Speak to Support</span>
                </div>
              </button>

              {/* 3. Call Family */}
              <a
                href={user?.linkedFamilyCode ? "tel:+15554389210" : undefined}
                onClick={(e) => {
                  if (!user?.linkedFamilyCode) {
                    e.preventDefault();
                    setFamilyNotice('Please connect your family code below first.');
                  }
                }}
                className="min-h-[70px] p-4 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white font-black text-base sm:text-lg shadow-md transition cursor-pointer flex items-center gap-3"
              >
                <div className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center flex-shrink-0">
                  <Users className="h-6 w-6 text-white" />
                </div>
                <div className="text-left">
                  <span className="block leading-tight">Call Family</span>
                  <span className="text-xs font-bold text-purple-100 block">
                    {user?.linkedFamilyCode ? 'Daughter Ananya' : 'Connect First'}
                  </span>
                </div>
              </a>
            </div>
          </div>

          {/* SECTION B: FAMILY CONNECTION STATUS & CODE */}
          <div className="rounded-3xl p-6 sm:p-8 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300 flex items-center justify-center flex-shrink-0">
                  <HeartHandshake className="h-8 w-8" />
                </div>
                <div>
                  <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                    Family Connection
                  </h3>
                  <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 font-medium">
                    {user?.linkedFamilyCode 
                      ? "Your profile is linked with your family. They can see when you take your medicines."
                      : "Connect with your child or caregiver so they can help manage your care."}
                  </p>
                </div>
              </div>

              {/* Elder Senior Code Card */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 text-left sm:text-right">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block uppercase">
                  Your Senior Code
                </span>
                <span className="text-xl font-black font-mono text-teal-700 dark:text-teal-400 block">
                  {user?.elderCode || 'ELD-4021'}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Share this if family asks
                </span>
              </div>
            </div>

            {familyNotice && (
              <div className="p-4 rounded-2xl bg-teal-50 dark:bg-teal-950/80 border-2 border-teal-300 dark:border-teal-800 text-teal-950 dark:text-teal-200 text-base font-bold text-center">
                {familyNotice}
              </div>
            )}

            {user?.linkedFamilyCode ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-300 dark:border-emerald-800">
                <div className="space-y-1">
                  <span className="text-xs font-bold uppercase text-emerald-800 dark:text-emerald-300">
                    Active Connection
                  </span>
                  <p className="text-lg font-black text-slate-900 dark:text-white">
                    Linked with Family Account: {user.linkedFamilyCode}
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-300 font-medium">
                    All updates to medicines and appointments are shared safely with your family.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowUnlinkModal(true)}
                  className="min-h-[48px] px-5 py-2.5 rounded-xl border-2 border-slate-300 dark:border-slate-700 hover:border-red-400 text-slate-600 dark:text-slate-400 hover:text-red-600 font-bold text-sm transition cursor-pointer"
                >
                  Disconnect Family
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <form onSubmit={handleConnectFamily} className="flex flex-col sm:flex-row items-stretch gap-3">
                  <div className="flex-1">
                    <input
                      type="text"
                      value={familyCodeInput}
                      onChange={(e) => setFamilyCodeInput(e.target.value)}
                      placeholder="Enter 6-character Family Code (e.g. KIN-9241)"
                      className="w-full min-h-[52px] px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 text-base sm:text-lg font-mono text-slate-900 dark:text-white outline-none focus:border-teal-600"
                    />
                  </div>
                  <button
                    type="submit"
                    className="min-h-[52px] px-6 py-3 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-base transition cursor-pointer flex items-center justify-center gap-2"
                  >
                    <LinkIcon className="h-5 w-5" />
                    <span>Connect Family</span>
                  </button>
                </form>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleQuickDemoLinkFamily}
                    className="min-h-[48px] px-5 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950/60 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-bold text-sm sm:text-base transition cursor-pointer flex items-center gap-2"
                  >
                    <Check className="h-5 w-5 text-teal-600" />
                    <span>One-Tap Connect with Daughter Ananya (KIN-9241)</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* SECTION C: RECENT HEALTH READINGS AUDIT */}
          <div className="rounded-3xl p-6 sm:p-8 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div>
              <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
                <Activity className="h-6 w-6 text-purple-700 dark:text-purple-400" />
                <span>Recent Health Readings</span>
              </h3>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 font-medium mt-1">
                Vital signs recorded during home nurse visits and family check-ins.
              </p>
            </div>

            {vitals.length === 0 ? (
              <p className="text-base text-slate-500 dark:text-slate-400 font-medium py-4">
                No health readings recorded yet.
              </p>
            ) : (
              <div className="space-y-3 pt-2">
                {vitals.slice(0, 3).map((vital) => (
                  <div
                    key={vital.id}
                    className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border-2 border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="px-3.5 py-1.5 rounded-xl bg-teal-100 dark:bg-teal-950 text-teal-900 dark:text-teal-200 text-base font-bold">
                        BP: {vital.bloodPressure}
                      </span>
                      <span className="px-3.5 py-1.5 rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-900 dark:text-blue-200 text-base font-bold">
                        Sugar: {vital.sugarLevel}
                      </span>
                      <span className="px-3.5 py-1.5 rounded-xl bg-purple-100 dark:bg-purple-950 text-purple-900 dark:text-purple-200 text-base font-bold">
                        {vital.pulseSpO2}
                      </span>
                    </div>

                    <div className="text-sm font-medium text-slate-500 dark:text-slate-400">
                      Recorded {vital.timestamp} by {vital.recordedBy}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* TAB 5: ORDER ESSENTIALS (Medicines & Groceries Store)         */}
      {/* ------------------------------------------------------------- */}
      {activeTab === 'store' && (
        <div className="space-y-6">
          <CentralizedCatalogueBar
            activeCategory={selectedStoreCategory}
            onSelectCategory={(category) => setSelectedStoreCategory(category)}
            onTrackDeliveries={() => setSelectedStoreCategory('all')}
            title="Doorstep Medicines & Fresh Essentials"
            subtitle="Order your prescriptions or fresh fruits and groceries for delivery right to your door."
          />

          <CatalogueStore
            userRole="elder"
            initialCategory={selectedStoreCategory}
          />
        </div>
      )}

      {/* ============================================================= */}
      {/* MODALS: ADD MEDICINE, DELETE CONFIRM, UNLINK CONFIRM          */}
      {/* ============================================================= */}

      {/* 1. Modal: Add New Medicine */}
      <AnimatePresence>
        {isAddMedOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 sm:p-8 border-2 border-slate-300 dark:border-slate-800 shadow-2xl space-y-6 text-slate-900 dark:text-white"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-2xl font-black">Add a Medicine</h3>
                  <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 font-medium">
                    Enter the name and timing for your reminder.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddMedOpen(false)}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  aria-label="Close dialog"
                >
                  <X className="h-6 w-6" />
                </button>
              </div>

              <form onSubmit={handleAddMedicine} className="space-y-4">
                <div>
                  <label className="block text-base font-bold mb-1.5">
                    Medicine Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={medName}
                    onChange={(e) => setMedName(e.target.value)}
                    placeholder="e.g. Telmisartan 40mg or Calcium D3"
                    className="w-full min-h-[50px] px-4 py-3 bg-slate-50 dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 rounded-2xl text-base font-medium outline-none focus:border-teal-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-base font-bold mb-1.5">
                      Dosage
                    </label>
                    <input
                      type="text"
                      value={medDosage}
                      onChange={(e) => setMedDosage(e.target.value)}
                      placeholder="e.g. 1 Tablet"
                      className="w-full min-h-[50px] px-4 py-3 bg-slate-50 dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 rounded-2xl text-base font-medium outline-none focus:border-teal-600"
                    />
                  </div>

                  <div>
                    <label className="block text-base font-bold mb-1.5">
                      Time of Day
                    </label>
                    <select
                      value={medTiming}
                      onChange={(e) => setMedTiming(e.target.value as any)}
                      className="w-full min-h-[50px] px-4 py-3 bg-slate-50 dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 rounded-2xl text-base font-bold outline-none focus:border-teal-600"
                    >
                      <option value="Morning">Morning (8:00 AM)</option>
                      <option value="Afternoon">Afternoon (1:00 PM)</option>
                      <option value="Evening">Evening (6:00 PM)</option>
                      <option value="Night">Night (9:00 PM)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-base font-bold mb-1.5">
                    Special Instructions (Optional)
                  </label>
                  <input
                    type="text"
                    value={medInstructions}
                    onChange={(e) => setMedInstructions(e.target.value)}
                    placeholder="e.g. Take after breakfast with warm water"
                    className="w-full min-h-[50px] px-4 py-3 bg-slate-50 dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 rounded-2xl text-base font-medium outline-none focus:border-teal-600"
                  />
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setIsAddMedOpen(false)}
                    className="w-full sm:w-1/2 min-h-[50px] py-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-bold rounded-2xl text-base transition cursor-pointer text-slate-700 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="w-full sm:w-1/2 min-h-[50px] py-3 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-2xl text-base shadow transition cursor-pointer"
                  >
                    Save Medicine
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 2. Modal: Confirm Remove Medicine (Forgiving Error Prevention) */}
      <AnimatePresence>
        {medToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 sm:p-8 border-2 border-slate-300 dark:border-slate-800 shadow-2xl space-y-5 text-slate-900 dark:text-white"
            >
              <div className="w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-400 flex items-center justify-center">
                <AlertCircle className="h-8 w-8" />
              </div>
              <div>
                <h3 className="text-2xl font-black">
                  Remove This Medicine?
                </h3>
                <p className="text-base text-slate-600 dark:text-slate-300 font-medium mt-2 leading-relaxed">
                  Are you sure you want to remove <strong>"{medToDelete.name}"</strong> from your daily schedule?
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setMedToDelete(null)}
                  className="flex-1 min-h-[50px] py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-bold text-base transition cursor-pointer"
                >
                  Keep Medicine
                </button>
                <button
                  type="button"
                  onClick={confirmDeleteMedicine}
                  className="flex-1 min-h-[50px] py-3 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-bold text-base transition cursor-pointer"
                >
                  Yes, Remove
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 3. Modal: Confirm Disconnect Family */}
      <AnimatePresence>
        {showUnlinkModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 sm:p-8 border-2 border-slate-300 dark:border-slate-800 shadow-2xl space-y-5 text-slate-900 dark:text-white"
            >
              <div className="w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-400 flex items-center justify-center">
                <Unlink className="h-8 w-8" />
              </div>
              <div>
                <h3 className="text-2xl font-black">
                  Disconnect from Family?
                </h3>
                <p className="text-base text-slate-600 dark:text-slate-300 font-medium mt-2 leading-relaxed">
                  If you disconnect, your family will no longer be able to see your medicine schedule or assist with orders.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUnlinkModal(false)}
                  className="flex-1 min-h-[50px] py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-bold text-base transition cursor-pointer"
                >
                  Stay Connected
                </button>
                <button
                  type="button"
                  onClick={handleConfirmUnlinkFamily}
                  className="flex-1 min-h-[50px] py-3 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-bold text-base transition cursor-pointer"
                >
                  Disconnect
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );

  // Helper render function for individual medicine row in Today's view
  function renderMedicineCard(med: Medicine) {
    return (
      <div 
        key={med.id}
        className={`p-4 sm:p-5 rounded-2xl border-2 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          med.takenToday 
            ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800' 
            : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
        }`}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h4 className={`text-lg sm:text-xl font-black ${
              med.takenToday ? 'text-emerald-950 dark:text-emerald-200' : 'text-slate-900 dark:text-white'
            }`}>
              {med.name}
            </h4>
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200">
              {med.dosage}
            </span>
          </div>

          <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 font-medium">
            {med.instructions}
          </p>

          {med.takenToday && med.takenAt && (
            <p className="text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 pt-0.5">
              <CheckCircle2 className="h-4 w-4" />
              <span>Marked as taken at {med.takenAt}</span>
            </p>
          )}
        </div>

        {/* Primary Action Button */}
        <div className="flex items-center gap-2">
          {med.takenToday ? (
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="px-4 py-2.5 rounded-xl bg-emerald-100 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-100 font-bold text-sm sm:text-base flex items-center gap-1.5">
                <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Taken ✓</span>
              </span>
              <button
                type="button"
                onClick={() => handleToggleTaken(med.id)}
                className="px-3 py-2.5 rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700 text-xs sm:text-sm font-bold transition cursor-pointer"
                title="Mark as not taken yet"
              >
                Undo
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => handleToggleTaken(med.id)}
              className="w-full sm:w-auto min-h-[48px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-base shadow-2xs transition cursor-pointer flex items-center justify-center gap-2"
            >
              <Check className="h-5 w-5" />
              <span>Mark as Taken</span>
            </button>
          )}
        </div>
      </div>
    );
  }
};
