export type AppMode = 'appointments' | 'blood';

export type DepartmentName =
  | 'General Medicine'
  | 'Cardiology'
  | 'Orthopedics'
  | 'Pediatrics'
  | 'Neurology';

export interface DepartmentAvailability {
  name: DepartmentName;
  slotsLeft: number;
  availableTimes: string[];
  leadDoctor: string;
}

export interface Hospital {
  id: string;
  name: string;
  area: string;
  city: string;
  address: string;
  distanceKm: number;
  phone: string;
  departments: DepartmentAvailability[];
}

export interface AppointmentBookingRecord {
  tokenId: string;
  hospitalId: string;
  hospitalName: string;
  hospitalArea: string;
  department: DepartmentName;
  patientName: string;
  patientAge: number;
  patientPhone: string;
  timeSlot: string;
  bookedAt: string;
}

export type BloodGroup = 'O-' | 'O+' | 'A-' | 'A+' | 'B-' | 'B+' | 'AB-' | 'AB+';

export type UrgencyLevel = 'Critical - Within 2 Hours' | 'Scheduled';

export interface BloodRequest {
  id: string;
  caseLabel: string;
  bloodGroup: BloodGroup;
  urgency: UrgencyLevel;
  hospitalName: string;
  area: string;
  unitsNeeded: number;
  unitsPledged: number;
  postedAt: string;
  contactDesk: string;
}
