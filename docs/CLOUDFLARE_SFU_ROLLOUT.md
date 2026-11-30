# Cloudflare Realtime SFU rollout

## Goal

Add Cloudflare Realtime SFU for multi-participant voice rooms while preserving the existing WebRTC mesh for 1:1 calls. Cloudflare TURN remains an ICE relay fallback for direct peer connections and for SFU endpoint connectivity where needed.

## Existing behavior

- Voice admission and room membership are enforced by Supabase RPCs and RLS.
- `voice_members` is the live roster, with a six-participant limit in the current voice admission function.
- Private Supabase Realtime topic `voice:<channel UUID>` carries P2P offer/answer/ICE signaling.
- The browser currently creates one peer connection per remote participant and publishes microphone/video/screen tracks over that mesh.
- TURN credentials are already fetched from the authenticated Rust API route `POST /v1/voice/ice-servers`.

## Target behavior

- One participant: no SFU session; keep existing behavior.
- Two participants: keep the current direct P2P path, using Cloudflare TURN credentials only as ICE fallback.
- Three or more participants: use one SFU WebRTC session per participant. Each participant publishes their local audio and optional video/screen track; each participant subscribes only to the active publications of other members in the same authorized voice channel.
- On room size transitions, move participants coherently to the selected transport. Never run mesh and SFU simultaneously for the same room unless a controlled migration explicitly requires it.

## Security invariants

1. The Cloudflare SFU App Secret stays exclusively in the Rust backend environment; never send it to browsers.
2. Every SFU operation requires a valid Supabase access token.
3. A caller may mutate only their own SFU session.
4. A subscriber may reference only publisher sessions currently registered in the same voice channel.
5. A caller must be an active member of the voice channel to create, inspect, mutate, or remove its SFU session.
6. Session identifiers are untrusted input until checked against the room roster.
7. Room roster and session ownership changes must be performed through narrowly scoped authenticated RPCs / RLS, not unrestricted client updates.
8. Do not log bearer tokens, App Secrets, SDP bodies, or TURN credentials.

## Cloudflare negotiation requirements

- API base: `https://rtc.live.cloudflare.com/v1/apps/{appId}`.
- Session creation: `POST /sessions/new`.
- Track publication/subscription: `POST /sessions/{sessionId}/tracks/new`.
- SFU-originated offers require the browser to apply the offer, create/set a local answer, and submit that answer through `PUT /sessions/{sessionId}/renegotiate`.
- Serialize every mutation and required SDP exchange per session. Do not overlap track operations on one session.
- Check both top-level API status and per-track result errors.
- If a request outcome or SDP exchange is uncertain, discard/recreate the peer session rather than blindly replaying a non-idempotent request.

## Implementation sequence

1. Backend configuration and authenticated Cloudflare API client, with strict input validation and bounded request/response sizes.
2. Supabase schema/RPC changes to store each active participant's SFU session ID and enforce room-scoped ownership.
3. Backend authorization: verify caller membership, own-session identity, and same-room publisher references before proxying SFU operations.
4. Browser SFU transport module with per-session serialized negotiation queue, ICE configuration, publication lifecycle, remote-track mapping, reconnect and teardown.
5. Room transport selection and safe transition behavior; preserve P2P for one-to-one rooms.
6. Tests: Rust unit/integration tests, Supabase authorization tests, browser smoke tests for 1:1 and group paths, and multi-user real-device verification before production promotion.

## Rollout constraints

- This branch is development-only until all authorization and negotiation tests pass.
- Do not merge the TURN PR or deploy incomplete SFU code as part of this work.
- Do not make changes to Railway as part of development. GitHub is the source of truth; the existing Railway service is left untouched.
