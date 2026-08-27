/**
 * Mock Data — Realistic sample data for Phase 1 (no backend)
 * Follows BMS College of Engineering context as in wireframes
 */
import type { User, Schedule, Match, Ride, UserStats, Tenant, InstantBooking } from './types';

export const MOCK_TENANT: Tenant = {
  id: 'tenant-bmsce-001',
  name: 'BMS College of Engineering',
  domain: 'bmsce.ac.in',
  logoUrl: undefined,
};

export const MOCK_USER: User = {
  id: 'user-001',
  tenantId: MOCK_TENANT.id,
  email: 'arya.singh@bmsce.ac.in',
  name: 'Arya Singh',
  department: 'Computer Science & Engineering',
  year: '3rd Year',
  phone: '+91 98765 43210',
  contactEmail: 'arya.personal@gmail.com',
  profileComplete: true,
  trustLevel: 2,
  createdAt: '2025-08-15T10:00:00Z',
};

export const MOCK_STATS: UserStats = {
  moneySaved: 520,
  co2Reduced: 8.4,
  ridesCompleted: 12,
  regularRidemates: 4,
};

export const MOCK_SCHEDULES: Schedule[] = [
  {
    id: 'sched-001',
    tenantId: MOCK_TENANT.id,
    userId: MOCK_USER.id,
    dayOfWeek: ['MON', 'TUE', 'WED', 'THU', 'FRI'],
    departureTime: '07:50',
    origin: {
      latitude: 12.9352,
      longitude: 77.5389,
      address: 'RR Nagar Metro Station, Bengaluru',
      shortName: 'RR Nagar Metro',
    },
    destination: {
      latitude: 12.9411,
      longitude: 77.5657,
      address: 'BMS College of Engineering, Bull Temple Rd',
      shortName: 'BMSCE Main Gate',
    },
    label: 'Morning Lab Session',
    isActive: true,
    version: 1,
    preferences: { womenOnly: false, quietRide: false, musicOk: true, maxDetourMinutes: 10 },
    createdAt: '2026-01-10T08:00:00Z',
    updatedAt: '2026-01-10T08:00:00Z',
  },
  {
    id: 'sched-002',
    tenantId: MOCK_TENANT.id,
    userId: MOCK_USER.id,
    dayOfWeek: ['MON', 'WED', 'FRI'],
    departureTime: '16:30',
    origin: {
      latitude: 12.9411,
      longitude: 77.5657,
      address: 'BMS College of Engineering, Bull Temple Rd',
      shortName: 'BMSCE Main Gate',
    },
    destination: {
      latitude: 12.9352,
      longitude: 77.5389,
      address: 'RR Nagar Metro Station, Bengaluru',
      shortName: 'RR Nagar Metro',
    },
    label: 'Evening Return',
    isActive: true,
    version: 1,
    preferences: { womenOnly: false, quietRide: true, musicOk: false, maxDetourMinutes: 10 },
    createdAt: '2026-01-10T08:30:00Z',
    updatedAt: '2026-01-10T08:30:00Z',
  },
];

export const MOCK_MATCHES: Match[] = [
  {
    id: 'match-001',
    tenantId: MOCK_TENANT.id,
    userA: {
      userId: MOCK_USER.id,
      name: 'Arya Singh',
      department: 'CSE',
      year: '3rd Year',
      origin: MOCK_SCHEDULES[0].origin,
      destination: MOCK_SCHEDULES[0].destination,
      role: 'RIDER',
    },
    userB: {
      userId: 'user-nikki',
      name: 'Nikita Sharma',
      department: 'CSE',
      year: '3rd Year',
      origin: {
        latitude: 12.9259,
        longitude: 77.5468,
        address: 'Banashankari 2nd Stage, Bengaluru',
        shortName: 'Banashankari',
      },
      destination: {
        latitude: 12.9411,
        longitude: 77.5630,
        address: 'BMSCE South Gate',
        shortName: 'BMSCE South Gate',
      },
      role: 'DRIVER',
    },
    score: 0.92,
    scoreBreakdown: { proximity: 0.95, routeOverlap: 0.88, timeFit: 0.90, trustSignals: 0.95 },
    status: 'PENDING',
    scheduleDate: '2026-04-14',
    departureTime: '08:00',
    direction: 'TO_CAMPUS',
    version: 1,
    expiresAt: '2026-04-14T10:00:00Z',
    createdAt: '2026-04-13T20:00:00Z',
  },
  {
    id: 'match-002',
    tenantId: MOCK_TENANT.id,
    userA: {
      userId: MOCK_USER.id,
      name: 'Arya Singh',
      department: 'CSE',
      year: '3rd Year',
      origin: MOCK_SCHEDULES[0].origin,
      destination: MOCK_SCHEDULES[0].destination,
      role: 'RIDER',
    },
    userB: {
      userId: 'user-ananya',
      name: 'Ananya Rao',
      department: 'CSE',
      year: '2nd Year',
      avatarUrl: undefined,
      origin: {
        latitude: 12.9252,
        longitude: 77.5937,
        address: 'Jayanagar 4th Block, Bengaluru',
        shortName: 'Jayanagar',
      },
      destination: {
        latitude: 12.9411,
        longitude: 77.5657,
        address: 'BMSCE Main Gate',
        shortName: 'BMSCE Main Gate',
      },
      role: 'DRIVER',
    },
    score: 0.85,
    scoreBreakdown: { proximity: 0.80, routeOverlap: 0.90, timeFit: 0.85, trustSignals: 0.88 },
    status: 'PENDING',
    scheduleDate: '2026-04-14',
    departureTime: '08:10',
    direction: 'TO_CAMPUS',
    version: 1,
    expiresAt: '2026-04-14T10:10:00Z',
    createdAt: '2026-04-13T20:00:00Z',
  },
  {
    id: 'match-003',
    tenantId: MOCK_TENANT.id,
    userA: {
      userId: MOCK_USER.id,
      name: 'Arya Singh',
      department: 'CSE',
      year: '3rd Year',
      origin: MOCK_SCHEDULES[0].origin,
      destination: MOCK_SCHEDULES[0].destination,
      role: 'RIDER',
    },
    userB: {
      userId: 'user-pixie',
      name: 'Priyanka Mehta',
      department: 'ME',
      year: '4th Year',
      avatarUrl: undefined,
      origin: {
        latitude: 12.9340,
        longitude: 77.5560,
        address: 'Katriguppe Main Rd, Bengaluru',
        shortName: 'Katriguppe',
      },
      destination: {
        latitude: 12.9411,
        longitude: 77.5657,
        address: 'BMSCE Main Gate',
        shortName: 'BMSCE Main Gate',
      },
      role: 'DRIVER',
      // v2: Contact details revealed because match is CONFIRMED
      contactDetails: {
        phone: '+91 87654 32109',
        email: 'priyanka.mehta@gmail.com',
      },
    },
    score: 0.78,
    scoreBreakdown: { proximity: 0.75, routeOverlap: 0.82, timeFit: 0.80, trustSignals: 0.70 },
    status: 'CONFIRMED',
    scheduleDate: '2026-04-15',
    departureTime: '08:20',
    direction: 'TO_CAMPUS',
    version: 2,
    expiresAt: '2026-04-15T10:20:00Z',
    createdAt: '2026-04-13T20:00:00Z',
  },
];

export const MOCK_RIDES: Ride[] = [
  {
    id: 'ride-001',
    matchId: 'match-003',
    driver: {
      ...MOCK_MATCHES[2].userB,
      // v2: Contact details revealed because ride is CONFIRMED
      contactDetails: {
        phone: '+91 87654 32109',
        email: 'priyanka.mehta@gmail.com',
      },
    },
    rider: {
      ...MOCK_MATCHES[2].userA,
      contactDetails: {
        phone: '+91 98765 43210',
        email: 'arya.personal@gmail.com',
      },
    },
    status: 'CONFIRMED',
    estimatedFare: 42,
    departureTime: '08:20',
    version: 1,
    createdAt: '2026-04-13T20:30:00Z',
  },
];

// ── Instant Booking Mock (v2 — V2-1) ───────────────────
export const MOCK_INSTANT_BOOKING: InstantBooking = {
  id: 'instant-001',
  tenantId: MOCK_TENANT.id,
  userId: MOCK_USER.id,
  bookingType: 'INSTANT',
  destination: {
    latitude: 12.9411,
    longitude: 77.5657,
    address: 'BMS College of Engineering, Bull Temple Rd',
    shortName: 'BMSCE Main Gate',
  },
  pickup: {
    latitude: 12.9352,
    longitude: 77.5389,
    address: 'Current Location',
    shortName: 'My Location',
  },
  requestedAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
  status: 'SEARCHING',
  preferences: { womenOnly: false, quietRide: false, musicOk: true, maxDetourMinutes: 10 },
  version: 1,
  createdAt: new Date().toISOString(),
};
