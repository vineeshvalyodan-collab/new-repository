import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import { BLOOD_GROUPS } from '../data/mockData';
import type { BloodGroup, BloodRequest, UrgencyLevel } from '../types/healthcare';

interface BloodDonationProps {
  requests: BloodRequest[];
  hospitalNames: string[];
  onPledgeUnit: (requestId: string) => void;
  onAddRequest: (payload: {
    caseLabel: string;
    bloodGroup: BloodGroup;
    unitsNeeded: number;
    hospitalName: string;
    urgency: UrgencyLevel;
  }) => void;
}

interface EligibilityAnswers {
  over90Days: boolean | null;
  feelingHealthy: boolean | null;
  age18To65: boolean | null;
}

interface PledgeConfirmation {
  referenceId: string;
  request: BloodRequest;
}

const ELIGIBILITY_QUESTIONS: Array<{
  key: keyof EligibilityAnswers;
  title: string;
  question: string;
}> = [
  {
    key: 'over90Days',
    title: 'Donation interval',
    question: 'Was your last whole blood donation more than 90 days ago (or is this your first time)?',
  },
  {
    key: 'feelingHealthy',
    title: 'Current health',
    question: 'Are you feeling healthy today and free of fever, flu, or infection symptoms?',
  },
  {
    key: 'age18To65',
    title: 'Age requirement',
    question: 'Are you between 18 and 65 years of age?',
  },
];

export default function BloodDonation({
  requests,
  hospitalNames,
  onPledgeUnit,
  onAddRequest,
}: BloodDonationProps) {
  // Active filter for blood requests list
  const [filterBloodGroup, setFilterBloodGroup] = useState<BloodGroup | 'all'>('all');
  const [filterUrgency, setFilterUrgency] = useState<UrgencyLevel | 'all'>('all');

  // Pledge eligibility modal state
  const [pledgeTarget, setPledgeTarget] = useState<BloodRequest | null>(null);
  const [answers, setAnswers] = useState<EligibilityAnswers>({
    over90Days: null,
    feelingHealthy: null,
    age18To65: null,
  });
  const [pledgeConfirmation, setPledgeConfirmation] = useState<PledgeConfirmation | null>(null);

  // Post Urgent Blood Request form state
  const [caseLabel, setCaseLabel] = useState('');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('O-');
  const [unitsNeeded, setUnitsNeeded] = useState('2');
  const [hospitalName, setHospitalName] = useState('');
  const [urgency, setUrgency] = useState<UrgencyLevel>('Critical - Within 2 Hours');
  const [postError, setPostError] = useState('');
  const [postSuccessMessage, setPostSuccessMessage] = useState('');

  // Close modal on Escape
  useEffect(() => {
    if (!pledgeTarget && !pledgeConfirmation) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closePledgeModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pledgeTarget, pledgeConfirmation]);

  const filteredRequests = useMemo(() => {
    return requests.filter((req) => {
      const matchesGroup = filterBloodGroup === 'all' || req.bloodGroup === filterBloodGroup;
      const matchesUrgency = filterUrgency === 'all' || req.urgency === filterUrgency;
      return matchesGroup && matchesUrgency;
    });
  }, [requests, filterBloodGroup, filterUrgency]);

  const criticalOpenCount = useMemo(
    () =>
      requests.filter(
        (req) =>
          req.urgency === 'Critical - Within 2 Hours' && req.unitsPledged < req.unitsNeeded
      ).length,
    [requests]
  );

  const totalUnitsRemaining = useMemo(
    () =>
      requests.reduce(
        (sum, req) => sum + Math.max(0, req.unitsNeeded - req.unitsPledged),
        0
      ),
    [requests]
  );

  const openPledgeModal = (request: BloodRequest) => {
    setPledgeTarget(request);
    setPledgeConfirmation(null);
    setAnswers({
      over90Days: null,
      feelingHealthy: null,
      age18To65: null,
    });
  };

  const closePledgeModal = () => {
    setPledgeTarget(null);
    setPledgeConfirmation(null);
  };

  const allAnsweredYes =
    answers.over90Days === true &&
    answers.feelingHealthy === true &&
    answers.age18To65 === true;

  const hasDisqualifyingNo =
    answers.over90Days === false ||
    answers.feelingHealthy === false ||
    answers.age18To65 === false;

  const handleConfirmPledge = () => {
    if (!pledgeTarget || !allAnsweredYes) return;
    onPledgeUnit(pledgeTarget.id);
    const referenceId = `DN-${Math.floor(1000 + Math.random() * 9000)}`;
    setPledgeConfirmation({
      referenceId,
      request: {
        ...pledgeTarget,
        unitsPledged: Math.min(pledgeTarget.unitsNeeded, pledgeTarget.unitsPledged + 1),
      },
    });
    setPledgeTarget(null);
  };

  const handlePostRequest = (event: FormEvent) => {
    event.preventDefault();
    const trimmedLabel = caseLabel.trim();
    const trimmedHospital = hospitalName.trim();
    const parsedUnits = Number(unitsNeeded);

    if (!trimmedLabel) {
      setPostError('Please enter a patient or case label.');
      return;
    }
    if (!trimmedHospital) {
      setPostError('Please enter the hospital name.');
      return;
    }
    if (!Number.isFinite(parsedUnits) || parsedUnits < 1 || parsedUnits > 12) {
      setPostError('Units needed must be between 1 and 12.');
      return;
    }

    onAddRequest({
      caseLabel: trimmedLabel,
      bloodGroup,
      unitsNeeded: Math.round(parsedUnits),
      hospitalName: trimmedHospital,
      urgency,
    });

    setCaseLabel('');
    setHospitalName('');
    setUnitsNeeded('2');
    setUrgency('Critical - Within 2 Hours');
    setPostError('');
    setFilterBloodGroup('all');
    setFilterUrgency('all');
    setPostSuccessMessage(`Blood request for ${bloodGroup} added to active alerts.`);
    window.setTimeout(() => {
      setPostSuccessMessage('');
    }, 3500);
  };

  return (
    <section aria-labelledby="blood-donation-heading" className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1
            id="blood-donation-heading"
            className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900"
          >
            Urgent Blood &amp; Donation Requests
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-slate-600 leading-relaxed">
            Respond to verified hospital blood shortages with a quick eligibility check, or post
            an urgent unit request for an active patient case.
          </p>
        </div>

        <div className="flex items-center gap-2 text-sm text-slate-600 shrink-0 tabular-nums">
          <span className="font-semibold text-red-700">
            {criticalOpenCount} critical {criticalOpenCount === 1 ? 'alert' : 'alerts'}
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="font-medium text-slate-900">
            {totalUnitsRemaining} {totalUnitsRemaining === 1 ? 'unit' : 'units'} needed
          </span>
        </div>
      </div>

      {/* Main Two-Column Layout: Active Requests (Left) + Post Form (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Active Urgent Blood Requests */}
        <div className="lg:col-span-8 space-y-4">
          {/* Compact Filter Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="blood-group-filter" className="sr-only">
                Filter by blood group
              </label>
              <select
                id="blood-group-filter"
                value={filterBloodGroup}
                onChange={(e) => setFilterBloodGroup(e.target.value as BloodGroup | 'all')}
                className="h-9 px-3 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-600/20 focus:border-red-600 cursor-pointer"
              >
                <option value="all">All Blood Groups</option>
                {BLOOD_GROUPS.map((group) => (
                  <option key={group} value={group}>
                    Blood Group {group}
                  </option>
                ))}
              </select>

              <div
                className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg border border-slate-200/80"
                role="group"
                aria-label="Filter by urgency"
              >
                {(['all', 'Critical - Within 2 Hours', 'Scheduled'] as const).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setFilterUrgency(level)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      filterUrgency === level
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {level === 'all'
                      ? 'All'
                      : level === 'Critical - Within 2 Hours'
                        ? 'Critical'
                        : 'Scheduled'}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
              Showing {filteredRequests.length} of {requests.length} requests
            </p>
          </div>

          {/* Request Cards List */}
          {filteredRequests.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl px-6 py-12 text-center">
              <p className="text-base font-semibold text-slate-900">
                No blood requests match these filters
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Reset your filters to view all active hospital blood requests.
              </p>
              <button
                type="button"
                onClick={() => {
                  setFilterBloodGroup('all');
                  setFilterUrgency('all');
                }}
                className="mt-4 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                Show All Requests
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredRequests.map((req) => {
                const isCritical = req.urgency === 'Critical - Within 2 Hours';
                const isFulfilled = req.unitsPledged >= req.unitsNeeded;
                const unitsLeft = Math.max(0, req.unitsNeeded - req.unitsPledged);
                const progressPercent = Math.min(
                  100,
                  Math.round((req.unitsPledged / Math.max(1, req.unitsNeeded)) * 100)
                );

                return (
                  <article
                    key={req.id}
                    className={`bg-white rounded-xl p-5 border transition-colors ${
                      isFulfilled
                        ? 'border-slate-200'
                        : isCritical
                          ? 'border-red-200'
                          : 'border-amber-200/90'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                      {/* Blood Group Emblem */}
                      <div
                        className={`w-14 h-14 rounded-lg flex flex-col items-center justify-center shrink-0 font-display select-none ${
                          isFulfilled
                            ? 'bg-slate-100 text-slate-600 border border-slate-200'
                            : isCritical
                              ? 'bg-red-600 text-white'
                              : 'bg-amber-100 text-amber-900 border border-amber-300'
                        }`}
                        aria-label={`Blood group ${req.bloodGroup}`}
                      >
                        <span className="text-xl font-bold leading-none tracking-tight">
                          {req.bloodGroup}
                        </span>
                        <span
                          className={`text-[10px] font-medium mt-1 ${
                            isFulfilled
                              ? 'text-slate-500'
                              : isCritical
                                ? 'text-red-100'
                                : 'text-amber-800'
                          }`}
                        >
                          Blood
                        </span>
                      </div>

                      {/* Core Request Content */}
                      <div className="flex-1 min-w-0">
                        {/* Urgency & Posted Timestamp */}
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold ${
                              isFulfilled
                                ? 'text-emerald-700'
                                : isCritical
                                  ? 'text-red-700'
                                  : 'text-amber-800'
                            }`}
                          >
                            {isFulfilled ? (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            ) : isCritical ? (
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            ) : (
                              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            )}
                            <span>{isFulfilled ? 'Target Fulfilled' : req.urgency}</span>
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="text-slate-500">Posted {req.postedAt}</span>
                        </div>

                        {/* Case Label & Hospital */}
                        <h2 className="mt-1.5 text-base sm:text-lg font-semibold text-slate-900 leading-snug">
                          {req.caseLabel}
                        </h2>
                        <p className="mt-1 text-sm text-slate-600">
                          <span className="font-medium text-slate-800">{req.hospitalName}</span>
                          <span aria-hidden="true" className="mx-1.5 text-slate-300">
                            ·
                          </span>
                          <span>{req.area}</span>
                        </p>

                        {/* Units Progress & Action */}
                        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="flex-1 max-w-md space-y-1.5">
                            <div className="flex items-center justify-between text-xs tabular-nums">
                              <span className="font-medium text-slate-800">
                                <span className="font-mono font-semibold">
                                  {req.unitsPledged}
                                </span>{' '}
                                of{' '}
                                <span className="font-mono font-semibold">
                                  {req.unitsNeeded}
                                </span>{' '}
                                units pledged
                              </span>
                              <span
                                className={
                                  isFulfilled
                                    ? 'text-emerald-700 font-medium'
                                    : isCritical
                                      ? 'text-red-700 font-medium'
                                      : 'text-amber-800 font-medium'
                                }
                              >
                                {isFulfilled
                                  ? 'All units covered'
                                  : `${unitsLeft} ${unitsLeft === 1 ? 'unit' : 'units'} needed`}
                              </span>
                            </div>

                            <div
                              className="h-2 w-full bg-slate-100 rounded-full overflow-hidden"
                              role="progressbar"
                              aria-valuenow={req.unitsPledged}
                              aria-valuemin={0}
                              aria-valuemax={req.unitsNeeded}
                              aria-label={`${req.unitsPledged} of ${req.unitsNeeded} blood units pledged`}
                            >
                              <div
                                className={`h-full rounded-full transition-all duration-200 ${
                                  isFulfilled
                                    ? 'bg-emerald-600'
                                    : isCritical
                                      ? 'bg-red-600'
                                      : 'bg-amber-500'
                                }`}
                                style={{ width: `${progressPercent}%` }}
                              />
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={isFulfilled}
                            onClick={() => openPledgeModal(req)}
                            className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 ${
                              isFulfilled
                                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                : isCritical
                                  ? 'bg-red-600 hover:bg-red-700 text-white focus-visible:ring-red-600 cursor-pointer'
                                  : 'bg-slate-900 hover:bg-slate-800 text-white focus-visible:ring-slate-900 cursor-pointer'
                            }`}
                          >
                            <HeartHandshake className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>{isFulfilled ? 'Fulfilled' : 'Pledge to Donate'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Post Urgent Blood Request Form */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24">
          <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
            <div className="pb-4 border-b border-slate-100">
              <h2 className="text-lg font-semibold text-slate-900">
                Post Urgent Blood Request
              </h2>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                Publish a hospital blood requirement immediately to alert eligible donors nearby.
              </p>
            </div>

            <form onSubmit={handlePostRequest} className="mt-5 space-y-4">
              {/* Patient / Case Label */}
              <div>
                <label
                  htmlFor="req-case-label"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  Patient / Case Label
                </label>
                <input
                  id="req-case-label"
                  type="text"
                  required
                  value={caseLabel}
                  onChange={(e) => {
                    setCaseLabel(e.target.value);
                    setPostError('');
                  }}
                  placeholder="e.g., Emergency Cardiac Surgery — ICU"
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-600/20 focus:border-red-600"
                />
              </div>

              {/* Blood Group Selector Grid */}
              <div>
                <span className="block text-sm font-medium text-slate-800 mb-1.5">
                  Blood Group Needed
                </span>
                <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Blood group needed">
                  {BLOOD_GROUPS.map((group) => {
                    const isSelected = bloodGroup === group;
                    return (
                      <button
                        key={group}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => setBloodGroup(group)}
                        className={`h-10 text-sm font-display font-semibold rounded-lg border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 ${
                          isSelected
                            ? 'bg-red-600 border-red-600 text-white'
                            : 'bg-white border-slate-200 text-slate-800 hover:border-red-300 hover:bg-red-50/40'
                        }`}
                      >
                        {group}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Units Needed */}
              <div>
                <label
                  htmlFor="req-units-needed"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  Units Needed
                </label>
                <input
                  id="req-units-needed"
                  type="number"
                  min={1}
                  max={12}
                  required
                  value={unitsNeeded}
                  onChange={(e) => {
                    setUnitsNeeded(e.target.value);
                    setPostError('');
                  }}
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-red-600/20 focus:border-red-600"
                />
              </div>

              {/* Hospital Name */}
              <div>
                <label
                  htmlFor="req-hospital-name"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  Hospital Name
                </label>
                <input
                  id="req-hospital-name"
                  type="text"
                  list="carelink-hospital-names"
                  required
                  value={hospitalName}
                  onChange={(e) => {
                    setHospitalName(e.target.value);
                    setPostError('');
                  }}
                  placeholder="e.g., St. Jude Regional Medical Center"
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-600/20 focus:border-red-600"
                />
                <datalist id="carelink-hospital-names">
                  {hospitalNames.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>

              {/* Urgency Level */}
              <div>
                <span className="block text-sm font-medium text-slate-800 mb-1.5">
                  Urgency Level
                </span>
                <div className="grid grid-cols-1 gap-2" role="radiogroup" aria-label="Urgency level">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={urgency === 'Critical - Within 2 Hours'}
                    onClick={() => setUrgency('Critical - Within 2 Hours')}
                    className={`flex items-center gap-2.5 px-3.5 py-2.5 text-left text-sm rounded-lg border transition-colors cursor-pointer ${
                      urgency === 'Critical - Within 2 Hours'
                        ? 'bg-red-50 border-red-400 text-red-900 font-semibold'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
                    <span>Critical - Within 2 Hours</span>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={urgency === 'Scheduled'}
                    onClick={() => setUrgency('Scheduled')}
                    className={`flex items-center gap-2.5 px-3.5 py-2.5 text-left text-sm rounded-lg border transition-colors cursor-pointer ${
                      urgency === 'Scheduled'
                        ? 'bg-amber-50 border-amber-400 text-amber-950 font-semibold'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Clock className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                    <span>Scheduled</span>
                  </button>
                </div>
              </div>

              {postError && (
                <p
                  role="alert"
                  className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
                >
                  {postError}
                </p>
              )}

              {postSuccessMessage && (
                <p
                  role="status"
                  className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2"
                >
                  {postSuccessMessage}
                </p>
              )}

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-1"
              >
                <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Post Urgent Blood Request</span>
              </button>
            </form>
          </div>
        </aside>
      </div>

      {/* 3-Question Donor Eligibility Check Modal */}
      {pledgeTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="eligibility-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closePledgeModal();
          }}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-lg">
            <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-100">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-6 h-6 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h2
                    id="eligibility-modal-title"
                    className="text-lg font-semibold text-slate-900"
                  >
                    Quick Donor Eligibility Check
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-600">
                    Pledging 1 unit of{' '}
                    <span className="font-semibold text-red-700">{pledgeTarget.bloodGroup}</span>{' '}
                    for {pledgeTarget.hospitalName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closePledgeModal}
                aria-label="Close eligibility check"
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <p className="text-sm text-slate-600">
                Confirm all three clinical safety criteria below before committing your pledge.
              </p>

              <ol className="divide-y divide-slate-100 border-t border-b border-slate-100">
                {ELIGIBILITY_QUESTIONS.map((item, idx) => {
                  const value = answers[item.key];
                  return (
                    <li key={item.key} className="py-4 space-y-2.5">
                      <p className="text-sm font-medium text-slate-900">
                        <span className="font-mono text-xs text-slate-400 mr-2 tabular-nums">
                          0{idx + 1}.
                        </span>
                        {item.question}
                      </p>
                      <div className="flex items-center gap-2 pl-7">
                        <button
                          type="button"
                          onClick={() =>
                            setAnswers((prev) => ({ ...prev, [item.key]: true }))
                          }
                          className={`px-4 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                            value === true
                              ? 'bg-emerald-700 border-emerald-700 text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          Yes
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setAnswers((prev) => ({ ...prev, [item.key]: false }))
                          }
                          className={`px-4 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                            value === false
                              ? 'bg-red-700 border-red-700 text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          No
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ol>

              {hasDisqualifyingNo && (
                <div
                  role="alert"
                  className="text-sm text-amber-950 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 leading-relaxed"
                >
                  Thank you for checking. For donor and patient safety, all three eligibility
                  conditions must be met before donating whole blood today.
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={closePledgeModal}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!allAnsweredYes}
                  onClick={handleConfirmPledge}
                  className={`px-5 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    allAnsweredYes
                      ? 'bg-red-600 hover:bg-red-700 text-white cursor-pointer'
                      : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  Confirm Pledge (1 Unit)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Donor Pledge Confirmation Modal */}
      {pledgeConfirmation && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pledge-confirmed-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closePledgeModal();
          }}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-lg overflow-hidden">
            <div className="px-6 py-5 bg-emerald-50/80 border-b border-emerald-100 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <h2
                    id="pledge-confirmed-title"
                    className="text-lg font-semibold text-slate-900"
                  >
                    Donation Pledge Recorded
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-600">
                    Thank you for stepping forward to donate.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closePledgeModal}
                aria-label="Close pledge confirmation"
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="pb-4 border-b border-slate-100">
                <p className="text-xs font-medium text-slate-500">Donor Pledge Reference</p>
                <p className="mt-1 font-mono text-2xl font-semibold tracking-wider text-slate-900 tabular-nums">
                  {pledgeConfirmation.referenceId}
                </p>
              </div>

              <dl className="space-y-2.5 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Blood Group</dt>
                  <dd className="font-semibold text-red-700 text-right">
                    {pledgeConfirmation.request.bloodGroup} (1 Unit)
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Hospital</dt>
                  <dd className="font-medium text-slate-900 text-right">
                    {pledgeConfirmation.request.hospitalName}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Case</dt>
                  <dd className="font-medium text-slate-900 text-right">
                    {pledgeConfirmation.request.caseLabel}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Report To</dt>
                  <dd className="font-mono text-xs text-slate-700 text-right">
                    {pledgeConfirmation.request.contactDesk}
                  </dd>
                </div>
              </dl>

              <p className="text-xs text-slate-500 leading-relaxed pt-3 border-t border-slate-100">
                Please bring a valid photo ID, stay hydrated, and eat a light meal before arriving
                at the hospital blood bank desk.
              </p>

              <button
                type="button"
                onClick={closePledgeModal}
                className="w-full py-2.5 px-4 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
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
