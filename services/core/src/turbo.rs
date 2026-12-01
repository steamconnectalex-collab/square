use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use hmac::{Hmac, Mac};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::Sha256;
use std::{env, sync::Arc, time::Duration};
use subtle::ConstantTimeEq;
use uuid::Uuid;

type HmacSha256 = Hmac<Sha256>;

#[derive(Clone)]
pub struct TurboService {
    http: reqwest::Client,
    supabase_url: String,
    service_key: String,
    mp_token: String,
    webhook_secret: Option<String>,
    webhook_url: String,
}

#[derive(Clone)]
pub struct TurboState(pub Option<Arc<TurboService>>, pub Option<Arc<crate::auth::SupabaseJwtVerifier>>);

#[derive(Deserialize)]
pub struct CheckoutRequest { plan_code: String }

#[derive(Deserialize)]
pub struct StoreCheckoutRequest { sku: String }

#[derive(Deserialize)]
pub struct StoreEquipRequest { sku: String }

#[derive(Deserialize)]
pub struct StoreUnequipRequest { slot: String }

#[derive(Deserialize)]
pub struct PlanUpdateRequest { price_cents: i64, currency: String, is_active: bool }

#[derive(Deserialize)]
pub struct WebhookQuery {
    #[serde(rename = "data.id")]
    data_id: Option<String>,
    #[serde(rename = "type")]
    topic: Option<String>,
}

#[derive(Deserialize)]
struct MpSubscription {
    id: String,
    status: String,
    external_reference: Option<String>,
    date_created: Option<String>,
    next_payment_date: Option<String>,
}

#[derive(Serialize)]
struct ApiError {
    ok: bool,
    error: &'static str,
}

impl TurboService {
    pub fn from_env() -> Option<Self> {
        let supabase_url = env::var("SUPABASE_URL").ok()?;
        let service_key = env::var("SUPABASE_SERVICE_ROLE_KEY").ok()?;
        let mp_token = env::var("MERCADO_PAGO_ACCESS_TOKEN").ok()?;
        let mode = env::var("MERCADO_PAGO_ENVIRONMENT").unwrap_or_else(|_| "test".into());
        if !supabase_url.starts_with("https://")
            || service_key.is_empty()
            || mp_token.is_empty()
            || !matches!(mode.as_str(), "test" | "production")
        {
            return None;
        }
        if mode == "production" && env::var("MERCADO_PAGO_WEBHOOK_SECRET").is_err() {
            return None;
        }
        let webhook_secret = Some(env::var("MERCADO_PAGO_WEBHOOK_SECRET").ok()?);
        let webhook_url = env::var("MERCADO_PAGO_WEBHOOK_URL").unwrap_or_default();
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(12))
            .https_only(true)
            .build()
            .ok()?;
        Some(Self {
            http, supabase_url: supabase_url.trim_end_matches('/').to_owned(),
            service_key, mp_token, webhook_secret, webhook_url,
        })
    }

    async fn db_get(&self, table: &str, query: &str) -> Result<Vec<Value>, reqwest::Error> {
        self.http.get(format!("{}/rest/v1/{}?{}", self.supabase_url, table, query))
            .header("apikey", &self.service_key)
            .bearer_auth(&self.service_key)
            .send().await?.error_for_status()?.json().await
    }

    async fn db_post(&self, table: &str, body: Value) -> Result<Value, reqwest::Error> {
        self.http.post(format!("{}/rest/v1/{}", self.supabase_url, table))
            .header("apikey", &self.service_key)
            .bearer_auth(&self.service_key)
            .header("Prefer", "return=representation")
            .json(&body).send().await?.error_for_status()?.json().await
    }

    async fn db_upsert_payment(&self, body: Value) -> Result<(), reqwest::Error> {
        self.http.post(format!("{}/rest/v1/turbo_payments?on_conflict=provider,provider_event_id", self.supabase_url))
            .header("apikey", &self.service_key)
            .bearer_auth(&self.service_key)
            .header("Prefer", "resolution=merge-duplicates,return=minimal")
            .json(&body).send().await?.error_for_status()?;
        Ok(())
    }

    async fn db_delete(&self, table: &str, query: &str) -> Result<(), reqwest::Error> {
        self.http.delete(format!("{}/rest/v1/{}?{}", self.supabase_url, table, query))
            .header("apikey", &self.service_key)
            .bearer_auth(&self.service_key)
            .send().await?.error_for_status()?;
        Ok(())
    }

    async fn db_patch(&self, table: &str, query: &str, body: Value) -> Result<(), reqwest::Error> {
        self.http.patch(format!("{}/rest/v1/{}?{}", self.supabase_url, table, query))
            .header("apikey", &self.service_key)
            .bearer_auth(&self.service_key)
            .header("Prefer", "return=minimal")
            .json(&body).send().await?.error_for_status()?;
        Ok(())
    }

    async fn mp_get_payment(&self, id: &str) -> Result<Value, reqwest::Error> {
        self.http.get(format!("https://api.mercadopago.com/v1/payments/{}", id))
            .bearer_auth(&self.mp_token).send().await?.error_for_status()?.json().await
    }

    async fn mp_get_subscription(&self, id: &str) -> Result<MpSubscription, reqwest::Error> {
        self.http.get(format!("https://api.mercadopago.com/preapproval/{}", id))
            .bearer_auth(&self.mp_token).send().await?.error_for_status()?.json().await
    }
    async fn mp_get_preference(&self, id: &str) -> Result<Value, reqwest::Error> {
        self.http.get(format!("https://api.mercadopago.com/checkout/preferences/{}", id))
            .bearer_auth(&self.mp_token).send().await?.error_for_status()?.json().await
    }
}


async fn authenticate(headers: &HeaderMap, state: &TurboState) -> Result<crate::auth::SupabaseClaims, StatusCode> {
    let token = headers.get("authorization").and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer ")).filter(|v| !v.is_empty())
        .ok_or(StatusCode::UNAUTHORIZED)?;
    let verifier = state.1.as_ref().ok_or(StatusCode::SERVICE_UNAVAILABLE)?;
    verifier.verify_bearer(token).await.map_err(|_| StatusCode::UNAUTHORIZED)
}

fn error(status: StatusCode, code: &'static str) -> Response {
    (status, Json(ApiError { ok: false, error: code })).into_response()
}

pub async fn plans(State(state): State<TurboState>) -> Response {
    let Some(svc) = &state.0 else { return error(StatusCode::SERVICE_UNAVAILABLE, "turbo_unavailable") };
    match svc.db_get("turbo_plans", "select=id,code,name,duration_days,price_cents,currency&is_active=eq.true&order=duration_days.asc").await {
        Ok(rows) => (StatusCode::OK, Json(json!({"ok":true,"plans":rows}))).into_response(),
        Err(_) => error(StatusCode::BAD_GATEWAY, "plans_unavailable"),
    }
}

pub async fn my_subscription(
    State(state): State<TurboState>,
    headers: HeaderMap,
) -> Response {
    let claims = match authenticate(&headers, &state).await { Ok(v) => v, Err(status) => return error(status, if status == StatusCode::UNAUTHORIZED { "unauthorized" } else { "auth_unavailable" }) };
    let Some(svc) = &state.0 else { return error(StatusCode::SERVICE_UNAVAILABLE, "turbo_unavailable") };
    let uid = claims.sub;
    let query = format!("select=id,plan_id,status,price_cents,currency,current_period_start,current_period_end,cancel_requested_at,created_at&user_id=eq.{}&order=created_at.desc&limit=1", uid);
    match svc.db_get("turbo_subscriptions", &query).await {
        Ok(rows) => (StatusCode::OK, Json(json!({"ok":true,"subscription":rows.first()}))).into_response(),
        Err(_) => error(StatusCode::BAD_GATEWAY, "subscription_unavailable"),
    }
}

// The caller must verify the Supabase JWT before invoking this handler.
pub async fn checkout(
    State(state): State<TurboState>,
    headers: HeaderMap,
    Json(input): Json<CheckoutRequest>,
) -> Response {
    let claims = match authenticate(&headers, &state).await { Ok(v) => v, Err(status) => return error(status, if status == StatusCode::UNAUTHORIZED { "unauthorized" } else { "auth_unavailable" }) };
    let Some(svc) = &state.0 else { return error(StatusCode::SERVICE_UNAVAILABLE, "turbo_unavailable") };
    if !matches!(input.plan_code.as_str(), "basic_monthly" | "basic_annual" | "monthly" | "annual") {
        return error(StatusCode::BAD_REQUEST, "invalid_plan");
    }
    let token = headers.get("authorization").and_then(|v| v.to_str().ok()).and_then(|v| v.strip_prefix("Bearer ")).unwrap_or("");
    let user: Value = match svc.http.get(format!("{}/auth/v1/user", svc.supabase_url))
        .header("apikey", &svc.service_key).bearer_auth(token).send().await {
        Ok(r) if r.status().is_success() => match r.json().await { Ok(v) => v, Err(_) => return error(StatusCode::BAD_GATEWAY, "user_lookup_failed") },
        _ => return error(StatusCode::UNAUTHORIZED, "user_lookup_failed"),
    };
    let email = match user.get("email").and_then(Value::as_str) {
        Some(v) if v.contains('@') => v, _ => return error(StatusCode::BAD_REQUEST, "email_required"),
    };
    let plan_query = format!("select=id,code,name,duration_days,price_cents,currency&code=eq.{}&is_active=eq.true&limit=1", input.plan_code);
    let plans = match svc.db_get("turbo_plans", &plan_query).await {
        Ok(v) => v, Err(_) => return error(StatusCode::BAD_GATEWAY, "plan_lookup_failed"),
    };
    let Some(plan) = plans.first() else { return error(StatusCode::NOT_FOUND, "plan_not_available") };
    let price = match plan.get("price_cents").and_then(Value::as_i64).filter(|v| *v > 0) {
        Some(v) => v, None => return error(StatusCode::CONFLICT, "plan_price_not_configured"),
    };
    let currency = plan.get("currency").and_then(Value::as_str).unwrap_or("BRL");
    let duration = plan.get("duration_days").and_then(Value::as_i64).unwrap_or(30);
    let frequency = if duration == 365 { 12 } else { 1 };
    let existing = match svc.db_get("turbo_subscriptions", &format!(
        "select=id,status&user_id=eq.{}&status=in.(pending,active,cancel_at_period_end)&order=created_at.desc&limit=1", claims.sub
    )).await {
        Ok(v) => v,
        Err(_) => return error(StatusCode::BAD_GATEWAY, "subscription_lookup_failed"),
    };
    if let Some(row) = existing.first() {
        let status = row.get("status").and_then(Value::as_str).unwrap_or("pending");
        return error(StatusCode::CONFLICT, if status == "pending" { "checkout_already_pending" } else { "subscription_already_active" });
    }
    let sub_id = Uuid::new_v4();
    let insert = json!({
        "id":sub_id,"user_id":claims.sub,"plan_id":plan["id"],
        "status":"pending","price_cents":price,"currency":currency,"provider":"mercadopago"
    });
    if svc.db_post("turbo_subscriptions", insert).await.is_err() {
        return error(StatusCode::BAD_GATEWAY, "subscription_create_failed");
    }
    let mut body = json!({
        "reason": plan["name"], "external_reference": sub_id.to_string(),
        "payer_email": email, "auto_recurring":{
            "frequency":frequency,"frequency_type":"months",
            "transaction_amount":(price as f64)/100.0,"currency_id":currency
        },
        "back_url": env::var("SHIQI_TURBO_RETURN_URL").unwrap_or_else(|_| "https://shiqi.com.br/app".into()),
        "status":"pending"
    });
    if !svc.webhook_url.is_empty() { body["notification_url"] = json!(svc.webhook_url); }
    let response = svc.http.post("https://api.mercadopago.com/preapproval")
        .bearer_auth(&svc.mp_token).json(&body).send().await;
    let mp: Value = match response {
        Ok(r) if r.status().is_success() => match r.json().await { Ok(v) => v, Err(_) => return error(StatusCode::BAD_GATEWAY, "provider_invalid_response") },
        _ => { let _ = svc.db_patch("turbo_subscriptions", &format!("id=eq.{}", sub_id), json!({"status":"canceled"})).await; return error(StatusCode::BAD_GATEWAY, "provider_checkout_failed"); },
    };
    let provider_id = match mp.get("id").and_then(Value::as_str) { Some(v) => v, None => return error(StatusCode::BAD_GATEWAY, "provider_missing_id") };
    if svc.db_patch("turbo_subscriptions", &format!("id=eq.{}", sub_id), json!({"provider_subscription_id":provider_id})).await.is_err() {
        let _ = svc.http.put(format!("https://api.mercadopago.com/preapproval/{}", provider_id)).bearer_auth(&svc.mp_token).json(&json!({"status":"cancelled"})).send().await;
        return error(StatusCode::BAD_GATEWAY, "subscription_link_failed");
    }
    let init_point = mp.get("init_point").and_then(Value::as_str).unwrap_or("");
    if init_point.is_empty() { let _ = svc.http.put(format!("https://api.mercadopago.com/preapproval/{}", provider_id)).bearer_auth(&svc.mp_token).json(&json!({"status":"cancelled"})).send().await; let _ = svc.db_patch("turbo_subscriptions", &format!("id=eq.{}", sub_id), json!({"status":"canceled"})).await; return error(StatusCode::BAD_GATEWAY, "provider_missing_checkout_url"); }
    (StatusCode::CREATED, Json(json!({"ok":true,"checkout_url":init_point,"subscription_id":sub_id}))).into_response()
}

fn verify_signature(signature: &str, request_id: &str, data_id: &str, secret: &str) -> bool {
    let mut ts = None;
    let mut supplied = None;
    for part in signature.split(',') {
        let mut pair = part.trim().splitn(2, '=');
        match (pair.next(), pair.next()) {
            (Some("ts"), Some(v)) => ts = Some(v),
            (Some("v1"), Some(v)) => supplied = Some(v),
            _ => {}
        }
    }
    let (Some(ts), Some(hash)) = (ts, supplied) else { return false };
    let manifest = format!("id:{};request-id:{};ts:{};", data_id.to_lowercase(), request_id, ts);
    let Ok(mut mac) = HmacSha256::new_from_slice(secret.as_bytes()) else { return false };
    mac.update(manifest.as_bytes());
    let expected = hex::encode(mac.finalize().into_bytes());
    expected.as_bytes().ct_eq(hash.as_bytes()).into()
}


fn preapproval_access_status(provider_status: &str, previous_status: &str) -> String {
    match provider_status {
        // A subscription authorization is not proof that the first charge was paid.
        "authorized" if matches!(previous_status, "active" | "cancel_at_period_end") => previous_status.to_owned(),
        "authorized" => "pending".to_owned(),
        "paused" => "past_due".to_owned(),
        "cancelled" => "cancel_at_period_end".to_owned(),
        _ => "pending".to_owned(),
    }
}

fn payment_access_status(
    payment_status: &str,
    provider_subscription_status: &str,
    payment_matches_plan: bool,
    previous_status: &str,
) -> String {
    match payment_status {
        "approved" if payment_matches_plan && provider_subscription_status == "authorized" => "active".to_owned(),
        "approved" if payment_matches_plan && provider_subscription_status == "cancelled" => "cancel_at_period_end".to_owned(),
        "approved" if payment_matches_plan && provider_subscription_status == "paused" => "past_due".to_owned(),
        // An approved charge with the wrong amount/currency must never unlock Turbo.
        "approved" => "past_due".to_owned(),
        // A failed renewal does not remove an already-paid current period.
        "failed" if matches!(previous_status, "active" | "cancel_at_period_end") => previous_status.to_owned(),
        "failed" => "past_due".to_owned(),
        // Refunds and chargebacks revoke the paid entitlement immediately.
        "refunded" | "chargeback" => "past_due".to_owned(),
        _ if matches!(previous_status, "active" | "cancel_at_period_end") => previous_status.to_owned(),
        _ => "pending".to_owned(),
    }
}

fn is_admin(claims: &crate::auth::SupabaseClaims) -> bool {
    claims.app_metadata.get("role").and_then(Value::as_str) == Some("admin")
        || claims.app_metadata.get("is_admin").and_then(Value::as_bool) == Some(true)
        || claims.app_metadata.get("is_admin").and_then(Value::as_str) == Some("true")
}


pub async fn admin_plans(State(state): State<TurboState>, headers: HeaderMap) -> Response {
    let claims = match authenticate(&headers, &state).await { Ok(v) => v, Err(status) => return error(status, if status == StatusCode::UNAUTHORIZED { "unauthorized" } else { "auth_unavailable" }) };
    if !is_admin(&claims) { return error(StatusCode::FORBIDDEN, "admin_required"); }
    let Some(svc) = &state.0 else { return error(StatusCode::SERVICE_UNAVAILABLE, "turbo_unavailable") };
    match svc.db_get("turbo_plans", "select=id,code,name,duration_days,price_cents,currency,is_active,updated_at&order=duration_days.asc").await {
        Ok(rows) => (StatusCode::OK, Json(json!({"ok":true,"plans":rows}))).into_response(),
        Err(_) => error(StatusCode::BAD_GATEWAY, "plans_unavailable"),
    }
}

pub async fn update_plan(
    State(state): State<TurboState>, headers: HeaderMap, Path(code): Path<String>,
    Json(input): Json<PlanUpdateRequest>,
) -> Response {
    let claims = match authenticate(&headers, &state).await { Ok(v) => v, Err(status) => return error(status, if status == StatusCode::UNAUTHORIZED { "unauthorized" } else { "auth_unavailable" }) };
    if !is_admin(&claims) { return error(StatusCode::FORBIDDEN, "admin_required"); }
    if !matches!(code.as_str(), "basic_monthly" | "basic_annual" | "monthly" | "annual") || input.price_cents <= 0
        || input.price_cents > 100_000_000 || input.currency.len() != 3
        || !input.currency.bytes().all(|b| b.is_ascii_uppercase()) {
        return error(StatusCode::BAD_REQUEST, "invalid_plan_configuration");
    }
    let Some(svc) = &state.0 else { return error(StatusCode::SERVICE_UNAVAILABLE, "turbo_unavailable") };
    let before = match svc.db_get("turbo_plans", &format!("select=id,code,name,price_cents,currency,is_active&code=eq.{}&limit=1", code)).await {
        Ok(v) => v, Err(_) => return error(StatusCode::BAD_GATEWAY, "plan_lookup_failed"),
    };
    let Some(old) = before.first() else { return error(StatusCode::NOT_FOUND, "plan_not_found") };
    if svc.db_patch("turbo_plans", &format!("code=eq.{}", code), json!({
        "price_cents":input.price_cents,"currency":input.currency,"is_active":input.is_active
    })).await.is_err() { return error(StatusCode::BAD_GATEWAY, "plan_update_failed"); }
    let _ = svc.db_post("turbo_admin_audit", json!({
        "actor_id":claims.sub,"action":"update_plan_price","entity_type":"turbo_plan",
        "entity_id":code,"before_data":old,
        "after_data":{"price_cents":input.price_cents,"currency":input.currency,"is_active":input.is_active}
    })).await;
    (StatusCode::OK, Json(json!({"ok":true,"plan": {
        "code":code,"price_cents":input.price_cents,"currency":input.currency,"is_active":input.is_active
    }}))).into_response()
}

pub async fn cancel_subscription(State(state): State<TurboState>, headers: HeaderMap) -> Response {
    let claims = match authenticate(&headers, &state).await { Ok(v) => v, Err(status) => return error(status, if status == StatusCode::UNAUTHORIZED { "unauthorized" } else { "auth_unavailable" }) };
    let Some(svc) = &state.0 else { return error(StatusCode::SERVICE_UNAVAILABLE, "turbo_unavailable") };
    let rows = match svc.db_get("turbo_subscriptions", &format!(
        "select=id,provider_subscription_id,current_period_end,status&user_id=eq.{}&status=in.(active,pending)&order=created_at.desc&limit=1", claims.sub
    )).await { Ok(v) => v, Err(_) => return error(StatusCode::BAD_GATEWAY, "subscription_lookup_failed") };
    let Some(row) = rows.first() else { return error(StatusCode::NOT_FOUND, "subscription_not_found") };
    let provider_id = match row.get("provider_subscription_id").and_then(Value::as_str) {
        Some(v) => v, None => return error(StatusCode::CONFLICT, "subscription_not_linked"),
    };
    let result = svc.http.put(format!("https://api.mercadopago.com/preapproval/{}", provider_id))
        .bearer_auth(&svc.mp_token).json(&json!({"status":"cancelled"})).send().await;
    match result {
        Ok(r) if r.status().is_success() => {
            if svc.db_patch("turbo_subscriptions", &format!("id=eq.{}", row["id"]), json!({
                "status":"cancel_at_period_end"
            })).await.is_err() { return error(StatusCode::BAD_GATEWAY, "subscription_update_failed"); }
            (StatusCode::OK, Json(json!({"ok":true,"access_until":row.get("current_period_end")}))).into_response()
        },
        _ => error(StatusCode::BAD_GATEWAY, "provider_cancel_failed"),
    }
}


async fn process_authorized_payment(svc: &TurboService, invoice_id: &str) -> Result<(), StatusCode> {
    if !invoice_id.bytes().all(|b| b.is_ascii_digit()) { return Err(StatusCode::BAD_REQUEST); }
    let invoice: Value = svc.http
        .get(format!("https://api.mercadopago.com/authorized_payments/{}", invoice_id))
        .bearer_auth(&svc.mp_token).send().await
        .map_err(|_| StatusCode::BAD_GATEWAY)?
        .error_for_status().map_err(|_| StatusCode::BAD_GATEWAY)?
        .json().await.map_err(|_| StatusCode::BAD_GATEWAY)?;
    let provider_sub_id = invoice.get("preapproval_id").and_then(Value::as_str)
        .ok_or(StatusCode::BAD_REQUEST)?;
    let subscription = svc.mp_get_subscription(provider_sub_id).await
        .map_err(|_| StatusCode::BAD_GATEWAY)?;
    let external = subscription.external_reference.as_deref().ok_or(StatusCode::BAD_REQUEST)?;
    let local_id = Uuid::parse_str(external).map_err(|_| StatusCode::BAD_REQUEST)?;
    let rows = svc.db_get("turbo_subscriptions", &format!(
        "select=id,user_id,price_cents,currency,status&provider=eq.mercadopago&provider_subscription_id=eq.{}&id=eq.{}&limit=1",
        provider_sub_id, local_id
    )).await.map_err(|_| StatusCode::BAD_GATEWAY)?;
    let local = rows.first().ok_or(StatusCode::NOT_FOUND)?;
    let payment = invoice.get("payment").cloned().unwrap_or_else(|| json!({}));
    let payment_status = payment.get("status").and_then(Value::as_str).unwrap_or("pending");
    let mapped_payment = match payment_status {
        "approved" => "approved",
        "rejected" | "cancelled" => "failed",
        "refunded" => "refunded",
        "charged_back" => "chargeback",
        _ => "pending",
    };
    let amount = invoice.get("transaction_amount").and_then(|v| {
        v.as_str().and_then(|s| s.parse::<f64>().ok()).or_else(|| v.as_f64())
    }).unwrap_or(0.0);
    let amount_cents = (amount * 100.0).round() as i64;
    let payment_currency = invoice.get("currency_id").and_then(Value::as_str).unwrap_or("BRL");
    let expected_amount = local.get("price_cents").and_then(Value::as_i64).unwrap_or(-1);
    let expected_currency = local.get("currency").and_then(Value::as_str).unwrap_or("BRL");
    let payment_matches_plan = amount_cents == expected_amount && payment_currency == expected_currency;
    let payment_id = payment.get("id").map(|v| v.to_string().trim_matches('"').to_owned());
    let mut record = json!({
        "user_id":local["user_id"],"subscription_id":local["id"],"provider":"mercadopago",
        "provider_event_id":invoice_id,"amount_cents":amount_cents,
        "currency":payment_currency,
        "status":mapped_payment,"raw_event":invoice
    });
    if let Some(id) = payment_id { record["provider_payment_id"] = json!(id); }
    if mapped_payment == "approved" {
        record["paid_at"] = invoice.get("date_created").cloned().unwrap_or(Value::Null);
    }
    svc.db_upsert_payment(record).await.map_err(|_| StatusCode::BAD_GATEWAY)?;
    let previous_status = local.get("status").and_then(Value::as_str).unwrap_or("pending");
    let status = payment_access_status(
        mapped_payment,
        &subscription.status,
        payment_matches_plan,
        previous_status,
    );
    let mut patch = json!({"status":status});
    if let Some(end) = subscription.next_payment_date { patch["current_period_end"] = json!(end); }
    if let Some(start) = subscription.date_created { patch["current_period_start"] = json!(start); }
    svc.db_patch("turbo_subscriptions", &format!("id=eq.{}", local_id), patch)
        .await.map_err(|_| StatusCode::BAD_GATEWAY)?;
    let _ = local;
    Ok(())
}

pub async fn store_catalog(State(state): State<TurboState>, headers: HeaderMap) -> Response {
    if let Err(status) = authenticate(&headers, &state).await {
        return error(status, if status == StatusCode::UNAUTHORIZED { "unauthorized" } else { "auth_unavailable" });
    }
    let Some(svc) = &state.0 else { return error(StatusCode::SERVICE_UNAVAILABLE, "turbo_unavailable") };
    match svc.db_get("turbo_catalog_items", "select=sku,name,description,item_type,price_cents,currency,metadata&is_active=eq.true&price_cents=not.is.null&order=sku.asc").await {
        Ok(items) => (StatusCode::OK, Json(json!({"ok":true,"items":items}))).into_response(),
        Err(_) => error(StatusCode::BAD_GATEWAY, "store_catalog_unavailable"),
    }
}

pub async fn store_inventory(State(state): State<TurboState>, headers: HeaderMap) -> Response {
    let claims = match authenticate(&headers, &state).await {
        Ok(v) => v, Err(status) => return error(status, if status == StatusCode::UNAUTHORIZED { "unauthorized" } else { "auth_unavailable" }),
    };
    let Some(svc) = &state.0 else { return error(StatusCode::SERVICE_UNAVAILABLE, "turbo_unavailable") };
    let purchases = match svc.db_get("turbo_purchases", &format!(
        "select=id,item_id,purchased_at,paid_amount_cents,currency,turbo_catalog_items(sku,name,item_type,metadata)&user_id=eq.{}&revoked_at=is.null&order=purchased_at.desc", claims.sub
    )).await {
        Ok(v) => v, Err(_) => return error(StatusCode::BAD_GATEWAY, "store_inventory_unavailable"),
    };
    let equipped = match svc.db_get("turbo_equipped_items", &format!(
        "select=slot,item_id,equipped_at,turbo_catalog_items(sku,name)&user_id=eq.{}", claims.sub
    )).await {
        Ok(v) => v, Err(_) => return error(StatusCode::BAD_GATEWAY, "store_equipped_unavailable"),
    };
    (StatusCode::OK, Json(json!({"ok":true,"items":purchases,"equipped":equipped}))).into_response()
}

pub async fn store_unequip(
    State(state): State<TurboState>, headers: HeaderMap, Json(input): Json<StoreUnequipRequest>,
) -> Response {
    let claims = match authenticate(&headers, &state).await {
        Ok(v) => v, Err(status) => return error(status, if status == StatusCode::UNAUTHORIZED { "unauthorized" } else { "auth_unavailable" }),
    };
    if !matches!(input.slot.as_str(), "profile_badge" | "profile_effect" | "profile_theme" | "avatar_decoration" | "nameplate") {
        return error(StatusCode::BAD_REQUEST, "invalid_equipment_slot");
    }
    let Some(svc) = &state.0 else { return error(StatusCode::SERVICE_UNAVAILABLE, "turbo_unavailable") };
    match svc.db_delete("turbo_equipped_items", &format!("user_id=eq.{}&slot=eq.{}", claims.sub, input.slot)).await {
        Ok(()) => (StatusCode::OK, Json(json!({"ok":true,"slot":input.slot}))).into_response(),
        Err(_) => error(StatusCode::BAD_GATEWAY, "item_unequip_failed"),
    }
}

pub async fn store_equip(
    State(state): State<TurboState>, headers: HeaderMap, Json(input): Json<StoreEquipRequest>,
) -> Response {
    let claims = match authenticate(&headers, &state).await {
        Ok(v) => v, Err(status) => return error(status, if status == StatusCode::UNAUTHORIZED { "unauthorized" } else { "auth_unavailable" }),
    };
    let Some(svc) = &state.0 else { return error(StatusCode::SERVICE_UNAVAILABLE, "turbo_unavailable") };
    if input.sku.is_empty() || input.sku.len() > 100
        || !input.sku.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_' || b == b'.') {
        return error(StatusCode::BAD_REQUEST, "invalid_item");
    }
    let rows = match svc.db_get("turbo_catalog_items", &format!(
        "select=id,sku,name,item_type,metadata&sku=eq.{}&limit=1", input.sku
    )).await {
        Ok(v) => v, Err(_) => return error(StatusCode::BAD_GATEWAY, "item_lookup_failed"),
    };
    let Some(item) = rows.first() else { return error(StatusCode::NOT_FOUND, "item_not_available") };
    let owned = match svc.db_get("turbo_purchases", &format!(
        "select=id&user_id=eq.{}&item_id=eq.{}&revoked_at=is.null&limit=1", claims.sub, item["id"]
    )).await {
        Ok(v) => v, Err(_) => return error(StatusCode::BAD_GATEWAY, "ownership_lookup_failed"),
    };
    if owned.is_empty() { return error(StatusCode::FORBIDDEN, "item_not_owned"); }
    let store_type = item.get("metadata").and_then(|v| v.get("store_type")).and_then(Value::as_str).unwrap_or("");
    let slot = match (item.get("item_type").and_then(Value::as_str).unwrap_or(""), store_type) {
        ("profile_badge", _) => "profile_badge",
        ("profile_effect", _) => "profile_effect",
        ("theme", _) => "profile_theme",
        ("sticker", _) => "avatar_decoration",
        ("other", "plate") => "nameplate",
        _ => return error(StatusCode::BAD_REQUEST, "item_not_equippable"),
    };
    let response = svc.http.post(format!("{}/rest/v1/turbo_equipped_items?on_conflict=user_id,slot", svc.supabase_url))
        .header("apikey", &svc.service_key).bearer_auth(&svc.service_key)
        .header("Prefer", "resolution=merge-duplicates,return=representation")
        .json(&json!({"user_id":claims.sub,"item_id":item["id"],"slot":slot}))
        .send().await;
    match response {
        Ok(r) if r.status().is_success() => (StatusCode::OK, Json(json!({"ok":true,"sku":input.sku,"slot":slot}))).into_response(),
        _ => error(StatusCode::BAD_GATEWAY, "item_equip_failed"),
    }
}

// Compra avulsa: preço e disponibilidade são lidos exclusivamente do catálogo no banco.
pub async fn store_checkout(
    State(state): State<TurboState>,
    headers: HeaderMap,
    Json(input): Json<StoreCheckoutRequest>,
) -> Response {
    let claims = match authenticate(&headers, &state).await {
        Ok(v) => v,
        Err(status) => return error(status, if status == StatusCode::UNAUTHORIZED { "unauthorized" } else { "auth_unavailable" }),
    };
    let Some(svc) = &state.0 else { return error(StatusCode::SERVICE_UNAVAILABLE, "turbo_unavailable") };
    if input.sku.is_empty() || input.sku.len() > 100
        || !input.sku.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_' || b == b'.') {
        return error(StatusCode::BAD_REQUEST, "invalid_item");
    }
    let item_rows = match svc.db_get("turbo_catalog_items", &format!(
        "select=id,sku,name,description,price_cents,currency,is_active&sku=eq.{}&is_active=eq.true&limit=1", input.sku
    )).await {
        Ok(v) => v, Err(_) => return error(StatusCode::BAD_GATEWAY, "item_lookup_failed"),
    };
    let Some(item) = item_rows.first() else { return error(StatusCode::NOT_FOUND, "item_not_available") };
    let price = match item.get("price_cents").and_then(Value::as_i64).filter(|v| *v > 0) {
        Some(v) => v, None => return error(StatusCode::CONFLICT, "item_price_not_configured"),
    };
    let currency = item.get("currency").and_then(Value::as_str).unwrap_or("BRL");
    if currency != "BRL" { return error(StatusCode::CONFLICT, "unsupported_item_currency"); }
    let owned = match svc.db_get("turbo_purchases", &format!(
        "select=id&user_id=eq.{}&item_id=eq.{}&revoked_at=is.null&limit=1", claims.sub, item["id"]
    )).await {
        Ok(v) => v, Err(_) => return error(StatusCode::BAD_GATEWAY, "ownership_lookup_failed"),
    };
    if !owned.is_empty() { return error(StatusCode::CONFLICT, "item_already_owned"); }

    // Reuse an open preference for this user/item instead of creating duplicate charges.
    let pending_orders = match svc.db_get("turbo_store_orders", &format!(
        "select=id,provider_preference_id,amount_cents,currency&user_id=eq.{}&item_id=eq.{}&status=eq.pending&order=created_at.desc&limit=1",
        claims.sub, item["id"]
    )).await {
        Ok(v) => v, Err(_) => return error(StatusCode::BAD_GATEWAY, "store_order_lookup_failed"),
    };
    if let Some(pending) = pending_orders.first() {
        if let Some(preference_id) = pending.get("provider_preference_id").and_then(Value::as_str) {
            let preference = match svc.mp_get_preference(preference_id).await {
                Ok(v) => v, Err(_) => return error(StatusCode::BAD_GATEWAY, "existing_checkout_unavailable"),
            };
            if let Some(url) = preference.get("init_point").and_then(Value::as_str).filter(|v| v.starts_with("https://")) {
                return (StatusCode::OK, Json(json!({
                    "ok":true,"checkout_url":url,"order_id":pending["id"],
                    "item_name":item["name"],"amount_cents":pending["amount_cents"],
                    "currency":pending["currency"],"reused":true
                }))).into_response();
            }
            return error(StatusCode::BAD_GATEWAY, "existing_checkout_url_missing");
        }
        // An order without a provider preference never exposed a payable link.
        if let Some(id) = pending.get("id").and_then(Value::as_str) {
            if svc.db_patch("turbo_store_orders", &format!("id=eq.{}", id), json!({"status":"canceled"})).await.is_err() {
                return error(StatusCode::BAD_GATEWAY, "stale_order_cleanup_failed");
            }
        }
    }

    let token = headers.get("authorization").and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer ")).unwrap_or("");
    let user: Value = match svc.http.get(format!("{}/auth/v1/user", svc.supabase_url))
        .header("apikey", &svc.service_key).bearer_auth(token).send().await {
        Ok(r) if r.status().is_success() => match r.json().await {
            Ok(v) => v, Err(_) => return error(StatusCode::BAD_GATEWAY, "user_lookup_failed"),
        },
        _ => return error(StatusCode::UNAUTHORIZED, "user_lookup_failed"),
    };
    let email = match user.get("email").and_then(Value::as_str) {
        Some(v) if v.contains('@') => v, _ => return error(StatusCode::BAD_REQUEST, "email_required"),
    };

    let order_id = Uuid::new_v4();
    if svc.db_post("turbo_store_orders", json!({
        "id":order_id,"user_id":claims.sub,"item_id":item["id"],"sku":input.sku,
        "status":"pending","provider":"mercadopago","amount_cents":price,"currency":currency
    })).await.is_err() {
        return error(StatusCode::BAD_GATEWAY, "store_order_create_failed");
    }
    let return_url = env::var("SHIQI_TURBO_RETURN_URL").unwrap_or_else(|_| "https://shiqi.com.br/loja".into());
    let mut preference = json!({
        "items":[{
            "id":item["sku"],"title":item["name"],
            "description":item.get("description").and_then(Value::as_str).unwrap_or("Item digital Shiqi"),
            "quantity":1,"unit_price":(price as f64)/100.0,"currency_id":currency
        }],
        "external_reference":order_id.to_string(),
        "payer":{"email":email},
        "back_urls":{"success":return_url,"pending":return_url,"failure":return_url},
        "auto_return":"approved",
        "metadata":{"kind":"shiqi_store_item","order_id":order_id.to_string(),"user_id":claims.sub.to_string()}
    });
    if !svc.webhook_url.is_empty() { preference["notification_url"] = json!(svc.webhook_url); }
    let response = svc.http.post("https://api.mercadopago.com/checkout/preferences")
        .bearer_auth(&svc.mp_token).json(&preference).send().await;
    let mp: Value = match response {
        Ok(r) if r.status().is_success() => match r.json().await {
            Ok(v) => v,
            Err(_) => {
                let _ = svc.db_patch("turbo_store_orders", &format!("id=eq.{}", order_id), json!({"status":"canceled"})).await;
                return error(StatusCode::BAD_GATEWAY, "provider_invalid_response");
            }
        },
        _ => {
            let _ = svc.db_patch("turbo_store_orders", &format!("id=eq.{}", order_id), json!({"status":"canceled"})).await;
            return error(StatusCode::BAD_GATEWAY, "provider_checkout_failed");
        }
    };
    let preference_id = match mp.get("id").and_then(Value::as_str) {
        Some(v) => v, None => return error(StatusCode::BAD_GATEWAY, "provider_missing_id"),
    };
    if svc.db_patch("turbo_store_orders", &format!("id=eq.{}", order_id), json!({
        "provider_preference_id":preference_id
    })).await.is_err() {
        return error(StatusCode::BAD_GATEWAY, "store_order_link_failed");
    }
    let checkout_url = mp.get("init_point").and_then(Value::as_str).unwrap_or("");
    if checkout_url.is_empty() { return error(StatusCode::BAD_GATEWAY, "provider_missing_checkout_url"); }
    (StatusCode::CREATED, Json(json!({
        "ok":true,"checkout_url":checkout_url,"order_id":order_id,"item_name":item["name"],
        "amount_cents":price,"currency":currency
    }))).into_response()
}

fn store_payment_status(provider_status: &str) -> &'static str {
    match provider_status {
        "approved" => "approved",
        "rejected" | "cancelled" => "failed",
        "refunded" => "refunded",
        "charged_back" => "chargeback",
        _ => "pending",
    }
}

async fn process_store_payment(svc: &TurboService, payment_id: &str) -> Result<(), StatusCode> {
    if !payment_id.bytes().all(|b| b.is_ascii_digit()) { return Err(StatusCode::BAD_REQUEST); }
    let payment = svc.mp_get_payment(payment_id).await.map_err(|_| StatusCode::BAD_GATEWAY)?;
    let external = payment.get("external_reference").and_then(Value::as_str).ok_or(StatusCode::BAD_REQUEST)?;
    let Ok(order_id) = Uuid::parse_str(external) else { return Ok(()) };
    let orders = svc.db_get("turbo_store_orders", &format!(
        "select=id,user_id,item_id,status,amount_cents,currency&provider=eq.mercadopago&id=eq.{}&limit=1", order_id
    )).await.map_err(|_| StatusCode::BAD_GATEWAY)?;
    let Some(order) = orders.first() else { return Ok(()) };
    let provider_status = payment.get("status").and_then(Value::as_str).unwrap_or("pending");
    let mapped = store_payment_status(provider_status);
    let amount = payment.get("transaction_amount").and_then(|v| {
        v.as_str().and_then(|s| s.parse::<f64>().ok()).or_else(|| v.as_f64())
    }).unwrap_or(0.0);
    let amount_cents = (amount * 100.0).round() as i64;
    let currency = payment.get("currency_id").and_then(Value::as_str).unwrap_or("BRL");
    let expected_amount = order.get("amount_cents").and_then(Value::as_i64).unwrap_or(-1);
    let expected_currency = order.get("currency").and_then(Value::as_str).unwrap_or("BRL");
    if mapped == "approved" && (amount_cents != expected_amount || currency != expected_currency) {
        return Err(StatusCode::CONFLICT);
    }

    let existing_payment = svc.db_get("turbo_payments", &format!(
        "select=id&provider=eq.mercadopago&provider_payment_id=eq.{}&limit=1", payment_id
    )).await.map_err(|_| StatusCode::BAD_GATEWAY)?;
    let db_payment_id = if let Some(row) = existing_payment.first() {
        row.get("id").cloned().ok_or(StatusCode::BAD_GATEWAY)?
    } else {
        let record = json!({
            "user_id":order["user_id"],"subscription_id":Value::Null,"provider":"mercadopago",
            "provider_event_id":format!("store-{}", payment_id),"provider_payment_id":payment_id,
            "amount_cents":amount_cents,"currency":currency,"status":mapped,"raw_event":payment
        });
        let inserted = svc.db_post("turbo_payments", record).await.map_err(|_| StatusCode::BAD_GATEWAY)?;
        inserted.as_array().and_then(|a| a.first()).and_then(|v| v.get("id")).cloned()
            .ok_or(StatusCode::BAD_GATEWAY)?
    };

    svc.db_patch("turbo_payments", &format!("id=eq.{}", db_payment_id.as_str().unwrap_or("")), json!({
        "status":mapped,"raw_event":payment
    })).await.map_err(|_| StatusCode::BAD_GATEWAY)?;

    if mapped == "approved" {
        let owned = svc.db_get("turbo_purchases", &format!(
            "select=id,revoked_at&user_id=eq.{}&item_id=eq.{}&limit=1", order["user_id"], order["item_id"]
        )).await.map_err(|_| StatusCode::BAD_GATEWAY)?;
        if let Some(existing) = owned.first() {
            if !existing.get("revoked_at").unwrap_or(&Value::Null).is_null() {
                let mut ownership_patch = json!({
                    "payment_id":db_payment_id,"paid_amount_cents":amount_cents,"currency":currency,
                    "revoked_at":Value::Null
                });
                if let Some(approved_at) = payment.get("date_approved") {
                    ownership_patch["purchased_at"] = approved_at.clone();
                }
                svc.db_patch("turbo_purchases", &format!("id=eq.{}", existing["id"]), ownership_patch)
                    .await.map_err(|_| StatusCode::BAD_GATEWAY)?;
            }
        } else {
            svc.db_post("turbo_purchases", json!({
                "user_id":order["user_id"],"item_id":order["item_id"],"payment_id":db_payment_id,
                "paid_amount_cents":amount_cents,"currency":currency
            })).await.map_err(|_| StatusCode::BAD_GATEWAY)?;
        }
        svc.db_patch("turbo_store_orders", &format!("id=eq.{}", order_id), json!({
            "status":"paid","provider_payment_id":payment_id,"payment_id":db_payment_id
        })).await.map_err(|_| StatusCode::BAD_GATEWAY)?;
    } else if mapped == "refunded" || mapped == "chargeback" {
        let revoked_at = payment.get("date_last_updated").cloned().or_else(|| payment.get("date_created").cloned()).ok_or(StatusCode::BAD_GATEWAY)?;
        // Revoke only the ownership granted by this exact payment. A later,
        // separate purchase of the same SKU must remain valid.
        let payment_row_id = db_payment_id.as_str().ok_or(StatusCode::BAD_GATEWAY)?;
        svc.db_patch("turbo_purchases", &format!(
            "user_id=eq.{}&item_id=eq.{}&payment_id=eq.{}",
            order["user_id"], order["item_id"], payment_row_id
        ), json!({"revoked_at":revoked_at})).await.map_err(|_| StatusCode::BAD_GATEWAY)?;
        svc.db_patch("turbo_store_orders", &format!("id=eq.{}", order_id), json!({"status":mapped}))
            .await.map_err(|_| StatusCode::BAD_GATEWAY)?;
    } else if mapped == "failed" {
        svc.db_patch("turbo_store_orders", &format!("id=eq.{}", order_id), json!({"status":"failed"}))
            .await.map_err(|_| StatusCode::BAD_GATEWAY)?;
    }
    Ok(())
}

pub async fn webhook(
    State(state): State<TurboState>,
    headers: HeaderMap,
    Query(query): Query<WebhookQuery>,
) -> Response {
    let Some(svc) = &state.0 else { return error(StatusCode::SERVICE_UNAVAILABLE, "turbo_unavailable") };
    let Some(secret) = svc.webhook_secret.as_deref() else { return error(StatusCode::SERVICE_UNAVAILABLE, "webhook_secret_missing") };
    let data_id = match query.data_id.as_deref().filter(|v| !v.is_empty()) { Some(v) => v, None => return error(StatusCode::BAD_REQUEST, "missing_data_id") };
    let topic = query.topic.as_deref().unwrap_or("");
    if !matches!(topic, "subscription_preapproval" | "subscription_authorized_payment" | "payment") {
        return StatusCode::OK.into_response();
    }
    let signature = headers.get("x-signature").and_then(|v| v.to_str().ok()).unwrap_or("");
    let request_id = headers.get("x-request-id").and_then(|v| v.to_str().ok()).unwrap_or("");
    if !verify_signature(signature, request_id, data_id, secret) {
        return error(StatusCode::UNAUTHORIZED, "invalid_webhook_signature");
    }
    if topic == "payment" {
        return match process_store_payment(svc, data_id).await {
            Ok(()) => StatusCode::OK.into_response(),
            Err(status) => error(status, "store_payment_processing_failed"),
        };
    }
    if topic == "subscription_authorized_payment" {
        return match process_authorized_payment(svc, data_id).await {
            Ok(()) => StatusCode::OK.into_response(),
            Err(status) => error(status, "payment_event_processing_failed"),
        };
    }
    // Never grant access from webhook payload alone: fetch the subscription from Mercado Pago.
    let subscription = match svc.mp_get_subscription(data_id).await {
        Ok(v) => v, Err(_) => return error(StatusCode::BAD_GATEWAY, "provider_verification_failed"),
    };
    let Some(external) = subscription.external_reference.as_deref() else {
        return error(StatusCode::BAD_REQUEST, "missing_external_reference");
    };
    let sub_id = match Uuid::parse_str(external) { Ok(v) => v, Err(_) => return error(StatusCode::BAD_REQUEST, "invalid_external_reference") };
    let rows = match svc.db_get("turbo_subscriptions", &format!("select=id,user_id,price_cents,currency,status&id=eq.{}&provider=eq.mercadopago&limit=1", sub_id)).await {
        Ok(v) => v, Err(_) => return error(StatusCode::BAD_GATEWAY, "subscription_lookup_failed"),
    };
    let Some(local) = rows.first() else { return error(StatusCode::NOT_FOUND, "subscription_not_found") };
    let previous_status = local.get("status").and_then(Value::as_str).unwrap_or("pending");
    let status = preapproval_access_status(&subscription.status, previous_status);
    let mut patch = json!({"status":status,"provider_subscription_id":subscription.id});
    if let Some(start) = subscription.date_created { patch["current_period_start"] = json!(start); }
    if let Some(end) = subscription.next_payment_date { patch["current_period_end"] = json!(end); }
    if svc.db_patch("turbo_subscriptions", &format!("id=eq.{}", sub_id), patch).await.is_err() {
        return error(StatusCode::BAD_GATEWAY, "subscription_update_failed");
    }
    let _ = local;
    StatusCode::OK.into_response()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn preapproval_authorization_alone_does_not_grant_turbo() {
        assert_eq!(preapproval_access_status("authorized", "pending"), "pending");
    }

    #[test]
    fn approved_matching_payment_grants_turbo() {
        assert_eq!(payment_access_status("approved", "authorized", true, "pending"), "active");
    }

    #[test]
    fn approved_payment_with_wrong_amount_or_currency_does_not_grant_turbo() {
        assert_eq!(payment_access_status("approved", "authorized", false, "pending"), "past_due");
    }

    #[test]
    fn refund_and_chargeback_revoke_turbo() {
        assert_eq!(payment_access_status("refunded", "authorized", true, "active"), "past_due");
        assert_eq!(payment_access_status("chargeback", "authorized", true, "active"), "past_due");
    }

    #[test]
    fn failed_renewal_preserves_the_already_paid_period() {
        assert_eq!(payment_access_status("failed", "authorized", false, "active"), "active");
        assert_eq!(payment_access_status("failed", "authorized", false, "pending"), "past_due");
    }

    #[test]
    fn maps_store_payment_states_without_granting_pending_or_failed_orders() {
        assert_eq!(store_payment_status("approved"), "approved");
        assert_eq!(store_payment_status("pending"), "pending");
        assert_eq!(store_payment_status("in_process"), "pending");
        assert_eq!(store_payment_status("rejected"), "failed");
        assert_eq!(store_payment_status("cancelled"), "failed");
        assert_eq!(store_payment_status("refunded"), "refunded");
        assert_eq!(store_payment_status("charged_back"), "chargeback");
    }

    #[test]
    fn validates_mercado_pago_signature_manifest() {
        let secret = "test-secret";
        let ts = "123456";
        let request_id = "req-123";
        let data_id = "ABC123";
        let manifest = format!("id:{};request-id:{};ts:{};", data_id.to_lowercase(), request_id, ts);
        let mut mac = HmacSha256::new_from_slice(secret.as_bytes()).unwrap();
        mac.update(manifest.as_bytes());
        let signature = format!("ts={},v1={}", ts, hex::encode(mac.finalize().into_bytes()));
        assert!(verify_signature(&signature, request_id, data_id, secret));
        assert!(!verify_signature(&signature, "other", data_id, secret));
    }
}
