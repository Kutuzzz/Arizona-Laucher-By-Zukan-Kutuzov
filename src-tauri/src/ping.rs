use std::net::Ipv4Addr;
use std::time::{Duration, Instant};
use tokio::net::{TcpStream, UdpSocket};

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

#[tauri::command]
pub async fn ping_server(ip: String, port: u16) -> Result<Option<u32>, String> {
    let parsed_ip: Ipv4Addr = ip
        .trim()
        .parse()
        .map_err(|_| format!("Некорректный IP сервера: {ip}"))?;
    let target = format!("{parsed_ip}:{port}");

    if let Ok(sock) = UdpSocket::bind("0.0.0.0:0").await {
        let pkt_p = build_samp_query_packet(parsed_ip, port, b'p');
        let mut best_ms: Option<u32> = None;
        let mut buf = [0u8; 64];

        for _ in 0..3 {
            let t0 = Instant::now();
            if sock.send_to(&pkt_p, &target).await.is_ok() {
                if let Ok(Ok((len, _))) =
                    tokio::time::timeout(Duration::from_millis(950), sock.recv_from(&mut buf)).await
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

        let pkt_i = build_samp_query_packet(parsed_ip, port, b'i');
        let mut info_buf = [0u8; 512];
        let t0 = Instant::now();
        if sock.send_to(&pkt_i, &target).await.is_ok() {
            if let Ok(Ok((len, _))) =
                tokio::time::timeout(Duration::from_millis(950), sock.recv_from(&mut info_buf))
                    .await
            {
                if len >= 11 && &info_buf[..4] == b"SAMP" {
                    return Ok(Some(t0.elapsed().as_millis().max(1) as u32));
                }
            }
        }
    }

    // Fallback: measure TCP RTT to port 80 if UDP SA:MP query is filtered by DDoS shield
    let t0 = Instant::now();
    if let Ok(Ok(_)) = tokio::time::timeout(
        Duration::from_millis(1200),
        TcpStream::connect(format!("{parsed_ip}:80")),
    )
    .await
    {
        return Ok(Some(t0.elapsed().as_millis().max(1) as u32));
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
}
