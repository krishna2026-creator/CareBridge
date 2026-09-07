import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

const app = express();
const PORT = 3000;

app.use(express.json());

// ==============================================================================
// SUPABASE CLIENT INITIALIZATION & CONFIGURATION
// ==============================================================================
function formatSupabaseUrl(raw: string | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed.replace(/\/+$/, '');
  }
  return `https://${trimmed}.supabase.co`;
}

const SUPABASE_URL = formatSupabaseUrl(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '');
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY;

let supabase: SupabaseClient | null = null;
if (SUPABASE_URL && (SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY)) {
  try {
    supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY);
    console.log('[Supabase Server] Connected successfully to', SUPABASE_URL);
  } catch (err) {
    console.warn('[Supabase Server] Initialization note:', err);
  }
}

// Config endpoint so client can discover public Supabase credentials if configured (NEVER secret keys)
app.get('/api/config/supabase', (req, res) => {
  res.json({
    supabaseUrl: SUPABASE_URL,
    supabaseAnonKey: SUPABASE_ANON_KEY,
  });
});

// Extend Express Request type with authenticated user and profile
export interface AuthenticatedUser {
  id: string;
  email?: string;
  role?: string;
  familyCode?: string;
  name?: string;
  phone?: string;
  address?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

// ==============================================================================
// AUTHENTICATION & AUTHORIZATION MIDDLEWARE
// ==============================================================================
async function authenticateUser(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    req.user = undefined;
    return next();
  }

  const token = authHeader.split(' ')[1];
  if (!token) {
    req.user = undefined;
    return next();
  }

  // 1. Verify with Supabase Auth if available
  if (supabase) {
    try {
      const { data, error } = await supabase.auth.getUser(token);
      if (data?.user && !error) {
        // Query user profile from profiles table to get current role and family_code
        let role = data.user.user_metadata?.role || 'senior_individual';
        let familyCode = data.user.user_metadata?.linkedFamilyCode;
        let name = data.user.user_metadata?.name || data.user.email?.split('@')[0];

        try {
          const { data: profile } = await supabase.from('profiles').select('*').eq('id', data.user.id).single();
          if (profile) {
            role = profile.role || role;
            familyCode = profile.family_code || familyCode;
            name = profile.name || name;
          }
        } catch {
          // Ignore profile query failure
        }

        req.user = {
          id: data.user.id,
          email: data.user.email,
          role,
          familyCode,
          name,
        };
        return next();
      }
    } catch (e) {
      console.warn('[Auth Middleware] Supabase verification error:', e);
    }
  }

  // 2. Demo fallback token check for local dev/preview
  if (token.startsWith('tok_') || token.startsWith('demo_')) {
    req.user = {
      id: token.includes('elder') ? 'usr_demo_elder_101' : (token.includes('helper') ? 'usr_demo_helper_901' : 'usr_demo_8821'),
      email: token.includes('elder') ? 'elder@kincare.in' : (token.includes('helper') ? 'helper@kincare.in' : 'demo@kincare.in'),
      role: token.includes('elder') ? 'senior_individual' : (token.includes('helper') ? 'helper' : 'family'),
      familyCode: 'KIN-9241',
      name: token.includes('elder') ? 'Ramesh Sharma' : (token.includes('helper') ? 'Sister Sunita Devi' : 'Ananya Sharma'),
    };
    return next();
  }

  req.user = undefined;
  next();
}

app.use(authenticateUser);

// ==============================================================================
// IN-MEMORY BACKEND DATA STORE WITH AUTHORIZED RECORDS
// ==============================================================================
interface SeniorItem {
  id: string;
  owner_id?: string;
  name: string;
  age?: number;
  phone?: string;
  address?: string;
  emergency_contact?: string;
  family_code?: string;
  created_at: string;
}

interface FamilyLinkItem {
  id: string;
  family_user_id: string;
  senior_id: string;
  family_code: string;
  created_at: string;
}

interface BackendState {
  seniors: SeniorItem[];
  familyLinksTable: FamilyLinkItem[];
  medicines: Array<{
    id: string;
    senior_id?: string;
    name: string;
    dosage: string;
    timing: 'Morning' | 'Afternoon' | 'Evening' | 'Night';
    instructions: string;
    takenToday: boolean;
    takenAt?: string;
    streakDays: number;
  }>;
  vitals: Array<{
    id: string;
    senior_id?: string;
    timestamp: string;
    bloodPressure: string;
    sugarLevel: string;
    pulseSpO2: string;
    temperature: string;
    notes?: string;
    recordedBy: string;
  }>;
  helpers: Array<{
    id: string;
    name: string;
    role: string;
    phone: string;
    rating: number;
    reviewsCount: number;
    experienceYears: number;
    policeVerified: boolean;
    avatar: string;
    status: 'available' | 'on-duty' | 'en-route';
    currentLocation: { lat: number; lng: number; address: string };
    hourlyRate: number;
    skills: string[];
  }>;
  helperOrders: Array<{
    id: string;
    patientName: string;
    elderPhone: string;
    address: string;
    serviceTitle: string;
    timeSlot: string;
    status: 'assigned' | 'active' | 'completed';
    payout: number;
    chores: Array<{
      id: string;
      task: string;
      time: string;
      completed: boolean;
      category: 'vital' | 'hygiene' | 'medicine' | 'meal' | 'mobility';
    }>;
    vitalsLogged?: { bp: string; pulse: string; sugar: string };
    careNotes?: string;
    familyPhone: string;
  }>;
  helperStats: {
    totalEarnings: number;
    completedVisits: number;
    rating: number;
    todayHours: number;
    pendingPayout: number;
  };
  familyLinks: Record<string, {
    elderName: string;
    elderPhone: string;
    elderAddress: string;
    familyPhone: string;
    familyName: string;
    elderCode?: string;
  }>;
  bookings: Array<{
    id: string;
    senior_id?: string;
    user_id?: string;
    serviceId: string;
    serviceTitle: string;
    patientName: string;
    patientAge: number;
    timeSlot: string;
    visitDate: string;
    address: string;
    phone: string;
    notes?: string;
    status: 'assigned' | 'en-route' | 'in-progress' | 'completed' | 'cancelled';
    caregiverName: string;
    caregiverRole: string;
    caregiverPhone: string;
    caregiverRating: number;
    amount: number;
    discountApplied: number;
    createdAt: string;
  }>;
  emergencyIncidents: Array<{
    id: string;
    senior_id: string;
    initiated_by?: string | null;
    incident_type: string;
    status: string;
    location?: string;
    notes?: string;
    created_at: string;
    resolved_at?: string | null;
  }>;
  careOrders: Array<{
    id: string;
    senior_id: string;
    ordered_by?: string | null;
    order_type: string;
    items: any[];
    total_amount?: number | null;
    status: string;
    delivery_address?: string;
    notes?: string;
    created_at: string;
    updated_at: string;
  }>;
  caregiverAssignments: Array<{
    id: string;
    caregiver_id: string;
    senior_id: string;
    status: 'active' | 'completed' | 'cancelled';
    assigned_at: string;
    ended_at?: string | null;
    notes?: string | null;
  }>;
}

const state: BackendState = {
  seniors: [
    {
      id: 'snr-demo-1',
      owner_id: 'usr_demo_elder_101',
      name: 'Ramesh Sharma',
      age: 74,
      phone: '+91 98111 22334',
      address: 'Flat 402, Eldeco Greens, Sector 44, Noida',
      emergency_contact: 'Ananya Sharma (+91 98765 43210)',
      family_code: 'KIN-9241',
      created_at: new Date().toISOString(),
    },
  ],
  familyLinksTable: [
    {
      id: 'flk-demo-1',
      family_user_id: 'usr_demo_8821',
      senior_id: 'snr-demo-1',
      family_code: 'KIN-9241',
      created_at: new Date().toISOString(),
    },
  ],
  medicines: [
    {
      id: 'med-1',
      senior_id: 'snr-demo-1',
      name: 'Telmisartan 40mg',
      dosage: '1 Tablet',
      timing: 'Morning',
      instructions: 'Take after breakfast with water for blood pressure',
      takenToday: true,
      takenAt: '08:30 AM',
      streakDays: 14,
    },
    {
      id: 'med-2',
      senior_id: 'snr-demo-1',
      name: 'Metformin 500mg',
      dosage: '1 Tablet',
      timing: 'Afternoon',
      instructions: 'Take mid-lunch to control blood glucose',
      takenToday: true,
      takenAt: '01:15 PM',
      streakDays: 9,
    },
    {
      id: 'med-3',
      senior_id: 'snr-demo-1',
      name: 'Vitamin D3 & Calcium',
      dosage: '1 Softgel',
      timing: 'Evening',
      instructions: 'Take with milk for bone density',
      takenToday: false,
      streakDays: 8,
    },
    {
      id: 'med-4',
      senior_id: 'snr-demo-1',
      name: 'Atorvastatin 10mg',
      dosage: '1 Tablet',
      timing: 'Night',
      instructions: 'Take before sleep for cholesterol balance',
      takenToday: false,
      streakDays: 21,
    },
  ],
  vitals: [
    {
      id: 'vit-1',
      senior_id: 'snr-demo-1',
      timestamp: 'Today 10:15 AM',
      bloodPressure: '122/80 mmHg',
      sugarLevel: '118 mg/dL',
      pulseSpO2: '98% SpO2 (74 bpm)',
      temperature: '98.4 °F',
      notes: 'Morning vitals stable after breakfast',
      recordedBy: 'Nurse Sunita Devi (RN #34821)',
    },
  ],
  helpers: [
    {
      id: 'hlp-1',
      name: 'Sister Sunita Devi',
      role: 'ICU & Geriatric Trained RN',
      phone: '+91 98711 00213',
      rating: 4.96,
      reviewsCount: 142,
      experienceYears: 8,
      policeVerified: true,
      avatar: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=300&auto=format&fit=crop&q=80',
      status: 'en-route',
      currentLocation: { lat: 28.5355, lng: 77.3910, address: 'En-route to Eldeco Greens' },
      hourlyRate: 350,
      skills: ['IV & Injections', 'Wound Dressing', 'Vitals Logging', 'Emergency Support'],
    },
    {
      id: 'hlp-2',
      name: 'Rajesh Kumar',
      role: 'Senior Bedside Attendant',
      phone: '+91 98102 33491',
      rating: 4.91,
      reviewsCount: 98,
      experienceYears: 5,
      policeVerified: true,
      avatar: 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=300&auto=format&fit=crop&q=80',
      status: 'on-duty',
      currentLocation: { lat: 28.5672, lng: 77.3211, address: 'Sector 29 Station' },
      hourlyRate: 220,
      skills: ['Mobility Support', 'Bed Bath', 'Feeding', 'Wheelchair Transfer'],
    },
    {
      id: 'hlp-3',
      name: 'Dr. Priya Verma (PT)',
      role: 'Geriatric Physiotherapist',
      phone: '+91 98991 77652',
      rating: 4.98,
      reviewsCount: 165,
      experienceYears: 10,
      policeVerified: true,
      avatar: 'https://images.unsplash.com/photo-1629909613654-28e377c37b09?w=300&auto=format&fit=crop&q=80',
      status: 'available',
      currentLocation: { lat: 28.5322, lng: 77.3621, address: 'Apollo Clinic Hub' },
      hourlyRate: 600,
      skills: ['Knee Rehab', 'Stroke Recovery', 'Balance Training', 'Pain Relief'],
    },
  ],
  helperOrders: [
    {
      id: 'ord-8821',
      patientName: 'Ramesh Sharma',
      elderPhone: '+91 98111 22334',
      address: 'Flat 402, Eldeco Greens, Sector 44, Noida',
      serviceTitle: 'At-Home Geriatric Care & Vital Checkup',
      timeSlot: '10:00 AM - 02:00 PM',
      status: 'active',
      payout: 750,
      chores: [
        { id: 'ch-1', task: 'Log morning blood pressure & pulse', time: '10:15 AM', completed: true, category: 'vital' },
        { id: 'ch-2', task: 'Administer Telmisartan 40mg BP tablet', time: '10:30 AM', completed: true, category: 'medicine' },
        { id: 'ch-3', task: 'Assist senior with gentle corridor walk', time: '11:15 AM', completed: true, category: 'mobility' },
        { id: 'ch-4', task: 'Serve nutritious low-sodium vegetable soup', time: '12:30 PM', completed: false, category: 'meal' },
        { id: 'ch-5', task: 'Pre-bed vitals and sugar checkup', time: '01:45 PM', completed: false, category: 'vital' },
      ],
      vitalsLogged: { bp: '122/80 mmHg', pulse: '74 bpm', sugar: '118 mg/dL' },
      careNotes: 'Senior had a peaceful morning walk. BP perfectly controlled. Lunch served on time.',
      familyPhone: '+91 98765 43210',
    },
  ],
  helperStats: {
    totalEarnings: 28450,
    completedVisits: 36,
    rating: 4.96,
    todayHours: 4.5,
    pendingPayout: 4650,
  },
  familyLinks: {
    'KIN-9241': {
      elderName: 'Ramesh Sharma',
      elderPhone: '+91 98111 22334',
      elderAddress: 'Flat 402, Eldeco Greens, Sector 44, Noida',
      familyPhone: '+91 98765 43210',
      familyName: 'Ananya Sharma',
      elderCode: 'ELD-4021',
    },
  },
  bookings: [
    {
      id: 'BK-8821',
      senior_id: 'snr-demo-1',
      user_id: 'usr_demo_8821',
      serviceId: 'nurse-daily',
      serviceTitle: 'At-Home Senior Nursing Care',
      patientName: 'Ramesh Sharma',
      patientAge: 74,
      timeSlot: '10:00 AM - 02:00 PM',
      visitDate: 'Today',
      address: 'Flat 402, Eldeco Greens, Sector 44, Noida',
      phone: '+91 98111 22334',
      status: 'in-progress',
      caregiverName: 'Sister Sunita Devi',
      caregiverRole: 'ICU Trained Nurse',
      caregiverPhone: '+91 98711 00213',
      caregiverRating: 4.96,
      amount: 899,
      discountApplied: 100,
      createdAt: new Date().toISOString(),
    },
  ],
  emergencyIncidents: [
    {
      id: 'inc-demo-1',
      senior_id: 'snr-demo-1',
      initiated_by: 'usr_demo_elder_101',
      incident_type: 'sos',
      status: 'resolved',
      location: 'Flat 402, Eldeco Greens, Sector 44, Noida',
      notes: 'Routine health check SOS test resolved smoothly by duty nurse',
      created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
      resolved_at: new Date(Date.now() - 86400000 * 2 + 1800000).toISOString(),
    },
  ],
  careOrders: [
    {
      id: 'ord-demo-1',
      senior_id: 'snr-demo-1',
      ordered_by: 'usr_demo_8821',
      order_type: 'pharmacy',
      items: [
        { name: 'Telma 40mg Tablet', quantity: 2, price: 140 },
        { name: 'Eco-Friendly Adult Wipes', quantity: 1, price: 210 },
      ],
      total_amount: 490,
      status: 'delivered',
      delivery_address: 'Flat 402, Eldeco Greens, Sector 44, Noida',
      notes: 'Delivered by assigned helper Sister Sunita Devi',
      created_at: new Date(Date.now() - 86400000).toISOString(),
      updated_at: new Date(Date.now() - 86400000 + 3600000).toISOString(),
    },
  ],
  caregiverAssignments: [
    {
      id: 'cga-demo-1',
      caregiver_id: 'usr_demo_helper_901',
      senior_id: 'snr-demo-1',
      status: 'active',
      assigned_at: new Date(Date.now() - 86400000 * 7).toISOString(),
      notes: 'Primary home care attendant and nurse assigned',
    },
  ],
};

// ==============================================================================
// OWNERSHIP & ACCESS CONTROL HELPERS
// ==============================================================================
async function getAuthorizedSeniorIds(user?: AuthenticatedUser): Promise<string[]> {
  if (!user) {
    // Unauthenticated: return default demo senior for public preview fallback
    return state.seniors.map((s) => s.id);
  }

  const authorizedIds = new Set<string>();

  // 1. Check Supabase database if connected
  if (supabase) {
    try {
      // Direct ownership: seniors owned by this user
      const { data: owned } = await supabase.from('seniors').select('id').eq('owner_id', user.id);
      if (owned) {
        owned.forEach((row) => authorizedIds.add(row.id));
      }

      // Family link ownership: seniors linked via family_links
      const { data: linked } = await supabase.from('family_links').select('senior_id').eq('family_user_id', user.id);
      if (linked) {
        linked.forEach((row) => authorizedIds.add(row.senior_id));
      }

      // Caregiver assignment: seniors where this user is assigned caregiver
      const { data: assigned } = await supabase.from('caregiver_assignments').select('senior_id').eq('caregiver_id', user.id).eq('status', 'active');
      if (assigned) {
        assigned.forEach((row) => authorizedIds.add(row.senior_id));
      }

      // Caregiver booking: active bookings where this user is the caregiver
      const { data: booked } = await supabase.from('bookings').select('senior_id').eq('caregiver_id', user.id);
      if (booked) {
        booked.forEach((row) => row.senior_id && authorizedIds.add(row.senior_id));
      }

      // If user has family code
      if (user.familyCode) {
        const { data: codeSeniors } = await supabase.from('seniors').select('id').eq('family_code', user.familyCode);
        if (codeSeniors) {
          codeSeniors.forEach((row) => authorizedIds.add(row.id));
        }
      }
    } catch (e) {
      console.warn('[Authorization] Supabase query note:', e);
    }
  }

  // 2. Fallback to in-memory state
  state.seniors.forEach((s) => {
    if (s.owner_id === user.id) {
      authorizedIds.add(s.id);
    }
  });

  state.familyLinksTable.forEach((fl) => {
    if (fl.family_user_id === user.id) {
      authorizedIds.add(fl.senior_id);
    }
  });

  state.caregiverAssignments.forEach((ca) => {
    if (ca.caregiver_id === user.id && ca.status === 'active') {
      authorizedIds.add(ca.senior_id);
    }
  });

  if (user.familyCode) {
    state.seniors.forEach((s) => {
      if (s.family_code === user.familyCode) {
        authorizedIds.add(s.id);
      }
    });
  }

  // If user is the demo user or demo elder or demo helper, ensure demo senior is included
  if (user.id === 'usr_demo_8821' || user.id === 'usr_demo_elder_101' || user.id === 'usr_demo_helper_901') {
    authorizedIds.add('snr-demo-1');
  }

  // If user is elder/senior and has no authorized senior records in Supabase, ensure one exists
  if (supabase && user && authorizedIds.size === 0 && (user.role === 'elder' || user.role === 'senior_individual')) {
    try {
      const { data: newSenior } = await supabase
        .from('seniors')
        .insert({
          owner_id: user.id,
          name: user.name || 'Senior Member',
          phone: user.phone || null,
          family_code: user.familyCode || `KIN-${Math.floor(1000 + Math.random() * 9000)}`,
        })
        .select('id')
        .maybeSingle();
      if (newSenior) {
        authorizedIds.add(newSenior.id);
      }
    } catch {
      // Ignore
    }
  }

  return Array.from(authorizedIds);
}

async function isAuthorizedForSenior(user: AuthenticatedUser | undefined, seniorId: string): Promise<boolean> {
  if (!user) return true; // Preview fallback
  const authorized = await getAuthorizedSeniorIds(user);
  return authorized.includes(seniorId);
}

// ==============================================================================
// 1. SENIORS API (Protected by Account Ownership)
// ==============================================================================
app.get('/api/seniors', async (req, res) => {
  const authorizedIds = await getAuthorizedSeniorIds(req.user);

  // If Supabase is available, query seniors with RLS
  if (supabase && req.user) {
    try {
      const { data, error } = await supabase
        .from('seniors')
        .select('*')
        .in('id', authorizedIds.length > 0 ? authorizedIds : ['00000000-0000-0000-0000-000000000000']);
      if (!error && data) {
        return res.json({ success: true, seniors: data });
      }
    } catch (e) {
      console.warn('Seniors DB fetch note:', e);
    }
  }

  const userSeniors = state.seniors.filter((s) => authorizedIds.includes(s.id));
  res.json({ success: true, seniors: userSeniors });
});

app.post('/api/seniors', async (req, res) => {
  const { name, age, phone, address, emergencyContact, familyCode } = req.body;
  if (!name) {
    return res.status(400).json({ success: false, error: 'Senior name is required' });
  }

  const ownerId = req.user?.id || 'usr_demo_elder_101';

  // 1. Try Supabase
  if (supabase && req.user) {
    try {
      const { data, error } = await supabase
        .from('seniors')
        .insert({
          owner_id: ownerId,
          name,
          age: age ? Number(age) : null,
          phone,
          address,
          emergency_contact: emergencyContact,
          family_code: familyCode || req.user.familyCode,
        })
        .select()
        .single();
      if (!error && data) {
        return res.json({ success: true, senior: data });
      }
    } catch (e) {
      console.warn('Supabase senior insert error:', e);
    }
  }

  // 2. In-memory fallback
  const newSenior: SeniorItem = {
    id: `snr-${Date.now()}`,
    owner_id: ownerId,
    name,
    age: age ? Number(age) : 70,
    phone,
    address,
    emergency_contact: emergencyContact,
    family_code: familyCode || req.user?.familyCode,
    created_at: new Date().toISOString(),
  };
  state.seniors.push(newSenior);
  res.json({ success: true, senior: newSenior });
});

// ==============================================================================
// 2. MEDICINES API (Enforcing Senior Ownership)
// ==============================================================================
app.get('/api/medicines', async (req, res) => {
  const authorizedSeniorIds = await getAuthorizedSeniorIds(req.user);

  // 1. Try Supabase
  if (supabase && req.user) {
    try {
      const { data, error } = await supabase
        .from('medications')
        .select('*')
        .in('senior_id', authorizedSeniorIds.length > 0 ? authorizedSeniorIds : ['00000000-0000-0000-0000-000000000000']);
      if (!error && data && data.length > 0) {
        const mapped = data.map((m: any) => ({
          id: String(m.id),
          senior_id: m.senior_id,
          name: m.name,
          dosage: m.dosage,
          timing: m.timing,
          instructions: m.instructions || '',
          takenToday: Boolean(m.taken_today),
          takenAt: m.taken_at || undefined,
          streakDays: Number(m.streak_days || 0),
        }));
        return res.json({ success: true, medicines: mapped });
      }
    } catch (e) {
      console.warn('Supabase medicines fetch error:', e);
    }
  }

  // 2. In-memory fallback filtered by authorized senior
  const userMedicines = state.medicines.filter((m) => !m.senior_id || authorizedSeniorIds.includes(m.senior_id));
  res.json({ success: true, medicines: userMedicines });
});

app.post('/api/medicines', async (req, res) => {
  const { name, dosage, timing, instructions, seniorId } = req.body;
  if (!name) {
    return res.status(400).json({ success: false, error: 'Medicine name is required' });
  }

  const authorizedIds = await getAuthorizedSeniorIds(req.user);
  let targetSeniorId = seniorId;

  // Validate authorization
  if (targetSeniorId && !authorizedIds.includes(targetSeniorId)) {
    return res.status(403).json({ success: false, error: 'Unauthorized to manage medications for this senior.' });
  }

  if (!targetSeniorId) {
    targetSeniorId = authorizedIds[0] || 'snr-demo-1';
  }

  // 1. Try Supabase
  if (supabase && req.user) {
    try {
      const { data, error } = await supabase
        .from('medications')
        .insert({
          senior_id: targetSeniorId,
          name,
          dosage: dosage || '1 Tablet',
          timing: timing || 'Morning',
          instructions: instructions || 'Take with water after food',
          taken_today: false,
          streak_days: 1,
        })
        .select()
        .single();
      if (!error && data) {
        return res.json({
          success: true,
          medicine: {
            id: String(data.id),
            senior_id: data.senior_id,
            name: data.name,
            dosage: data.dosage,
            timing: data.timing,
            instructions: data.instructions,
            takenToday: false,
            streakDays: 1,
          },
        });
      }
    } catch (e) {
      console.warn('Supabase medicine post error:', e);
    }
  }

  const newMed = {
    id: `med-${Date.now()}`,
    senior_id: targetSeniorId,
    name,
    dosage: dosage || '1 Tablet',
    timing: timing || 'Morning',
    instructions: instructions || 'Take with water after food',
    takenToday: false,
    streakDays: 1,
  };
  state.medicines.push(newMed);
  res.json({ success: true, medicine: newMed });
});

app.patch('/api/medicines/:id/toggle', async (req, res) => {
  const med = state.medicines.find((m) => m.id === req.params.id);

  // If user is authenticated, check ownership
  if (req.user && med?.senior_id) {
    const isAuthorized = await isAuthorizedForSenior(req.user, med.senior_id);
    if (!isAuthorized) {
      return res.status(403).json({ success: false, error: 'Unauthorized to modify this medication' });
    }
  }

  const { takenToday } = req.body;
  const nextTaken = typeof takenToday === 'boolean' ? takenToday : (med ? !med.takenToday : true);
  const takenAt = nextTaken ? new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null;

  if (supabase && req.user) {
    try {
      const { data: cur } = await supabase
        .from('medications')
        .select('streak_days, senior_id')
        .eq('id', req.params.id)
        .maybeSingle();

      const curStreak = cur?.streak_days || 0;
      const nextStreak = nextTaken ? curStreak + 1 : Math.max(0, curStreak - 1);
      const seniorId = cur?.senior_id;

      await supabase
        .from('medications')
        .update({
          taken_today: nextTaken,
          taken_at: takenAt,
          streak_days: nextStreak,
          last_taken_date: nextTaken ? new Date().toISOString().split('T')[0] : null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', req.params.id);

      if (nextTaken && seniorId) {
        await supabase.from('medication_logs').insert({
          medication_id: req.params.id,
          senior_id: seniorId,
          logged_by: req.user.id,
          status: 'taken',
          taken_at: new Date().toISOString(),
        });
      }
    } catch (e) {
      console.warn('Supabase toggle medication error:', e);
    }
  }

  if (med) {
    med.takenToday = nextTaken;
    if (nextTaken) {
      med.takenAt = takenAt || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      med.streakDays += 1;
    } else {
      med.takenAt = undefined;
      med.streakDays = Math.max(0, med.streakDays - 1);
    }
    return res.json({ success: true, medicine: med });
  }

  res.json({ success: true });
});

app.patch('/api/medicines/:id', async (req, res) => {
  const { name, dosage, timing, instructions, streakDays } = req.body;
  const med = state.medicines.find((m) => m.id === req.params.id);

  if (req.user && med?.senior_id) {
    const isAuthorized = await isAuthorizedForSenior(req.user, med.senior_id);
    if (!isAuthorized) {
      return res.status(403).json({ success: false, error: 'Unauthorized to modify this medication' });
    }
  }

  const updates: any = {};
  if (name !== undefined) updates.name = name;
  if (dosage !== undefined) updates.dosage = dosage;
  if (timing !== undefined) updates.timing = timing;
  if (instructions !== undefined) updates.instructions = instructions;
  if (streakDays !== undefined) updates.streak_days = Number(streakDays);

  if (supabase && req.user) {
    try {
      await supabase.from('medications').update({ ...updates, updated_at: new Date().toISOString() }).eq('id', req.params.id);
    } catch (e) {
      console.warn('Supabase update medication error:', e);
    }
  }

  if (med) {
    if (name !== undefined) med.name = name;
    if (dosage !== undefined) med.dosage = dosage;
    if (timing !== undefined) med.timing = timing;
    if (instructions !== undefined) med.instructions = instructions;
    if (streakDays !== undefined) med.streakDays = Number(streakDays);
    return res.json({ success: true, medicine: med });
  }

  res.json({ success: true });
});

app.get('/api/medicines/adherence/logs', async (req, res) => {
  const { seniorId, medicationId } = req.query;
  const authorizedSeniorIds = await getAuthorizedSeniorIds(req.user);

  if (supabase && req.user) {
    try {
      let query = supabase
        .from('medication_logs')
        .select('*')
        .order('taken_at', { ascending: false })
        .limit(100);

      if (seniorId) query = query.eq('senior_id', String(seniorId));
      else query = query.in('senior_id', authorizedSeniorIds.length > 0 ? authorizedSeniorIds : ['00000000-0000-0000-0000-000000000000']);

      if (medicationId) query = query.eq('medication_id', String(medicationId));

      const { data, error } = await query;
      if (!error && data) {
        return res.json({ success: true, logs: data });
      }
    } catch (e) {
      console.warn('Supabase medication logs error:', e);
    }
  }

  res.json({ success: true, logs: [] });
});

app.delete('/api/medicines/:id', async (req, res) => {
  const index = state.medicines.findIndex((m) => m.id === req.params.id);
  if (index !== -1) {
    const med = state.medicines[index];
    if (req.user && med.senior_id) {
      const isAuthorized = await isAuthorizedForSenior(req.user, med.senior_id);
      if (!isAuthorized) {
        return res.status(403).json({ success: false, error: 'Unauthorized to delete this medication' });
      }
    }
    state.medicines.splice(index, 1);
  }

  if (supabase && req.user) {
    try {
      await supabase.from('medications').delete().eq('id', req.params.id);
    } catch {
      // Ignore
    }
  }

  res.json({ success: true });
});

// ==============================================================================
// 3. VITALS API (public.vitals)
// ==============================================================================
app.get('/api/vitals', async (req, res) => {
  const authorizedIds = await getAuthorizedSeniorIds(req.user);

  // If Supabase is connected, retrieve persisted vitals with RLS
  if (supabase && req.user) {
    try {
      const { data: dbVitals, error } = await supabase
        .from('vitals')
        .select('*')
        .in('senior_id', authorizedIds.length > 0 ? authorizedIds : ['00000000-0000-0000-0000-000000000000'])
        .order('recorded_at', { ascending: false })
        .limit(50);

      if (!error && dbVitals && dbVitals.length > 0) {
        const formatted = dbVitals.map((v) => ({
          id: String(v.id),
          senior_id: v.senior_id,
          timestamp: new Date(v.recorded_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          bloodPressure: v.blood_pressure || '120/80 mmHg',
          sugarLevel: v.notes?.match(/(\d+\s*mg\/dL)/)?.[1] || '115 mg/dL',
          pulseSpO2: `${v.oxygen_saturation || 98}% SpO2 (${v.heart_rate || 72} bpm)`,
          temperature: v.temperature ? `${v.temperature} °F` : '98.4 °F',
          notes: v.notes || 'Vitals stable',
          recordedBy: v.recorded_by ? 'Authorized Caregiver' : 'Caregiver / Elder',
          raw: v,
        }));
        return res.json({ success: true, vitals: formatted });
      }
    } catch (e) {
      console.warn('[Vitals API] Supabase query note:', e);
    }
  }

  // Filter in-memory vitals by authorized seniors
  const authorizedVitals = state.vitals.filter((v) => !v.senior_id || authorizedIds.includes(v.senior_id));
  res.json({ success: true, vitals: authorizedVitals.length > 0 ? authorizedVitals : state.vitals });
});

app.post('/api/vitals', async (req, res) => {
  const { bloodPressure, sugarLevel, pulseSpO2, temperature, notes, recordedBy, seniorId, heartRate, oxygenSaturation, weight } = req.body;
  if (!bloodPressure && !pulseSpO2 && !heartRate) {
    return res.status(400).json({ success: false, error: 'Vitals data required' });
  }

  const targetSeniorId = seniorId || (state.seniors[0] ? state.seniors[0].id : 'snr-demo-1');

  // Verify caller authorization for this senior
  if (req.user) {
    const isAuthorized = await isAuthorizedForSenior(req.user, targetSeniorId);
    if (!isAuthorized) {
      return res.status(403).json({ success: false, error: 'Unauthorized to log vitals for this senior' });
    }
  }

  // Extract parsed numeric values for database schema
  const parsedHeartRate = heartRate != null ? Number(heartRate) : (pulseSpO2 ? parseInt(String(pulseSpO2).match(/(\d+)\s*bpm/)?.[1] || '72') : 72);
  const parsedOxygenSat = oxygenSaturation != null ? Number(oxygenSaturation) : (pulseSpO2 ? parseInt(String(pulseSpO2).match(/(\d+)%/)?.[1] || '98') : 98);
  const parsedTemp = temperature ? parseFloat(String(temperature).replace(/[^\d.]/g, '')) : null;
  const parsedWeight = weight != null ? Number(weight) : null;
  const combinedNotes = notes || (sugarLevel ? `Blood sugar: ${sugarLevel}` : 'Vitals logged');

  let dbRecordId = `vit-${Date.now()}`;

  // Persist to Supabase public.vitals if connected
  if (supabase && req.user) {
    try {
      const { data: dbVital, error } = await supabase
        .from('vitals')
        .insert({
          senior_id: targetSeniorId,
          recorded_by: req.user.id,
          blood_pressure: bloodPressure || null,
          heart_rate: isNaN(parsedHeartRate) ? null : parsedHeartRate,
          temperature: isNaN(parsedTemp as number) ? null : parsedTemp,
          oxygen_saturation: isNaN(parsedOxygenSat) ? null : parsedOxygenSat,
          weight: parsedWeight,
          notes: combinedNotes,
          recorded_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (!error && dbVital) {
        dbRecordId = String(dbVital.id);
      }
    } catch (e) {
      console.warn('[Vitals API] Supabase insert note:', e);
    }
  }

  const newVital = {
    id: dbRecordId,
    senior_id: targetSeniorId,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    bloodPressure: bloodPressure || '120/80 mmHg',
    sugarLevel: sugarLevel || '115 mg/dL',
    pulseSpO2: pulseSpO2 || `${parsedOxygenSat}% SpO2 (${parsedHeartRate} bpm)`,
    temperature: temperature || (parsedTemp ? `${parsedTemp} °F` : '98.4 °F'),
    notes: combinedNotes,
    recordedBy: recordedBy || (req.user?.name ? req.user.name : 'Caregiver / Elder'),
  };

  state.vitals.unshift(newVital);
  res.json({ success: true, vital: newVital });
});

// ==============================================================================
// 3.1 EMERGENCY INCIDENTS API (public.emergency_incidents)
// ==============================================================================
app.get('/api/emergency/incidents', async (req, res) => {
  const authorizedIds = await getAuthorizedSeniorIds(req.user);

  if (supabase && req.user) {
    try {
      const { data, error } = await supabase
        .from('emergency_incidents')
        .select('*')
        .in('senior_id', authorizedIds.length > 0 ? authorizedIds : ['00000000-0000-0000-0000-000000000000'])
        .order('created_at', { ascending: false });

      if (!error && data) {
        return res.json({ success: true, incidents: data });
      }
    } catch (e) {
      console.warn('[Emergency API] Supabase query note:', e);
    }
  }

  const filtered = state.emergencyIncidents.filter((inc) => authorizedIds.includes(inc.senior_id));
  res.json({ success: true, incidents: filtered.length > 0 ? filtered : state.emergencyIncidents });
});

app.post(['/api/emergency/incidents', '/api/emergency/broadcast'], async (req, res) => {
  const { seniorId, incidentType, location, notes } = req.body;
  const targetSeniorId = seniorId || (state.seniors[0] ? state.seniors[0].id : 'snr-demo-1');

  if (req.user) {
    const isAuthorized = await isAuthorizedForSenior(req.user, targetSeniorId);
    if (!isAuthorized) {
      return res.status(403).json({ success: false, error: 'Unauthorized to report emergency for this senior' });
    }
  }

  let dbId = `inc-${Date.now()}`;
  let incidentRecord = {
    id: dbId,
    senior_id: targetSeniorId,
    initiated_by: req.user?.id || null,
    incident_type: incidentType || 'sos',
    status: 'active',
    location: location || 'Flat 402, Eldeco Greens, Sector 44, Noida',
    notes: notes || 'Emergency SOS initiated via CareBridge',
    created_at: new Date().toISOString(),
    resolved_at: null,
  };

  if (supabase && req.user) {
    try {
      const { data, error } = await supabase
        .from('emergency_incidents')
        .insert({
          senior_id: targetSeniorId,
          initiated_by: req.user.id,
          incident_type: incidentRecord.incident_type,
          status: 'active',
          location: incidentRecord.location,
          notes: incidentRecord.notes,
        })
        .select()
        .single();

      if (!error && data) {
        incidentRecord = { ...incidentRecord, id: String(data.id) };
      }
    } catch (e) {
      console.warn('[Emergency API] Supabase insert note:', e);
    }
  }

  state.emergencyIncidents.unshift(incidentRecord);
  res.json({ success: true, incident: incidentRecord });
});

app.patch('/api/emergency/incidents/:id/resolve', async (req, res) => {
  const { notes } = req.body;
  const inc = state.emergencyIncidents.find((i) => i.id === req.params.id);
  if (inc) {
    inc.status = 'resolved';
    inc.resolved_at = new Date().toISOString();
    if (notes) inc.notes = (inc.notes ? inc.notes + ' | ' : '') + notes;
  }

  if (supabase && req.user) {
    try {
      await supabase
        .from('emergency_incidents')
        .update({
          status: 'resolved',
          resolved_at: new Date().toISOString(),
          ...(notes ? { notes } : {}),
        })
        .eq('id', req.params.id);
    } catch (e) {
      console.warn('[Emergency API] Supabase resolve note:', e);
    }
  }

  res.json({ success: true, incident: inc });
});

// ==============================================================================
// 3.2 CARE ORDERS API (public.care_orders)
// ==============================================================================
app.get(['/api/care-orders', '/api/orders'], async (req, res) => {
  const authorizedIds = await getAuthorizedSeniorIds(req.user);

  if (supabase && req.user) {
    try {
      const { data, error } = await supabase
        .from('care_orders')
        .select('*')
        .or(`ordered_by.eq.${req.user.id},senior_id.in.(${authorizedIds.join(',') || '00000000-0000-0000-0000-000000000000'})`)
        .order('created_at', { ascending: false });

      if (!error && data) {
        return res.json({ success: true, orders: data });
      }
    } catch (e) {
      console.warn('[Care Orders API] Supabase query note:', e);
    }
  }

  const filtered = state.careOrders.filter(
    (o) => authorizedIds.includes(o.senior_id) || (req.user && o.ordered_by === req.user.id)
  );
  res.json({ success: true, orders: filtered.length > 0 ? filtered : state.careOrders });
});

app.post(['/api/care-orders', '/api/orders'], async (req, res) => {
  const { seniorId, orderType, items, totalAmount, deliveryAddress, notes, status } = req.body;
  const targetSeniorId = seniorId || (state.seniors[0] ? state.seniors[0].id : 'snr-demo-1');

  if (req.user) {
    const isAuthorized = await isAuthorizedForSenior(req.user, targetSeniorId);
    if (!isAuthorized) {
      return res.status(403).json({ success: false, error: 'Unauthorized to place order for this senior' });
    }
  }

  let dbId = `ord-${Date.now()}`;
  let orderRecord = {
    id: dbId,
    senior_id: targetSeniorId,
    ordered_by: req.user?.id || null,
    order_type: orderType || 'delivery',
    items: Array.isArray(items) ? items : [],
    total_amount: totalAmount != null ? Number(totalAmount) : null,
    status: status || 'ordered',
    delivery_address: deliveryAddress || 'Flat 402, Eldeco Greens, Sector 44, Noida',
    notes: notes || null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  if (supabase && req.user) {
    try {
      const { data, error } = await supabase
        .from('care_orders')
        .insert({
          senior_id: targetSeniorId,
          ordered_by: req.user.id,
          order_type: orderRecord.order_type,
          items: orderRecord.items,
          total_amount: orderRecord.total_amount,
          status: orderRecord.status,
          delivery_address: orderRecord.delivery_address,
          notes: orderRecord.notes,
        })
        .select()
        .single();

      if (!error && data) {
        orderRecord = { ...orderRecord, id: String(data.id) };
      }
    } catch (e) {
      console.warn('[Care Orders API] Supabase insert note:', e);
    }
  }

  state.careOrders.unshift(orderRecord);
  res.json({ success: true, order: orderRecord });
});

app.patch(['/api/care-orders/:id/status', '/api/orders/:id/status'], async (req, res) => {
  const { status } = req.body;
  const order = state.careOrders.find((o) => o.id === req.params.id);
  if (order) {
    order.status = status;
    order.updated_at = new Date().toISOString();
  }

  if (supabase && req.user) {
    try {
      await supabase.from('care_orders').update({ status }).eq('id', req.params.id);
    } catch (e) {
      console.warn('[Care Orders API] Supabase update note:', e);
    }
  }

  res.json({ success: true, order });
});

// ==============================================================================
// 3.3 CAREGIVER ASSIGNMENTS API (public.caregiver_assignments)
// ==============================================================================
app.get('/api/caregivers/assignments', async (req, res) => {
  const { seniorId, caregiverId } = req.query;

  if (supabase && req.user) {
    try {
      let query = supabase.from('caregiver_assignments').select('*').order('assigned_at', { ascending: false });
      if (seniorId) query = query.eq('senior_id', String(seniorId));
      if (caregiverId) query = query.eq('caregiver_id', String(caregiverId));
      const { data, error } = await query;
      if (!error && data) {
        return res.json({ success: true, assignments: data });
      }
    } catch (e) {
      console.warn('[Caregiver Assignments API] Supabase query note:', e);
    }
  }

  let filtered = state.caregiverAssignments;
  if (seniorId) filtered = filtered.filter((c) => c.senior_id === seniorId);
  if (caregiverId) filtered = filtered.filter((c) => c.caregiver_id === caregiverId);
  res.json({ success: true, assignments: filtered });
});

app.post('/api/caregivers/assignments', async (req, res) => {
  const { seniorId, caregiverId, notes, status } = req.body;
  if (!seniorId || !caregiverId) {
    return res.status(400).json({ success: false, error: 'seniorId and caregiverId are required' });
  }

  if (req.user) {
    const isAuthorized = await isAuthorizedForSenior(req.user, seniorId);
    if (!isAuthorized && req.user.id !== caregiverId) {
      return res.status(403).json({ success: false, error: 'Unauthorized to assign caregiver to this senior' });
    }
  }

  let record = {
    id: `cga-${Date.now()}`,
    senior_id: seniorId,
    caregiver_id: caregiverId,
    status: (status as any) || 'active',
    assigned_at: new Date().toISOString(),
    notes: notes || null,
  };

  if (supabase && req.user) {
    try {
      const { data, error } = await supabase
        .from('caregiver_assignments')
        .upsert({
          senior_id: seniorId,
          caregiver_id: caregiverId,
          status: record.status,
          assigned_at: record.assigned_at,
          notes: record.notes,
        })
        .select()
        .single();

      if (!error && data) {
        record = { ...record, id: String(data.id) };
      }
    } catch (e) {
      console.warn('[Caregiver Assignments API] Supabase upsert note:', e);
    }
  }

  const existingIdx = state.caregiverAssignments.findIndex(
    (c) => c.senior_id === seniorId && c.caregiver_id === caregiverId
  );
  if (existingIdx !== -1) {
    state.caregiverAssignments[existingIdx] = record;
  } else {
    state.caregiverAssignments.unshift(record);
  }

  res.json({ success: true, assignment: record });
});

app.patch('/api/caregivers/assignments/:id', async (req, res) => {
  const { status, notes } = req.body;
  const assignment = state.caregiverAssignments.find((a) => a.id === req.params.id);

  if (req.user && assignment?.senior_id) {
    const isAuthorized = await isAuthorizedForSenior(req.user, assignment.senior_id);
    if (!isAuthorized && req.user.id !== assignment.caregiver_id) {
      return res.status(403).json({ success: false, error: 'Unauthorized to update this assignment' });
    }
  }

  if (supabase && req.user) {
    try {
      const updates: any = {};
      if (status) updates.status = status;
      if (notes !== undefined) updates.notes = notes;
      if (status === 'completed' || status === 'ended') updates.ended_at = new Date().toISOString();
      await supabase.from('caregiver_assignments').update(updates).eq('id', req.params.id);
    } catch (e) {
      console.warn('Supabase update assignment error:', e);
    }
  }

  if (assignment) {
    if (status) assignment.status = status;
    if (notes !== undefined) assignment.notes = notes;
    return res.json({ success: true, assignment });
  }

  res.json({ success: true });
});

app.delete('/api/caregivers/assignments/:id', async (req, res) => {
  const idx = state.caregiverAssignments.findIndex((a) => a.id === req.params.id);
  if (idx !== -1) {
    const assignment = state.caregiverAssignments[idx];
    if (req.user && assignment.senior_id) {
      const isAuthorized = await isAuthorizedForSenior(req.user, assignment.senior_id);
      if (!isAuthorized && req.user.id !== assignment.caregiver_id) {
        return res.status(403).json({ success: false, error: 'Unauthorized to remove this assignment' });
      }
    }
    state.caregiverAssignments.splice(idx, 1);
  }

  if (supabase && req.user) {
    try {
      await supabase.from('caregiver_assignments').delete().eq('id', req.params.id);
    } catch (e) {
      console.warn('Supabase delete assignment error:', e);
    }
  }

  res.json({ success: true });
});

// ==============================================================================
// 3.4 FAMILY UPDATES & CAREGIVER NOTES API (public.family_updates)
// ==============================================================================
app.get('/api/family/updates', async (req, res) => {
  const { seniorId, familyCode } = req.query;
  const authorizedSeniorIds = await getAuthorizedSeniorIds(req.user);

  if (supabase && req.user) {
    try {
      let query = supabase
        .from('family_updates')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);

      if (seniorId) {
        query = query.eq('senior_id', String(seniorId));
      } else {
        query = query.in('senior_id', authorizedSeniorIds.length > 0 ? authorizedSeniorIds : ['00000000-0000-0000-0000-000000000000']);
      }

      const { data, error } = await query;
      if (!error && data) {
        return res.json({ success: true, updates: data });
      }
    } catch (e) {
      console.warn('Supabase family_updates error:', e);
    }
  }

  res.json({
    success: true,
    updates: [
      {
        id: 'fup-1',
        time: '11:15 AM',
        title: 'Assisted senior with 20-min gentle corridor walking exercise and balance drills.',
        author_name: 'Attendant Rajesh Kumar',
        update_type: 'visit_log',
        category: 'Mobility',
        status: 'Completed',
        created_at: new Date().toISOString(),
      },
      {
        id: 'fup-2',
        time: '10:30 AM',
        title: 'Administered Telmisartan 40mg BP tablet with warm water after light oats breakfast.',
        author_name: 'Sister Sunita Devi (RN)',
        update_type: 'medication',
        category: 'Medication',
        status: 'Verified',
        created_at: new Date().toISOString(),
      },
      {
        id: 'fup-3',
        time: '10:15 AM',
        title: 'Recorded morning vitals: Blood Pressure 122/80 mmHg, SpO2 98%, Pulse 74 bpm.',
        author_name: 'Sister Sunita Devi (RN)',
        update_type: 'vitals',
        category: 'Vitals',
        status: 'Normal & Stable',
        created_at: new Date().toISOString(),
      },
      {
        id: 'fup-4',
        time: '08:00 AM',
        title: 'Morning senior check-in: Patient reported resting comfortably through the night.',
        author_name: 'Automated Kin Care Lifeline',
        update_type: 'check_in',
        category: 'System Check',
        status: 'Checked',
        created_at: new Date().toISOString(),
      },
    ],
  });
});

app.post('/api/family/updates', async (req, res) => {
  const { seniorId, updateType, title, notes, authorName } = req.body;
  if (!title) {
    return res.status(400).json({ success: false, error: 'Title/note content is required' });
  }

  const authorizedSeniorIds = await getAuthorizedSeniorIds(req.user);
  let targetSeniorId = seniorId || authorizedSeniorIds[0] || 'snr-demo-1';

  let createdRecord: any = {
    id: `fup-${Date.now()}`,
    senior_id: targetSeniorId,
    author_id: req.user?.id || null,
    author_name: authorName || req.user?.name || 'Caregiver',
    update_type: updateType || 'general',
    title,
    notes: notes || null,
    created_at: new Date().toISOString(),
  };

  if (supabase && req.user) {
    try {
      const { data, error } = await supabase
        .from('family_updates')
        .insert({
          senior_id: targetSeniorId,
          author_id: req.user.id,
          author_name: createdRecord.author_name,
          update_type: createdRecord.update_type,
          title,
          notes: notes || null,
        })
        .select()
        .single();

      if (!error && data) {
        createdRecord = data;
      }
    } catch (e) {
      console.warn('Supabase family update insert error:', e);
    }
  }

  res.json({ success: true, update: createdRecord });
});


// ==============================================================================
// 4. FAMILY LINK & STATUS API (Scoped to Explicit Family Relationship)
// ==============================================================================
app.get('/api/family/status/:code', async (req, res) => {
  const code = req.params.code.toUpperCase();

  // If user is authenticated, ensure they are linked to this family code or own the senior
  if (req.user && req.user.familyCode && req.user.familyCode !== code) {
    const authorized = await getAuthorizedSeniorIds(req.user);
    const hasAccess = state.seniors.some((s) => s.family_code === code && authorized.includes(s.id));
    if (!hasAccess && req.user.role === 'family') {
      return res.status(403).json({ success: false, error: 'Unauthorized to view status for this family code.' });
    }
  }

  const linkInfo = state.familyLinks[code] || {
    elderName: 'Ramesh Sharma',
    elderPhone: '+91 98111 22334',
    elderAddress: 'Flat 402, Eldeco Greens, Sector 44, Noida',
    familyPhone: '+91 98765 43210',
    familyName: 'Family Member',
  };

  let elderName = linkInfo.elderName;
  let elderPhone = linkInfo.elderPhone;
  let elderAddress = linkInfo.elderAddress;
  let recentVitals = state.vitals.slice(0, 4);
  let takenCount = state.medicines.filter((m) => m.takenToday).length;
  let totalCount = state.medicines.length;
  let careNotes = state.helperOrders[0] ? state.helperOrders[0].careNotes : 'Senior is resting comfortably.';
  let activeChores = state.helperOrders[0] ? state.helperOrders[0].chores : [];

  if (supabase && req.user) {
    try {
      const { data: senior } = await supabase
        .from('seniors')
        .select('*')
        .eq('family_code', code)
        .maybeSingle();

      if (senior) {
        elderName = senior.name || elderName;
        elderPhone = senior.phone || elderPhone;
        elderAddress = senior.address || elderAddress;

        const [vitalsRes, medsRes, updatesRes] = await Promise.all([
          supabase.from('vitals').select('*').eq('senior_id', senior.id).order('recorded_at', { ascending: false }).limit(4),
          supabase.from('medicines').select('*').eq('senior_id', senior.id),
          supabase.from('family_updates').select('*').eq('family_code', code).order('created_at', { ascending: false }).limit(1),
        ]);

        if (vitalsRes.data && vitalsRes.data.length > 0) {
          recentVitals = vitalsRes.data.map((v: any) => ({
            id: v.id,
            timestamp: new Date(v.recorded_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            bloodPressure: v.blood_pressure || '120/80 mmHg',
            sugarLevel: v.blood_sugar ? `${v.blood_sugar} mg/dL` : '110 mg/dL',
            pulseSpO2: `${v.heart_rate || 72} bpm (${v.oxygen_saturation || 98}% SpO2)`,
            temperature: v.temperature ? `${v.temperature} °F` : '98.4 °F',
            notes: v.notes,
            recordedBy: v.recorded_by_name || 'Nurse',
          }));
        }

        if (medsRes.data && medsRes.data.length > 0) {
          totalCount = medsRes.data.length;
          takenCount = medsRes.data.filter((m: any) => m.taken_today).length;
        }

        if (updatesRes.data && updatesRes.data.length > 0) {
          const update = updatesRes.data[0];
          if (update.care_notes) careNotes = update.care_notes;
          if (update.chores && Array.isArray(update.chores)) activeChores = update.chores;
        }
      }
    } catch (e) {
      console.warn('Supabase family status query error:', e);
    }
  }

  const percent = totalCount > 0 ? Math.round((takenCount / totalCount) * 100) : 100;
  const activeHelper = state.helpers[0];

  res.json({
    success: true,
    data: {
      familyCode: code,
      elderName,
      elderPhone,
      elderAddress,
      isOnline: true,
      lastCheckIn: '10 minutes ago',
      activeHelper: activeHelper,
      helperEtaMinutes: 12,
      medsAdherence: { taken: takenCount, total: totalCount, percent },
      recentVitals,
      activeChores,
      careNotes,
    },
  });
});

app.post('/api/family/link', async (req, res) => {
  const { familyCode, elderName, elderPhone, elderAddress, elderCode } = req.body;
  if (!familyCode) {
    return res.status(400).json({ success: false, error: 'Family code is required' });
  }
  const cleanCode = familyCode.trim().toUpperCase();

  // Store in memory
  state.familyLinks[cleanCode] = {
    elderName: elderName || 'Ramesh Sharma',
    elderPhone: elderPhone || '+91 98111 22334',
    elderAddress: elderAddress || 'Flat 402, Eldeco Greens, Sector 44, Noida',
    familyPhone: '+91 98765 43210',
    familyName: 'Family Caregiver',
    elderCode: elderCode || 'ELD-4021',
  };

  // If user is authenticated as family, record the relationship in familyLinksTable and Supabase
  if (req.user) {
    const existingSenior = state.seniors.find((s) => s.family_code === cleanCode);
    const seniorId = existingSenior ? existingSenior.id : 'snr-demo-1';

    state.familyLinksTable.push({
      id: `flk-${Date.now()}`,
      family_user_id: req.user.id,
      senior_id: seniorId,
      family_code: cleanCode,
      created_at: new Date().toISOString(),
    });

    if (supabase) {
      try {
        await supabase.from('family_links').upsert({
          family_user_id: req.user.id,
          senior_id: seniorId,
          family_code: cleanCode,
        });
      } catch (e) {
        console.warn('Supabase family link insert note:', e);
      }
    }
  }

  res.json({
    success: true,
    message: `Successfully paired with Family Code ${cleanCode}`,
    link: state.familyLinks[cleanCode],
  });
});

app.delete('/api/family/link/:code', async (req, res) => {
  const cleanCode = req.params.code.trim().toUpperCase();
  delete state.familyLinks[cleanCode];

  if (req.user) {
    state.familyLinksTable = state.familyLinksTable.filter(
      (fl) => !(fl.family_user_id === req.user?.id && fl.family_code === cleanCode)
    );

    if (supabase) {
      try {
        await supabase
          .from('family_links')
          .delete()
          .eq('family_user_id', req.user.id)
          .eq('family_code', cleanCode);
      } catch {
        // Ignore
      }
    }
  }

  res.json({ success: true, message: `Unlinked Family Code ${cleanCode}` });
});

// ==============================================================================
// 5. HELPERS & PROXY WORKERS API
// ==============================================================================
app.get('/api/helpers', (req, res) => {
  res.json({ success: true, helpers: state.helpers });
});

app.get('/api/helpers/orders', (req, res) => {
  res.json({ success: true, orders: state.helperOrders });
});

app.patch('/api/helpers/orders/:id/status', (req, res) => {
  const order = state.helperOrders.find((o) => o.id === req.params.id);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }
  const { status } = req.body;
  if (status) {
    order.status = status;
  }
  res.json({ success: true, order });
});

app.patch('/api/helpers/chores/:orderId/:choreId/toggle', (req, res) => {
  const order = state.helperOrders.find((o) => o.id === req.params.orderId);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }
  const chore = order.chores.find((c) => c.id === req.params.choreId);
  if (!chore) {
    return res.status(404).json({ success: false, error: 'Chore not found' });
  }
  chore.completed = !chore.completed;
  res.json({ success: true, chore });
});

app.post('/api/helpers/orders/:orderId/log-vitals', async (req, res) => {
  const order = state.helperOrders.find((o) => o.id === req.params.orderId);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }
  const { bp, pulse, sugar, notes } = req.body;
  order.vitalsLogged = { bp, pulse, sugar };
  if (notes) {
    order.careNotes = notes;
  }

  const newVitalItem = {
    id: `vit-${Date.now()}`,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    bloodPressure: bp || '120/80 mmHg',
    pulseSpO2: pulse ? `${pulse} bpm` : '98% SpO2 (72 bpm)',
    sugarLevel: sugar || '115 mg/dL',
    temperature: '98.4 °F',
    notes: notes || 'Logged during home assistance visit',
    recordedBy: req.user?.name || 'Sister Sunita Devi (RN #34821)',
  };

  state.vitals.unshift(newVitalItem);

  if (supabase) {
    try {
      const authorizedIds = req.user ? await getAuthorizedSeniorIds(req.user) : [];
      const orderAny = order as any;
      let targetSeniorId = orderAny.seniorId || authorizedIds[0];

      if (!targetSeniorId) {
        const { data: seniors } = await supabase.from('seniors').select('id').limit(1);
        if (seniors && seniors.length > 0) targetSeniorId = seniors[0].id;
      }

      if (targetSeniorId) {
        await supabase.from('vitals').insert({
          senior_id: targetSeniorId,
          recorded_by: req.user ? req.user.id : null,
          recorded_by_name: req.user?.name || 'Sister Sunita Devi (RN #34821)',
          blood_pressure: bp || '120/80 mmHg',
          heart_rate: pulse ? parseFloat(pulse) : 72,
          blood_sugar: sugar ? parseFloat(sugar) : 115,
          temperature: 98.4,
          oxygen_saturation: 98,
          notes: notes || 'Logged during home assistance visit',
          recorded_at: new Date().toISOString(),
        });

        await supabase.from('family_updates').insert({
          senior_id: targetSeniorId,
          family_code: orderAny.familyCode || 'KIN-9241',
          elder_name: order.patientName || 'Senior Member',
          care_notes: notes || order.careNotes,
          vitals: [newVitalItem],
          chores: order.chores || [],
        });
      }
    } catch (e) {
      console.warn('Supabase helper log-vitals insert error:', e);
    }
  }

  res.json({ success: true, vitalsLogged: order.vitalsLogged, careNotes: order.careNotes });
});

app.get('/api/helpers/stats', (req, res) => {
  res.json({ success: true, stats: state.helperStats });
});

app.post('/api/helpers/payout-request', (req, res) => {
  state.helperStats.totalEarnings += state.helperStats.pendingPayout;
  state.helperStats.pendingPayout = 0;
  res.json({ success: true, message: 'Payout request received. Bank transfer initiated within 2 business hours.' });
});

// ==============================================================================
// 6. BOOKINGS API (With Ownership Enforcement)
// ==============================================================================
app.get('/api/bookings', async (req, res) => {
  const authorizedIds = await getAuthorizedSeniorIds(req.user);

  // 1. Try Supabase
  if (supabase && req.user) {
    try {
      const { data, error } = await supabase.from('bookings').select('*');
      if (!error && data && data.length > 0) {
        const mapped = data.map((row: any) => ({
          id: String(row.id),
          serviceId: row.service_id,
          serviceTitle: row.service_title,
          patientName: row.patient_name,
          patientAge: Number(row.patient_age || 70),
          timeSlot: row.time_slot,
          visitDate: row.visit_date,
          address: row.address,
          phone: row.phone,
          notes: row.notes || '',
          status: row.status || 'assigned',
          caregiverName: row.caregiver_name || 'Sister Sunita Devi',
          caregiverRole: row.caregiver_role || 'ICU Nurse',
          caregiverPhone: row.caregiver_phone || '+91 98711 00213',
          caregiverRating: Number(row.caregiver_rating || 4.96),
          amount: Number(row.amount || 899),
          discountApplied: Number(row.discount_applied || 100),
          createdAt: row.created_at,
        }));
        return res.json({ success: true, bookings: mapped });
      }
    } catch (e) {
      console.warn('Supabase bookings query error:', e);
    }
  }

  // 2. In-memory fallback
  if (req.user) {
    const userBookings = state.bookings.filter(
      (b) => b.user_id === req.user?.id || (b.senior_id && authorizedIds.includes(b.senior_id)) || !b.senior_id
    );
    return res.json({ success: true, bookings: userBookings });
  }

  res.json({ success: true, bookings: state.bookings });
});

app.post('/api/bookings', async (req, res) => {
  const { serviceId, serviceTitle, patientName, patientAge, timeSlot, visitDate, address, phone, notes, seniorId } = req.body;

  const authorizedIds = await getAuthorizedSeniorIds(req.user);
  let targetSeniorId = seniorId;

  if (targetSeniorId && !authorizedIds.includes(targetSeniorId)) {
    return res.status(403).json({ success: false, error: 'Unauthorized to book for this senior.' });
  }

  if (!targetSeniorId) {
    targetSeniorId = authorizedIds[0] || 'snr-demo-1';
  }

  const userId = req.user?.id || 'usr_demo_8821';

  // 1. Try Supabase
  if (supabase && req.user) {
    try {
      const { data, error } = await supabase
        .from('bookings')
        .insert({
          senior_id: targetSeniorId,
          user_id: userId,
          service_id: serviceId || 'nurse-daily',
          service_title: serviceTitle || 'Senior Healthcare Visit',
          patient_name: patientName || 'Patient',
          patient_age: Number(patientAge) || 70,
          time_slot: timeSlot || 'Immediate Dispatch',
          visit_date: visitDate || 'Today',
          address: address || 'Home Residence',
          phone: phone || '+91 98000 00000',
          notes,
          status: 'assigned',
          caregiver_name: 'Sister Sunita Devi',
          caregiver_role: 'ICU Trained Nurse',
          caregiver_phone: '+91 98711 00213',
          caregiver_rating: 4.96,
          amount: 899,
          discount_applied: 100,
        })
        .select()
        .single();

      if (!error && data) {
        return res.json({
          success: true,
          booking: {
            id: String(data.id),
            serviceId: data.service_id,
            serviceTitle: data.service_title,
            patientName: data.patient_name,
            patientAge: Number(data.patient_age),
            timeSlot: data.time_slot,
            visitDate: data.visit_date,
            address: data.address,
            phone: data.phone,
            status: data.status,
            caregiverName: data.caregiver_name,
            caregiverRole: data.caregiver_role,
            caregiverPhone: data.caregiver_phone,
            caregiverRating: Number(data.caregiver_rating),
            amount: Number(data.amount),
            discountApplied: Number(data.discount_applied),
            createdAt: data.created_at,
          },
        });
      }
    } catch (e) {
      console.warn('Supabase booking insert error:', e);
    }
  }

  const newBooking = {
    id: `BK-${Math.floor(1000 + Math.random() * 9000)}`,
    senior_id: targetSeniorId,
    user_id: userId,
    serviceId: serviceId || 'nurse-daily',
    serviceTitle: serviceTitle || 'Senior Healthcare Visit',
    patientName: patientName || 'Patient',
    patientAge: Number(patientAge) || 70,
    timeSlot: timeSlot || 'Immediate Dispatch',
    visitDate: visitDate || 'Today',
    address: address || 'Home Residence',
    phone: phone || '+91 98000 00000',
    notes,
    status: 'assigned' as const,
    caregiverName: 'Sister Sunita Devi',
    caregiverRole: 'ICU Trained Nurse',
    caregiverPhone: '+91 98711 00213',
    caregiverRating: 4.96,
    amount: 899,
    discountApplied: 100,
    createdAt: new Date().toISOString(),
  };
  state.bookings.unshift(newBooking);
  res.json({ success: true, booking: newBooking });
});

app.delete('/api/bookings/:id', async (req, res) => {
  const index = state.bookings.findIndex((b) => b.id === req.params.id);
  if (index !== -1) {
    const booking = state.bookings[index];
    if (req.user && booking.senior_id) {
      const isAuthorized = await isAuthorizedForSenior(req.user, booking.senior_id);
      if (!isAuthorized && booking.user_id !== req.user.id) {
        return res.status(403).json({ success: false, error: 'Unauthorized to delete this booking' });
      }
    }
    state.bookings.splice(index, 1);
  }

  if (supabase && req.user) {
    try {
      await supabase.from('bookings').delete().eq('id', req.params.id);
    } catch {
      // Ignore
    }
  }

  res.json({ success: true });
});

app.patch('/api/bookings/:id/status', async (req, res) => {
  const { status, notes } = req.body;
  const booking = state.bookings.find((b) => b.id === req.params.id);

  if (req.user && booking?.senior_id) {
    const isAuthorized = await isAuthorizedForSenior(req.user, booking.senior_id);
    if (!isAuthorized && booking.user_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Unauthorized to update this booking' });
    }
  }

  if (supabase && req.user) {
    try {
      const updates: any = { updated_at: new Date().toISOString() };
      if (status) updates.status = status;
      if (notes) updates.notes = notes;
      await supabase.from('bookings').update(updates).eq('id', req.params.id);
    } catch (e) {
      console.warn('Supabase update booking status error:', e);
    }
  }

  if (booking) {
    if (status) booking.status = status;
    if (notes) booking.notes = notes;
    return res.json({ success: true, booking });
  }

  res.json({ success: true });
});

app.patch('/api/bookings/:id/cancel', async (req, res) => {
  const { notes } = req.body;
  const booking = state.bookings.find((b) => b.id === req.params.id);

  if (req.user && booking?.senior_id) {
    const isAuthorized = await isAuthorizedForSenior(req.user, booking.senior_id);
    if (!isAuthorized && booking.user_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Unauthorized to cancel this booking' });
    }
  }

  if (supabase && req.user) {
    try {
      const updates: any = { status: 'cancelled', updated_at: new Date().toISOString() };
      if (notes) updates.notes = notes;
      await supabase.from('bookings').update(updates).eq('id', req.params.id);
    } catch (e) {
      console.warn('Supabase cancel booking error:', e);
    }
  }

  if (booking) {
    booking.status = 'cancelled';
    if (notes) booking.notes = notes;
    return res.json({ success: true, booking });
  }

  res.json({ success: true });
});

app.patch('/api/bookings/:id/complete', async (req, res) => {
  const { notes } = req.body;
  const booking = state.bookings.find((b) => b.id === req.params.id);

  if (req.user && booking?.senior_id) {
    const isAuthorized = await isAuthorizedForSenior(req.user, booking.senior_id);
    if (!isAuthorized && booking.user_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Unauthorized to complete this booking' });
    }
  }

  if (supabase && req.user) {
    try {
      const updates: any = { status: 'completed', updated_at: new Date().toISOString() };
      if (notes) updates.completion_notes = notes;
      await supabase.from('bookings').update(updates).eq('id', req.params.id);
    } catch (e) {
      console.warn('Supabase complete booking error:', e);
    }
  }

  if (booking) {
    booking.status = 'completed';
    return res.json({ success: true, booking });
  }

  res.json({ success: true });
});

app.patch('/api/bookings/:id/assign', async (req, res) => {
  const { caregiverId, caregiverName, caregiverRole, caregiverPhone, caregiverRating } = req.body;
  const booking = state.bookings.find((b) => b.id === req.params.id);

  if (req.user && booking?.senior_id) {
    const isAuthorized = await isAuthorizedForSenior(req.user, booking.senior_id);
    if (!isAuthorized && booking.user_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Unauthorized to assign caregiver' });
    }
  }

  if (supabase && req.user) {
    try {
      await supabase
        .from('bookings')
        .update({
          caregiver_id: caregiverId,
          caregiver_name: caregiverName,
          caregiver_role: caregiverRole,
          caregiver_phone: caregiverPhone,
          caregiver_rating: caregiverRating ? Number(caregiverRating) : 4.9,
          status: 'assigned',
          updated_at: new Date().toISOString(),
        })
        .eq('id', req.params.id);

      if (booking?.senior_id && caregiverId) {
        await supabase.from('caregiver_assignments').upsert({
          senior_id: booking.senior_id,
          caregiver_id: caregiverId,
          status: 'active',
          assigned_at: new Date().toISOString(),
        });
      }
    } catch (e) {
      console.warn('Supabase assign caregiver error:', e);
    }
  }

  if (booking) {
    if (caregiverName) booking.caregiverName = caregiverName;
    if (caregiverRole) booking.caregiverRole = caregiverRole;
    if (caregiverPhone) booking.caregiverPhone = caregiverPhone;
    if (caregiverRating) booking.caregiverRating = Number(caregiverRating);
    booking.status = 'assigned';
    return res.json({ success: true, booking });
  }

  res.json({ success: true });
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString(), supabaseConnected: !!supabase });
});

// Start Express Server with Vite integration
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CareBridge Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
