import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  MapPin,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { DEPARTMENTS } from '../data/mockData';
import type {
  AppointmentBookingRecord,
  DepartmentName,
  Hospital,
} from '../types/healthcare';

interface AppointmentBookingProps {
  hospitals: Hospital[];
  bookings: AppointmentBookingRecord[];
  onBookAppointment: (payload: {
    hospitalId: string;
    department: DepartmentName;
    patientName: string;
    patientAge: number;
    patientPhone: string;
    timeSlot: string;
  }) => AppointmentBookingRecord | null;
}

interface BookingModalTarget {
  hospitalId: string;
  initialDepartment?: DepartmentName;
}

export default function AppointmentBooking({
  hospitals,
  bookings,
  onBookAppointment,
}: AppointmentBookingProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedArea, setSelectedArea] = useState<string>('all');
  const [selectedDepartment, setSelectedDepartment] = useState<DepartmentName | 'all'>('all');

  // Booking modal state
  const [modalTarget, setModalTarget] = useState<BookingModalTarget | null>(null);
  const [activeTokenReceipt, setActiveTokenReceipt] =
    useState<AppointmentBookingRecord | null>(null);

  // Booking form fields
  const [formDepartment, setFormDepartment] = useState<DepartmentName | ''>('');
  const [patientName, setPatientName] = useState('');
  const [patientAge, setPatientAge] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [preferredTimeSlot, setPreferredTimeSlot] = useState('');
  const [formError, setFormError] = useState('');
  const [copiedTokenId, setCopiedTokenId] = useState<string | null>(null);

  // Unique areas/cities derived from hospital data
  const areaOptions = useMemo(() => {
    const unique = new Set<string>();
    hospitals.forEach((h) => unique.add(`${h.area}, ${h.city}`));
    return Array.from(unique).sort();
  }, [hospitals]);

  // Filtered hospital list
  const filteredHospitals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return hospitals.filter((hospital) => {
      const matchesName =
        q === '' ||
        hospital.name.toLowerCase().includes(q) ||
        hospital.area.toLowerCase().includes(q) ||
        hospital.city.toLowerCase().includes(q);

      const matchesArea =
        selectedArea === 'all' || `${hospital.area}, ${hospital.city}` === selectedArea;

      const matchesDept =
        selectedDepartment === 'all' ||
        hospital.departments.some((d) => d.name === selectedDepartment);

      return matchesName && matchesArea && matchesDept;
    });
  }, [hospitals, searchQuery, selectedArea, selectedDepartment]);

  // Total live slots across filtered hospitals
  const totalOpenSlots = useMemo(() => {
    return filteredHospitals.reduce((sum, hospital) => {
      const relevantDepts =
        selectedDepartment === 'all'
          ? hospital.departments
          : hospital.departments.filter((d) => d.name === selectedDepartment);
      return sum + relevantDepts.reduce((deptSum, d) => deptSum + d.slotsLeft, 0);
    }, 0);
  }, [filteredHospitals, selectedDepartment]);

  const activeHospital = useMemo(
    () => (modalTarget ? hospitals.find((h) => h.id === modalTarget.hospitalId) ?? null : null),
    [hospitals, modalTarget]
  );

  const activeDepartmentInfo = useMemo(() => {
    if (!activeHospital || !formDepartment) return null;
    return activeHospital.departments.find((d) => d.name === formDepartment) ?? null;
  }, [activeHospital, formDepartment]);

  // Close modal on Escape key
  useEffect(() => {
    if (!modalTarget && !activeTokenReceipt) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalTarget, activeTokenReceipt]);

  const openBookingModal = (hospital: Hospital, preferredDept?: DepartmentName) => {
    const candidateDepts = hospital.departments.filter((d) => d.slotsLeft > 0);
    if (candidateDepts.length === 0) return;

    const chosenDept =
      (preferredDept &&
        candidateDepts.find((d) => d.name === preferredDept)?.name) ||
      (selectedDepartment !== 'all' &&
        candidateDepts.find((d) => d.name === selectedDepartment)?.name) ||
      candidateDepts[0].name;

    const chosenDeptObj = hospital.departments.find((d) => d.name === chosenDept);

    setModalTarget({ hospitalId: hospital.id, initialDepartment: chosenDept });
    setActiveTokenReceipt(null);
    setFormDepartment(chosenDept);
    setPreferredTimeSlot(chosenDeptObj?.availableTimes[0] ?? '');
    setPatientName('');
    setPatientAge('');
    setPatientPhone('');
    setFormError('');
  };

  const closeModal = () => {
    setModalTarget(null);
    setActiveTokenReceipt(null);
    setFormError('');
  };

  const handleDepartmentChange = (deptName: DepartmentName) => {
    setFormDepartment(deptName);
    const deptObj = activeHospital?.departments.find((d) => d.name === deptName);
    setPreferredTimeSlot(deptObj?.availableTimes[0] ?? '');
    setFormError('');
  };

  const handleBookingSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!activeHospital || !formDepartment) return;

    const trimmedName = patientName.trim();
    const trimmedPhone = patientPhone.trim();
    const parsedAge = Number(patientAge);

    if (!trimmedName) {
      setFormError('Please enter the patient full name.');
      return;
    }
    if (!Number.isFinite(parsedAge) || parsedAge < 1 || parsedAge > 120) {
      setFormError('Please enter a valid patient age between 1 and 120.');
      return;
    }
    if (trimmedPhone.length < 7) {
      setFormError('Please enter a valid contact phone number.');
      return;
    }
    if (!preferredTimeSlot) {
      setFormError('Please select an available time slot.');
      return;
    }

    const record = onBookAppointment({
      hospitalId: activeHospital.id,
      department: formDepartment,
      patientName: trimmedName,
      patientAge: Math.round(parsedAge),
      patientPhone: trimmedPhone,
      timeSlot: preferredTimeSlot,
    });

    if (!record) {
      setFormError('That time slot is no longer available. Please choose another.');
      return;
    }

    setActiveTokenReceipt(record);
    setModalTarget(null);
  };

  const handleCopyToken = (tokenId: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(tokenId).catch(() => {});
    }
    setCopiedTokenId(tokenId);
    window.setTimeout(() => {
      setCopiedTokenId((current) => (current === tokenId ? null : current));
    }, 1800);
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' || selectedArea !== 'all' || selectedDepartment !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedArea('all');
    setSelectedDepartment('all');
  };

  return (
    <section aria-labelledby="appointments-heading" className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1
            id="appointments-heading"
            className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900"
          >
            Book a Hospital Appointment
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-slate-600 leading-relaxed">
            Compare live outpatient availability across nearby hospitals and reserve a confirmed
            same-day consultation token.
          </p>
        </div>

        <div className="flex items-center gap-2 text-sm text-slate-600 shrink-0 tabular-nums">
          <span className="font-medium text-slate-900">
            {filteredHospitals.length}{' '}
            {filteredHospitals.length === 1 ? 'hospital' : 'hospitals'}
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="font-medium text-sky-700">
            {totalOpenSlots} {totalOpenSlots === 1 ? 'slot' : 'slots'} open today
          </span>
        </div>
      </div>

      {/* Search & Filter Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Hospital Search Input */}
          <div className="md:col-span-5 relative">
            <label htmlFor="hospital-search" className="sr-only">
              Search by hospital name or neighborhood
            </label>
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="hospital-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search hospital name or area..."
              className="w-full h-11 pl-10 pr-9 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-600 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Area / City Filter */}
          <div className="md:col-span-4 relative">
            <label htmlFor="area-filter" className="sr-only">
              Filter by area or city
            </label>
            <MapPin
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <select
              id="area-filter"
              value={selectedArea}
              onChange={(e) => setSelectedArea(e.target.value)}
              className="w-full h-11 pl-10 pr-8 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-600 transition-colors cursor-pointer"
            >
              <option value="all">All Areas &amp; Cities</option>
              {areaOptions.map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </select>
          </div>

          {/* Department Dropdown */}
          <div className="md:col-span-3 relative">
            <label htmlFor="department-filter" className="sr-only">
              Filter by medical department
            </label>
            <SlidersHorizontal
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <select
              id="department-filter"
              value={selectedDepartment}
              onChange={(e) => setSelectedDepartment(e.target.value as DepartmentName | 'all')}
              className="w-full h-11 pl-10 pr-8 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-600 transition-colors cursor-pointer"
            >
              <option value="all">All Departments</option>
              {DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Quick Interactive Department Selector */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by medical department">
            <button
              type="button"
              onClick={() => setSelectedDepartment('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
                selectedDepartment === 'all'
                  ? 'bg-sky-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
              }`}
            >
              All Departments
            </button>
            {DEPARTMENTS.map((dept) => (
              <button
                key={dept}
                type="button"
                onClick={() => setSelectedDepartment(dept)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
                  selectedDepartment === dept
                    ? 'bg-sky-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                }`}
              >
                {dept}
              </button>
            ))}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-medium text-sky-700 hover:text-sky-900 underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Confirmed Bookings Strip (shown once user books at least one slot) */}
      {bookings.length > 0 && (
        <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-sm font-semibold text-sky-950">
              Your Confirmed Appointment Tokens ({bookings.length})
            </h2>
            <span className="text-xs text-sky-800/80">Select any token to view receipt</span>
          </div>
          <div className="divide-y divide-sky-200/70">
            {bookings.map((booking) => (
              <div
                key={booking.tokenId}
                className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
                  <span className="font-mono font-semibold text-sky-800 tabular-nums">
                    {booking.tokenId}
                  </span>
                  <span aria-hidden="true" className="text-sky-300">
                    ·
                  </span>
                  <span className="font-medium text-slate-900">{booking.hospitalName}</span>
                  <span aria-hidden="true" className="text-sky-300">
                    ·
                  </span>
                  <span className="text-slate-700">{booking.department}</span>
                  <span aria-hidden="true" className="text-sky-300">
                    ·
                  </span>
                  <span className="font-mono text-xs text-slate-700 tabular-nums">
                    {booking.timeSlot}
                  </span>
                  <span aria-hidden="true" className="text-sky-300">
                    ·
                  </span>
                  <span className="text-slate-600">{booking.patientName}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTokenReceipt(booking)}
                  className="self-start sm:self-auto text-xs font-medium text-sky-800 hover:text-sky-950 underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  View Token
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Hospital Cards Grid */}
      {filteredHospitals.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-14 text-center">
          <p className="text-base font-semibold text-slate-900">
            No hospitals match your current filters
          </p>
          <p className="mt-1 text-sm text-slate-600">
            Try clearing your search query or choosing a different area or medical department.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-5 inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredHospitals.map((hospital) => {
            const displayedDepts =
              selectedDepartment === 'all'
                ? hospital.departments
                : hospital.departments.filter((d) => d.name === selectedDepartment);

            const totalHospitalSlots = displayedDepts.reduce((sum, d) => sum + d.slotsLeft, 0);
            const firstOpenDept = displayedDepts.find((d) => d.slotsLeft > 0);
            const nextAvailableSlot = firstOpenDept?.availableTimes[0] ?? null;

            return (
              <article
                key={hospital.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between hover:border-sky-300 transition-colors duration-150"
              >
                <div>
                  {/* Quiet location & distance metadata */}
                  <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                    <span>
                      {hospital.area}, {hospital.city}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{hospital.distanceKm.toFixed(1)} km away</span>
                  </div>

                  {/* Hospital Title */}
                  <h2 className="mt-1.5 text-lg font-semibold text-slate-900 leading-snug">
                    {hospital.name}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">{hospital.address}</p>

                  {/* Departments & Live Slot Availability */}
                  <div className="mt-4 pt-3 border-t border-slate-100">
                    <p className="text-xs font-medium text-slate-500 mb-2">
                      Available Departments
                    </p>
                    <ul className="divide-y divide-slate-100">
                      {displayedDepts.map((dept) => {
                        const isFull = dept.slotsLeft === 0;
                        const isLow = dept.slotsLeft === 1;
                        return (
                          <li key={dept.name} className="py-2.5 first:pt-1 last:pb-1">
                            <button
                              type="button"
                              disabled={isFull}
                              onClick={() => openBookingModal(hospital, dept.name)}
                              className={`w-full text-left flex items-start justify-between gap-3 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
                                isFull
                                  ? 'opacity-60 cursor-not-allowed'
                                  : 'hover:bg-sky-50/70 -mx-1.5 px-1.5 py-0.5 cursor-pointer'
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-slate-800 truncate">
                                  {dept.name}
                                </p>
                                <p className="text-xs text-slate-500 truncate">
                                  {dept.leadDoctor}
                                </p>
                              </div>
                              <div className="text-right shrink-0 tabular-nums">
                                <p
                                  className={`text-xs font-semibold ${
                                    isFull
                                      ? 'text-slate-500'
                                      : isLow
                                        ? 'text-amber-700'
                                        : 'text-sky-700'
                                  }`}
                                >
                                  {isFull
                                    ? 'Full today'
                                    : `${dept.slotsLeft} ${
                                        dept.slotsLeft === 1 ? 'slot' : 'slots'
                                      } left today`}
                                </p>
                                <p className="font-mono text-xs text-slate-600 mt-0.5">
                                  {dept.availableTimes[0]
                                    ? `Next: ${dept.availableTimes[0]}`
                                    : 'No times left'}
                                </p>
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>

                {/* Card Action Footer */}
                <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">Next available</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-slate-900 font-mono tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-sky-700 shrink-0" aria-hidden="true" />
                      <span>{nextAvailableSlot ?? 'Unavailable'}</span>
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={totalHospitalSlots === 0}
                    onClick={() => openBookingModal(hospital)}
                    className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-1 ${
                      totalHospitalSlots === 0
                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                        : 'bg-sky-700 text-white hover:bg-sky-800 cursor-pointer'
                    }`}
                  >
                    {totalHospitalSlots === 0 ? 'Fully Booked' : 'Book Slot'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Booking Form Modal */}
      {activeHospital && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="booking-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-lg">
            <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-100">
              <div>
                <h2
                  id="booking-modal-title"
                  className="text-lg font-semibold text-slate-900"
                >
                  Book Outpatient Slot
                </h2>
                <p className="mt-0.5 text-sm text-slate-600">
                  {activeHospital.name} · {activeHospital.area}, {activeHospital.city}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close booking dialog"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleBookingSubmit} className="p-6 space-y-5">
              {/* Department Selection */}
              <div>
                <label
                  htmlFor="booking-department"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  Medical Department
                </label>
                <select
                  id="booking-department"
                  value={formDepartment}
                  onChange={(e) => handleDepartmentChange(e.target.value as DepartmentName)}
                  className="w-full h-11 px-3.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-600"
                >
                  {activeHospital.departments.map((dept) => (
                    <option
                      key={dept.name}
                      value={dept.name}
                      disabled={dept.slotsLeft === 0}
                    >
                      {dept.name} —{' '}
                      {dept.slotsLeft === 0
                        ? 'Full today'
                        : `${dept.slotsLeft} ${dept.slotsLeft === 1 ? 'slot' : 'slots'} left (${dept.leadDoctor})`}
                    </option>
                  ))}
                </select>
              </div>

              {/* Patient Name */}
              <div>
                <label
                  htmlFor="patient-name"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  Patient Full Name
                </label>
                <input
                  id="patient-name"
                  type="text"
                  required
                  value={patientName}
                  onChange={(e) => {
                    setPatientName(e.target.value);
                    setFormError('');
                  }}
                  placeholder="e.g., Maya Krishnan"
                  className="w-full h-11 px-3.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-600"
                />
              </div>

              {/* Age & Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="patient-age"
                    className="block text-sm font-medium text-slate-800 mb-1.5"
                  >
                    Age (Years)
                  </label>
                  <input
                    id="patient-age"
                    type="number"
                    min={1}
                    max={120}
                    required
                    value={patientAge}
                    onChange={(e) => {
                      setPatientAge(e.target.value);
                      setFormError('');
                    }}
                    placeholder="e.g., 34"
                    className="w-full h-11 px-3.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 tabular-nums focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="patient-phone"
                    className="block text-sm font-medium text-slate-800 mb-1.5"
                  >
                    Phone Number
                  </label>
                  <input
                    id="patient-phone"
                    type="tel"
                    required
                    value={patientPhone}
                    onChange={(e) => {
                      setPatientPhone(e.target.value);
                      setFormError('');
                    }}
                    placeholder="e.g., (206) 555-0192"
                    className="w-full h-11 px-3.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 tabular-nums focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-600"
                  />
                </div>
              </div>

              {/* Preferred Time Slot */}
              <div>
                <span className="block text-sm font-medium text-slate-800 mb-2">
                  Preferred Time Slot (Today)
                </span>
                {activeDepartmentInfo && activeDepartmentInfo.availableTimes.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {activeDepartmentInfo.availableTimes.map((slot) => {
                      const isSelected = preferredTimeSlot === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => {
                            setPreferredTimeSlot(slot);
                            setFormError('');
                          }}
                          className={`h-10 px-3 text-sm font-mono tabular-nums rounded-lg border transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
                            isSelected
                              ? 'bg-sky-700 border-sky-700 text-white font-semibold'
                              : 'bg-white border-slate-200 text-slate-800 hover:border-sky-400 hover:bg-sky-50/60'
                          }`}
                        >
                          {slot}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">
                    No remaining time slots for this department today.
                  </p>
                )}
              </div>

              {formError && (
                <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-medium text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  Confirm Booking
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Digital Appointment Token Confirmation Modal */}
      {activeTokenReceipt && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="token-confirmation-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-lg overflow-hidden">
            <div className="px-6 py-5 bg-sky-50/80 border-b border-sky-100 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="w-6 h-6 text-sky-700 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <h2
                    id="token-confirmation-title"
                    className="text-lg font-semibold text-slate-900"
                  >
                    Appointment Confirmed
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-600">
                    Your outpatient slot has been reserved.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close confirmation dialog"
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Digital Token Block */}
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <p className="text-xs font-medium text-slate-500">Digital Appointment Token</p>
                  <p className="mt-1 font-mono text-2xl font-semibold tracking-wider text-sky-800 tabular-nums">
                    {activeTokenReceipt.tokenId}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyToken(activeTokenReceipt.tokenId)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedTokenId === activeTokenReceipt.tokenId ? (
                    <>
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy ID</span>
                    </>
                  )}
                </button>
              </div>

              {/* Appointment Details */}
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Hospital</dt>
                  <dd className="font-medium text-slate-900 text-right">
                    {activeTokenReceipt.hospitalName}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Department</dt>
                  <dd className="font-medium text-slate-900 text-right">
                    {activeTokenReceipt.department}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Time Slot</dt>
                  <dd className="font-mono font-medium text-sky-800 tabular-nums text-right">
                    Today · {activeTokenReceipt.timeSlot}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Patient</dt>
                  <dd className="font-medium text-slate-900 text-right tabular-nums">
                    {activeTokenReceipt.patientName}, {activeTokenReceipt.patientAge} yrs
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Phone</dt>
                  <dd className="font-mono text-slate-700 tabular-nums text-right">
                    {activeTokenReceipt.patientPhone}
                  </dd>
                </div>
              </dl>

              <p className="text-xs text-slate-500 leading-relaxed pt-3 border-t border-slate-100">
                Present this digital token ID at the {activeTokenReceipt.hospitalArea} registration
                desk 15 minutes prior to your consultation time.
              </p>

              <button
                type="button"
                onClick={closeModal}
                className="w-full py-2.5 px-4 text-sm font-medium text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
