pub mod attachments;
pub mod auth;
pub mod sfu;
pub mod sfu_registry;
pub mod storage;

use axum::{
    body::Bytes,
    extract::{DefaultBodyLimit, State},
    http::{header, HeaderMap, HeaderName, HeaderValue, Method, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use serde::Serialize;
use serde_json::json;
use serde_json::Value;
use std::{env, net::SocketAddr, sync::Arc};
use tokio::net::TcpListener;
use tower_http::{
    cors::{AllowHeaders, AllowMethods, AllowOrigin, CorsLayer},
    trace::TraceLayer,
};
use tracing_subscriber::EnvFilter;
use uuid::Uuid;

use crate::{
    attachments::{
        validate_attachment, AttachmentError, FALLBACK_PLAN_LIMIT_BYTES, MAX_UPLOAD_BYTES,
    },
    auth::{AuthError, SupabaseClaims, SupabaseJwtVerifier},
    sfu::CloudflareSfu,
    sfu_registry::SfuRegistry,
    storage::{StorageError, StorageProxy},
};

/// Limite padrão para todas as rotas, exceto o envio de anexos.
const DEFAULT_REQUEST_BYTES: usize = 15 * 1024 * 1024;

#[derive(Clone)]
struct AppState {
    jwt: Option<Arc<SupabaseJwtVerifier>>,
    storage: Option<Arc<StorageProxy>>,
    turn: Option<Arc<CloudflareTurn>>,
    sfu: Option<Arc<CloudflareSfu>>,
    sfu_registry: Option<Arc<SfuRegistry>>,
    // Serializa mutações SFU até existir lock granular por sessionId.
    sfu_operation_lock: Arc<tokio::sync::Mutex<()>>,
}

#[derive(Serialize)]
struct HealthResponse {
    service: &'static str,
    status: &'static str,
}

async fn healthz() -> Json<HealthResponse> {
    Json(HealthResponse {
        service: "shiqi-core",
        status: "ok",
    })
}

async fn readyz(State(state): State<AppState>) -> (StatusCode, Json<HealthResponse>) {
    let status = if state.jwt.is_none() {
        "missing_supabase_jwt_config"
    } else if state.storage.is_none() {
        "missing_supabase_storage_config"
    } else {
        "ready"
    };
    (
        if status == "ready" {
            StatusCode::OK
        } else {
            StatusCode::SERVICE_UNAVAILABLE
        },
        Json(HealthResponse {
            service: "shiqi-core",
            status,
        }),
    )
}

fn bearer_token(headers: &HeaderMap) -> Result<&str, StatusCode> {
    headers
        .get(header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.strip_prefix("Bearer "))
        .filter(|value| !value.is_empty())
        .ok_or(StatusCode::UNAUTHORIZED)
}

async fn authenticate(headers: &HeaderMap, state: &AppState) -> Result<SupabaseClaims, StatusCode> {
    let token = bearer_token(headers)?;
    let verifier = state.jwt.as_ref().ok_or(StatusCode::SERVICE_UNAVAILABLE)?;
    verifier
        .verify_bearer(token)
        .await
        .map_err(|error| match error {
            AuthError::InvalidToken => StatusCode::UNAUTHORIZED,
            _ => StatusCode::SERVICE_UNAVAILABLE,
        })
}

/// Cliente server-side para gerar credenciais ICE temporárias do Cloudflare.
#[derive(Clone)]
struct CloudflareTurn {
    client: reqwest::Client,
    key_id: String,
    api_token: String,
}

impl CloudflareTurn {
    fn from_env() -> Result<Self, ()> {
        let key_id = env::var("CLOUDFLARE_TURN_KEY_ID").map_err(|_| ())?;
        let api_token = env::var("CLOUDFLARE_TURN_API_TOKEN").map_err(|_| ())?;
        if key_id.is_empty()
            || key_id.len() > 128
            || !key_id
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
            || api_token.trim().is_empty()
        {
            return Err(());
        }
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(8))
            .https_only(true)
            .build()
            .map_err(|_| ())?;
        Ok(Self {
            client,
            key_id,
            api_token,
        })
    }

    async fn generate_ice_servers(&self) -> Result<serde_json::Value, ()> {
        let url = format!(
            "https://rtc.live.cloudflare.com/v1/turn/keys/{}/credentials/generate-ice-servers",
            self.key_id
        );
        let response = self
            .client
            .post(url)
            .bearer_auth(&self.api_token)
            .json(&json!({ "ttl": 3600 }))
            .send()
            .await
            .map_err(|_| ())?;
        if !response.status().is_success() {
            return Err(());
        }
        let payload: serde_json::Value = response.json().await.map_err(|_| ())?;
        let servers = payload
            .get("iceServers")
            .filter(|value| value.is_array() && !value.as_array().unwrap().is_empty())
            .cloned()
            .ok_or(())?;
        Ok(json!({ "ok": true, "iceServers": servers }))
    }
}

async fn voice_ice_servers(State(state): State<AppState>, headers: HeaderMap) -> Response {
    if let Err(status) = authenticate(&headers, &state).await {
        return api_error(
            status,
            if status == StatusCode::UNAUTHORIZED {
                "unauthorized"
            } else {
                "auth_unavailable"
            },
        );
    }
    let turn = match state.turn.as_ref() {
        Some(turn) => turn,
        None => return api_error(StatusCode::SERVICE_UNAVAILABLE, "turn_unavailable"),
    };
    match turn.generate_ice_servers().await {
        Ok(payload) => (StatusCode::OK, Json(payload)).into_response(),
        Err(()) => api_error(StatusCode::BAD_GATEWAY, "turn_credentials_failed"),
    }
}

fn sfu_dependencies(state: &AppState) -> Result<(&CloudflareSfu, &SfuRegistry), StatusCode> {
    let sfu = state
        .sfu
        .as_deref()
        .ok_or(StatusCode::SERVICE_UNAVAILABLE)?;
    let registry = state
        .sfu_registry
        .as_deref()
        .ok_or(StatusCode::SERVICE_UNAVAILABLE)?;
    Ok((sfu, registry))
}

fn sfu_error_response(error: crate::sfu::SfuError) -> Response {
    match error {
        crate::sfu::SfuError::Rejected(status) => {
            tracing::warn!(%status, "Cloudflare SFU rejected an operation");
            api_error(StatusCode::BAD_GATEWAY, "sfu_upstream_rejected")
        }
        _ => api_error(StatusCode::BAD_GATEWAY, "sfu_upstream_failed"),
    }
}

fn parse_channel_id(body: &Value) -> Result<Uuid, ()> {
    body.get("channelId")
        .and_then(Value::as_str)
        .and_then(|value| Uuid::parse_str(value).ok())
        .ok_or(())
}

fn parse_track_names(body: &Value) -> Result<Vec<String>, ()> {
    let tracks = body.get("trackNames").and_then(Value::as_array).ok_or(())?;
    let mut names = Vec::new();
    for track in tracks {
        let name = track.as_str().ok_or(())?;
        if !matches!(name, "audio" | "video" | "screen")
            || names.iter().any(|existing| existing == name)
        {
            return Err(());
        }
        names.push(name.to_owned());
    }
    if names.is_empty() || names.len() > 3 {
        return Err(());
    }
    Ok(names)
}

/// Cria uma sessão somente após o registro autenticado confirmar presença AAL2 na sala.
async fn voice_sfu_create_session(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Response {
    if let Err(status) = authenticate(&headers, &state).await {
        return api_error(status, "unauthorized");
    }
    let token = match bearer_token(&headers) {
        Ok(token) => token,
        Err(status) => return api_error(status, "unauthorized"),
    };
    let channel_id = match parse_channel_id(&body) {
        Ok(id) => id,
        Err(()) => return api_error(StatusCode::BAD_REQUEST, "invalid_channel_id"),
    };
    let track_names = match parse_track_names(&body) {
        Ok(names) => names,
        Err(()) => return api_error(StatusCode::BAD_REQUEST, "invalid_track_names"),
    };
    let (sfu, registry) = match sfu_dependencies(&state) {
        Ok(deps) => deps,
        Err(status) => return api_error(status, "sfu_unavailable"),
    };
    let _sfu_operation = state.sfu_operation_lock.lock().await;
    let created = match sfu.create_session().await {
        Ok(value) => value,
        Err(error) => return sfu_error_response(error),
    };
    let session_id = match created.get("sessionId").and_then(Value::as_str) {
        Some(id) if !id.is_empty() && id.len() <= 128 => id,
        _ => return api_error(StatusCode::BAD_GATEWAY, "sfu_invalid_session"),
    };
    if registry
        .register(token, channel_id, session_id, &track_names)
        .await
        .is_err()
    {
        // A sessão órfã será recolhida pela política de inatividade da Cloudflare.
        return api_error(StatusCode::FORBIDDEN, "voice_membership_required");
    }
    (
        StatusCode::CREATED,
        Json(json!({
            "ok": true,
            "sessionId": session_id,
            "trackNames": track_names
        })),
    )
        .into_response()
}

/// Publica somente tracks locais na sessão que pertence ao usuário autenticado.
async fn voice_sfu_publish_tracks(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Response {
    if let Err(status) = authenticate(&headers, &state).await {
        return api_error(status, "unauthorized");
    }
    let token = match bearer_token(&headers) {
        Ok(token) => token,
        Err(status) => return api_error(status, "unauthorized"),
    };
    let channel_id = match parse_channel_id(&body) {
        Ok(id) => id,
        Err(()) => return api_error(StatusCode::BAD_REQUEST, "invalid_channel_id"),
    };
    let session = match state.sfu_registry.as_deref() {
        Some(registry) => match registry.get_own(token, channel_id).await {
            Ok(rows) => match rows.into_iter().next() {
                Some(row) => row,
                None => return api_error(StatusCode::FORBIDDEN, "sfu_session_not_owned"),
            },
            Err(_) => return api_error(StatusCode::FORBIDDEN, "voice_membership_required"),
        },
        None => return api_error(StatusCode::SERVICE_UNAVAILABLE, "sfu_unavailable"),
    };
    let description = match body.get("sessionDescription") {
        Some(value)
            if value.get("type").and_then(Value::as_str) == Some("offer")
                && value
                    .get("sdp")
                    .and_then(Value::as_str)
                    .is_some_and(|sdp| !sdp.is_empty() && sdp.len() <= 1_000_000) =>
        {
            value.clone()
        }
        _ => return api_error(StatusCode::BAD_REQUEST, "invalid_session_description"),
    };
    let tracks = match body.get("tracks").and_then(Value::as_array) {
        Some(tracks) if !tracks.is_empty() && tracks.len() <= 3 => tracks,
        _ => return api_error(StatusCode::BAD_REQUEST, "invalid_tracks"),
    };
    for track in tracks {
        let name = track.get("trackName").and_then(Value::as_str);
        let mid = track.get("mid").and_then(Value::as_str);
        if track.get("location").and_then(Value::as_str) != Some("local")
            || !name.is_some_and(|name| session.track_names.iter().any(|allowed| allowed == name))
            || !mid.is_some_and(|mid| {
                !mid.is_empty()
                    && mid.len() <= 16
                    && mid.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
            })
        {
            return api_error(StatusCode::BAD_REQUEST, "invalid_local_track");
        }
    }
    let sfu = match state.sfu.as_deref() {
        Some(sfu) => sfu,
        None => return api_error(StatusCode::SERVICE_UNAVAILABLE, "sfu_unavailable"),
    };
    let payload = json!({ "sessionDescription": description, "tracks": tracks });
    let _sfu_operation = state.sfu_operation_lock.lock().await;
    match sfu.create_tracks(&session.session_id, &payload).await {
        Ok(response) => (StatusCode::OK, Json(response)).into_response(),
        Err(error) => sfu_error_response(error),
    }
}

/// Solicita somente publicações pertencentes a outros membros ativos da mesma sala.
async fn voice_sfu_subscribe(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Response {
    if let Err(status) = authenticate(&headers, &state).await {
        return api_error(status, "unauthorized");
    }
    let token = match bearer_token(&headers) {
        Ok(token) => token,
        Err(status) => return api_error(status, "unauthorized"),
    };
    let channel_id = match parse_channel_id(&body) {
        Ok(id) => id,
        Err(()) => return api_error(StatusCode::BAD_REQUEST, "invalid_channel_id"),
    };
    let registry = match state.sfu_registry.as_deref() {
        Some(registry) => registry,
        None => return api_error(StatusCode::SERVICE_UNAVAILABLE, "sfu_unavailable"),
    };
    let own = match registry.get_own(token, channel_id).await {
        Ok(rows) => match rows.into_iter().next() {
            Some(row) => row,
            None => return api_error(StatusCode::FORBIDDEN, "sfu_session_not_owned"),
        },
        Err(_) => return api_error(StatusCode::FORBIDDEN, "voice_membership_required"),
    };
    let publications = match registry.list(token, channel_id).await {
        Ok(rows) => rows,
        Err(_) => return api_error(StatusCode::FORBIDDEN, "voice_membership_required"),
    };
    let requested = match body.get("tracks").and_then(Value::as_array) {
        Some(tracks) if !tracks.is_empty() && tracks.len() <= 27 => tracks,
        _ => return api_error(StatusCode::BAD_REQUEST, "invalid_tracks"),
    };
    let mut tracks = Vec::with_capacity(requested.len());
    for track in requested {
        let publisher = track.get("sessionId").and_then(Value::as_str);
        let name = track.get("trackName").and_then(Value::as_str);
        let allowed = publisher.zip(name).is_some_and(|(session_id, track_name)| {
            publications.iter().any(|publication| {
                publication.session_id == session_id
                    && publication
                        .track_names
                        .iter()
                        .any(|allowed_name| allowed_name == track_name)
            })
        });
        if track.get("location").and_then(Value::as_str) != Some("remote") || !allowed {
            return api_error(StatusCode::FORBIDDEN, "publication_not_authorized");
        }
        tracks.push(json!({
            "location": "remote",
            "sessionId": publisher.unwrap(),
            "trackName": name.unwrap()
        }));
    }
    let sfu = match state.sfu.as_deref() {
        Some(sfu) => sfu,
        None => return api_error(StatusCode::SERVICE_UNAVAILABLE, "sfu_unavailable"),
    };
    let _sfu_operation = state.sfu_operation_lock.lock().await;
    match sfu
        .create_tracks(&own.session_id, &json!({ "tracks": tracks }))
        .await
    {
        Ok(response) => (StatusCode::OK, Json(response)).into_response(),
        Err(error) => sfu_error_response(error),
    }
}

/// Lista as publicações SFU dos membros ativos da sala; o registry valida AAL2 e presença.
async fn voice_sfu_discover(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Response {
    if let Err(status) = authenticate(&headers, &state).await {
        return api_error(status, "unauthorized");
    }
    let token = match bearer_token(&headers) {
        Ok(token) => token,
        Err(status) => return api_error(status, "unauthorized"),
    };
    let channel_id = match parse_channel_id(&body) {
        Ok(id) => id,
        Err(()) => return api_error(StatusCode::BAD_REQUEST, "invalid_channel_id"),
    };
    let registry = match state.sfu_registry.as_deref() {
        Some(registry) => registry,
        None => return api_error(StatusCode::SERVICE_UNAVAILABLE, "sfu_unavailable"),
    };
    match registry.list(token, channel_id).await {
        Ok(publications) => (
            StatusCode::OK,
            Json(json!({ "publications": publications })),
        )
            .into_response(),
        Err(_) => api_error(StatusCode::FORBIDDEN, "voice_membership_required"),
    }
}

/// Fecha as faixas informadas e remove o registro próprio, sem afetar outros participantes.
async fn voice_sfu_leave(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Response {
    if let Err(status) = authenticate(&headers, &state).await {
        return api_error(status, "unauthorized");
    }
    let token = match bearer_token(&headers) {
        Ok(token) => token,
        Err(status) => return api_error(status, "unauthorized"),
    };
    let channel_id = match parse_channel_id(&body) {
        Ok(id) => id,
        Err(()) => return api_error(StatusCode::BAD_REQUEST, "invalid_channel_id"),
    };
    let mids = match body.get("mids").and_then(Value::as_array) {
        Some(values) if values.len() <= 3 => values,
        None => return api_error(StatusCode::BAD_REQUEST, "invalid_mids"),
        _ => return api_error(StatusCode::BAD_REQUEST, "invalid_mids"),
    };
    let mut validated = Vec::with_capacity(mids.len());
    for value in mids {
        let mid = match value.as_str() {
            Some(mid)
                if !mid.is_empty()
                    && mid.len() <= 16
                    && mid.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-') =>
            {
                mid
            }
            _ => return api_error(StatusCode::BAD_REQUEST, "invalid_mids"),
        };
        validated.push(json!({ "mid": mid }));
    }
    let registry = match state.sfu_registry.as_deref() {
        Some(registry) => registry,
        None => return api_error(StatusCode::SERVICE_UNAVAILABLE, "sfu_unavailable"),
    };
    let own = match registry.get_own(token, channel_id).await {
        Ok(rows) => rows.into_iter().next(),
        Err(_) => return api_error(StatusCode::FORBIDDEN, "voice_membership_required"),
    };
    if let Some(own) = own {
        if !validated.is_empty() {
            let sfu = match state.sfu.as_deref() {
                Some(sfu) => sfu,
                None => return api_error(StatusCode::SERVICE_UNAVAILABLE, "sfu_unavailable"),
            };
            let _sfu_operation = state.sfu_operation_lock.lock().await;
            if let Err(error) = sfu
                .close_tracks(
                    &own.session_id,
                    &json!({ "tracks": validated, "force": true }),
                )
                .await
            {
                tracing::warn!(%error, "Cloudflare SFU track cleanup failed; unregistering local publication");
            }
        }
    }
    match registry.unregister(token, channel_id).await {
        Ok(()) => (StatusCode::OK, Json(json!({ "ok": true }))).into_response(),
        Err(_) => api_error(StatusCode::BAD_GATEWAY, "sfu_registry_cleanup_failed"),
    }
}

/// Finaliza uma renegociação respondendo à oferta do SFU na sessão do próprio usuário.
async fn voice_sfu_renegotiate(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Response {
    if let Err(status) = authenticate(&headers, &state).await {
        return api_error(status, "unauthorized");
    }
    let token = match bearer_token(&headers) {
        Ok(token) => token,
        Err(status) => return api_error(status, "unauthorized"),
    };
    let channel_id = match parse_channel_id(&body) {
        Ok(id) => id,
        Err(()) => return api_error(StatusCode::BAD_REQUEST, "invalid_channel_id"),
    };
    let description = match body.get("sessionDescription") {
        Some(value)
            if value.get("type").and_then(Value::as_str) == Some("answer")
                && value
                    .get("sdp")
                    .and_then(Value::as_str)
                    .is_some_and(|sdp| !sdp.is_empty() && sdp.len() <= 1_000_000) =>
        {
            value.clone()
        }
        _ => return api_error(StatusCode::BAD_REQUEST, "invalid_session_description"),
    };
    let registry = match state.sfu_registry.as_deref() {
        Some(registry) => registry,
        None => return api_error(StatusCode::SERVICE_UNAVAILABLE, "sfu_unavailable"),
    };
    let own = match registry.get_own(token, channel_id).await {
        Ok(rows) => match rows.into_iter().next() {
            Some(row) => row,
            None => return api_error(StatusCode::FORBIDDEN, "sfu_session_not_owned"),
        },
        Err(_) => return api_error(StatusCode::FORBIDDEN, "voice_membership_required"),
    };
    let sfu = match state.sfu.as_deref() {
        Some(sfu) => sfu,
        None => return api_error(StatusCode::SERVICE_UNAVAILABLE, "sfu_unavailable"),
    };
    let _sfu_operation = state.sfu_operation_lock.lock().await;
    match sfu
        .renegotiate(
            &own.session_id,
            &json!({ "sessionDescription": description }),
        )
        .await
    {
        Ok(response) => (StatusCode::OK, Json(response)).into_response(),
        Err(error) => sfu_error_response(error),
    }
}

fn parse_allowed_origins(raw: &str) -> Option<Vec<HeaderValue>> {
    let mut origins = Vec::new();
    for origin in raw.split(',').map(str::trim) {
        let parsed = reqwest::Url::parse(origin).ok()?;
        if !matches!(parsed.scheme(), "https" | "http")
            || parsed.host_str().is_none()
            || parsed.path() != "/"
            || parsed.query().is_some()
            || parsed.fragment().is_some()
            || origin.ends_with('/')
        {
            return None;
        }
        origins.push(HeaderValue::try_from(origin).ok()?);
    }
    if origins.is_empty() {
        None
    } else {
        Some(origins)
    }
}

fn browser_cors_layer() -> Option<CorsLayer> {
    let configured =
        env::var("SHIQI_ALLOWED_ORIGINS").or_else(|_| env::var("SHIQI_ALLOWED_ORIGIN"));
    let origins = match configured {
        Ok(value) => parse_allowed_origins(&value)?,
        Err(_) => Vec::new(),
    };

    // Todas as origens devem ser configuradas explicitamente por ambiente.
    if origins.is_empty() {
        return None;
    }

    Some(
        CorsLayer::new()
            .allow_origin(AllowOrigin::list(origins))
            .allow_methods(AllowMethods::list([
                Method::GET,
                Method::POST,
                Method::OPTIONS,
            ]))
            .allow_headers(AllowHeaders::list([
                header::AUTHORIZATION,
                header::CONTENT_TYPE,
                HeaderName::from_static("x-attachment-path"),
            ])),
    )
}

fn api_error(status: StatusCode, code: &'static str) -> Response {
    (
        status,
        Json(json!({
            "ok": false,
            "error": code
        })),
    )
        .into_response()
}

/// Rota protegida para confirmar a identidade validada pelo JWT do Supabase.
/// Retorna somente o identificador e o papel; nunca devolve o token.
async fn me(State(state): State<AppState>, headers: HeaderMap) -> Response {
    let claims = match authenticate(&headers, &state).await {
        Ok(claims) => claims,
        Err(status) => {
            return api_error(
                status,
                if status == StatusCode::UNAUTHORIZED {
                    "unauthorized"
                } else {
                    "auth_unavailable"
                },
            )
        }
    };

    (
        StatusCode::OK,
        Json(json!({
            "ok": true,
            "user": {
                "id": claims.sub,
                "role": claims.role
            }
        })),
    )
        .into_response()
}

/// Valida assinatura, MIME e limite do arquivo após autenticar o usuário.
/// Não grava nem publica o arquivo; o armazenamento continua sob as policies
/// e signed URLs do Supabase até a próxima etapa de integração.
/// Encaminha o upload ao Supabase Storage com o JWT original do usuário.
/// Limite de envio do plano de quem está logado (vem do banco; falha = plano gratuito).
async fn plan_limit_for(state: &AppState, token: &str) -> usize {
    match state.storage.as_ref() {
        Some(storage) => storage.plan_limit_bytes(token).await,
        None => FALLBACK_PLAN_LIMIT_BYTES,
    }
}

/// A policy attachments_insert_own continua decidindo se o usuário pode gravar.
async fn upload_attachment(
    State(state): State<AppState>,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    let token = match bearer_token(&headers) {
        Ok(token) => token,
        Err(status) => return api_error(status, "unauthorized"),
    };
    let claims = match authenticate(&headers, &state).await {
        Ok(claims) => claims,
        Err(status) => {
            return api_error(
                status,
                if status == StatusCode::UNAUTHORIZED {
                    "unauthorized"
                } else {
                    "auth_unavailable"
                },
            )
        }
    };

    let content_type = headers
        .get(header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .unwrap_or("");
    let max_bytes = plan_limit_for(&state, token).await;
    let kind = match validate_attachment(&body, content_type, max_bytes) {
        Ok(kind) => kind,
        Err(AttachmentError::Empty) => return api_error(StatusCode::BAD_REQUEST, "empty_file"),
        Err(AttachmentError::TooLarge) => {
            return api_error(StatusCode::PAYLOAD_TOO_LARGE, "file_too_large")
        }
        Err(AttachmentError::UnsupportedFormat) => {
            return api_error(StatusCode::UNSUPPORTED_MEDIA_TYPE, "unsupported_file_type")
        }
        Err(AttachmentError::ContentTypeMismatch) => {
            return api_error(StatusCode::UNSUPPORTED_MEDIA_TYPE, "content_type_mismatch")
        }
    };

    let object_path = match headers
        .get("x-attachment-path")
        .and_then(|value| value.to_str().ok())
    {
        Some(path) => path,
        None => return api_error(StatusCode::BAD_REQUEST, "invalid_attachment_path"),
    };
    let storage = match state.storage.as_ref() {
        Some(storage) => storage,
        None => return api_error(StatusCode::SERVICE_UNAVAILABLE, "storage_unavailable"),
    };

    match storage
        .upload(&claims.sub, object_path, token, kind, &body)
        .await
    {
        Ok(()) => (
            StatusCode::CREATED,
            Json(json!({
                "ok": true,
                "path": object_path
            })),
        )
            .into_response(),
        Err(StorageError::InvalidPath) => {
            api_error(StatusCode::BAD_REQUEST, "invalid_attachment_path")
        }
        Err(StorageError::Rejected(status)) if status == reqwest::StatusCode::UNAUTHORIZED => {
            api_error(StatusCode::UNAUTHORIZED, "storage_unauthorized")
        }
        Err(StorageError::Rejected(status)) if status == reqwest::StatusCode::FORBIDDEN => {
            api_error(StatusCode::FORBIDDEN, "storage_forbidden")
        }
        Err(StorageError::Rejected(status)) if status == reqwest::StatusCode::CONFLICT => {
            api_error(StatusCode::CONFLICT, "attachment_already_exists")
        }
        Err(StorageError::Rejected(_)) | Err(StorageError::Http(_)) => {
            api_error(StatusCode::BAD_GATEWAY, "storage_upload_failed")
        }
        Err(StorageError::InvalidConfig) => {
            api_error(StatusCode::SERVICE_UNAVAILABLE, "storage_unavailable")
        }
    }
}

async fn validate_attachment_route(
    State(state): State<AppState>,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    let token = match bearer_token(&headers) {
        Ok(token) => token,
        Err(status) => return api_error(status, "unauthorized"),
    };
    if let Err(status) = authenticate(&headers, &state).await {
        return api_error(
            status,
            if status == StatusCode::UNAUTHORIZED {
                "unauthorized"
            } else {
                "auth_unavailable"
            },
        );
    }

    let declared_type = headers
        .get(header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .unwrap_or("");

    let max_bytes = plan_limit_for(&state, token).await;
    match validate_attachment(&body, declared_type, max_bytes) {
        Ok(kind) => (
            StatusCode::OK,
            Json(json!({
                "ok": true,
                "content_type": kind.mime_type(),
                "bytes": body.len()
            })),
        )
            .into_response(),
        Err(AttachmentError::Empty) => api_error(StatusCode::BAD_REQUEST, "empty_file"),
        Err(AttachmentError::TooLarge) => {
            api_error(StatusCode::PAYLOAD_TOO_LARGE, "file_too_large")
        }
        Err(AttachmentError::UnsupportedFormat) => {
            api_error(StatusCode::UNSUPPORTED_MEDIA_TYPE, "unsupported_file_type")
        }
        Err(AttachmentError::ContentTypeMismatch) => {
            api_error(StatusCode::UNSUPPORTED_MEDIA_TYPE, "content_type_mismatch")
        }
    }
}

#[tokio::main]
async fn main() {
    let filter = EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| EnvFilter::new("shiqi_core=info,tower_http=info"));
    tracing_subscriber::fmt().with_env_filter(filter).init();

    let port = env::var("PORT")
        .ok()
        .and_then(|value| value.parse::<u16>().ok())
        .unwrap_or(8080);
    let address = SocketAddr::from(([0, 0, 0, 0], port));

    let jwt = match SupabaseJwtVerifier::from_env() {
        Ok(verifier) => {
            tracing::info!("Supabase JWT verifier configured");
            Some(Arc::new(verifier))
        }
        Err(_) => {
            tracing::warn!("SUPABASE_URL/JWT configuration missing or invalid; protected routes are unavailable");
            None
        }
    };
    let storage = match (
        env::var("SUPABASE_URL"),
        env::var("SUPABASE_PUBLISHABLE_KEY"),
    ) {
        (Ok(url), Ok(key)) => match StorageProxy::new(&url, &key) {
            Ok(proxy) => {
                tracing::info!("Supabase Storage proxy configured with publishable key");
                Some(Arc::new(proxy))
            }
            Err(_) => {
                tracing::warn!("Supabase Storage proxy configuration is invalid");
                None
            }
        },
        _ => {
            tracing::warn!(
                "SUPABASE_URL/SUPABASE_PUBLISHABLE_KEY missing; attachment uploads are unavailable"
            );
            None
        }
    };
    let turn = match CloudflareTurn::from_env() {
        Ok(client) => {
            tracing::info!("Cloudflare TURN credential service configured");
            Some(Arc::new(client))
        }
        Err(_) => {
            tracing::warn!(
                "Cloudflare TURN configuration missing or invalid; TURN relay is unavailable"
            );
            None
        }
    };
    let sfu = match CloudflareSfu::from_env() {
        Ok(client) => {
            tracing::info!("Cloudflare Realtime SFU API client configured");
            Some(Arc::new(client))
        }
        Err(_) => {
            tracing::warn!("Cloudflare Realtime SFU configuration missing or invalid; SFU routes remain disabled");
            None
        }
    };
    let sfu_registry = match (
        env::var("SUPABASE_URL"),
        env::var("SUPABASE_PUBLISHABLE_KEY"),
    ) {
        (Ok(url), Ok(key)) => match SfuRegistry::new(&url, &key) {
            Ok(registry) => {
                tracing::info!("Supabase user-scoped SFU registry configured");
                Some(Arc::new(registry))
            }
            Err(_) => {
                tracing::warn!("Supabase SFU registry configuration is invalid");
                None
            }
        },
        _ => {
            tracing::warn!(
                "Supabase SFU registry unavailable; SFU session operations remain disabled"
            );
            None
        }
    };
    let state = AppState {
        jwt,
        storage,
        turn,
        sfu,
        sfu_registry,
        sfu_operation_lock: Arc::new(tokio::sync::Mutex::new(())),
    };

    let app = Router::new()
        .route("/healthz", get(healthz))
        .route("/readyz", get(readyz))
        .route("/v1/me", get(me))
        .route("/v1/voice/ice-servers", post(voice_ice_servers))
        .route("/v1/voice/sfu/session", post(voice_sfu_create_session))
        .route("/v1/voice/sfu/publish", post(voice_sfu_publish_tracks))
        .route("/v1/voice/sfu/subscribe", post(voice_sfu_subscribe))
        .route("/v1/voice/sfu/discover", post(voice_sfu_discover))
        .route("/v1/voice/sfu/leave", post(voice_sfu_leave))
        .route("/v1/voice/sfu/renegotiate", post(voice_sfu_renegotiate))
        .route("/v1/attachments/validate", post(validate_attachment_route))
        .route(
            "/v1/attachments/upload",
            post(upload_attachment).layer(DefaultBodyLimit::max(MAX_UPLOAD_BYTES)),
        )
        .layer(DefaultBodyLimit::max(DEFAULT_REQUEST_BYTES))
        .layer(TraceLayer::new_for_http())
        .with_state(state);

    let app = if let Some(cors) = browser_cors_layer() {
        app.layer(cors)
    } else {
        tracing::warn!(
            "SHIQI_ALLOWED_ORIGIN missing or invalid; browser cross-origin requests are disabled"
        );
        app
    };

    let listener = TcpListener::bind(address)
        .await
        .expect("failed to bind HTTP listener");

    tracing::info!(%address, "shiqi-core listening");

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await
        .expect("HTTP server failed");
}

async fn shutdown_signal() {
    let ctrl_c = async {
        tokio::signal::ctrl_c()
            .await
            .expect("failed to install Ctrl+C handler");
    };

    #[cfg(unix)]
    let terminate = async {
        tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
            .expect("failed to install termination handler")
            .recv()
            .await;
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }

    tracing::info!("shutdown signal received");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn only_attachment_upload_accepts_bodies_above_the_default_limit() {
        use axum::{body::Bytes, routing::post, Router};
        use tokio::net::TcpListener;

        async fn accept(_body: Bytes) -> StatusCode {
            StatusCode::OK
        }
        let app = Router::new()
            .route("/small", post(accept))
            .route(
                "/v1/attachments/upload",
                post(accept).layer(DefaultBodyLimit::max(MAX_UPLOAD_BYTES)),
            )
            .layer(DefaultBodyLimit::max(DEFAULT_REQUEST_BYTES));
        let listener = TcpListener::bind("127.0.0.1:0")
            .await
            .expect("bind test server");
        let address = listener.local_addr().expect("test server address");
        let server = tokio::spawn(async move {
            axum::serve(listener, app).await.expect("test server");
        });

        let client = reqwest::Client::new();
        let payload = vec![0u8; DEFAULT_REQUEST_BYTES + 1024];
        let upload = client
            .post(format!("http://{address}/v1/attachments/upload"))
            .body(payload.clone())
            .send()
            .await
            .expect("upload request");
        assert_eq!(upload.status(), StatusCode::OK);

        // Outras rotas continuam no limite padrão. Se o servidor fechar a conexão
        // antes de ler tudo, o cliente pode receber erro de rede; isso também
        // significa que a rota recusou o corpo grande.
        if let Ok(small) = client
            .post(format!("http://{address}/small"))
            .body(payload)
            .send()
            .await
        {
            assert_eq!(small.status(), StatusCode::PAYLOAD_TOO_LARGE);
        }
        server.abort();
    }

    #[test]
    fn browser_cors_accepts_only_explicit_http_origins() {
        let origins = parse_allowed_origins("https://shiqi.example, https://preview-shiqi.example")
            .expect("both exact origins should be accepted");
        assert_eq!(origins.len(), 2);
        assert!(parse_allowed_origins("*").is_none());
        assert!(parse_allowed_origins("https://shiqi.example/path").is_none());
        assert!(parse_allowed_origins("https://shiqi.example, *").is_none());
    }

    #[test]
    fn browser_cors_layer_uses_the_plural_allowlist_with_legacy_fallback() {
        env::set_var(
            "SHIQI_ALLOWED_ORIGINS",
            "https://shiqi.example,https://preview-shiqi.example",
        );
        assert!(browser_cors_layer().is_some());
        env::remove_var("SHIQI_ALLOWED_ORIGINS");
        env::set_var("SHIQI_ALLOWED_ORIGIN", "https://shiqi.example");
        assert!(browser_cors_layer().is_some());
        env::remove_var("SHIQI_ALLOWED_ORIGIN");
    }

    #[tokio::test]
    async fn protected_routes_reject_missing_bearer_token() {
        let headers = HeaderMap::new();
        let state = AppState {
            jwt: None,
            storage: None,
            turn: None,
            sfu: None,
            sfu_registry: None,
            sfu_operation_lock: Arc::new(tokio::sync::Mutex::new(())),
        };

        assert_eq!(
            authenticate(&headers, &state).await.unwrap_err(),
            StatusCode::UNAUTHORIZED
        );
    }

    #[tokio::test]
    async fn protected_routes_fail_closed_when_jwt_config_is_missing() {
        let mut headers = HeaderMap::new();
        headers.insert(
            header::AUTHORIZATION,
            "Bearer placeholder".parse().expect("valid header"),
        );
        let state = AppState {
            jwt: None,
            storage: None,
            turn: None,
            sfu: None,
            sfu_registry: None,
            sfu_operation_lock: Arc::new(tokio::sync::Mutex::new(())),
        };

        assert_eq!(
            authenticate(&headers, &state).await.unwrap_err(),
            StatusCode::SERVICE_UNAVAILABLE
        );
    }
}
