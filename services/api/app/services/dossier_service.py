from dataclasses import asdict
from datetime import datetime, timezone
import hashlib
import json

import fitz  # PyMuPDF

from app.core.config import settings


def compute_dossier_hash(dossier: dict) -> str:
    canonical = json.dumps(dossier, sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def render_dossier_pdf(dossier: dict) -> bytes:
    """Render a clean, printable Regulatory UBO Dossier PDF with SHA-256 audit seal."""
    doc = fitz.open()
    page = doc.new_page()
    ent = dossier["entity"]
    lines = [
        f"{settings.PLATFORM_NAME} - CONTINUOUS ULTIMATE BENEFICIAL OWNERSHIP REGISTRY",
        "REGULATORY COMPLIANCE DOSSIER",
        f"Generated At: {dossier['generated_at']}",
        f"Dossier SHA-256: {dossier['dossier_sha256']}",
        "-" * 72,
        f"Entity Name: {ent['legal_name']}",
        f"Entity ID: {ent['id']}",
        f"Type / Jurisdiction: {ent['entity_type']} / {ent['jurisdiction_code']}",
        f"LEI: {ent.get('lei_code') or 'N/A'} | Status: {ent['status']}",
        f"Risk Tier: {ent['risk_tier']} | Shell Score: {ent['shell_score']}/100",
        "-" * 72,
        f"Resolved UBOs ({len(dossier['ubos'])}):",
    ]
    for u in dossier["ubos"][:12]:
        lines.append(
            f"  - {u['label']}: {u['effective_ownership_pct']}% equity | {u['determination_basis']} | UBO={u['qualifies_as_ubo']}"
        )
    lines.append("-" * 72)
    lines.append(f"Triggered Shell Heuristics ({len(dossier['triggered_flags'])}):")
    for f in dossier["triggered_flags"][:12]:
        lines.append(f"  - [{f['code']}] {f['title']} (+{f['weight']}) [{f['severity']}]")
    lines.append("-" * 72)
    audit = dossier["audit_chain"]
    lines.append(
        f"Audit Chain Integrity: VALID={audit['chain_valid']} (Entries Checked: {audit['entries_checked']})"
    )

    page.insert_text((48, 56), "\n".join(lines), fontsize=10, fontname="helv")
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


def build_dossier_payload(
    *,
    entity_dict: dict,
    policy_version: int | None,
    solver_res,
    heuristics,
    cases: list[dict],
    audit_valid: bool,
    audit_count: int,
) -> dict:
    core = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "entity": entity_dict,
        "policy_version": policy_version,
        "ubos": [asdict(u) for u in solver_res.ubos],
        "circular_sccs_detected": solver_res.circular_sccs_detected,
        "singular_loop_detected": solver_res.singular_loop_detected,
        "triggered_flags": [asdict(f) for f in heuristics.triggered_flags],
        "verification_cases": cases,
        "audit_chain": {"chain_valid": audit_valid, "entries_checked": audit_count},
    }
    core["dossier_sha256"] = compute_dossier_hash(core)
    return core
