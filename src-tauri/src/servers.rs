use serde::{Deserialize, Serialize};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

const SERVERS_API_URL: &str = "https://api.arizona-five.com/launcher/servers";
pub const VICE_CITY_SERVER_NUMBER: u32 = 101;

fn cached_servers_store() -> &'static Mutex<Vec<ServerInfo>> {
    static STORE: OnceLock<Mutex<Vec<ServerInfo>>> = OnceLock::new();
    STORE.get_or_init(|| Mutex::new(Vec::new()))
}

pub fn get_cached_server(number: u32) -> Option<ServerInfo> {
    cached_servers_store()
        .lock()
        .ok()
        .and_then(|list| list.iter().find(|s| s.number == number).cloned())
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ServerInfo {
    pub number: u32,
    pub name: String,
    pub ip: String,
    pub port: u16,
    pub online: u32,
    pub max_players: u32,
    pub password: bool,
    pub icon_url: String,
    pub is_vice_city: bool,
}

#[derive(Debug, Deserialize)]
struct ApiResponse {
    #[serde(default)]
    arizona: Vec<ApiServer>,
    #[serde(default)]
    vc: Vec<ApiServer>,
}

#[derive(Debug, Deserialize)]
struct ApiServer {
    #[serde(default)]
    number: u32,
    #[serde(default)]
    name: String,
    #[serde(default)]
    ip: String,
    #[serde(default = "default_port")]
    port: u16,
    #[serde(default)]
    online: u32,
    #[serde(default = "default_max_players")]
    maxplayers: u32,
    #[serde(default)]
    password: bool,
    #[serde(default)]
    icon: String,
}

fn default_port() -> u16 {
    7777
}

fn default_max_players() -> u32 {
    1000
}

fn default_icon_url(number: u32) -> String {
    format!(
        "https://reserve-cdn.azresources.cloud/projects/arizona-rp/assets/images/project_icons/{number}.webp"
    )
}

pub fn parse_servers_payload(raw: &str) -> Result<Vec<ServerInfo>, String> {
    let parsed: ApiResponse =
        serde_json::from_str(raw).map_err(|e| format!("Некорректный JSON серверов: {e}"))?;

    let mut servers = Vec::with_capacity(parsed.arizona.len() + parsed.vc.len());

    for srv in parsed.arizona {
        if srv.ip.trim().is_empty() || srv.name.trim().is_empty() {
            continue;
        }
        let is_vc = srv.name.eq_ignore_ascii_case("vice city");
        let number = if is_vc {
            VICE_CITY_SERVER_NUMBER
        } else {
            srv.number
        };
        let icon_url = if srv.icon.trim().is_empty() {
            default_icon_url(number)
        } else {
            srv.icon
        };
        servers.push(ServerInfo {
            number,
            name: srv.name.trim().to_string(),
            ip: srv.ip.trim().to_string(),
            port: srv.port,
            online: srv.online,
            max_players: srv.maxplayers.max(1),
            password: srv.password,
            icon_url,
            is_vice_city: is_vc,
        });
    }

    for srv in parsed.vc {
        if srv.ip.trim().is_empty() {
            continue;
        }
        // Normalize Vice City number to 101 so it never collides with 01 | Phoenix.
        let number = VICE_CITY_SERVER_NUMBER;
        if servers.iter().any(|s| s.number == number) {
            continue;
        }
        let icon_url = if srv.icon.trim().is_empty() {
            default_icon_url(number)
        } else {
            srv.icon
        };
        servers.push(ServerInfo {
            number,
            name: if srv.name.trim().is_empty() {
                "Vice City".to_string()
            } else {
                srv.name.trim().to_string()
            },
            ip: srv.ip.trim().to_string(),
            port: srv.port,
            online: srv.online,
            max_players: srv.maxplayers.max(1),
            password: srv.password,
            icon_url,
            is_vice_city: true,
        });
    }

    servers.sort_by_key(|s| (s.is_vice_city, s.number));
    Ok(servers)
}

#[tauri::command]
pub async fn fetch_servers() -> Result<Vec<ServerInfo>, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .user_agent("ArizonaLauncherByKutuzov/1.0")
        .build()
        .map_err(|e| format!("Ошибка HTTP-клиента: {e}"))?;

    let resp = client
        .get(SERVERS_API_URL)
        .send()
        .await
        .map_err(|e| format!("Нет связи с API Arizona RP: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("Сервер API вернул статус {}", resp.status()));
    }

    let body = resp
        .text()
        .await
        .map_err(|e| format!("Ошибка чтения ответа API: {e}"))?;

    let servers = parse_servers_payload(&body)?;
    if let Ok(mut store) = cached_servers_store().lock() {
        *store = servers.clone();
    }
    Ok(servers)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_vice_city_without_phoenix_collision() {
        let json = r#"{
            "arizona": [
                {"number": 2, "name": "Tucson", "ip": "185.169.134.4", "port": 7777, "online": 700, "maxplayers": 1000, "password": false, "icon": ""},
                {"number": 1, "name": "Phoenix", "ip": "185.169.134.3", "port": 7777, "online": 850, "maxplayers": 1000, "password": false, "icon": ""}
            ],
            "vc": [
                {"number": 1, "name": "Vice City", "ip": "80.66.82.147", "port": 7777, "online": 550, "maxplayers": 750, "password": true, "icon": ""}
            ]
        }"#;

        let list = parse_servers_payload(json).expect("parse ok");
        assert_eq!(list.len(), 3);
        assert_eq!(list[0].number, 1);
        assert_eq!(list[0].name, "Phoenix");
        assert!(!list[0].is_vice_city);
        assert_eq!(list[1].number, 2);
        assert_eq!(list[2].number, 101);
        assert_eq!(list[2].name, "Vice City");
        assert!(list[2].is_vice_city);
    }
}
