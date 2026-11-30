//! Cliente server-side para Cloudflare Realtime SFU.
//! O App Secret permanece exclusivamente no backend. Este módulo ainda não
//! expõe rotas: autorização por sala/capability será adicionada antes disso.

use reqwest::{Client, Method, StatusCode, Url};
use serde_json::Value;
use std::time::Duration;

const API_BASE: &str = "https://rtc.live.cloudflare.com/v1/";

#[derive(Debug, thiserror::Error)]
pub enum SfuError {
    #[error("invalid Cloudflare SFU configuration")]
    InvalidConfig,
    #[error("invalid SFU session identifier")]
    InvalidSessionId,
    #[error("Cloudflare SFU returned HTTP {0}")]
    Rejected(StatusCode),
    #[error("Cloudflare SFU request failed")]
    Http(#[from] reqwest::Error),
    #[error("Cloudflare SFU returned invalid JSON")]
    InvalidResponse,
}

#[derive(Clone)]
pub struct CloudflareSfu {
    http: Client,
    base_url: Url,
    app_id: String,
    app_secret: String,
}

impl CloudflareSfu {
    pub fn from_env() -> Result<Self, SfuError> {
        let app_id = std::env::var("REALTIME_SFU_APP_ID").map_err(|_| SfuError::InvalidConfig)?;
        let app_secret =
            std::env::var("REALTIME_SFU_BEARER_TOKEN").map_err(|_| SfuError::InvalidConfig)?;

        if !valid_path_segment(&app_id) || app_secret.trim().is_empty() {
            return Err(SfuError::InvalidConfig);
        }

        let http = Client::builder()
            .timeout(Duration::from_secs(12))
            .https_only(true)
            .build()?;

        Ok(Self {
            http,
            base_url: Url::parse(API_BASE).map_err(|_| SfuError::InvalidConfig)?,
            app_id,
            app_secret,
        })
    }

    fn endpoint(&self, parts: &[&str]) -> Result<Url, SfuError> {
        let mut url = self.base_url.clone();
        {
            let mut segments = url
                .path_segments_mut()
                .map_err(|_| SfuError::InvalidConfig)?;
            segments.pop_if_empty();
            segments.push("apps");
            segments.push(&self.app_id);
            for part in parts {
                if !valid_path_segment(part) {
                    return Err(SfuError::InvalidSessionId);
                }
                segments.push(part);
            }
        }
        Ok(url)
    }

    async fn request(
        &self,
        method: Method,
        parts: &[&str],
        body: Option<&Value>,
    ) -> Result<Value, SfuError> {
        let url = self.endpoint(parts)?;
        let mut request = self
            .http
            .request(method, url)
            .bearer_auth(&self.app_secret)
            .header(reqwest::header::CONTENT_TYPE, "application/json");
        if let Some(payload) = body {
            request = request.json(payload);
        }
        let response = request.send().await?;
        let status = response.status();
        if !status.is_success() {
            return Err(SfuError::Rejected(status));
        }
        response
            .json::<Value>()
            .await
            .map_err(|_| SfuError::InvalidResponse)
    }

    /// Cria uma sessão SFU vazia. A aplicação deve guardar o sessionId
    /// somente após associá-lo ao usuário autenticado e à sala autorizada.
    pub async fn create_session(&self) -> Result<Value, SfuError> {
        self.request(Method::POST, &["sessions", "new"], None).await
    }

    /// Publica tracks locais ou solicita tracks remotos. O chamador deve
    /// validar autorização e serializar todas as mutações da sessão.
    pub async fn create_tracks(
        &self,
        session_id: &str,
        payload: &Value,
    ) -> Result<Value, SfuError> {
        self.request(
            Method::POST,
            &["sessions", session_id, "tracks", "new"],
            Some(payload),
        )
        .await
    }

    /// Envia a resposta SDP produzida pelo endpoint após uma oferta do SFU.
    pub async fn renegotiate(&self, session_id: &str, payload: &Value) -> Result<Value, SfuError> {
        self.request(
            Method::PUT,
            &["sessions", session_id, "renegotiate"],
            Some(payload),
        )
        .await
    }

    /// Fecha tracks de uma sessão. O chamador deve garantir que a sessão
    /// pertence ao usuário autenticado antes de chamar este método.
    pub async fn close_tracks(&self, session_id: &str, payload: &Value) -> Result<Value, SfuError> {
        self.request(
            Method::PUT,
            &["sessions", session_id, "tracks", "close"],
            Some(payload),
        )
        .await
    }

    /// Consulta recursos da sessão para reconciliação; não resolve por si só
    /// o resultado de uma mutação cujo response/SDP tenha sido perdido.
    pub async fn get_session(&self, session_id: &str) -> Result<Value, SfuError> {
        self.request(Method::GET, &["sessions", session_id], None)
            .await
    }
}

fn valid_path_segment(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 128
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn session_identifiers_are_single_safe_path_segments() {
        assert!(valid_path_segment("abc123-DEF_456"));
        assert!(!valid_path_segment(""));
        assert!(!valid_path_segment("../other-session"));
        assert!(!valid_path_segment("session/id"));
        assert!(!valid_path_segment("session?admin=true"));
        assert!(!valid_path_segment(&"a".repeat(129)));
    }

    #[test]
    fn endpoint_keeps_session_id_inside_the_api_path() {
        let client = CloudflareSfu {
            http: Client::new(),
            base_url: Url::parse(API_BASE).expect("base URL"),
            app_id: "app-123".to_owned(),
            app_secret: "test-secret".to_owned(),
        };
        let url = client
            .endpoint(&["sessions", "session-456", "tracks", "new"])
            .expect("valid endpoint");
        assert_eq!(
            url.as_str(),
            "https://rtc.live.cloudflare.com/v1/apps/app-123/sessions/session-456/tracks/new"
        );
        assert!(client.endpoint(&["sessions", "../escape"]).is_err());
    }
}
