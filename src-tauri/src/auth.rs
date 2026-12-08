use argon2::{
    password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use chrono::{Duration, Utc};
use rusqlite::{Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::error::AppError;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthUser {
    pub id: i64,
    pub username: String,
    pub full_name: String,
    pub role_name: String,
    pub permissions: Vec<String>,
    pub company_ids: Vec<i64>,
    pub is_active: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoginResponse {
    pub token: String,
    pub expires_at: String,
    pub user: AuthUser,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UserRecord {
    pub id: i64,
    pub username: String,
    pub full_name: String,
    pub email: Option<String>,
    pub role_id: Option<i64>,
    pub role_name: String,
    pub is_active: bool,
    pub company_ids: Vec<i64>,
    pub last_login_at: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RoleRecord {
    pub id: i64,
    pub name: String,
    pub description: Option<String>,
    pub is_system: bool,
    pub permissions: Vec<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditLogRecord {
    pub id: i64,
    pub username: String,
    pub action: String,
    pub company_id: Option<i64>,
    pub details: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateUserInput {
    pub username: String,
    pub full_name: String,
    pub email: Option<String>,
    pub password: String,
    pub role_id: i64,
    pub company_ids: Vec<i64>,
}

pub fn hash_password(password: &str) -> String {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .expect("Argon2id hashing failed")
        .to_string()
}

pub fn verify_password(password: &str, stored: &str) -> (bool, bool) {
    if stored.starts_with("$argon2") {
        let Ok(parsed) = PasswordHash::new(stored) else {
            return (false, false);
        };
        let ok = Argon2::default()
            .verify_password(password.as_bytes(), &parsed)
            .is_ok();
        return (ok, false);
    }
    // Legacy salted SHA-256 format: "<salt_hex>:<sha256_hex>"
    let Some((salt_hex, expected)) = stored.split_once(':') else {
        return (false, false);
    };
    let mut hasher = Sha256::new();
    hasher.update(salt_hex.as_bytes());
    hasher.update(b":");
    hasher.update(password.as_bytes());
    let actual = hex::encode(hasher.finalize());
    (actual == expected, actual == expected)
}

pub fn has_super_admin(conn: &Connection) -> Result<bool, AppError> {
    let count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM users u
         JOIN roles r ON r.id = u.role_id
         WHERE r.name = 'Super Admin' AND u.is_active = 1",
        [],
        |r| r.get(0),
    )?;
    Ok(count > 0)
}

pub fn log_audit(
    conn: &Connection,
    user_id: Option<i64>,
    username: &str,
    action: &str,
    company_id: Option<i64>,
    details: Option<&str>,
) -> Result<(), AppError> {
    conn.execute(
        "INSERT INTO audit_logs (user_id, username, action, company_id, details)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        rusqlite::params![user_id, username, action, company_id, details],
    )?;
    Ok(())
}

pub fn login_user(
    conn: &Connection,
    username: &str,
    password: &str,
) -> Result<LoginResponse, AppError> {
    let row: Option<(i64, String, String, Option<String>, Option<i64>, i64)> = conn
        .query_row(
            "SELECT id, username, full_name, password_hash, role_id, is_active
             FROM users WHERE username = ?1",
            [username.trim()],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?)),
        )
        .optional()?;

    let (uid, uname, full_name, hash_opt, role_id_opt, is_active) =
        row.ok_or_else(|| AppError::Validation("Invalid username or password".into()))?;

    if is_active != 1 {
        return Err(AppError::Validation("Account is deactivated".into()));
    }

    let hash = hash_opt.ok_or_else(|| AppError::Validation("Password not set".into()))?;
    let (valid, needs_upgrade) = verify_password(password, &hash);
    if !valid {
        return Err(AppError::Validation("Invalid username or password".into()));
    }
    if needs_upgrade {
        let upgraded = hash_password(password);
        conn.execute(
            "UPDATE users SET password_hash = ?1, updated_at = datetime('now') WHERE id = ?2",
            rusqlite::params![upgraded, uid],
        )?;
    }

    let role_name: String = if let Some(rid) = role_id_opt {
        conn.query_row("SELECT name FROM roles WHERE id = ?1", [rid], |r| r.get(0))
            .unwrap_or_else(|_| "Viewer".into())
    } else {
        "Viewer".into()
    };

    let mut perm_stmt = conn.prepare(
        "SELECT p.code FROM permissions p
         JOIN role_permissions rp ON rp.permission_id = p.id
         WHERE rp.role_id = ?1",
    )?;
    let permissions = perm_stmt
        .query_map([role_id_opt.unwrap_or(0)], |r| r.get::<_, String>(0))?
        .collect::<Result<Vec<_>, _>>()?;

    let mut comp_stmt =
        conn.prepare("SELECT company_id FROM user_company_access WHERE user_id = ?1")?;
    let company_ids = comp_stmt
        .query_map([uid], |r| r.get::<_, i64>(0))?
        .collect::<Result<Vec<_>, _>>()?;

    let token = Uuid::new_v4().to_string();
    let expires_at = (Utc::now() + Duration::hours(12)).to_rfc3339();

    conn.execute(
        "INSERT INTO user_sessions (token, user_id, expires_at) VALUES (?1, ?2, ?3)",
        rusqlite::params![token, uid, expires_at],
    )?;
    conn.execute(
        "UPDATE users SET last_login_at = datetime('now') WHERE id = ?1",
        [uid],
    )?;
    log_audit(conn, Some(uid), &uname, "LOGIN", None, Some("User logged in"))?;

    Ok(LoginResponse {
        token,
        expires_at,
        user: AuthUser {
            id: uid,
            username: uname,
            full_name,
            role_name,
            permissions,
            company_ids,
            is_active: true,
        },
    })
}

pub fn validate_session(conn: &Connection, token: &str) -> Result<AuthUser, AppError> {
    let row: Option<(i64, String, String, Option<i64>, i64, String)> = conn
        .query_row(
            "SELECT u.id, u.username, u.full_name, u.role_id, u.is_active, s.expires_at
             FROM user_sessions s
             JOIN users u ON u.id = s.user_id
             WHERE s.token = ?1",
            [token],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?)),
        )
        .optional()?;

    let (uid, uname, full_name, role_id_opt, is_active, expires_at) =
        row.ok_or_else(|| AppError::Validation("Unauthorized: invalid session".into()))?;

    if is_active != 1 {
        return Err(AppError::Validation("Unauthorized: account deactivated".into()));
    }

    if let Ok(exp) = chrono::DateTime::parse_from_rfc3339(&expires_at) {
        if exp < Utc::now() {
            return Err(AppError::Validation("Session expired. Please log in again.".into()));
        }
    }

    let role_name: String = if let Some(rid) = role_id_opt {
        conn.query_row("SELECT name FROM roles WHERE id = ?1", [rid], |r| r.get(0))
            .unwrap_or_else(|_| "Viewer".into())
    } else {
        "Viewer".into()
    };

    let mut perm_stmt = conn.prepare(
        "SELECT p.code FROM permissions p
         JOIN role_permissions rp ON rp.permission_id = p.id
         WHERE rp.role_id = ?1",
    )?;
    let permissions = perm_stmt
        .query_map([role_id_opt.unwrap_or(0)], |r| r.get::<_, String>(0))?
        .collect::<Result<Vec<_>, _>>()?;

    let mut comp_stmt =
        conn.prepare("SELECT company_id FROM user_company_access WHERE user_id = ?1")?;
    let company_ids = comp_stmt
        .query_map([uid], |r| r.get::<_, i64>(0))?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(AuthUser {
        id: uid,
        username: uname,
        full_name,
        role_name,
        permissions,
        company_ids,
        is_active: true,
    })
}

pub fn require_permission(user: &AuthUser, perm: &str) -> Result<(), AppError> {
    if user.role_name == "Super Admin" || user.permissions.iter().any(|p| p == perm) {
        return Ok(());
    }
    Err(AppError::Validation(format!(
        "Permission denied: '{}' required",
        perm
    )))
}

pub fn require_company_access(user: &AuthUser, company_id: i64) -> Result<(), AppError> {
    if user.role_name == "Super Admin" || user.company_ids.contains(&company_id) {
        return Ok(());
    }
    Err(AppError::Validation(
        "Access denied for the requested company".into(),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Database;

    #[test]
    fn test_argon2id_hashing_and_verification() {
        let hash = hash_password("StrongPass123!");
        assert!(hash.starts_with("$argon2id$"));
        let (ok, upgrade) = verify_password("StrongPass123!", &hash);
        assert!(ok);
        assert!(!upgrade);

        let (bad, _) = verify_password("WrongPass", &hash);
        assert!(!bad);
    }

    #[test]
    fn test_legacy_sha256_migration_on_login() {
        let db = Database::open_in_memory().unwrap();
        let salt_hex = "00112233445566778899aabbccddeeff";
        let mut hasher = Sha256::new();
        hasher.update(salt_hex.as_bytes());
        hasher.update(b":");
        hasher.update(b"LegacyPass99");
        let legacy_hash = format!("{}:{}", salt_hex, hex::encode(hasher.finalize()));

        db.conn
            .execute(
                "INSERT INTO users (username, full_name, password_hash, role_id, is_active)
                 VALUES ('legacy_user', 'Legacy User', ?1, 1, 1)",
                [&legacy_hash],
            )
            .unwrap();

        let res = login_user(&db.conn, "legacy_user", "LegacyPass99").unwrap();
        assert_eq!(res.user.username, "legacy_user");

        let new_hash: String = db
            .conn
            .query_row(
                "SELECT password_hash FROM users WHERE username = 'legacy_user'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert!(new_hash.starts_with("$argon2id$"));
    }
}
