use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};

const MAP_API_BASE: &str = "https://n-api.arizona-rp.com/api/map";
const CACHE_TTL: Duration = Duration::from_secs(90);
const STPROP_EXCLUDE_IDS: &[i64] = &[161, 162, 242, 247, 255, 256, 257];

pub const ARIZONA_SERVERS_STATIC: &[(u32, &str, &str)] = &[
    (1, "Phoenix", "185.169.134.3"),
    (2, "Tucson", "185.169.134.4"),
    (3, "Scottdale", "185.169.134.43"),
    (4, "Chandler", "185.169.134.44"),
    (5, "Brainburg", "185.169.134.45"),
    (6, "Saint-Rose", "185.169.134.5"),
    (7, "Mesa", "185.169.134.59"),
    (8, "Red-Rock", "185.169.134.61"),
    (9, "Yuma", "185.169.134.107"),
    (10, "Surprise", "185.169.134.109"),
    (11, "Prescott", "185.169.134.166"),
    (12, "Glendale", "185.169.134.171"),
    (13, "Kingman", "185.169.134.172"),
    (14, "Winslow", "185.169.134.173"),
    (15, "Payson", "185.169.134.174"),
    (16, "Gilbert", "80.66.82.191"),
    (17, "Show-Low", "80.66.82.190"),
    (18, "Casa-Grande", "80.66.82.188"),
    (19, "Page", "80.66.82.168"),
    (20, "Sun-City", "80.66.82.159"),
    (21, "Queen-Creek", "80.66.82.200"),
    (22, "Sedona", "80.66.82.144"),
    (23, "Holiday", "80.66.82.132"),
    (24, "Wednesday", "80.66.82.128"),
    (25, "Yava", "80.66.82.113"),
    (26, "Faraway", "80.66.82.82"),
    (27, "Bumble Bee", "80.66.82.87"),
    (28, "Christmas", "80.66.82.54"),
    (29, "Mirage", "80.66.82.39"),
    (30, "Love", "80.66.82.33"),
    (31, "Drake", "80.66.82.22"),
    (32, "Space", "80.66.82.199"),
    (33, "Home", "80.66.82.235"),
];

#[derive(Debug, Clone, Deserialize)]
struct RawPropObj {
    #[serde(default)]
    id: i64,
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    owner: Option<String>,
    #[serde(default, rename = "auStartPrice")]
    au_start_price: Option<u64>,
    #[serde(default, rename = "auMinBet")]
    au_min_bet: Option<u64>,
    #[serde(default, rename = "auTimeEnd")]
    au_time_end: Option<i64>,
}

#[derive(Debug, Clone, Deserialize)]
struct RawHouses {
    #[serde(default, rename = "hasOwner")]
    has_owner: Vec<RawPropObj>,
    #[serde(default, rename = "noOwner")]
    no_owner: Vec<RawPropObj>,
    #[serde(default, rename = "onAuction")]
    on_auction: Vec<RawPropObj>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
enum BizNoAuction {
    Map(HashMap<String, Vec<RawPropObj>>),
    List(Vec<RawPropObj>),
}

impl Default for BizNoAuction {
    fn default() -> Self {
        Self::List(Vec::new())
    }
}

impl BizNoAuction {
    fn all_items(&self) -> Vec<RawPropObj> {
        match self {
            Self::List(list) => list.clone(),
            Self::Map(map) => {
                let mut out = Vec::new();
                for list in map.values() {
                    out.extend(list.iter().cloned());
                }
                out
            }
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
struct RawBusinesses {
    #[serde(default, rename = "noAuction")]
    no_auction: BizNoAuction,
    #[serde(default, rename = "onAuction")]
    on_auction: Vec<RawPropObj>,
}

#[derive(Debug, Clone, Deserialize)]
struct RawMapResponse {
    #[serde(default, rename = "stateSeason")]
    state_season: Option<i32>,
    houses: Option<RawHouses>,
    businesses: Option<RawBusinesses>,
}

#[derive(Debug, Clone)]
struct ParsedServerMap {
    fetched_at: Instant,
    season_id: Option<i32>,
    houses_owned: Vec<MonPropItem>,
    houses_state: Vec<MonPropItem>,
    houses_auction: Vec<MonPropItem>,
    biz_owned: Vec<MonPropItem>,
    biz_state: Vec<MonPropItem>,
    biz_auction: Vec<MonPropItem>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SeasonInfo {
    pub server_number: u32,
    pub season_id: Option<i32>,
    pub label: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonPropItem {
    pub id: i64,
    pub api_id: i64,
    pub name: String,
    pub owner: String,
    pub status: String,
    pub au_start_price: u64,
    pub au_min_bet: u64,
    pub au_time_end: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonOwnerGroup {
    pub owner: String,
    pub items: Vec<MonPropItem>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonServerBlock {
    pub server_number: u32,
    pub server_label: String,
    pub houses: Vec<MonPropItem>,
    pub businesses: Vec<MonPropItem>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitoringSearchRequest {
    pub server_number: u32,
    /// "all" | "house" | "business"
    pub prop_type: String,
    /// "owner" | "range" | "count" | "all"
    pub criterion: String,
    #[serde(default)]
    pub nickname: String,
    #[serde(default)]
    pub all_servers: bool,
    #[serde(default)]
    pub range_from: i64,
    #[serde(default)]
    pub range_to: i64,
    #[serde(default)]
    pub count_target: usize,
    #[serde(default)]
    pub count_use_range: bool,
    #[serde(default)]
    pub count_range_from: i64,
    #[serde(default)]
    pub count_range_to: i64,
    #[serde(default)]
    pub count_exact: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitoringSearchResult {
    pub criterion: String,
    pub all_servers: bool,
    pub houses: Vec<MonPropItem>,
    pub businesses: Vec<MonPropItem>,
    pub grouped_houses: Vec<MonOwnerGroup>,
    pub grouped_businesses: Vec<MonOwnerGroup>,
    pub server_blocks: Vec<MonServerBlock>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PropertyIdRequest {
    /// "house" | "business"
    pub prop_type: String,
    pub prop_id: i64,
    pub server_number: u32,
    pub all_servers: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PropertyIdEntry {
    pub server_number: u32,
    pub server_label: String,
    pub prop_type: String,
    pub item: MonPropItem,
}

pub fn season_label(season_id: Option<i32>) -> String {
    match season_id {
        Some(0) => "По инфе".to_string(),
        Some(1) => "Скорострелы".to_string(),
        Some(2) => "Автогонки".to_string(),
        Some(3) => "По новому".to_string(),
        Some(4) => "Мотогонки".to_string(),
        Some(other) => format!("Сезон {other}"),
        None => "Нет данных".to_string(),
    }
}

fn server_label_by_num(num: u32) -> String {
    if let Some((_, name, _)) = ARIZONA_SERVERS_STATIC.iter().find(|(n, _, _)| *n == num) {
        format!("{num:02} · {name}")
    } else {
        format!("#{num:02}")
    }
}

fn map_cache() -> &'static Mutex<HashMap<u32, Arc<ParsedServerMap>>> {
    static CACHE: OnceLock<Mutex<HashMap<u32, Arc<ParsedServerMap>>>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn http_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .no_proxy()
        .timeout(Duration::from_secs(15))
        .user_agent("ArizonaLauncherByKutuzov/1.3")
        .build()
        .map_err(|e| format!("Ошибка HTTP-клиента: {e}"))
}

fn to_prop_item(raw: &RawPropObj, status: &str) -> MonPropItem {
    MonPropItem {
        id: (raw.id - 1).max(0),
        api_id: raw.id,
        name: raw.name.clone().unwrap_or_default().trim().to_string(),
        owner: raw.owner.clone().unwrap_or_default().trim().to_string(),
        status: status.to_string(),
        au_start_price: raw.au_start_price.unwrap_or(0),
        au_min_bet: raw.au_min_bet.unwrap_or(0),
        au_time_end: raw.au_time_end.unwrap_or(0),
    }
}

fn parse_raw_map(raw: RawMapResponse) -> ParsedServerMap {
    let mut houses_owned = Vec::new();
    let mut houses_state = Vec::new();
    let mut houses_auction = Vec::new();
    let mut biz_owned = Vec::new();
    let mut biz_state = Vec::new();
    let mut biz_auction = Vec::new();

    if let Some(houses) = raw.houses {
        for h in &houses.has_owner {
            let item = to_prop_item(h, "owned");
            if item.owner.is_empty() || item.owner.eq_ignore_ascii_case("The State") {
                houses_state.push(to_prop_item(h, "state"));
            } else {
                houses_owned.push(item);
            }
        }
        for h in &houses.no_owner {
            houses_state.push(to_prop_item(h, "state"));
        }
        for h in &houses.on_auction {
            let item = to_prop_item(h, "auction");
            if !item.owner.is_empty() && !item.owner.eq_ignore_ascii_case("The State") {
                houses_owned.push(to_prop_item(h, "owned"));
            }
            houses_auction.push(item);
        }
    }

    if let Some(businesses) = raw.businesses {
        for b in businesses.no_auction.all_items() {
            let owner = b.owner.as_deref().unwrap_or("").trim();
            if owner.is_empty() || owner.eq_ignore_ascii_case("The State") {
                if !STPROP_EXCLUDE_IDS.contains(&b.id) {
                    biz_state.push(to_prop_item(&b, "state"));
                }
            } else {
                biz_owned.push(to_prop_item(&b, "owned"));
            }
        }
        for b in &businesses.on_auction {
            let item = to_prop_item(b, "auction");
            if !item.owner.is_empty() && !item.owner.eq_ignore_ascii_case("The State") {
                biz_owned.push(to_prop_item(b, "owned"));
            }
            biz_auction.push(item);
        }
    }

    houses_owned.sort_by_key(|x| x.api_id);
    houses_state.sort_by_key(|x| x.api_id);
    houses_auction.sort_by_key(|x| x.api_id);
    biz_owned.sort_by_key(|x| x.api_id);
    biz_state.sort_by_key(|x| x.api_id);
    biz_auction.sort_by_key(|x| x.api_id);

    ParsedServerMap {
        fetched_at: Instant::now(),
        season_id: raw.state_season,
        houses_owned,
        houses_state,
        houses_auction,
        biz_owned,
        biz_state,
        biz_auction,
    }
}

async fn get_server_map(
    client: &reqwest::Client,
    server_number: u32,
) -> Result<Arc<ParsedServerMap>, String> {
    if let Ok(guard) = map_cache().lock() {
        if let Some(cached) = guard.get(&server_number) {
            if cached.fetched_at.elapsed() < CACHE_TTL {
                return Ok(Arc::clone(cached));
            }
        }
    }

    let url = format!("{MAP_API_BASE}/{server_number}");
    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("Ошибка запроса карты сервера #{server_number}: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!(
            "API карты сервера #{server_number} вернул статус {}",
            resp.status()
        ));
    }
    let raw = resp
        .json::<RawMapResponse>()
        .await
        .map_err(|e| format!("Ошибка разбора карты сервера #{server_number}: {e}"))?;
    let parsed = Arc::new(parse_raw_map(raw));

    if let Ok(mut guard) = map_cache().lock() {
        guard.insert(server_number, Arc::clone(&parsed));
    }

    Ok(parsed)
}

async fn fetch_all_server_maps(client: &reqwest::Client) -> Vec<(u32, Arc<ParsedServerMap>)> {
    let sem = Arc::new(tokio::sync::Semaphore::new(6));
    let mut handles = Vec::new();
    for &(srv_num, _, _) in ARIZONA_SERVERS_STATIC {
        let c = client.clone();
        let s = Arc::clone(&sem);
        handles.push(tokio::spawn(async move {
            let _permit = s.acquire().await.ok()?;
            let map = get_server_map(&c, srv_num).await.ok()?;
            Some((srv_num, map))
        }));
    }

    let mut out = Vec::new();
    for h in handles {
        if let Ok(Some(pair)) = h.await {
            out.push(pair);
        }
    }
    out.sort_by_key(|(num, _)| *num);
    out
}

fn group_by_owner(
    items: &[MonPropItem],
    count_target: usize,
    use_range: bool,
    rfrom: i64,
    rto: i64,
    exact_total: bool,
) -> Vec<MonOwnerGroup> {
    let mut all_by_owner: BTreeMap<String, Vec<MonPropItem>> = BTreeMap::new();
    for it in items {
        if it.owner.is_empty() {
            continue;
        }
        all_by_owner
            .entry(it.owner.clone())
            .or_default()
            .push(it.clone());
    }

    let mut out = Vec::new();
    for (owner, full_list) in all_by_owner {
        if use_range {
            let in_range_count = full_list
                .iter()
                .filter(|x| x.id >= rfrom && x.id <= rto)
                .count();
            if in_range_count == count_target && (!exact_total || full_list.len() == count_target) {
                out.push(MonOwnerGroup {
                    owner,
                    items: full_list,
                });
            }
        } else if full_list.len() == count_target {
            out.push(MonOwnerGroup {
                owner,
                items: full_list,
            });
        }
    }
    out
}

#[tauri::command]
pub async fn fetch_server_season(server_number: u32) -> Result<SeasonInfo, String> {
    if server_number == 0 || server_number > 99 {
        return Ok(SeasonInfo {
            server_number,
            season_id: None,
            label: "Нет данных".to_string(),
        });
    }
    let client = http_client()?;
    let map = get_server_map(&client, server_number).await?;
    Ok(SeasonInfo {
        server_number,
        season_id: map.season_id,
        label: season_label(map.season_id),
    })
}

#[tauri::command]
pub async fn search_monitoring(
    request: MonitoringSearchRequest,
) -> Result<MonitoringSearchResult, String> {
    if request.criterion == "range" && request.range_from > request.range_to {
        return Err("Начало диапазона ID больше конца.".to_string());
    }
    if request.criterion == "owner" && request.nickname.trim().is_empty() {
        return Err("Введите никнейм владельца для поиска.".to_string());
    }

    let client = http_client()?;
    let want_h = request.prop_type != "business";
    let want_b = request.prop_type != "house";
    let nick_low = request.nickname.trim().to_lowercase();

    if request.criterion == "owner" && request.all_servers {
        let all_maps = fetch_all_server_maps(&client).await;
        let mut server_blocks = Vec::new();
        let mut flat_h = Vec::new();
        let mut flat_b = Vec::new();

        for (srv_num, map) in all_maps {
            let fh: Vec<MonPropItem> = if want_h {
                map.houses_owned
                    .iter()
                    .filter(|h| h.owner.to_lowercase() == nick_low)
                    .cloned()
                    .collect()
            } else {
                Vec::new()
            };
            let fb: Vec<MonPropItem> = if want_b {
                map.biz_owned
                    .iter()
                    .filter(|b| b.owner.to_lowercase() == nick_low)
                    .cloned()
                    .collect()
            } else {
                Vec::new()
            };
            if !fh.is_empty() || !fb.is_empty() {
                flat_h.extend(fh.iter().cloned());
                flat_b.extend(fb.iter().cloned());
                server_blocks.push(MonServerBlock {
                    server_number: srv_num,
                    server_label: server_label_by_num(srv_num),
                    houses: fh,
                    businesses: fb,
                });
            }
        }

        return Ok(MonitoringSearchResult {
            criterion: request.criterion,
            all_servers: true,
            houses: flat_h,
            businesses: flat_b,
            grouped_houses: Vec::new(),
            grouped_businesses: Vec::new(),
            server_blocks,
        });
    }

    let map = get_server_map(&client, request.server_number).await?;
    let mut houses = Vec::new();
    let mut businesses = Vec::new();
    let mut grouped_houses = Vec::new();
    let mut grouped_businesses = Vec::new();

    match request.criterion.as_str() {
        "owner" => {
            if want_h {
                houses = map
                    .houses_owned
                    .iter()
                    .filter(|h| h.owner.to_lowercase() == nick_low)
                    .cloned()
                    .collect();
            }
            if want_b {
                businesses = map
                    .biz_owned
                    .iter()
                    .filter(|b| b.owner.to_lowercase() == nick_low)
                    .cloned()
                    .collect();
            }
        }
        "range" => {
            if want_h {
                houses = map
                    .houses_owned
                    .iter()
                    .filter(|h| h.id >= request.range_from && h.id <= request.range_to)
                    .cloned()
                    .collect();
            }
            if want_b {
                businesses = map
                    .biz_owned
                    .iter()
                    .filter(|b| b.id >= request.range_from && b.id <= request.range_to)
                    .cloned()
                    .collect();
            }
        }
        "count" => {
            let target = request.count_target.max(1);
            if want_h {
                grouped_houses = group_by_owner(
                    &map.houses_owned,
                    target,
                    request.count_use_range,
                    request.count_range_from,
                    request.count_range_to,
                    request.count_exact,
                );
            }
            if want_b {
                grouped_businesses = group_by_owner(
                    &map.biz_owned,
                    target,
                    request.count_use_range,
                    request.count_range_from,
                    request.count_range_to,
                    request.count_exact,
                );
            }
        }
        _ => {
            if want_h {
                houses = map.houses_owned.clone();
            }
            if want_b {
                businesses = map.biz_owned.clone();
            }
        }
    }

    Ok(MonitoringSearchResult {
        criterion: request.criterion,
        all_servers: false,
        houses,
        businesses,
        grouped_houses,
        grouped_businesses,
        server_blocks: Vec::new(),
    })
}

#[tauri::command]
pub async fn fetch_special_properties(mode: String) -> Result<Vec<MonServerBlock>, String> {
    let client = http_client()?;
    let all_maps = fetch_all_server_maps(&client).await;
    let is_auction = mode == "auction";

    let mut out = Vec::new();
    for (srv_num, map) in all_maps {
        let houses = if is_auction {
            map.houses_auction.clone()
        } else {
            map.houses_state.clone()
        };
        let businesses = if is_auction {
            map.biz_auction.clone()
        } else {
            map.biz_state.clone()
        };
        if !houses.is_empty() || !businesses.is_empty() {
            out.push(MonServerBlock {
                server_number: srv_num,
                server_label: server_label_by_num(srv_num),
                houses,
                businesses,
            });
        }
    }
    Ok(out)
}

fn find_by_api_id(map: &ParsedServerMap, prop_type: &str, api_id: i64) -> Option<MonPropItem> {
    if prop_type == "house" {
        if let Some(h) = map.houses_state.iter().find(|x| x.api_id == api_id) {
            return Some(h.clone());
        }
        if let Some(h) = map.houses_auction.iter().find(|x| x.api_id == api_id) {
            return Some(h.clone());
        }
        map.houses_owned
            .iter()
            .find(|x| x.api_id == api_id)
            .cloned()
    } else {
        if let Some(b) = map.biz_state.iter().find(|x| x.api_id == api_id) {
            return Some(b.clone());
        }
        if let Some(b) = map.biz_auction.iter().find(|x| x.api_id == api_id) {
            return Some(b.clone());
        }
        map.biz_owned.iter().find(|x| x.api_id == api_id).cloned()
    }
}

#[tauri::command]
pub async fn search_property_by_id(
    request: PropertyIdRequest,
) -> Result<Vec<PropertyIdEntry>, String> {
    if request.prop_id < 0 {
        return Err("Введите корректный ID имущества.".to_string());
    }
    let target_api_id = request.prop_id + 1;
    let client = http_client()?;

    let mut out = Vec::new();
    if request.all_servers {
        let all_maps = fetch_all_server_maps(&client).await;
        for (srv_num, map) in all_maps {
            if let Some(item) = find_by_api_id(&map, &request.prop_type, target_api_id) {
                out.push(PropertyIdEntry {
                    server_number: srv_num,
                    server_label: server_label_by_num(srv_num),
                    prop_type: request.prop_type.clone(),
                    item,
                });
            }
        }
    } else {
        let map = get_server_map(&client, request.server_number).await?;
        if let Some(item) = find_by_api_id(&map, &request.prop_type, target_api_id) {
            out.push(PropertyIdEntry {
                server_number: request.server_number,
                server_label: server_label_by_num(request.server_number),
                prop_type: request.prop_type,
                item,
            });
        }
    }

    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_map_response_and_excludes_state_biz_ids() {
        let sample = r#"{
            "stateSeason": 3,
            "houses": {
                "hasOwner": [{"id": 11, "name": "Villa", "owner": "Zukan_Kutuzov"}],
                "noOwner": [{"id": 22, "name": ""}],
                "onAuction": [{"id": 33, "name": "Lot", "owner": "Seller", "auStartPrice": 500000, "auMinBet": 10000, "auTimeEnd": 1900000000}]
            },
            "businesses": {
                "noAuction": {
                    "0": [
                        {"id": 161, "name": "Excluded", "owner": "The State"},
                        {"id": 45, "name": "24/7", "owner": "The State"},
                        {"id": 46, "name": "Ammu", "owner": "Zukan_Kutuzov"}
                    ]
                },
                "onAuction": []
            }
        }"#;
        let raw: RawMapResponse = serde_json::from_str(sample).expect("parse sample map");
        let parsed = parse_raw_map(raw);
        assert_eq!(parsed.season_id, Some(3));
        assert_eq!(season_label(parsed.season_id), "По новому");
        assert_eq!(parsed.houses_owned.len(), 2);
        assert_eq!(parsed.houses_owned[0].id, 10);
        assert_eq!(parsed.houses_state.len(), 1);
        assert_eq!(parsed.houses_state[0].id, 21);
        assert_eq!(parsed.biz_state.len(), 1);
        assert_eq!(parsed.biz_state[0].api_id, 45);
        assert_eq!(parsed.biz_owned.len(), 1);
        assert_eq!(parsed.biz_owned[0].id, 45);
    }
}
