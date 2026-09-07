import { createClient, SupabaseClient, User as SupabaseUser, Session as SupabaseSession } from '@supabase/supabase-js';
import { Medicine, Booking, VitalRecord, HelperChore, UserProfile, UserRole, SeniorRecord, FamilyLinkRecord, FamilyUpdateRecord, VitalDbRecord, EmergencyIncidentRecord, CareOrderRecord, CaregiverAssignmentRecord } from '../types';

// ==============================================================================
// 1. ENVIRONMENT CONFIGURATION & CLIENT INITIALIZATION
// ==============================================================================
export const formatSupabaseUrl = (raw: string | undefined): string => {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed.replace(/\/+$/, '');
  }
  return `https://${trimmed}.supabase.co`;
};

export const getSupabaseUrl = (): string => {
  const metaEnv = typeof import.meta !== 'undefined' ? (import.meta as any).env : undefined;
  const direct =
    metaEnv?.VITE_SUPABASE_URL ||
    metaEnv?.SUPABASE_URL ||
    (typeof window !== 'undefined' ? (window as any).__SUPABASE_URL__ : '') ||
    '';
  return formatSupabaseUrl(direct);
};

export const getSupabaseAnonKey = (): string => {
  const metaEnv = typeof import.meta !== 'undefined' ? (import.meta as any).env : undefined;
  return (
    metaEnv?.VITE_SUPABASE_ANON_KEY ||
    metaEnv?.VITE_SUPABASE_PUBLISHABLE_KEY ||
    metaEnv?.SUPABASE_ANON_KEY ||
    metaEnv?.SUPABASE_KEY ||
    (typeof window !== 'undefined' ? (window as any).__SUPABASE_ANON_KEY__ : '') ||
    ''
  );
};

// Immediate instantiation using public anon credentials
const initialUrl = getSupabaseUrl();
const initialKey = getSupabaseAnonKey();

let supabaseInstance: SupabaseClient | null = null;
if (initialUrl && initialKey) {
  try {
    supabaseInstance = createClient(initialUrl, initialKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  } catch (e) {
    console.warn('[Supabase Client] Immediate initialization error:', e);
  }
}

export const supabase: SupabaseClient | null = supabaseInstance;

export function getSupabase(): SupabaseClient | null {
  if (supabaseInstance) return supabaseInstance;

  const url = getSupabaseUrl();
  const key = getSupabaseAnonKey();

  if (url && key) {
    try {
      supabaseInstance = createClient(url, key, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      });
      return supabaseInstance;
    } catch (e) {
      console.warn('[Supabase Client] On-demand initialization error:', e);
    }
  }
  return null;
}

let isConfigFetching = false;
let configPromise: Promise<SupabaseClient | null> | null = null;

export async function initSupabaseFromConfig(): Promise<SupabaseClient | null> {
  if (supabaseInstance) return supabaseInstance;
  if (isConfigFetching && configPromise) return configPromise;

  isConfigFetching = true;
  configPromise = (async () => {
    try {
      const res = await fetch('/api/config/supabase');
      if (res.ok) {
        const data = await res.json();
        const url = formatSupabaseUrl(data.supabaseUrl);
        const key = data.supabaseAnonKey;
        if (url && key) {
          if (typeof window !== 'undefined') {
            (window as any).__SUPABASE_URL__ = url;
            (window as any).__SUPABASE_ANON_KEY__ = key;
          }
          supabaseInstance = createClient(url, key, {
            auth: {
              persistSession: true,
              autoRefreshToken: true,
              detectSessionInUrl: true,
            },
          });
          return supabaseInstance;
        }
      }
    } catch (e) {
      console.warn('[Supabase Client] Runtime configuration discovery note:', e);
    } finally {
      isConfigFetching = false;
    }
    return getSupabase();
  })();

  return configPromise;
}

// ==============================================================================
// 2. SUPABASE AUTH WRAPPER
// ==============================================================================
export const supabaseAuth = {
  getClient: async (): Promise<SupabaseClient | null> => {
    const existing = getSupabase();
    if (existing) return existing;
    return await initSupabaseFromConfig();
  },

  getSession: async (): Promise<SupabaseSession | null> => {
    const client = await supabaseAuth.getClient();
    if (!client) return null;
    try {
      const { data } = await client.auth.getSession();
      return data.session;
    } catch {
      return null;
    }
  },

  getCurrentUser: async (): Promise<SupabaseUser | null> => {
    const client = await supabaseAuth.getClient();
    if (!client) return null;
    try {
      const { data } = await client.auth.getUser();
      return data.user;
    } catch {
      return null;
    }
  },

  onAuthStateChange: (callback: (event: string, session: SupabaseSession | null) => void) => {
    const client = getSupabase();
    if (!client) return { unsubscribe: () => {} };
    const { data: { subscription } } = client.auth.onAuthStateChange(callback);
    return subscription;
  },

  signUp: async (params: {
    email: string;
    password: string;
    name: string;
    phone?: string;
    role: UserRole;
    linkedFamilyCode?: string;
  }): Promise<{ user: SupabaseUser | null; session: SupabaseSession | null; error?: string }> => {
    const client = await supabaseAuth.getClient();
    if (!client) {
      return { user: null, session: null, error: 'Supabase client not initialized' };
    }

    try {
      const { data, error } = await client.auth.signUp({
        email: params.email,
        password: params.password,
        options: {
          data: {
            name: params.name,
            phone: params.phone || '',
            role: params.role,
            linkedFamilyCode: params.linkedFamilyCode || '',
          },
        },
      });

      if (error) {
        return { user: null, session: null, error: error.message };
      }

      if (data.user) {
        await supabaseApi.upsertProfile({
          id: data.user.id,
          email: params.email,
          name: params.name,
          phone: params.phone || '',
          role: params.role,
          family_code: params.role === 'family' ? (params.linkedFamilyCode || 'KIN-' + Math.floor(1000 + Math.random() * 9000)) : undefined,
          linkedFamilyCode: params.linkedFamilyCode,
        });

        if (params.role === 'senior_individual' || params.role === 'elder') {
          await supabaseApi.upsertSenior({
            name: params.name,
            owner_id: data.user.id,
            phone: params.phone,
            family_code: params.linkedFamilyCode || 'KIN-' + Math.floor(1000 + Math.random() * 9000),
          });
        }
      }

      return { user: data.user, session: data.session };
    } catch (err: any) {
      return { user: null, session: null, error: err.message || 'Signup failed' };
    }
  },

  signIn: async (
    email: string,
    password: string
  ): Promise<{ user: SupabaseUser | null; session: SupabaseSession | null; error?: string }> => {
    const client = await supabaseAuth.getClient();
    if (!client) {
      return { user: null, session: null, error: 'Supabase client not initialized' };
    }

    try {
      const { data, error } = await client.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        return { user: null, session: null, error: error.message };
      }

      return { user: data.user, session: data.session };
    } catch (err: any) {
      return { user: null, session: null, error: err.message || 'Login failed' };
    }
  },

  signOut: async (): Promise<{ error?: string }> => {
    const client = await supabaseAuth.getClient();
    if (!client) return {};
    try {
      const { error } = await client.auth.signOut();
      if (error) return { error: error.message };
      return {};
    } catch (err: any) {
      return { error: err.message };
    }
  },
};

// ==============================================================================
// 3. SUPABASE DATA API WITH ROW-LEVEL SECURITY
// ==============================================================================
export const supabaseApi = {
  // PROFILES
  async getProfile(userId: string): Promise<UserProfile | null> {
    const client = await supabaseAuth.getClient();
    if (!client) return null;
    try {
      const { data, error } = await client.from('profiles').select('*').eq('id', userId).single();
      if (error) throw error;
      if (!data) return null;
      return {
        id: data.id,
        name: data.name,
        email: data.email || '',
        phone: data.phone || '',
        role: data.role as UserRole,
        preferredCity: data.preferred_city,
        emergencyContactName: data.emergency_contact_name,
        emergencyContactPhone: data.emergency_contact_phone,
        address: data.address,
        createdAt: data.created_at,
        familyCode: data.family_code,
        elderCode: data.elder_code,
        specialization: data.specialization,
        badgeNumber: data.badge_number,
        upiId: data.upi_id,
        avatarUrl: data.avatar_url,
      };
    } catch (err) {
      console.warn('Supabase getProfile error:', err);
      return null;
    }
  },

  async upsertProfile(profile: {
    id: string;
    email?: string;
    name?: string;
    phone?: string;
    role?: UserRole;
    preferredCity?: string;
    preferred_city?: string;
    emergencyContactName?: string;
    emergency_contact_name?: string;
    emergencyContactPhone?: string;
    emergency_contact_phone?: string;
    address?: string;
    family_code?: string;
    familyCode?: string;
    elderCode?: string;
    elder_code?: string;
    specialization?: string;
    badgeNumber?: string;
    badge_number?: string;
    upiId?: string;
    upi_id?: string;
    avatarUrl?: string;
    avatar_url?: string;
    linkedFamilyCode?: string;
  }): Promise<boolean> {
    const client = await supabaseAuth.getClient();
    if (!client) return false;
    try {
      const payload: any = {
        id: profile.id,
        updated_at: new Date().toISOString(),
      };
      if (profile.email) payload.email = profile.email;
      if (profile.name) payload.name = profile.name;
      if (profile.phone) payload.phone = profile.phone;
      if (profile.role) payload.role = profile.role;
      if (profile.preferredCity || profile.preferred_city) payload.preferred_city = profile.preferredCity || profile.preferred_city;
      if (profile.emergencyContactName || profile.emergency_contact_name) payload.emergency_contact_name = profile.emergencyContactName || profile.emergency_contact_name;
      if (profile.emergencyContactPhone || profile.emergency_contact_phone) payload.emergency_contact_phone = profile.emergencyContactPhone || profile.emergency_contact_phone;
      if (profile.address) payload.address = profile.address;
      if (profile.family_code || profile.familyCode) payload.family_code = profile.family_code || profile.familyCode;
      if (profile.elderCode || profile.elder_code) payload.elder_code = profile.elderCode || profile.elder_code;
      if (profile.specialization) payload.specialization = profile.specialization;
      if (profile.badgeNumber || profile.badge_number) payload.badge_number = profile.badgeNumber || profile.badge_number;
      if (profile.upiId || profile.upi_id) payload.upi_id = profile.upiId || profile.upi_id;
      if (profile.avatarUrl || profile.avatar_url) payload.avatar_url = profile.avatarUrl || profile.avatar_url;

      const { error } = await client.from('profiles').upsert(payload);
      return !error;
    } catch (err) {
      console.warn('Supabase upsertProfile error:', err);
      return false;
    }
  },

  // SENIORS
  async getSeniors(): Promise<SeniorRecord[]> {
    const client = await supabaseAuth.getClient();
    if (!client) return [];
    try {
      const { data, error } = await client.from('seniors').select('*');
      if (error) throw error;
      return (data || []).map((row: any) => ({
        id: row.id,
        owner_id: row.owner_id,
        name: row.name,
        age: row.age,
        phone: row.phone,
        address: row.address,
        emergency_contact: row.emergency_contact,
        family_code: row.family_code,
        created_at: row.created_at,
      }));
    } catch (err) {
      console.warn('Supabase getSeniors error:', err);
      return [];
    }
  },

  async upsertSenior(senior: {
    id?: string;
    owner_id: string;
    name: string;
    age?: number;
    phone?: string;
    address?: string;
    emergency_contact?: string;
    family_code?: string;
  }): Promise<SeniorRecord | null> {
    const client = await supabaseAuth.getClient();
    if (!client) return null;
    try {
      const payload: any = {
        owner_id: senior.owner_id,
        name: senior.name,
        age: senior.age,
        phone: senior.phone,
        address: senior.address,
        emergency_contact: senior.emergency_contact,
        family_code: senior.family_code,
      };
      if (senior.id) payload.id = senior.id;

      const { data, error } = await client.from('seniors').upsert(payload).select().single();
      if (error) throw error;
      return {
        id: data.id,
        owner_id: data.owner_id,
        name: data.name,
        age: data.age,
        phone: data.phone,
        address: data.address,
        emergency_contact: data.emergency_contact,
        family_code: data.family_code,
        created_at: data.created_at,
      };
    } catch (err) {
      console.warn('Supabase upsertSenior error:', err);
      return null;
    }
  },

  // FAMILY LINKS
  async getLinkedSeniors(): Promise<SeniorRecord[]> {
    const client = await supabaseAuth.getClient();
    if (!client) return [];
    try {
      const { data: userRes } = await client.auth.getUser();
      if (!userRes?.user) return [];

      const { data: links, error: linkErr } = await client
        .from('family_links')
        .select('senior_id')
        .eq('family_user_id', userRes.user.id);

      if (linkErr) throw linkErr;
      if (!links || links.length === 0) {
        return await supabaseApi.getSeniors();
      }

      const seniorIds = links.map((l: any) => l.senior_id);
      const { data: seniors, error: senErr } = await client
        .from('seniors')
        .select('*')
        .in('id', seniorIds);

      if (senErr) throw senErr;
      return (seniors || []).map((row: any) => ({
        id: row.id,
        owner_id: row.owner_id,
        name: row.name,
        age: row.age,
        phone: row.phone,
        address: row.address,
        emergency_contact: row.emergency_contact,
        family_code: row.family_code,
        created_at: row.created_at,
      }));
    } catch (err) {
      console.warn('Supabase getLinkedSeniors error:', err);
      return [];
    }
  },

  async linkFamilyToSenior(familyCode: string): Promise<boolean> {
    const client = await supabaseAuth.getClient();
    if (!client) return false;
    try {
      const { data: userRes } = await client.auth.getUser();
      if (!userRes?.user) return false;

      const cleanCode = familyCode.trim().toUpperCase();
      const { data: seniors, error: findErr } = await client
        .from('seniors')
        .select('id')
        .eq('family_code', cleanCode)
        .limit(1);

      if (findErr || !seniors || seniors.length === 0) {
        console.warn('No senior found matching code:', cleanCode);
        return false;
      }

      const targetSeniorId = seniors[0].id;
      const { error: insertErr } = await client.from('family_links').upsert({
        family_user_id: userRes.user.id,
        senior_id: targetSeniorId,
        family_code: cleanCode,
      });

      return !insertErr;
    } catch (err) {
      console.warn('Supabase linkFamilyToSenior error:', err);
      return false;
    }
  },

  // MEDICATIONS
  async getMedications(seniorId?: string): Promise<Medicine[]> {
    const client = await supabaseAuth.getClient();
    if (!client) return [];
    try {
      let query = client.from('medications').select('*').order('created_at', { ascending: false });
      if (seniorId) {
        query = query.eq('senior_id', seniorId);
      }
      const { data, error } = await query;
      if (error) throw error;
      return (data || []).map((m: any) => ({
        id: String(m.id),
        seniorId: m.senior_id,
        name: m.name,
        dosage: m.dosage,
        timing: m.timing,
        instructions: m.instructions || '',
        takenToday: Boolean(m.taken_today),
        takenAt: m.taken_at || undefined,
        streakDays: Number(m.streak_days || 0),
      }));
    } catch (err) {
      console.warn('Supabase getMedications error:', err);
      return [];
    }
  },

  async addMedication(med: {
    seniorId?: string;
    name: string;
    dosage: string;
    timing: string;
    instructions: string;
  }): Promise<Medicine | null> {
    const client = await supabaseAuth.getClient();
    if (!client) return null;
    try {
      const { data, error } = await client
        .from('medications')
        .insert({
          senior_id: med.seniorId || null,
          name: med.name,
          dosage: med.dosage,
          timing: med.timing,
          instructions: med.instructions,
          taken_today: false,
          streak_days: 1,
        })
        .select()
        .single();

      if (error) throw error;
      return {
        id: String(data.id),
        seniorId: data.senior_id,
        name: data.name,
        dosage: data.dosage,
        timing: data.timing,
        instructions: data.instructions,
        takenToday: false,
        streakDays: 1,
      };
    } catch (err) {
      console.warn('Supabase addMedication error:', err);
      return null;
    }
  },

  async toggleMedication(id: string, takenToday: boolean, takenAt?: string): Promise<boolean> {
    const client = await supabaseAuth.getClient();
    if (!client) return false;
    try {
      // First fetch current record to compute streak
      const { data: current } = await client
        .from('medications')
        .select('streak_days, senior_id')
        .eq('id', id)
        .maybeSingle();

      const currentStreak = current?.streak_days || 0;
      const nextStreak = takenToday ? currentStreak + 1 : Math.max(0, currentStreak - 1);
      const seniorId = current?.senior_id;

      const { error } = await client
        .from('medications')
        .update({
          taken_today: takenToday,
          taken_at: takenAt || (takenToday ? new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null),
          streak_days: nextStreak,
          last_taken_date: takenToday ? new Date().toISOString().split('T')[0] : null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id);

      if (!error && seniorId && takenToday) {
        const { data: userRes } = await client.auth.getUser();
        await client.from('medication_logs').insert({
          medication_id: id,
          senior_id: seniorId,
          logged_by: userRes?.user?.id || null,
          status: 'taken',
          taken_at: new Date().toISOString(),
        });
      }

      return !error;
    } catch (err) {
      console.warn('Supabase toggleMedication error:', err);
      return false;
    }
  },

  async updateMedication(id: string, updates: Partial<Medicine>): Promise<boolean> {
    const client = await supabaseAuth.getClient();
    if (!client) return false;
    try {
      const payload: any = { updated_at: new Date().toISOString() };
      if (updates.name !== undefined) payload.name = updates.name;
      if (updates.dosage !== undefined) payload.dosage = updates.dosage;
      if (updates.timing !== undefined) payload.timing = updates.timing;
      if (updates.instructions !== undefined) payload.instructions = updates.instructions;
      if (updates.takenToday !== undefined) payload.taken_today = updates.takenToday;
      if (updates.takenAt !== undefined) payload.taken_at = updates.takenAt;
      if (updates.streakDays !== undefined) payload.streak_days = updates.streakDays;

      const { error } = await client.from('medications').update(payload).eq('id', id);
      return !error;
    } catch (err) {
      console.warn('Supabase updateMedication error:', err);
      return false;
    }
  },

  async logMedicationAdherence(medicationId: string, seniorId: string, status: 'taken' | 'skipped' | 'missed' = 'taken', notes?: string): Promise<boolean> {
    const client = await supabaseAuth.getClient();
    if (!client) return false;
    try {
      const { data: userRes } = await client.auth.getUser();
      const { error } = await client.from('medication_logs').insert({
        medication_id: medicationId,
        senior_id: seniorId,
        logged_by: userRes?.user?.id || null,
        status,
        notes: notes || null,
        taken_at: new Date().toISOString(),
      });
      return !error;
    } catch (err) {
      console.warn('Supabase logMedicationAdherence error:', err);
      return false;
    }
  },

  async deleteMedication(id: string): Promise<boolean> {
    const client = await supabaseAuth.getClient();
    if (!client) return false;
    try {
      const { error } = await client.from('medications').delete().eq('id', id);
      return !error;
    } catch (err) {
      console.warn('Supabase deleteMedication error:', err);
      return false;
    }
  },

  // BOOKINGS
  async getBookings(): Promise<Booking[]> {
    const client = await supabaseAuth.getClient();
    if (!client) return [];
    try {
      const { data, error } = await client
        .from('bookings')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return (data || []).map((row: any) => ({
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
    } catch (err) {
      console.warn('Supabase getBookings error:', err);
      return [];
    }
  },

  async createBooking(booking: any): Promise<Booking | null> {
    const client = await supabaseAuth.getClient();
    if (!client) return null;
    try {
      const { data: userRes } = await client.auth.getUser();
      const userId = userRes?.user?.id;

      const { data, error } = await client
        .from('bookings')
        .insert({
          senior_id: booking.seniorId || null,
          user_id: userId || null,
          service_id: booking.serviceId || 'nurse-daily',
          service_title: booking.serviceTitle || 'Senior Healthcare Visit',
          patient_name: booking.patientName || 'Patient',
          patient_age: Number(booking.patientAge) || 70,
          time_slot: booking.timeSlot || 'Immediate Dispatch',
          visit_date: booking.visitDate || 'Today',
          address: booking.address || 'Home Residence',
          phone: booking.phone || '+91 98000 00000',
          notes: booking.notes || '',
          status: booking.status || 'assigned',
          caregiver_id: booking.caregiverId || null,
          caregiver_name: booking.caregiverName || 'Sister Sunita Devi',
          caregiver_role: booking.caregiverRole || 'ICU Trained Nurse',
          caregiver_phone: booking.caregiverPhone || '+91 98711 00213',
          caregiver_rating: booking.caregiverRating || 4.96,
          amount: booking.amount || 899,
          discount_applied: booking.discountApplied || 100,
        })
        .select()
        .single();

      if (error) throw error;
      return {
        id: String(data.id),
        serviceId: data.service_id,
        serviceTitle: data.service_title,
        patientName: data.patient_name,
        patientAge: Number(data.patient_age),
        timeSlot: data.time_slot,
        visitDate: data.visit_date,
        address: data.address,
        phone: data.phone,
        notes: data.notes || '',
        status: data.status,
        caregiverName: data.caregiver_name,
        caregiverRole: data.caregiver_role,
        caregiverPhone: data.caregiver_phone,
        caregiverRating: Number(data.caregiver_rating),
        amount: Number(data.amount),
        discountApplied: Number(data.discount_applied),
        createdAt: data.created_at,
      };
    } catch (err) {
      console.warn('Supabase createBooking error:', err);
      return null;
    }
  },

  async updateBookingStatus(id: string, status: string, notes?: string): Promise<boolean> {
    const client = await supabaseAuth.getClient();
    if (!client) return false;
    try {
      const updates: any = { status, updated_at: new Date().toISOString() };
      if (notes) updates.notes = notes;
      const { error } = await client.from('bookings').update(updates).eq('id', id);
      return !error;
    } catch (err) {
      console.warn('Supabase updateBookingStatus error:', err);
      return false;
    }
  },

  async assignBookingCaregiver(
    id: string,
    caregiverId: string,
    caregiverDetails?: { name?: string; role?: string; phone?: string; rating?: number }
  ): Promise<boolean> {
    const client = await supabaseAuth.getClient();
    if (!client) return false;
    try {
      const updates: any = {
        caregiver_id: caregiverId,
        status: 'assigned',
        updated_at: new Date().toISOString(),
      };
      if (caregiverDetails?.name) updates.caregiver_name = caregiverDetails.name;
      if (caregiverDetails?.role) updates.caregiver_role = caregiverDetails.role;
      if (caregiverDetails?.phone) updates.caregiver_phone = caregiverDetails.phone;
      if (caregiverDetails?.rating) updates.caregiver_rating = caregiverDetails.rating;
      const { error } = await client.from('bookings').update(updates).eq('id', id);
      return !error;
    } catch (err) {
      console.warn('Supabase assignBookingCaregiver error:', err);
      return false;
    }
  },

  async cancelBooking(id: string, notes?: string): Promise<boolean> {
    return this.updateBookingStatus(id, 'cancelled', notes);
  },

  async completeBooking(id: string, completionNotes?: string): Promise<boolean> {
    const client = await supabaseAuth.getClient();
    if (!client) return false;
    try {
      const updates: any = {
        status: 'completed',
        completion_notes: completionNotes || 'Service completed successfully',
        updated_at: new Date().toISOString(),
      };
      const { error } = await client.from('bookings').update(updates).eq('id', id);
      return !error;
    } catch (err) {
      console.warn('Supabase completeBooking error:', err);
      return false;
    }
  },

  async deleteBooking(id: string): Promise<boolean> {
    const client = await supabaseAuth.getClient();
    if (!client) return false;
    try {
      const { error } = await client.from('bookings').delete().eq('id', id);
      return !error;
    } catch (err) {
      console.warn('Supabase deleteBooking error:', err);
      return false;
    }
  },

  // FAMILY UPDATES
  async getFamilyUpdates(familyCode: string): Promise<FamilyUpdateRecord[]> {
    const client = await supabaseAuth.getClient();
    if (!client) return [];
    try {
      const { data, error } = await client
        .from('family_updates')
        .select('*')
        .eq('family_code', familyCode.toUpperCase())
        .order('created_at', { ascending: false })
        .limit(10);

      if (error) throw error;
      return (data || []).map((row: any) => ({
        id: String(row.id),
        senior_id: row.senior_id,
        family_code: row.family_code,
        elder_name: row.elder_name,
        elder_phone: row.elder_phone,
        elder_address: row.elder_address,
        care_notes: row.care_notes,
        vitals: row.vitals || [],
        chores: row.chores || [],
        created_at: row.created_at,
      }));
    } catch (err) {
      console.warn('Supabase getFamilyUpdates error:', err);
      return [];
    }
  },

  async addFamilyUpdate(update: {
    seniorId?: string;
    familyCode: string;
    elderName?: string;
    elderPhone?: string;
    elderAddress?: string;
    careNotes?: string;
    vitals?: VitalRecord[];
    chores?: HelperChore[];
  }): Promise<FamilyUpdateRecord | null> {
    const client = await supabaseAuth.getClient();
    if (!client) return null;
    try {
      const { data, error } = await client
        .from('family_updates')
        .insert({
          senior_id: update.seniorId || null,
          family_code: update.familyCode.toUpperCase(),
          elder_name: update.elderName || 'Ramesh Sharma',
          elder_phone: update.elderPhone,
          elder_address: update.elderAddress,
          care_notes: update.careNotes || '',
          vitals: update.vitals || [],
          chores: update.chores || [],
        })
        .select()
        .single();

      if (error) throw error;
      return {
        id: String(data.id),
        senior_id: data.senior_id,
        family_code: data.family_code,
        elder_name: data.elder_name,
        elder_phone: data.elder_phone,
        elder_address: data.elder_address,
        care_notes: data.care_notes,
        vitals: data.vitals || [],
        chores: data.chores || [],
        created_at: data.created_at,
      };
    } catch (err) {
      console.warn('Supabase addFamilyUpdate error:', err);
      return null;
    }
  },

  // VITALS (public.vitals)
  async getVitals(seniorId?: string): Promise<VitalDbRecord[]> {
    const client = await supabaseAuth.getClient();
    if (!client) return [];
    try {
      let query = client.from('vitals').select('*').order('recorded_at', { ascending: false });
      if (seniorId) {
        query = query.eq('senior_id', seniorId);
      }
      const { data, error } = await query.limit(50);
      if (error) throw error;
      return (data || []).map((row: any) => ({
        id: String(row.id),
        senior_id: row.senior_id,
        recorded_by: row.recorded_by,
        blood_pressure: row.blood_pressure,
        heart_rate: row.heart_rate != null ? Number(row.heart_rate) : null,
        temperature: row.temperature != null ? Number(row.temperature) : null,
        oxygen_saturation: row.oxygen_saturation != null ? Number(row.oxygen_saturation) : null,
        weight: row.weight != null ? Number(row.weight) : null,
        notes: row.notes,
        recorded_at: row.recorded_at,
        created_at: row.created_at,
      }));
    } catch (err) {
      console.warn('Supabase getVitals error:', err);
      return [];
    }
  },

  async addVital(vital: {
    seniorId: string;
    bloodPressure?: string;
    heartRate?: number;
    temperature?: number;
    oxygenSaturation?: number;
    weight?: number;
    notes?: string;
    recordedAt?: string;
  }): Promise<VitalDbRecord | null> {
    const client = await supabaseAuth.getClient();
    if (!client) return null;
    try {
      const { data: authData } = await client.auth.getUser();
      const currentUserId = authData?.user?.id || null;

      const { data, error } = await client
        .from('vitals')
        .insert({
          senior_id: vital.seniorId,
          recorded_by: currentUserId,
          blood_pressure: vital.bloodPressure || null,
          heart_rate: vital.heartRate != null ? vital.heartRate : null,
          temperature: vital.temperature != null ? vital.temperature : null,
          oxygen_saturation: vital.oxygenSaturation != null ? vital.oxygenSaturation : null,
          weight: vital.weight != null ? vital.weight : null,
          notes: vital.notes || null,
          recorded_at: vital.recordedAt || new Date().toISOString(),
        })
        .select()
        .single();

      if (error) throw error;
      return {
        id: String(data.id),
        senior_id: data.senior_id,
        recorded_by: data.recorded_by,
        blood_pressure: data.blood_pressure,
        heart_rate: data.heart_rate != null ? Number(data.heart_rate) : null,
        temperature: data.temperature != null ? Number(data.temperature) : null,
        oxygen_saturation: data.oxygen_saturation != null ? Number(data.oxygen_saturation) : null,
        weight: data.weight != null ? Number(data.weight) : null,
        notes: data.notes,
        recorded_at: data.recorded_at,
        created_at: data.created_at,
      };
    } catch (err) {
      console.warn('Supabase addVital error:', err);
      return null;
    }
  },

  // EMERGENCY INCIDENTS (public.emergency_incidents)
  async getEmergencyIncidents(seniorId?: string): Promise<EmergencyIncidentRecord[]> {
    const client = await supabaseAuth.getClient();
    if (!client) return [];
    try {
      let query = client.from('emergency_incidents').select('*').order('created_at', { ascending: false });
      if (seniorId) {
        query = query.eq('senior_id', seniorId);
      }
      const { data, error } = await query.limit(50);
      if (error) throw error;
      return (data || []).map((row: any) => ({
        id: String(row.id),
        senior_id: row.senior_id,
        initiated_by: row.initiated_by,
        incident_type: row.incident_type,
        status: row.status,
        location: row.location,
        notes: row.notes,
        created_at: row.created_at,
        resolved_at: row.resolved_at,
      }));
    } catch (err) {
      console.warn('Supabase getEmergencyIncidents error:', err);
      return [];
    }
  },

  async createEmergencyIncident(incident: {
    seniorId: string;
    incidentType?: string;
    status?: string;
    location?: string;
    notes?: string;
  }): Promise<EmergencyIncidentRecord | null> {
    const client = await supabaseAuth.getClient();
    if (!client) return null;
    try {
      const { data: authData } = await client.auth.getUser();
      const currentUserId = authData?.user?.id || null;

      const { data, error } = await client
        .from('emergency_incidents')
        .insert({
          senior_id: incident.seniorId,
          initiated_by: currentUserId,
          incident_type: incident.incidentType || 'sos',
          status: incident.status || 'active',
          location: incident.location || 'Home Residence',
          notes: incident.notes || 'Emergency alert triggered via CareBridge',
        })
        .select()
        .single();

      if (error) throw error;
      return {
        id: String(data.id),
        senior_id: data.senior_id,
        initiated_by: data.initiated_by,
        incident_type: data.incident_type,
        status: data.status,
        location: data.location,
        notes: data.notes,
        created_at: data.created_at,
        resolved_at: data.resolved_at,
      };
    } catch (err) {
      console.warn('Supabase createEmergencyIncident error:', err);
      return null;
    }
  },

  async resolveEmergencyIncident(id: string, notes?: string): Promise<boolean> {
    const client = await supabaseAuth.getClient();
    if (!client) return false;
    try {
      const updateData: any = {
        status: 'resolved',
        resolved_at: new Date().toISOString(),
      };
      if (notes) updateData.notes = notes;

      const { error } = await client.from('emergency_incidents').update(updateData).eq('id', id);
      return !error;
    } catch (err) {
      console.warn('Supabase resolveEmergencyIncident error:', err);
      return false;
    }
  },

  // CARE ORDERS (public.care_orders)
  async getCareOrders(seniorId?: string): Promise<CareOrderRecord[]> {
    const client = await supabaseAuth.getClient();
    if (!client) return [];
    try {
      let query = client.from('care_orders').select('*').order('created_at', { ascending: false });
      if (seniorId) {
        query = query.eq('senior_id', seniorId);
      }
      const { data, error } = await query.limit(50);
      if (error) throw error;
      return (data || []).map((row: any) => ({
        id: String(row.id),
        senior_id: row.senior_id,
        ordered_by: row.ordered_by,
        order_type: row.order_type,
        items: row.items || [],
        total_amount: row.total_amount != null ? Number(row.total_amount) : null,
        status: row.status,
        delivery_address: row.delivery_address,
        notes: row.notes,
        created_at: row.created_at,
        updated_at: row.updated_at,
      }));
    } catch (err) {
      console.warn('Supabase getCareOrders error:', err);
      return [];
    }
  },

  async createCareOrder(order: {
    seniorId: string;
    orderType?: string;
    items?: any[];
    totalAmount?: number;
    status?: string;
    deliveryAddress?: string;
    notes?: string;
  }): Promise<CareOrderRecord | null> {
    const client = await supabaseAuth.getClient();
    if (!client) return null;
    try {
      const { data: authData } = await client.auth.getUser();
      const currentUserId = authData?.user?.id || null;

      const { data, error } = await client
        .from('care_orders')
        .insert({
          senior_id: order.seniorId,
          ordered_by: currentUserId,
          order_type: order.orderType || 'delivery',
          items: order.items || [],
          total_amount: order.totalAmount != null ? order.totalAmount : null,
          status: order.status || 'pending',
          delivery_address: order.deliveryAddress || null,
          notes: order.notes || null,
        })
        .select()
        .single();

      if (error) throw error;
      return {
        id: String(data.id),
        senior_id: data.senior_id,
        ordered_by: data.ordered_by,
        order_type: data.order_type,
        items: data.items || [],
        total_amount: data.total_amount != null ? Number(data.total_amount) : null,
        status: data.status,
        delivery_address: data.delivery_address,
        notes: data.notes,
        created_at: data.created_at,
        updated_at: data.updated_at,
      };
    } catch (err) {
      console.warn('Supabase createCareOrder error:', err);
      return null;
    }
  },

  async updateCareOrderStatus(id: string, status: string): Promise<boolean> {
    const client = await supabaseAuth.getClient();
    if (!client) return false;
    try {
      const { error } = await client.from('care_orders').update({ status }).eq('id', id);
      return !error;
    } catch (err) {
      console.warn('Supabase updateCareOrderStatus error:', err);
      return false;
    }
  },

  // CAREGIVER ASSIGNMENTS (public.caregiver_assignments)
  async getCaregiverAssignments(seniorId?: string, caregiverId?: string): Promise<CaregiverAssignmentRecord[]> {
    const client = await supabaseAuth.getClient();
    if (!client) return [];
    try {
      let query = client.from('caregiver_assignments').select('*').order('assigned_at', { ascending: false });
      if (seniorId) query = query.eq('senior_id', seniorId);
      if (caregiverId) query = query.eq('caregiver_id', caregiverId);

      const { data, error } = await query;
      if (error) throw error;
      return (data || []).map((row: any) => ({
        id: String(row.id),
        caregiver_id: row.caregiver_id,
        senior_id: row.senior_id,
        status: row.status,
        assigned_at: row.assigned_at,
        ended_at: row.ended_at,
        notes: row.notes,
      }));
    } catch (err) {
      console.warn('Supabase getCaregiverAssignments error:', err);
      return [];
    }
  },

  async assignCaregiver(seniorId: string, caregiverId: string, notes?: string): Promise<CaregiverAssignmentRecord | null> {
    const client = await supabaseAuth.getClient();
    if (!client) return null;
    try {
      const { data, error } = await client
        .from('caregiver_assignments')
        .upsert({
          senior_id: seniorId,
          caregiver_id: caregiverId,
          status: 'active',
          assigned_at: new Date().toISOString(),
          notes: notes || null,
        })
        .select()
        .single();

      if (error) throw error;
      return {
        id: String(data.id),
        caregiver_id: data.caregiver_id,
        senior_id: data.senior_id,
        status: data.status,
        assigned_at: data.assigned_at,
        ended_at: data.ended_at,
        notes: data.notes,
      };
    } catch (err) {
      console.warn('Supabase assignCaregiver error:', err);
      return null;
    }
  },

  async removeCaregiverAssignment(id: string): Promise<boolean> {
    const client = await supabaseAuth.getClient();
    if (!client) return false;
    try {
      const { error } = await client.from('caregiver_assignments').delete().eq('id', id);
      return !error;
    } catch (err) {
      console.warn('Supabase removeCaregiverAssignment error:', err);
      return false;
    }
  },
};

export const supabaseDb = supabaseApi;


