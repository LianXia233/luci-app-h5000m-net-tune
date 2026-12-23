use crate::model::{IrqEntry, IrqRule};
use regex::Regex;
use std::collections::BTreeMap;
use tokio::task::JoinSet;

pub fn unix_time() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

pub fn cpu_count() -> usize {
    if let Ok(s) = std::fs::read_to_string("/sys/devices/system/cpu/possible") {
        if let Some(set) = crate::config::cpulist_to_set(s.trim()) {
            if !set.is_empty() {
                return set.len();
            }
        }
    }
    std::fs::read_to_string("/proc/cpuinfo")
        .map(|t| t.lines().filter(|l| l.starts_with("processor")).count().max(1))
        .unwrap_or(1)
}

pub fn cpu_model() -> String {
    std::fs::read_to_string("/proc/cpuinfo")
        .ok()
        .and_then(|t| {
            t.lines()
                .find(|l| l.contains("model name"))
                .and_then(|l| l.split_once(':'))
                .map(|(_, v)| v.trim().to_string())
        })
        .unwrap_or_else(|| "unknown".into())
}

pub async fn read_proc_interrupts() -> String {
    tokio::fs::read_to_string("/proc/interrupts")
        .await
        .unwrap_or_default()
}

pub struct RawIrq {
    pub irq: u32,
    pub raw: String,
    pub desc: String,
    pub counts: Vec<u64>,
}

/// Parse numeric IRQ rows from /proc/interrupts (skips IPI*/Err rows).
pub fn parse_interrupts(text: &str) -> Vec<RawIrq> {
    let mut map: BTreeMap<u32, RawIrq> = BTreeMap::new();
    for line in text.lines() {
        let Some((head, tail)) = line.split_once(':') else {
            continue;
        };
        let head = head.trim();
        if head.is_empty() || !head.bytes().all(|b| b.is_ascii_digit()) {
            continue;
        }
        let Ok(irq) = head.parse::<u32>() else {
            continue;
        };
        let mut counts = Vec::new();
        let mut rest_idx = None;
        for (i, tok) in tail.split_whitespace().enumerate() {
            if i < 64 {
                if let Ok(n) = tok.parse::<u64>() {
                    counts.push(n);
                    continue;
                }
            }
            rest_idx = Some(i);
            break;
        }
        let desc = if let Some(idx) = rest_idx {
            let pos = tail.split_whitespace().nth(idx).and_then(|needle| tail.find(needle));
            pos.map(|p| tail[p..].trim().to_string()).unwrap_or_default()
        } else {
            String::new()
        };
        map.insert(
            irq,
            RawIrq {
                irq,
                raw: line.trim_end().to_string(),
                desc,
                counts,
            },
        );
    }
    map.into_values().collect()
}

async fn read_irq_file(irq: u32, name: &str) -> String {
    let p = format!("/proc/irq/{irq}/{name}");
    tokio::fs::read_to_string(p)
        .await
        .map(|s| s.trim().to_string())
        .unwrap_or_default()
}

pub async fn collect_irqs(rules: &[IrqRule]) -> Vec<IrqEntry> {
    let text = read_proc_interrupts().await;
    let raw_irqs = parse_interrupts(&text);
    let mut join = JoinSet::new();
    for r in raw_irqs {
        join.spawn(async move {
            let (affinity, affinity_list, effective_affinity, effective_affinity_list) = tokio::join!(
                read_irq_file(r.irq, "smp_affinity"),
                read_irq_file(r.irq, "smp_affinity_list"),
                read_irq_file(r.irq, "effective_affinity"),
                read_irq_file(r.irq, "effective_affinity_list"),
            );
            (r, affinity, affinity_list, effective_affinity, effective_affinity_list)
        });
    }
    let mut entries = Vec::new();
    while let Some(Ok((r, affinity, affinity_list, eff, eff_list))) = join.join_next().await {
        entries.push(IrqEntry {
            irq: r.irq,
            raw: r.raw,
            desc: r.desc,
            counts: r.counts,
            affinity,
            affinity_list,
            effective_affinity: eff,
            effective_affinity_list: eff_list,
            matched_rules: Vec::new(),
        });
    }
    entries.sort_by_key(|e| e.irq);
    for e in entries.iter_mut() {
        for r in rules.iter().filter(|r| r.enabled) {
            let matched = Regex::new(&r.pattern)
                .map(|re| re.is_match(&e.raw))
                .unwrap_or_else(|_| e.raw.contains(&r.pattern));
            if matched {
                e.matched_rules.push(if r.label.is_empty() { r.pattern.clone() } else { r.label.clone() });
            }
        }
    }
    entries
}

/// Write target cpulist to smp_affinity_list (same target file as echo ... > smp_affinity_list),
/// then read back smp_affinity_list and effective_affinity_list for verification.
pub async fn write_and_verify(irq: u32, target_cpus: &str) -> crate::model::IrqWriteResult {
    let target = target_cpus.trim();
    let path = format!("/proc/irq/{irq}/smp_affinity_list");
    let write_res = tokio::fs::write(&path, format!("{target}\n").as_bytes()).await;
    let write_ok = write_res.is_ok();
    let error = match &write_res {
        Ok(_) => String::new(),
        Err(e) => e.to_string(),
    };
    let smp_affinity_list = read_irq_file(irq, "smp_affinity_list").await;
    let effective_affinity_list = read_irq_file(irq, "effective_affinity_list").await;
    let target_set = crate::config::cpulist_to_set(target);
    let affinity_match = match &target_set {
        Some(ts) => crate::config::cpulist_to_set(&smp_affinity_list).as_ref() == Some(ts),
        None => false,
    };
    let effective_match = match &target_set {
        Some(ts) => crate::config::cpulist_to_set(&effective_affinity_list).as_ref() == Some(ts),
        None => false,
    };
    crate::model::IrqWriteResult {
        irq,
        target_cpus: target.to_string(),
        write_ok,
        affinity_match,
        effective_match,
        smp_affinity_list,
        effective_affinity_list,
        error,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_real_interrupts_sample() {
        let sample = "           CPU0       CPU1       CPU2       CPU3       \n\
                         \x20 11:    1387498    1039415    1025258    1142620    GICv3  30 Level     arch_timer\n\
                         \x20 67:       1611          0          0       2857    GICv3 229 Level     15100000.ethernet\n\
                         \x20 80:    2105154          0          0          0 MTK3-PCI-MSI-0000:01:00.0   0 Edge      mt7996e\n\
                         IPI0:     58100      99012      51411      71025       Rescheduling interrupts\n\
                         Err:          0\n";
        let list = parse_interrupts(sample);
        assert_eq!(list.len(), 3);
        assert_eq!(list[0].irq, 11);
        assert_eq!(list[0].counts, vec![1387498, 1039415, 1025258, 1142620]);
        assert_eq!(list[1].desc, "GICv3 229 Level     15100000.ethernet");
        assert!(list[2].raw.contains("mt7996e"));
        assert_eq!(list[2].irq, 80);
    }
}
