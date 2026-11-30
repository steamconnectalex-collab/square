# SFU session ownership and room authorization

## Existing database contract

- `public.voice_members` is the authoritative active-room roster.
- The table is readable by authenticated members through its existing RLS policy.
- Room entry and state changes are mediated by authenticated RPCs.
- Migration `0028_shiqi_aal2_production.sql` wraps the voice RPCs with `private.assert_aal2()`; the current voice admission implementation also serializes joins and uses a 10-participant limit.
- Do not add a client-writable `sfu_session_id` column. A user-controlled session identifier would let a participant claim another participant's SFU session.

## Proposed capability model (no public session-ID writes)

1. The Rust backend authenticates the caller's Supabase JWT and verifies current membership in the requested voice channel using that caller's authorization.
2. The backend creates the Cloudflare SFU session. The App Secret never leaves the backend.
3. The backend issues a short-lived, signed session capability containing only:
   - SFU session ID
   - Supabase user ID
   - voice channel ID
   - expiration and issuer/audience
4. The participant broadcasts the capability with its publication announcement over the existing private voice topic. The capability is not a Cloudflare credential and grants no authority by itself.
5. A subscriber sends the publisher capability to the Rust backend. The backend verifies signature, expiry, channel binding, and current room membership before using the contained session ID in a remote-track subscription.
6. All mutations to a participant's own SFU session require a valid capability bound to the caller and channel. Closing/leaving invalidates the local capability and closes the session; short expiry bounds stale announcements.
7. Do not log capabilities, SDP, Cloudflare bearer tokens, or TURN credentials.

## Required implementation details

- Add a dedicated signing secret to the backend environment; never reuse or expose the Cloudflare App Secret as the signing key.
- Use a fixed algorithm and validate issuer, audience, expiry, user ID, channel ID, and session ID format.
- Use the Supabase caller JWT for roster authorization; never use a browser-supplied user ID as identity.
- Keep the existing private Realtime topic and existing P2P flow intact for 1:1 calls.
- For group rooms, each participant uses one SFU PeerConnection/session; publish audio and optional camera/screen tracks, and subscribe only to capabilities from current members in the same channel.
- Serialize every mutation and complete every required SDP exchange per session before starting another.
- If a request's outcome or SDP exchange is uncertain, discard and recreate that SFU session instead of replaying a non-idempotent mutation.

## Rollout

This design is not active code. It must be implemented and tested before any SFU endpoint is exposed or any production deployment is considered.
