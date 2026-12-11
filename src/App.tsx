import { useMemo, useState } from 'react';
import AppointmentBooking from './components/AppointmentBooking';
import BloodDonation from './components/BloodDonation';
import CareAssistantChat from './components/CareAssistantChat';
import Navbar from './components/Navbar';
import { INITIAL_BLOOD_REQUESTS, INITIAL_HOSPITALS } from './data/mockData';
import type {
  AppMode,
  AppointmentBookingRecord,
  BloodGroup,
  BloodRequest,
  DepartmentName,
  Hospital,
  UrgencyLevel,
} from './types/healthcare';

export default function App() {
  const [activeMode, setActiveMode] = useState<AppMode>('appointments');
  const [hospitals, setHospitals] = useState<Hospital[]>(INITIAL_HOSPITALS);
  const [bookings, setBookings] = useState<AppointmentBookingRecord[]>([]);
  const [bloodRequests, setBloodRequests] = useState<BloodRequest[]>(INITIAL_BLOOD_REQUESTS);

  const criticalBloodCount = useMemo(
    () =>
      bloodRequests.filter(
        (req) =>
          req.urgency === 'Critical - Within 2 Hours' && req.unitsPledged < req.unitsNeeded
      ).length,
    [bloodRequests]
  );

  const hospitalNames = useMemo(() => hospitals.map((h) => h.name), [hospitals]);

  const handleBookAppointment = (payload: {
    hospitalId: string;
    department: DepartmentName;
    patientName: string;
    patientAge: number;
    patientPhone: string;
    timeSlot: string;
  }): AppointmentBookingRecord | null => {
    const targetHospital = hospitals.find((h) => h.id === payload.hospitalId);
    const targetDept = targetHospital?.departments.find((d) => d.name === payload.department);

    if (
      !targetHospital ||
      !targetDept ||
      targetDept.slotsLeft <= 0 ||
      !targetDept.availableTimes.includes(payload.timeSlot)
    ) {
      return null;
    }

    const tokenId = `CL-${Math.floor(1000 + Math.random() * 9000)}`;
    const bookingRecord: AppointmentBookingRecord = {
      tokenId,
      hospitalId: targetHospital.id,
      hospitalName: targetHospital.name,
      hospitalArea: `${targetHospital.area}, ${targetHospital.city}`,
      department: payload.department,
      patientName: payload.patientName,
      patientAge: payload.patientAge,
      patientPhone: payload.patientPhone,
      timeSlot: payload.timeSlot,
      bookedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setHospitals((prev) =>
      prev.map((hospital) => {
        if (hospital.id !== payload.hospitalId) return hospital;
        return {
          ...hospital,
          departments: hospital.departments.map((dept) => {
            if (dept.name !== payload.department) return dept;
            const remainingTimes = dept.availableTimes.filter((t) => t !== payload.timeSlot);
            return {
              ...dept,
              slotsLeft: Math.max(0, dept.slotsLeft - 1),
              availableTimes: remainingTimes,
            };
          }),
        };
      })
    );

    setBookings((prev) => [bookingRecord, ...prev]);
    return bookingRecord;
  };

  const handlePledgeUnit = (requestId: string) => {
    setBloodRequests((prev) =>
      prev.map((req) => {
        if (req.id !== requestId) return req;
        return {
          ...req,
          unitsPledged: Math.min(req.unitsNeeded, req.unitsPledged + 1),
        };
      })
    );
  };

  const handleAddBloodRequest = (payload: {
    caseLabel: string;
    bloodGroup: BloodGroup;
    unitsNeeded: number;
    hospitalName: string;
    urgency: UrgencyLevel;
  }) => {
    const matchedHospital = hospitals.find(
      (h) => h.name.toLowerCase() === payload.hospitalName.toLowerCase()
    );

    const newRequest: BloodRequest = {
      id: `req-${Date.now()}`,
      caseLabel: payload.caseLabel,
      bloodGroup: payload.bloodGroup,
      urgency: payload.urgency,
      hospitalName: payload.hospitalName,
      area: matchedHospital ? `${matchedHospital.area}, ${matchedHospital.city}` : 'Local Medical Area',
      unitsNeeded: payload.unitsNeeded,
      unitsPledged: 0,
      postedAt: 'Just now',
      contactDesk: 'Hospital Blood Bank Reception',
    };

    setBloodRequests((prev) => [newRequest, ...prev]);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar
        activeMode={activeMode}
        onModeChange={setActiveMode}
        criticalBloodCount={criticalBloodCount}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9">
        {activeMode === 'appointments' ? (
          <AppointmentBooking
            hospitals={hospitals}
            bookings={bookings}
            onBookAppointment={handleBookAppointment}
          />
        ) : (
          <BloodDonation
            requests={bloodRequests}
            hospitalNames={hospitalNames}
            onPledgeUnit={handlePledgeUnit}
            onAddRequest={handleAddBloodRequest}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>CareLink — Hospital Appointment &amp; Urgent Blood Coordination</span>
          <span>For life-threatening emergencies, call local emergency services immediately.</span>
        </div>
      </footer>

      <CareAssistantChat
        activeMode={activeMode}
        hospitals={hospitals}
        bloodRequests={bloodRequests}
      />
    </div>
  );
}
