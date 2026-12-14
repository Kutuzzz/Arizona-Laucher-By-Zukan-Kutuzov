use crate::monitoring::ARIZONA_SERVERS_STATIC;
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::time::{Duration, Instant};
use tokio::net::{lookup_host, TcpStream, UdpSocket};

pub fn build_samp_query_packet(ip: Ipv4Addr, port: u16, opcode: u8) -> Vec<u8> {
    let mut pkt = Vec::with_capacity(15);
    pkt.extend_from_slice(b"SAMP");
    pkt.extend_from_slice(&ip.octets());
    pkt.extend_from_slice(&port.to_le_bytes());
    pkt.push(opcode);
    if opcode == b'p' {
        pkt.extend_from_slice(b"KUTZ");
    }
    pkt
}

pub fn lookup_static_ip_by_hostname(host: &str) -> Option<Ipv4Addr> {
    let low = host.trim().to_ascii_lowercase();
    if low.starts_with("vc.") || low.contains("vicecity") {
        return "80.66.82.147".parse().ok();
    }
    let prefix = low.split('.').next()?.replace(['-', '_', ' '], "");
    ARIZONA_SERVERS_STATIC
        .iter()
        .find(|(_, name, _)| name.to_ascii_lowercase().replace(['-', '_', ' '], "") == prefix)
        .and_then(|(_, _, ip)| ip.parse().ok())
}

async fn resolve_server_ipv4(host: &str, port: u16) -> Option<Ipv4Addr> {
    let clean = host.trim();
    if let Ok(ip) = clean.parse::<Ipv4Addr>() {
        return Some(ip);
    }
    if let Ok(Ok(addrs)) =
        tokio::time::timeout(Duration::from_secs(3), lookup_host((clean, port))).await
    {
        for addr in addrs {
            if let SocketAddr::V4(v4) = addr {
                return Some(*v4.ip());
            }
        }
    }
    lookup_static_ip_by_hostname(clean)
}

#[tauri::command]
pub async fn ping_server(ip: String, port: u16) -> Result<Option<u32>, String> {
    let Some(parsed_ip) = resolve_server_ipv4(&ip, port).await else {
        return Ok(None);
    };
    let target = SocketAddr::new(IpAddr::V4(parsed_ip), port);

    // 1. Authentic SA:MP UDP 'p' ping (up to 3 probes, best RTT)
    if let Ok(sock) = UdpSocket::bind("0.0.0.0:0").await {
        let pkt_p = build_samp_query_packet(parsed_ip, port, b'p');
        let mut best_ms: Option<u32> = None;
        let mut buf = [0u8; 64];

        for _ in 0..3 {
            let t0 = Instant::now();
            if sock.send_to(&pkt_p, target).await.is_ok() {
                if let Ok(Ok((len, _))) =
                    tokio::time::timeout(Duration::from_millis(700), sock.recv_from(&mut buf)).await
                {
                    if len >= 11 && &buf[..4] == b"SAMP" {
                        let ms = t0.elapsed().as_millis().max(1) as u32;
                        best_ms = Some(best_ms.map_or(ms, |prev| prev.min(ms)));
                    }
                }
            }
        }
        if best_ms.is_some() {
            return Ok(best_ms);
        }

        // 2. SA:MP UDP 'i' info query fallback
        let pkt_i = build_samp_query_packet(parsed_ip, port, b'i');
        let mut info_buf = [0u8; 512];
        let t0 = Instant::now();
        if sock.send_to(&pkt_i, target).await.is_ok() {
            if let Ok(Ok((len, _))) =
                tokio::time::timeout(Duration::from_millis(750), sock.recv_from(&mut info_buf))
                    .await
            {
                if len >= 11 && &info_buf[..4] == b"SAMP" {
                    return Ok(Some(t0.elapsed().as_millis().max(1) as u32));
                }
            }
        }
    }

    // 3. TCP connect RTT fallback when SA:MP UDP query is filtered by DDoS shield
    for tcp_port in [80u16, 443u16, port] {
        let tcp_target = SocketAddr::new(IpAddr::V4(parsed_ip), tcp_port);
        let t0 = Instant::now();
        if let Ok(Ok(_)) =
            tokio::time::timeout(Duration::from_millis(1100), TcpStream::connect(tcp_target)).await
        {
            return Ok(Some(t0.elapsed().as_millis().max(1) as u32));
        }
    }

    Ok(None)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_valid_samp_udp_ping_packet() {
        let pkt = build_samp_query_packet(Ipv4Addr::new(185, 169, 134, 61), 7777, b'p');
        assert_eq!(pkt.len(), 15);
        assert_eq!(&pkt[0..4], b"SAMP");
        assert_eq!(&pkt[4..8], &[185, 169, 134, 61]);
        assert_eq!(u16::from_le_bytes([pkt[8], pkt[9]]), 7777);
        assert_eq!(pkt[10], b'p');
        assert_eq!(&pkt[11..15], b"KUTZ");
    }

    #[test]
    fn resolves_static_ip_from_arizona_hostnames() {
        assert_eq!(
            lookup_static_ip_by_hostname("redrock.arizona-rp.com"),
            Some(Ipv4Addr::new(185, 169, 134, 61))
        );
        assert_eq!(
            lookup_static_ip_by_hostname("casagrande.arizona-rp.com"),
            Some(Ipv4Addr::new(80, 66, 82, 188))
        );
        assert_eq!(
            lookup_static_ip_by_hostname("phoenix.arizona-rp.com"),
            Some(Ipv4Addr::new(185, 169, 134, 3))
        );
    }
}
