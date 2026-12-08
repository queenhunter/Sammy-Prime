use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use tokio::sync::oneshot;

use crate::auth::{
    log_audit, login_user, require_company_access, require_permission, validate_session,
    LoginResponse,
};
use crate::db::Database;
use crate::excel_import::{execute_excel_import, ExcelImportRequest, ExcelImportResult};
use crate::numbering::{save_voucher_atomic, SaveVoucherRequest, SavedVoucherResult};

#[derive(Clone)]
pub struct HostApiState {
    pub db: Arc<Mutex<Database>>,
    pub clients: Arc<Mutex<HashMap<String, ConnectedClient>>>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectedClient {
    pub username: String,
    pub role: String,
    pub last_seen: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HostStatus {
    pub running: bool,
    pub port: u16,
    pub lan_ip: String,
    pub api_url: String,
    pub connected_clients: Vec<ConnectedClient>,
}

pub struct HostServerHandle {
    pub port: u16,
    pub shutdown_tx: Option<oneshot::Sender<()>>,
    pub clients: Arc<Mutex<HashMap<String, ConnectedClient>>>,
}

#[derive(Deserialize)]
struct LoginPayload {
    username: String,
    password: String,
}

#[derive(Serialize)]
struct HealthPayload {
    status: String,
    product: String,
}

#[derive(Serialize)]
struct ErrorPayload {
    error: String,
}

fn extract_token(headers: &HeaderMap) -> Option<String> {
    headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.strip_prefix("Bearer "))
        .map(str::to_string)
}

async fn health() -> Json<HealthPayload> {
    Json(HealthPayload {
        status: "ok".into(),
        product: "Sammy Prime".into(),
    })
}

async fn api_login(
    State(state): State<HostApiState>,
    Json(payload): Json<LoginPayload>,
) -> Result<Json<LoginResponse>, (StatusCode, Json<ErrorPayload>)> {
    let guard = state.db.lock().map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(ErrorPayload { error: e.to_string() }),
        )
    })?;
    let res = login_user(&guard.conn, &payload.username, &payload.password).map_err(|e| {
        (
            StatusCode::UNAUTHORIZED,
            Json(ErrorPayload { error: e.to_string() }),
        )
    })?;

    if let Ok(mut clients) = state.clients.lock() {
        clients.insert(
            res.user.username.clone(),
            ConnectedClient {
                username: res.user.username.clone(),
                role: res.user.role_name.clone(),
                last_seen: chrono::Utc::now().to_rfc3339(),
            },
        );
    }
    Ok(Json(res))
}

async fn api_save_voucher(
    State(state): State<HostApiState>,
    headers: HeaderMap,
    Json(req): Json<SaveVoucherRequest>,
) -> Result<Json<SavedVoucherResult>, (StatusCode, Json<ErrorPayload>)> {
    let token = extract_token(&headers).ok_or_else(|| {
        (
            StatusCode::UNAUTHORIZED,
            Json(ErrorPayload {
                error: "Missing Bearer token".into(),
            }),
        )
    })?;

    let mut guard = state.db.lock().map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(ErrorPayload { error: e.to_string() }),
        )
    })?;

    let user = validate_session(&guard.conn, &token).map_err(|e| {
        (
            StatusCode::UNAUTHORIZED,
            Json(ErrorPayload { error: e.to_string() }),
        )
    })?;

    require_permission(&user, "create").map_err(|e| {
        (
            StatusCode::FORBIDDEN,
            Json(ErrorPayload { error: e.to_string() }),
        )
    })?;

    require_company_access(&user, req.company_id).map_err(|e| {
        (
            StatusCode::FORBIDDEN,
            Json(ErrorPayload { error: e.to_string() }),
        )
    })?;

    let saved = save_voucher_atomic(&mut guard.conn, Some(user.id), &req).map_err(|e| {
        (
            StatusCode::BAD_REQUEST,
            Json(ErrorPayload { error: e.to_string() }),
        )
    })?;

    let _ = log_audit(
        &guard.conn,
        Some(user.id),
        &user.username,
        "VOUCHER_CREATED",
        Some(req.company_id),
        Some(&format!("{} #{}", req.voucher_type, saved.voucher_number)),
    );

    Ok(Json(saved))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct HostCompany {
    id: i64,
    name: String,
    currency_symbol: String,
}

async fn api_list_companies(
    State(state): State<HostApiState>,
    headers: HeaderMap,
) -> Result<Json<Vec<HostCompany>>, (StatusCode, Json<ErrorPayload>)> {
    let token = extract_token(&headers).ok_or_else(|| {
        (
            StatusCode::UNAUTHORIZED,
            Json(ErrorPayload {
                error: "Missing Bearer token".into(),
            }),
        )
    })?;
    let guard = state.db.lock().map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(ErrorPayload { error: e.to_string() }),
        )
    })?;
    let user = validate_session(&guard.conn, &token).map_err(|e| {
        (
            StatusCode::UNAUTHORIZED,
            Json(ErrorPayload { error: e.to_string() }),
        )
    })?;

    let mut stmt = guard
        .conn
        .prepare("SELECT id, name, currency_symbol FROM companies WHERE is_active = 1 ORDER BY name ASC")
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(ErrorPayload { error: e.to_string() }),
            )
        })?;
    let all = stmt
        .query_map([], |r| {
            Ok(HostCompany {
                id: r.get(0)?,
                name: r.get(1)?,
                currency_symbol: r.get(2)?,
            })
        })
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(ErrorPayload { error: e.to_string() }),
            )
        })?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(ErrorPayload { error: e.to_string() }),
            )
        })?;

    let filtered = if user.role_name == "Super Admin" {
        all
    } else {
        all.into_iter()
            .filter(|c| user.company_ids.contains(&c.id))
            .collect()
    };
    Ok(Json(filtered))
}

async fn api_excel_import(
    State(state): State<HostApiState>,
    headers: HeaderMap,
    Json(req): Json<ExcelImportRequest>,
) -> Result<Json<ExcelImportResult>, (StatusCode, Json<ErrorPayload>)> {
    let token = extract_token(&headers).ok_or_else(|| {
        (
            StatusCode::UNAUTHORIZED,
            Json(ErrorPayload {
                error: "Missing Bearer token".into(),
            }),
        )
    })?;
    let mut guard = state.db.lock().map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(ErrorPayload { error: e.to_string() }),
        )
    })?;
    let user = validate_session(&guard.conn, &token).map_err(|e| {
        (
            StatusCode::UNAUTHORIZED,
            Json(ErrorPayload { error: e.to_string() }),
        )
    })?;
    require_permission(&user, "create").map_err(|e| {
        (
            StatusCode::FORBIDDEN,
            Json(ErrorPayload { error: e.to_string() }),
        )
    })?;
    require_company_access(&user, req.company_id).map_err(|e| {
        (
            StatusCode::FORBIDDEN,
            Json(ErrorPayload { error: e.to_string() }),
        )
    })?;

    let res = execute_excel_import(&mut guard.conn, &req).map_err(|e| {
        (
            StatusCode::BAD_REQUEST,
            Json(ErrorPayload { error: e.to_string() }),
        )
    })?;
    let _ = log_audit(
        &guard.conn,
        Some(user.id),
        &user.username,
        "CLIENT_EXCEL_IMPORT",
        Some(req.company_id),
        Some(&format!("{}: {} imported", req.category, res.imported_count)),
    );
    Ok(Json(res))
}

pub fn detect_lan_ip() -> String {
    local_ip_address::local_ip()
        .map(|ip| ip.to_string())
        .unwrap_or_else(|_| "127.0.0.1".to_string())
}

pub fn start_host_server(
    db: Arc<Mutex<Database>>,
    port: u16,
) -> Result<HostServerHandle, String> {
    let clients = Arc::new(Mutex::new(HashMap::new()));
    let state = HostApiState {
        db,
        clients: clients.clone(),
    };

    let app = Router::new()
        .route("/api/health", get(health))
        .route("/api/auth/login", post(api_login))
        .route("/api/companies", get(api_list_companies))
        .route("/api/vouchers", post(api_save_voucher))
        .route("/api/import/excel", post(api_excel_import))
        .with_state(state);

    let addr: SocketAddr = format!("0.0.0.0:{}", port)
        .parse()
        .map_err(|e| format!("Invalid bind address: {}", e))?;

    let (tx, rx) = oneshot::channel::<()>();

    tauri::async_runtime::spawn(async move {
        let listener = match tokio::net::TcpListener::bind(addr).await {
            Ok(l) => l,
            Err(e) => {
                eprintln!("Host server bind error on {}: {}", addr, e);
                return;
            }
        };
        let _ = axum::serve(listener, app)
            .with_graceful_shutdown(async {
                let _ = rx.await;
            })
            .await;
    });

    Ok(HostServerHandle {
        port,
        shutdown_tx: Some(tx),
        clients,
    })
}
