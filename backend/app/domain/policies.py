"""Centralized policy constants. Tunable without hunting through service code."""

# Schedule limits per user (CommuteSync.md §14 abuse-prevention)
MAX_ACTIVE_SCHEDULES = 5

# Mutation cooldowns (seconds) — gate spammy edits
SCHEDULE_MUTATION_COOLDOWN_SECONDS = 30

# No-show / suspension thresholds
NO_SHOW_SUSPEND_AFTER = 3
SUSPEND_DURATION_DAYS = 7

# Reports auto-suspension: if N distinct reporters file OPEN reports against the
# same target within window_days, auto-suspend.
REPORT_AUTOSUSPEND_DISTINCT_REPORTERS = 2
REPORT_AUTOSUSPEND_WINDOW_DAYS = 30

# Instant booking expiry (matches mvp-fastapi §8.1)
INSTANT_BOOKING_EXPIRY_MINUTES = 5

# Matching radius and time window
MATCH_RADIUS_METERS = 5_000
MATCH_TIME_WINDOW_MINUTES = 15

# Location buffer ring length (Section 12.2)
LOCATION_RING_MAX_ENTRIES = 60
LOCATION_RING_TTL_SECONDS = 600

# Realtime fanout throttle
LOCATION_FANOUT_THROTTLE_SECONDS = 5
