//! Registro de publicações SFU no Supabase usando o JWT do próprio usuário.
//! Não usa service_role: as RPCs validam identidade, AAL2 e presença na sala.

use reqwest::{Client, StatusCode, Url};
use serde::{Deserialize, Serialize};
use std::time::Duration;

#[derive(Debug, thiserror::Error)]
pub enum SfuRegistryError {
    #[error("invalid Supabase SFU registry configuration")]
    InvalidConfig,
    #[error("Supabase rejected the SFU registry operation with HTTP {0}")]
    Rejected(StatusCode),
    #[error("Supabase SFU registry request failed")]
    Http(#[from] reqwest::Error),
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct SfuOwnPublication {
    pub session_id: String,
    pub track_names: Vec<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct SfuPublication {
    pub user_id: uuid::Uuid,
    pub session_id: String,
    pub track_names: Vec<String>,
}

#[derive(Clone)]
pub struct SfuRegistry {
    base_url: Url,
    publishable_key: String,
    http: Client,
}

impl SfuRegistry {
    pub fn new(supabase_url: &str, publishable_key: &str) -> Result<Self, SfuRegistryError> {
        let mut base_url = Url::parse(supabase_url).map_err(|_| SfuRegistryError::InvalidConfig)?;
        if base_url.scheme() != "https"
            || base_url.host_str().is_none()
            || publishable_key.trim().is_empty()
        {
            return Err(SfuRegistryError::InvalidConfig);
        }
        base_url.set_path("/");
        base_url.set_query(None);
        base_url.set_fragment(None);

        let http = Client::builder()
            .timeout(Duration::from_secs(8))
            .https_only(true)
            .build()?;

        Ok(Self {
            base_url,
            publishable_key: publishable_key.trim().to_owned(),
            http,
        })
    }

    fn rpc_url(&self, function: &str) -> Result<Url, SfuRegistryError> {
        if !matches!(
            function,
            "voice_sfu_register" | "voice_sfu_list" | "voice_sfu_get_own" | "voice_sfu_unregister"
        ) {
            return Err(SfuRegistryError::InvalidConfig);
        }
        let mut url = self.base_url.clone();
        url.path_segments_mut()
            .map_err(|_| SfuRegistryError::InvalidConfig)?
            .pop_if_empty()
            .extend(["rest", "v1", "rpc", function]);
        Ok(url)
    }

    async fn rpc_response(
        &self,
        function: &str,
        bearer_token: &str,
        body: serde_json::Value,
    ) -> Result<reqwest::Response, SfuRegistryError> {
        let response = self
            .http
            .post(self.rpc_url(function)?)
            .header("apikey", &self.publishable_key)
            .bearer_auth(bearer_token)
            .json(&body)
            .send()
            .await?;
        let status = response.status();
        if !status.is_success() {
            return Err(SfuRegistryError::Rejected(status));
        }
        Ok(response)
    }

    pub async fn register(
        &self,
        bearer_token: &str,
        channel_id: uuid::Uuid,
        session_id: &str,
        track_names: &[String],
    ) -> Result<(), SfuRegistryError> {
        self.rpc_response(
            "voice_sfu_register",
            bearer_token,
            serde_json::json!({
                "p_channel": channel_id,
                "p_session_id": session_id,
                "p_track_names": track_names
            }),
        )
        .await?;
        Ok(())
    }

    pub async fn list(
        &self,
        bearer_token: &str,
        channel_id: uuid::Uuid,
    ) -> Result<Vec<SfuPublication>, SfuRegistryError> {
        let response = self
            .rpc_response(
                "voice_sfu_list",
                bearer_token,
                serde_json::json!({ "p_channel": channel_id }),
            )
            .await?;
        Ok(response.json::<Vec<SfuPublication>>().await?)
    }

    pub async fn get_own(
        &self,
        bearer_token: &str,
        channel_id: uuid::Uuid,
    ) -> Result<Vec<SfuOwnPublication>, SfuRegistryError> {
        let response = self
            .rpc_response(
                "voice_sfu_get_own",
                bearer_token,
                serde_json::json!({ "p_channel": channel_id }),
            )
            .await?;
        Ok(response.json::<Vec<SfuOwnPublication>>().await?)
    }

    pub async fn unregister(
        &self,
        bearer_token: &str,
        channel_id: uuid::Uuid,
    ) -> Result<(), SfuRegistryError> {
        self.rpc_response(
            "voice_sfu_unregister",
            bearer_token,
            serde_json::json!({ "p_channel": channel_id }),
        )
        .await?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_only_known_rpc_endpoints() {
        let registry =
            SfuRegistry::new("https://example-project.supabase.co", "sb_publishable_test")
                .expect("valid registry");
        assert_eq!(
            registry
                .rpc_url("voice_sfu_list")
                .expect("known RPC")
                .as_str(),
            "https://example-project.supabase.co/rest/v1/rpc/voice_sfu_list"
        );
        assert!(registry.rpc_url("arbitrary_function").is_err());
    }

    #[test]
    fn rejects_insecure_or_incomplete_configuration() {
        assert!(SfuRegistry::new("http://example.supabase.co", "key").is_err());
        assert!(SfuRegistry::new("https://example.supabase.co", " ").is_err());
    }
}
