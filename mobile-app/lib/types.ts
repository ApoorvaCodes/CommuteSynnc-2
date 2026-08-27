/**
 * CommuteSync — Shared Type Definitions
 * Aligned with backend domain models from Sections 4, 10, 11, 13
 *
 * v2 additions:
 *  - User.phone / User.contactEmail (contact visibility — V2-5)
 *  - Schedule.stop (optional intermediate stop — V2-3)
 *  - MatchParticipant.contactDetails (revealed post-acceptance — V2-5)
 *  - InstantBooking type + BookingType discriminator (V2-1)
 */

// ── Identity Module Types ──────────────────────────────
export interface User {
  id: string;
  tenantId: string;
  email: string;
  name: string;
  department: string;
  year?: string;
  avatarUrl?: string;
  phone?: string;          // v2: collected at registration (V2-5)
  contactEmail?: string;   // v2: personal email for ride contacts (V2-5)
  profileComplete: boolean;
  trustLevel: 1 | 2 | 3 | 4; // L1–L4 per Section 14
  createdAt: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // Unix timestamp
}

export interface Tenant {
  id: string;
  name: string;
  domain: string; // e.g. "bmsce.ac.in"
  logoUrl?: string;
}

// ── Rides Module Types ─────────────────────────────────
export interface Schedule {
  id: string;
  tenantId: string;
  userId: string;
  // Mobile-facing field name retained for UI back-compat. Service layer maps to
  // backend `daysOfWeek` (same payload shape).
  dayOfWeek: DayOfWeek[];
  daysOfWeek?: DayOfWeek[]; // v2: backend wire shape; same array
  role?: 'DRIVER' | 'RIDER'; // v2 (ADR-9-14)
  departureTime: string; // HH:mm (24h internal) format
  origin: Location;
  destination: Location;
  stop?: Location;       // v2: optional intermediate stop, max 1 (V2-3)
  label?: string; // e.g. "Morning Lab Session"
  isActive: boolean;
  version: number; // for optimistic concurrency (Section 13)
  preferences: RidePreferences;
  createdAt: string;
  updatedAt: string;
}

export type DayOfWeek = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT';

export interface Location {
  latitude: number;
  longitude: number;
  address: string;
  shortName: string;
}

export interface RidePreferences {
  womenOnly: boolean;
  quietRide: boolean;
  musicOk: boolean;
  maxDetourMinutes: number;
}

// ── Match Types (Section 11 Matching Engine) ───────────
export interface Match {
  id: string;
  tenantId: string;
  userA: MatchParticipant;
  userB: MatchParticipant;
  score: number; // 0–1 weighted score
  scoreBreakdown: ScoreBreakdown;
  status: MatchStatus;
  scheduleDate: string; // ISO date
  departureTime: string;
  direction: 'TO_CAMPUS' | 'FROM_CAMPUS';
  version: number;
  expiresAt: string;
  createdAt: string;
}

export interface MatchParticipant {
  userId: string;
  name: string;
  department: string;
  year?: string;
  avatarUrl?: string;
  origin: Location;
  destination: Location;
  role: 'DRIVER' | 'RIDER';
  contactDetails?: ContactDetails; // v2: only populated when ride accepted (V2-5)
  departureTime?: string;
  daysOfWeek?: DayOfWeek[];
}

/**
 * Contact details — revealed to both parties only after ride acceptance.
 * Per v2 requirement: no masking, full details shown.
 */
export interface ContactDetails {
  phone: string;
  email: string;
}

export interface ScoreBreakdown {
  proximity: number;    // 40% weight
  routeOverlap: number; // 30% weight
  timeFit: number;      // 20% weight
  trustSignals: number; // 10% weight
}

/**
 * Match state machine per Section 13.2:
 * PENDING → CONFIRMED → ACTIVE → COMPLETED
 * PENDING → EXPIRED
 * PENDING → INVALIDATED
 * CONFIRMED → CANCELLED
 */
export type MatchStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'EXPIRED'
  | 'INVALIDATED'
  | 'ACTIVE'
  | 'CANCELLED'
  | 'COMPLETED';

// ── Ride Types ─────────────────────────────────────────
export interface Ride {
  id: string;
  matchId: string;
  driver: MatchParticipant;
  rider: MatchParticipant;
  status: RideStatus;
  estimatedFare: number;
  actualFare?: number;
  departureTime: string;
  arrivalTime?: string;
  version: number;
  createdAt: string;
}

export type RideStatus =
  | 'PENDING_CONFIRMATION'
  | 'CONFIRMED'
  | 'ACTIVE'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW';

// ── Instant Booking Types (v2 — V2-1) ─────────────────
export type BookingType = 'SCHEDULED' | 'INSTANT';

/**
 * Instant Booking — "Book Now" flow
 * Per v2 requirements:
 *  - User enters destination only
 *  - Pickup defaults to current location
 *  - Current date/time auto-populated
 *  - Expires after 5 minutes with no host acceptance
 *  - Same pricing as scheduled bookings
 */
export interface InstantBooking {
  id: string;
  tenantId: string;
  userId: string;
  bookingType: 'INSTANT';
  destination: Location;
  pickup: Location;         // current location (auto-detected or manual)
  stop?: Location;          // optional intermediate stop, max 1
  requestedAt: string;      // ISO timestamp
  expiresAt: string;        // requestedAt + 5 minutes
  status: InstantBookingStatus;
  preferences: RidePreferences;
  matchId?: string;         // populated when a match is found
  version: number;
  createdAt: string;
}

/**
 * Instant Booking state machine:
 * SEARCHING → MATCHED → ACCEPTED → (becomes a Ride)
 * SEARCHING → EXPIRED (5-min timeout)
 * SEARCHING → CANCELLED (user cancels)
 * MATCHED → CANCELLED
 */
export type InstantBookingStatus =
  | 'SEARCHING'
  | 'MATCHED'
  | 'ACCEPTED'
  | 'EXPIRED'
  | 'CANCELLED';

// ── Stats ──────────────────────────────────────────────
export interface UserStats {
  moneySaved: number;
  co2Reduced: number; // kg
  ridesCompleted: number;
  regularRidemates: number;
}

// ── v2 backend additions ──────────────────────────────

export type FuelType = 'PETROL' | 'DIESEL' | 'CNG' | 'HYBRID' | 'ELECTRIC';

export interface Vehicle {
  id: string;
  userId: string;
  fuelType: FuelType;
  seats: number;
  make?: string | null;
  model?: string | null;
  registrationPlate?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type SavedLocationLabel = 'HOME' | 'WORK' | 'OTHER';

export interface SavedLocation {
  id: string;
  userId: string;
  label: SavedLocationLabel;
  name: string;
  location: Location;
  createdAt: string;
}

export interface Rating {
  id: string;
  rideId: string;
  raterUserId: string;
  rateeUserId: string;
  stars: 1 | 2 | 3 | 4 | 5;
  text?: string | null;
  createdAt: string;
}

export type ReportCategory =
  | 'HARASSMENT'
  | 'UNSAFE_DRIVING'
  | 'NO_SHOW'
  | 'INAPPROPRIATE'
  | 'OTHER';

export interface Report {
  id: string;
  targetUserId: string;
  rideId?: string | null;
  category: ReportCategory;
  description?: string | null;
  status: 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED' | 'DISMISSED';
  createdAt: string;
}

export interface PendingRating {
  rideId: string;
  otherUserId: string;
  otherUserName: string;
}

export interface DashboardPayload {
  stats: UserStats;
  activeRide: Ride | null;
  upcomingMatches: Match[];
  recentRides: Ride[];
  pendingRatings: PendingRating[];
}

export interface HomePayload {
  stats: UserStats;
  activeRide: Ride | null;
  nextMatch: Match | null;
}

export interface PlaceSuggestion {
  id?: string | null;
  text?: string | null;
  structured?: { main?: string; secondary?: string } | null;
  source: 'google' | 'mappls';
}

// Server-side ride payload (backend wire shape — camelCase via to_camel alias).
// Distinct from `Ride` (UI-shape with embedded MatchParticipants) because the backend
// returns flat user IDs and resolves participants on demand.
export interface RideExt {
  id: string;
  tenantId: string;
  matchId?: string | null;
  instantBookingId?: string | null;
  driverUserId: string;
  riderUserId: string;
  status: 'SCHEDULED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  version: number;
  startedAt?: string | null;
  completedAt?: string | null;
  distanceKm?: number | null;
  occupancy?: number | null;
  fuelType?: FuelType | null;
  co2SavedGPerPerson?: number | null;
  actualFareInr?: number | null;
  originAddress?: string | null;
  destinationAddress?: string | null;
  createdAt: string;
}
