from __future__ import annotations
import re
from typing import Any
from fastapi import HTTPException, status
from config import utc_now
from firebase_client import db
from models import CreateDecisionRequest

_TEAM_PALETTE = [
    "#06B6D4",
    "#10B981",
    "#F59E0B",
    "#38BDF8",
    "#F472B6",
    "#A78BFA",
    "#34D399",
    "#818CF8",
]


def _enrich_team(doc_id: str, raw: dict[str, Any], index: int = 0) -> dict[str, Any]:
    name = str(raw.get("name") or doc_id)
    lead = str(raw.get("lead") or "Team Lead")
    lead_parts = [p for p in lead.split() if p]
    initials = raw.get("initials") or (
        "".join(p[0] for p in lead_parts[:2]).upper() if lead_parts else "TL"
    )
    short_code = raw.get("shortCode") or re.sub(r"[^A-Za-z]", "", name)[:3].upper() or "TM"
    return {
        **raw,
        "teamId": doc_id,
        "name": name,
        "shortCode": short_code,
        "lead": lead,
        "leadTitle": raw.get("leadTitle") or "Team Lead",
        "initials": initials,
        "sla": raw.get("sla") or "99.95% · Standard SLA",
        "headcount": int(raw.get("headcount") or 18),
        "color": raw.get("color") or _TEAM_PALETTE[index % len(_TEAM_PALETTE)],
        "dependencies": list(raw.get("dependencies") or []),
        "confidentialFields": list(raw.get("confidentialFields") or []),
    }


def _enrich_node(doc_id: str, raw: dict[str, Any]) -> dict[str, Any]:
    consequence = str(raw.get("consequence") or "")
    action_item = str(raw.get("actionItem") or "")
    reversal_step = str(raw.get("reversalStep") or "")
    node_status = str(raw.get("status") or "pending")
    visibility = str(raw.get("visibility") or "org_wide")
    target_team_id = str(raw.get("targetTeamId") or "")

    tasks = raw.get("tasks")
    if not isinstance(tasks, list) or len(tasks) == 0:
        is_done = node_status == "completed"
        tasks = [
            {
                "id": "t1",
                "label": action_item or f"Validate {target_team_id} readiness gate",
                "done": is_done,
            },
            {
                "id": "t2",
                "label": "Confirm SLA telemetry & rollback check",
                "done": is_done,
            },
        ]

    playbook = raw.get("reversalPlaybook")
    if not isinstance(playbook, list) or len(playbook) == 0:
        split_steps = [
            s.strip() for s in re.split(r"\d+\.\s+", reversal_step) if s.strip()
        ]
        playbook = split_steps or ([reversal_step] if reversal_step else [])

    default_sla = (
        "COMPLETED"
        if node_status == "completed"
        else "ROLLBACK ACTIVE"
        if node_status == "reversed"
        else "T-07d"
        if node_status == "active"
        else "AWAITING GATE"
    )

    return {
        **raw,
        "nodeId": doc_id,
        "tasks": tasks,
        "redactedConsequence": raw.get("redactedConsequence")
        or (
            f"[REDACTED — NEED-TO-KNOW SCOPE] Downstream operational impact logged for {target_team_id}."
            if visibility == "need_to_know"
            else consequence
        ),
        "slaCountdown": raw.get("slaCountdown") or default_sla,
        "acknowledged": bool(raw.get("acknowledged", False)),
        "blocked": bool(raw.get("blocked", False)),
        "reversalPlaybook": playbook,
    }


def _enrich_decision(doc_id: str, raw: dict[str, Any]) -> dict[str, Any]:
    is_conf = bool(raw.get("isConfidential", False))
    score = int(raw.get("blastRadiusScore") or (86 if is_conf else 76))
    status_val = str(raw.get("status") or "draft")
    label_suffix = (
        "Active Rollback"
        if status_val == "reversed"
        else "Critical Scope"
        if score >= 85
        else "High Impact"
    )
    return {
        **raw,
        "decisionId": doc_id,
        "classification": raw.get("classification")
        or ("CONFIDENTIAL - EXEC/LEGAL ONLY" if is_conf else "SCOPED TEAM"),
        "blastRadiusScore": score,
        "blastRadiusLabel": raw.get("blastRadiusLabel") or f"{score}/100 {label_suffix}",
        "affectedHeadcount": int(raw.get("affectedHeadcount") or 64),
        "financialExposure": raw.get("financialExposure") or "$2.4M Operational Scope",
        "slaExposure": raw.get("slaExposure") or "99.99% Cutover Guardrail",
    }


def _infer_audit_category(action: str, existing: Any = None) -> str:
    if existing in ("approval", "reversal", "execution", "governance"):
        return str(existing)
    upper = action.upper()
    if "REVERSED" in upper or "ROLLBACK" in upper:
        return "reversal"
    if "APPROVED" in upper or "CREATED" in upper or "LAUNCHED" in upper:
        return "approval"
    if "RIPPLE" in upper or "TASK" in upper or "ACK" in upper:
        return "execution"
    return "governance"


def list_teams() -> list[dict[str, Any]]:
    docs = list(db.collection("teams").stream())
    if not docs:
        seed_hackathon_data(
            {"uid": "system_bootstrap", "email": "system@ripple.ai", "role": "admin"}
        )
        docs = list(db.collection("teams").stream())
    return [_enrich_team(doc.id, doc.to_dict() or {}, idx) for idx, doc in enumerate(docs)]


def _serialize_doc(doc_id: str, data: dict[str, Any], id_key: str) -> dict[str, Any]:
    return {**data, id_key: doc_id}


def _record_audit_event(
    action: str,
    actor: dict[str, Any],
    target_id: str,
    summary: str,
    category: str | None = None,
) -> None:
    try:
        db.collection("audit_logs").document().set(
            {
                "action": action,
                "category": _infer_audit_category(action, category),
                "actorUid": actor.get("uid", ""),
                "actorEmail": actor.get("email", ""),
                "actorRole": actor.get("role", "member"),
                "targetId": target_id,
                "summary": summary,
                "timestamp": utc_now(),
            }
        )
    except Exception:
        pass


def list_audit_logs() -> list[dict[str, Any]]:
    docs = list(db.collection("audit_logs").stream())
    items = []
    for doc in docs:
        raw = doc.to_dict() or {}
        items.append(
            {
                **raw,
                "logId": doc.id,
                "category": _infer_audit_category(
                    str(raw.get("action") or ""), raw.get("category")
                ),
            }
        )
    items.sort(key=lambda x: str(x.get("timestamp", "")), reverse=True)
    return items[:100]


def update_team_dependencies(
    team_id: str,
    dependencies: list[str],
    user: dict[str, Any],
) -> dict[str, Any]:
    team_ref = db.collection("teams").document(team_id)
    snap = team_ref.get()
    if not snap.exists:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Team not found",
        )
    cleaned = [d for d in dependencies if d and d != team_id]
    updates = {"dependencies": cleaned, "updatedAt": utc_now()}
    team_ref.update(updates)
    _record_audit_event(
        "TEAM_DEPENDENCIES_UPDATED",
        user,
        team_id,
        f"Updated downstream dependencies for {team_id}",
        category="governance",
    )
    return _enrich_team(team_id, {**(snap.to_dict() or {}), **updates})


def _fetch_decision_nodes(decision_id: str) -> list[tuple[Any, dict[str, Any]]]:
    query = db.collection("ripple_nodes").where("decisionId", "==", decision_id).stream()
    return [(doc.reference, doc.to_dict() or {}) for doc in query]


def create_decision_with_nodes(
    user: dict[str, Any],
    req: CreateDecisionRequest,
) -> dict[str, Any]:
    teams = list_teams()
    team_map = {t["teamId"]: t for t in teams}
    valid_team_ids = set(team_map.keys())

    if valid_team_ids and req.ownerTeamId not in valid_team_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid ownerTeamId: {req.ownerTeamId}",
        )

    if valid_team_ids:
        invalid_targets = [
            node.targetTeamId
            for node in req.nodes
            if node.targetTeamId not in valid_team_ids
        ]
        if invalid_targets:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid targetTeamId(s): {', '.join(sorted(set(invalid_targets)))}",
            )

    now = utc_now()
    blast_score = req.blastRadiusScore or min(
        96, 56 + len(req.nodes) * 6 + (8 if req.isConfidential else 0)
    )
    headcount = sum(
        int(team_map.get(n.targetTeamId, {}).get("headcount", 18)) for n in req.nodes
    ) + int(team_map.get(req.ownerTeamId, {}).get("headcount", 18))
    classification = req.classification or (
        "CONFIDENTIAL - EXEC/LEGAL ONLY" if req.isConfidential else "SCOPED TEAM"
    )

    decision_ref = db.collection("decisions").document()
    decision_data: dict[str, Any] = {
        "title": req.title,
        "summary": req.summary,
        "status": req.status,
        "ownerId": user["uid"],
        "ownerTeamId": req.ownerTeamId,
        "isConfidential": req.isConfidential,
        "classification": classification,
        "blastRadiusScore": blast_score,
        "blastRadiusLabel": f"{blast_score}/100 {'Critical Scope' if blast_score >= 85 else 'High Impact'}",
        "affectedHeadcount": headcount,
        "financialExposure": req.financialExposure or "$2.4M Operational Scope",
        "slaExposure": req.slaExposure or "99.99% Cutover Guardrail",
        "createdAt": now,
        "updatedAt": now,
        "approvedAt": now if req.status == "approved" else None,
        "reversedAt": None,
    }

    node_status = "active" if req.status == "approved" else "pending"
    batch = db.batch()
    batch.set(decision_ref, decision_data)

    created_nodes: list[dict[str, Any]] = []
    for node in req.nodes:
        target_team = team_map.get(node.targetTeamId, {})
        target_name = target_team.get("name", node.targetTeamId)
        target_sla = target_team.get("sla", "SLA")
        node_ref = db.collection("ripple_nodes").document()
        node_data: dict[str, Any] = {
            "decisionId": decision_ref.id,
            "targetTeamId": node.targetTeamId,
            "orderHop": node.orderHop,
            "consequence": node.consequence,
            "redactedConsequence": (
                f"[REDACTED — NEED-TO-KNOW SCOPE] Downstream operational impact logged for {target_name}."
                if node.visibility == "need_to_know"
                else node.consequence
            ),
            "actionItem": node.actionItem,
            "tasks": [
                {
                    "id": "t1",
                    "label": node.actionItem or f"Validate {target_name} readiness gate",
                    "done": False,
                },
                {
                    "id": "t2",
                    "label": f"Confirm {target_sla} telemetry & rollback check",
                    "done": False,
                },
            ],
            "ownerName": node.ownerName,
            "dueDate": node.dueDate,
            "slaCountdown": "T-09d 00h" if req.status == "approved" else "AWAITING GATE",
            "acknowledged": False,
            "blocked": False,
            "visibility": node.visibility,
            "reversalStep": node.reversalStep,
            "status": node_status,
            "createdAt": now,
            "updatedAt": now,
        }
        batch.set(node_ref, node_data)
        created_nodes.append(_enrich_node(node_ref.id, node_data))

    batch.commit()
    _record_audit_event(
        "DECISION_LAUNCHED_LIVE" if req.status == "approved" else "DECISION_CREATED",
        user,
        decision_ref.id,
        f"Published decision '{req.title}' ({req.status})",
        category="approval" if req.status == "approved" else "governance",
    )
    return {
        **_enrich_decision(decision_ref.id, decision_data),
        "nodes": created_nodes,
    }


def _is_node_visible_to_member(node_data: dict[str, Any], user_team_id: str) -> bool:
    return (
        node_data.get("visibility") == "org_wide"
        or node_data.get("targetTeamId") == user_team_id
    )


def get_decision_for_user(decision_id: str, user: dict[str, Any]) -> dict[str, Any]:
    decision_snap = db.collection("decisions").document(decision_id).get()
    if not decision_snap.exists:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Decision not found",
        )

    decision_data = decision_snap.to_dict() or {}
    node_pairs = _fetch_decision_nodes(decision_id)

    is_privileged = user.get("role") in ("admin", "manager") or (
        decision_data.get("ownerId") == user.get("uid")
    )

    if is_privileged:
        visible_nodes = [_enrich_node(ref.id, data) for ref, data in node_pairs]
    else:
        user_team_id = user.get("teamId", "")
        visible_nodes = [
            _enrich_node(ref.id, data)
            for ref, data in node_pairs
            if _is_node_visible_to_member(data, user_team_id)
        ]
        if decision_data.get("isConfidential") and len(visible_nodes) == 0:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied to confidential decision",
            )

    return {
        **_enrich_decision(decision_snap.id, decision_data),
        "nodes": visible_nodes,
    }


def list_decisions_for_user(user: dict[str, Any]) -> list[dict[str, Any]]:
    decision_snaps = list(db.collection("decisions").stream())
    all_nodes = list(db.collection("ripple_nodes").stream())
    role = user.get("role")
    uid = user.get("uid")
    user_team_id = user.get("teamId", "")

    nodes_by_decision: dict[str, list[tuple[str, dict[str, Any]]]] = {}
    visible_decision_ids: set[str] = set()
    for node_snap in all_nodes:
        node_data = node_snap.to_dict() or {}
        dec_id = str(node_data.get("decisionId") or "")
        if dec_id:
            nodes_by_decision.setdefault(dec_id, []).append((node_snap.id, node_data))
        if _is_node_visible_to_member(node_data, user_team_id) and dec_id:
            visible_decision_ids.add(dec_id)

    if role in ("admin", "manager"):
        results = []
        for snap in decision_snaps:
            enriched_dec = _enrich_decision(snap.id, snap.to_dict() or {})
            dec_nodes = [
                _enrich_node(nid, ndata)
                for nid, ndata in nodes_by_decision.get(snap.id, [])
            ]
            results.append({**enriched_dec, "nodes": dec_nodes})
        results.sort(key=lambda d: str(d.get("createdAt", "")), reverse=True)
        return results

    results = []
    for snap in decision_snaps:
        data = snap.to_dict() or {}
        is_owner = data.get("ownerId") == uid
        if is_owner or not data.get("isConfidential", False) or snap.id in visible_decision_ids:
            enriched_dec = _enrich_decision(snap.id, data)
            dec_nodes = [
                _enrich_node(nid, ndata)
                for nid, ndata in nodes_by_decision.get(snap.id, [])
                if is_owner or _is_node_visible_to_member(ndata, user_team_id)
            ]
            results.append({**enriched_dec, "nodes": dec_nodes})

    results.sort(key=lambda d: str(d.get("createdAt", "")), reverse=True)
    return results


def list_my_ripples(user: dict[str, Any]) -> list[dict[str, Any]]:
    user_team_id = user.get("teamId", "")
    role = user.get("role", "")
    if not user_team_id and role not in ("admin", "manager"):
        return []

    decisions_map = {
        snap.id: (snap.to_dict() or {})
        for snap in db.collection("decisions").stream()
    }

    if role in ("admin", "manager"):
        query = db.collection("ripple_nodes").stream()
    else:
        query = (
            db.collection("ripple_nodes")
            .where("targetTeamId", "==", user_team_id)
            .stream()
        )

    results: list[dict[str, Any]] = []
    for snap in query:
        data = snap.to_dict() or {}
        visibility = data.get("visibility", "need_to_know")
        if role == "member" and visibility not in ("org_wide", "need_to_know"):
            continue
        dec = decisions_map.get(str(data.get("decisionId") or ""), {})
        enriched = _enrich_node(snap.id, data)
        results.append(
            {
                **enriched,
                "decisionTitle": dec.get("title") or data.get("decisionId"),
                "decisionStatus": dec.get("status") or "draft",
                "decisionClassification": dec.get("classification") or "SCOPED TEAM",
            }
        )

    results.sort(key=lambda n: str(n.get("updatedAt", "")), reverse=True)
    return results


def transition_decision_status(
    decision_id: str,
    target_status: str,
    user: dict[str, Any],
) -> dict[str, Any]:
    decision_ref = db.collection("decisions").document(decision_id)
    decision_snap = decision_ref.get()
    if not decision_snap.exists:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Decision not found",
        )

    decision_data = decision_snap.to_dict() or {}
    is_authorized = user.get("role") in ("admin", "manager") or (
        decision_data.get("ownerId") == user.get("uid")
    )
    if not is_authorized:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Insufficient permissions to transition decision status",
        )

    current_status = decision_data.get("status")
    if current_status == "reversed" and target_status == "approved":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot approve a reversed decision directly",
        )

    now = utc_now()
    decision_updates: dict[str, Any] = {
        "status": target_status,
        "updatedAt": now,
    }
    if target_status == "approved":
        decision_updates["approvedAt"] = now
        node_target_status = "active"
        audit_action = "DECISION_APPROVED"
        audit_cat = "approval"
    elif target_status == "reversed":
        decision_updates["reversedAt"] = now
        node_target_status = "reversed"
        audit_action = "DECISION_REVERSED"
        audit_cat = "reversal"
    else:
        node_target_status = "pending"
        audit_action = "DECISION_STAGED"
        audit_cat = "governance"

    node_pairs = _fetch_decision_nodes(decision_id)
    batch = db.batch()
    batch.update(decision_ref, decision_updates)

    updated_nodes: list[dict[str, Any]] = []
    for node_ref, node_data in node_pairs:
        node_patch: dict[str, Any] = {
            "status": node_target_status,
            "updatedAt": now,
            "slaCountdown": (
                "ROLLBACK ACTIVE"
                if target_status == "reversed"
                else "LIVE · T-07d"
                if target_status == "approved"
                else "AWAITING GATE"
            ),
        }
        if target_status == "reversed":
            node_patch["blocked"] = False
        batch.update(node_ref, node_patch)
        updated_nodes.append(_enrich_node(node_ref.id, {**node_data, **node_patch}))

    batch.commit()
    _record_audit_event(
        audit_action,
        user,
        decision_id,
        f"Transitioned '{decision_data.get('title', decision_id)}' to {target_status}",
        category=audit_cat,
    )
    return {
        **_enrich_decision(decision_id, {**decision_data, **decision_updates}),
        "nodes": updated_nodes,
    }


def toggle_ripple_node_task(
    node_id: str,
    task_id: str,
    user: dict[str, Any],
) -> dict[str, Any]:
    node_ref = db.collection("ripple_nodes").document(node_id)
    node_snap = node_ref.get()
    if not node_snap.exists:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ripple node not found",
        )

    node_data = _enrich_node(node_id, node_snap.to_dict() or {})
    is_authorized = user.get("role") in ("admin", "manager") or (
        user.get("teamId") == node_data.get("targetTeamId")
    )
    if not is_authorized:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Insufficient permissions to update this ripple task",
        )

    tasks = [
        {**t, "done": not bool(t.get("done"))} if t.get("id") == task_id else t
        for t in node_data.get("tasks", [])
    ]
    all_done = len(tasks) > 0 and all(bool(t.get("done")) for t in tasks)
    now = utc_now()
    updates: dict[str, Any] = {
        "tasks": tasks,
        "acknowledged": True,
        "updatedAt": now,
    }
    if all_done and node_data.get("status") != "reversed":
        updates["status"] = "completed"
        updates["blocked"] = False
        updates["slaCountdown"] = "COMPLETED"

    node_ref.update(updates)
    return _enrich_node(node_id, {**node_data, **updates})


def acknowledge_ripple_node(node_id: str, user: dict[str, Any]) -> dict[str, Any]:
    node_ref = db.collection("ripple_nodes").document(node_id)
    node_snap = node_ref.get()
    if not node_snap.exists:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ripple node not found",
        )

    node_data = node_snap.to_dict() or {}
    is_authorized = user.get("role") in ("admin", "manager") or (
        user.get("teamId") == node_data.get("targetTeamId")
    )
    if not is_authorized:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Insufficient permissions to acknowledge this ripple node",
        )

    now = utc_now()
    updates = {"acknowledged": True, "blocked": False, "updatedAt": now}
    node_ref.update(updates)
    _record_audit_event(
        "RIPPLE_ACKNOWLEDGED",
        user,
        node_id,
        f"Acknowledged ripple impact for {node_data.get('targetTeamId')}",
        category="execution",
    )
    return _enrich_node(node_id, {**node_data, **updates})


def complete_ripple_node(node_id: str, user: dict[str, Any]) -> dict[str, Any]:
    node_ref = db.collection("ripple_nodes").document(node_id)
    node_snap = node_ref.get()
    if not node_snap.exists:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ripple node not found",
        )

    node_data = _enrich_node(node_id, node_snap.to_dict() or {})
    is_authorized = user.get("role") in ("admin", "manager") or (
        user.get("teamId") == node_data.get("targetTeamId")
    )
    if not is_authorized:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Insufficient permissions to complete this ripple node",
        )

    if node_data.get("status") == "reversed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot complete a reversed ripple node",
        )

    now = utc_now()
    completed_tasks = [{**t, "done": True} for t in node_data.get("tasks", [])]
    updates = {
        "status": "completed",
        "acknowledged": True,
        "blocked": False,
        "slaCountdown": "COMPLETED",
        "tasks": completed_tasks,
        "updatedAt": now,
    }
    node_ref.update(updates)
    _record_audit_event(
        "RIPPLE_COMPLETED",
        user,
        node_id,
        f"Completed ripple action item for {node_data.get('targetTeamId')}",
        category="execution",
    )
    return _enrich_node(node_id, {**node_data, **updates})


def seed_hackathon_data(user: dict[str, Any]) -> dict[str, Any]:
    now = utc_now()
    teams_seed = [
        {
            "teamId": "team_core_platform",
            "name": "Core Platform",
            "shortCode": "PLT",
            "lead": "Arjun Mehta",
            "leadTitle": "Principal Systems Architect",
            "initials": "AM",
            "sla": "99.99% · 15m Sev-1",
            "headcount": 34,
            "color": "#06B6D4",
            "dependencies": ["team_security_infra", "team_dev_relations", "team_customer_support"],
            "confidentialFields": ["gateway_unit_cogs", "zero_day_cve_backlog"],
        },
        {
            "teamId": "team_billing_pricing",
            "name": "Billing & Pricing",
            "shortCode": "BIL",
            "lead": "Elena Rostova",
            "leadTitle": "VP Revenue Architecture",
            "initials": "ER",
            "sla": "99.95% · T+0 Ledger",
            "headcount": 18,
            "color": "#10B981",
            "dependencies": ["team_enterprise_sales", "team_legal_compliance", "team_core_platform"],
            "confidentialFields": ["gross_margin_floors", "q4_arr_board_commit"],
        },
        {
            "teamId": "team_enterprise_sales",
            "name": "Enterprise Sales",
            "shortCode": "SLS",
            "lead": "David Kim",
            "leadTitle": "SVP Global Enterprise",
            "initials": "DK",
            "sla": "4h Deal-Desk Turnaround",
            "headcount": 42,
            "color": "#F59E0B",
            "dependencies": ["team_customer_support", "team_legal_compliance", "team_product_ops"],
            "confidentialFields": ["fortune100_discount_bands", "at_risk_renewals"],
        },
        {
            "teamId": "team_customer_support",
            "name": "Customer Support",
            "shortCode": "SUP",
            "lead": "Marcus Vance",
            "leadTitle": "Director Global CX",
            "initials": "MV",
            "sla": "12m First-Response",
            "headcount": 29,
            "color": "#38BDF8",
            "dependencies": ["team_product_ops", "team_dev_relations"],
            "confidentialFields": ["sev1_sla_credit_ledger"],
        },
        {
            "teamId": "team_legal_compliance",
            "name": "Legal & Compliance",
            "shortCode": "LGL",
            "lead": "Priya Nair",
            "leadTitle": "General Counsel & DPO",
            "initials": "PN",
            "sla": "24h Regulatory Gate",
            "headcount": 12,
            "color": "#F472B6",
            "dependencies": ["team_security_infra", "team_enterprise_sales"],
            "confidentialFields": ["bafin_dora_filings", "indemnity_cap_exceptions"],
        },
        {
            "teamId": "team_security_infra",
            "name": "Security & Infra",
            "shortCode": "SEC",
            "lead": "Sofia Alvarez",
            "leadTitle": "CISO & Sovereign SRE",
            "initials": "SA",
            "sla": "99.99% · HSM Zero-Trust",
            "headcount": 24,
            "color": "#A78BFA",
            "dependencies": ["team_core_platform", "team_legal_compliance"],
            "confidentialFields": ["byok_hsm_ceremony_logs", "pen_test_findings"],
        },
        {
            "teamId": "team_dev_relations",
            "name": "Developer Relations",
            "shortCode": "DEV",
            "lead": "Liam O'Connor",
            "leadTitle": "Head of DX & Ecosystem",
            "initials": "LO",
            "sla": "48h SDK Parity",
            "headcount": 14,
            "color": "#34D399",
            "dependencies": ["team_customer_support", "team_enterprise_sales"],
            "confidentialFields": ["partner_deprecation_waivers"],
        },
        {
            "teamId": "team_product_ops",
            "name": "Product Ops",
            "shortCode": "OPS",
            "lead": "Maya Lin",
            "leadTitle": "VP Product Operations",
            "initials": "ML",
            "sla": "T-7d Launch Readiness",
            "headcount": 16,
            "color": "#818CF8",
            "dependencies": ["team_billing_pricing", "team_core_platform", "team_dev_relations"],
            "confidentialFields": ["unannounced_tier_packaging"],
        },
    ]

    decisions_seed = [
        {
            "decisionId": "dec_q4_usage_pricing",
            "title": "Q4 Enterprise Tier Usage-Based Pricing Shift",
            "summary": "Transition Fortune 500 cohorts from flat annual seat licensing ($48k base) to hybrid platform commit + metered API event consumption ($0.42 / 10k events) with real-time burst guardrails.",
            "status": "approved",
            "ownerId": user["uid"],
            "ownerTeamId": "team_billing_pricing",
            "isConfidential": True,
            "classification": "CONFIDENTIAL - EXEC/LEGAL ONLY",
            "blastRadiusScore": 88,
            "blastRadiusLabel": "88/100 Critical Scope",
            "affectedHeadcount": 142,
            "financialExposure": "$6.8M Q4 Renewal Pipeline",
            "slaExposure": "<15ms Gateway Metering Overhead",
            "createdAt": now,
            "updatedAt": now,
            "approvedAt": now,
            "reversedAt": None,
        },
        {
            "decisionId": "dec_deprecate_v1_rest",
            "title": "Deprecate Legacy v1 REST Endpoints in 30 Days",
            "summary": "Sunset unversioned /v1/events polling endpoints within 30 days in favor of /v3 streaming webhooks & typed SDKs to eliminate 38% edge gateway tail-latency.",
            "status": "pending_approval",
            "ownerId": user["uid"],
            "ownerTeamId": "team_core_platform",
            "isConfidential": False,
            "classification": "SCOPED TEAM",
            "blastRadiusScore": 81,
            "blastRadiusLabel": "81/100 High Impact",
            "affectedHeadcount": 96,
            "financialExposure": "142 Active Enterprise Integrations",
            "slaExposure": "99.95% Webhook Cutover Parity",
            "createdAt": now,
            "updatedAt": now,
            "approvedAt": None,
            "reversedAt": None,
        },
        {
            "decisionId": "dec_auto_renewal_lockin",
            "title": "Self-Serve Annual Plan 60-Day Auto-Renewal Lock-in",
            "summary": "Enforced a 60-day advance non-renewal lock window on self-serve annual subscriptions; reversed following elevated billing disputes and California ARL click-to-cancel review.",
            "status": "reversed",
            "ownerId": user["uid"],
            "ownerTeamId": "team_product_ops",
            "isConfidential": False,
            "classification": "ORG-WIDE",
            "blastRadiusScore": 74,
            "blastRadiusLabel": "74/100 Active Rollback",
            "affectedHeadcount": 64,
            "financialExposure": "$84K Disputed ARR Batch Credit",
            "slaExposure": "T+24h Stripe Portal Unlock",
            "createdAt": now,
            "updatedAt": now,
            "approvedAt": now,
            "reversedAt": now,
        },
        {
            "decisionId": "dec_eu_sovereign_ai",
            "title": "EU Sovereign AI Inference Cluster Cutover (Frankfurt)",
            "summary": "Isolate all DACH & EU regulated banking/healthcare tenants onto dedicated Frankfurt bare-metal GPU & BYOK HSM clusters with zero trans-Atlantic telemetry fallback.",
            "status": "draft",
            "ownerId": user["uid"],
            "ownerTeamId": "team_security_infra",
            "isConfidential": True,
            "classification": "CONFIDENTIAL - EXEC/LEGAL ONLY",
            "blastRadiusScore": 92,
            "blastRadiusLabel": "92/100 Critical Scope",
            "affectedHeadcount": 118,
            "financialExposure": "€4.2M Regulated DACH Pipeline",
            "slaExposure": "Zero Cross-Region Failover · DORA",
            "createdAt": now,
            "updatedAt": now,
            "approvedAt": None,
            "reversedAt": None,
        },
    ]

    nodes_seed = [
        {
            "nodeId": "rn_q4_1_plt",
            "decisionId": "dec_q4_usage_pricing",
            "targetTeamId": "team_core_platform",
            "orderHop": 1,
            "consequence": "API Gateway must emit idempotent Kafka usage-metering envelopes (<12ms p99 overhead) and enforce soft/hard burst quotas.",
            "actionItem": "Deploy streaming tenant metering middleware and burst-alert webhooks.",
            "ownerName": "Arjun Mehta",
            "dueDate": "2026-12-08",
            "acknowledged": True,
            "visibility": "need_to_know",
            "reversalStep": "1. Flip feature flag billing.metered_envelopes=false. 2. Restore flat-rate entitlement check.",
            "status": "active",
            "createdAt": now,
            "updatedAt": now,
        },
        {
            "nodeId": "rn_q4_1_sls",
            "decisionId": "dec_q4_usage_pricing",
            "targetTeamId": "team_enterprise_sales",
            "orderHop": 1,
            "consequence": "Enterprise renewal order forms require hybrid commit + overage rate tables and ROI estimator decks.",
            "actionItem": "Train AE pods on usage tier calculator and update Q4 renewal playbook.",
            "ownerName": "David Kim",
            "dueDate": "2026-12-10",
            "acknowledged": True,
            "visibility": "need_to_know",
            "reversalStep": "1. Revert CPQ quote templates to flat-seat SKU catalog.",
            "status": "active",
            "createdAt": now,
            "updatedAt": now,
        },
        {
            "nodeId": "rn_q4_2_sup",
            "decisionId": "dec_q4_usage_pricing",
            "targetTeamId": "team_customer_support",
            "orderHop": 2,
            "consequence": "2nd-order billing spike inquiries expected when tenants hit 90% consumption threshold alerts.",
            "actionItem": "Publish burst grace-window runbook and configure Zendesk billing-tier triage macros.",
            "ownerName": "Marcus Vance",
            "dueDate": "2026-12-14",
            "acknowledged": False,
            "visibility": "org_wide",
            "reversalStep": "1. Disable automated quota-warning ticket triggers and archive temporary triage macros.",
            "status": "active",
            "createdAt": now,
            "updatedAt": now,
        },
        {
            "nodeId": "rn_v1_1_dev",
            "decisionId": "dec_deprecate_v1_rest",
            "targetTeamId": "team_dev_relations",
            "orderHop": 1,
            "consequence": "SDK migration guides and codemods needed for 142 active integrations before 30-day sunset.",
            "actionItem": "Publish v1-to-v3 migration CLI and notify partner engineering leads.",
            "ownerName": "Liam O'Connor",
            "dueDate": "2026-12-12",
            "acknowledged": False,
            "visibility": "org_wide",
            "reversalStep": "1. Withdraw sunset banner from developer docs and extend v1 support window.",
            "status": "pending",
            "createdAt": now,
            "updatedAt": now,
        },
        {
            "nodeId": "rn_arl_1_bil",
            "decisionId": "dec_auto_renewal_lockin",
            "targetTeamId": "team_billing_pricing",
            "orderHop": 1,
            "consequence": "Stripe self-serve portal must immediately re-enable 1-click cancellation up to renewal date.",
            "actionItem": "Execute Stripe subscription schedule unlock and issue batch credits.",
            "ownerName": "Elena Rostova",
            "dueDate": "2026-12-01",
            "acknowledged": True,
            "visibility": "org_wide",
            "reversalStep": "1. Unlock self-serve cancellation window in Stripe Billing. 2. Refund disputed lock-in renewals.",
            "status": "reversed",
            "createdAt": now,
            "updatedAt": now,
        },
    ]

    batch = db.batch()
    teams_written = 0
    decisions_written = 0
    nodes_written = 0

    for team in teams_seed:
        ref = db.collection("teams").document(team["teamId"])
        batch.set(ref, team, merge=True)
        teams_written += 1

    for decision in decisions_seed:
        decision_id = decision["decisionId"]
        ref = db.collection("decisions").document(decision_id)
        payload = {k: v for k, v in decision.items() if k != "decisionId"}
        batch.set(ref, payload, merge=True)
        decisions_written += 1

    for node in nodes_seed:
        node_id = node["nodeId"]
        ref = db.collection("ripple_nodes").document(node_id)
        payload = {k: v for k, v in node.items() if k != "nodeId"}
        batch.set(ref, payload, merge=True)
        nodes_written += 1

    batch.commit()
    _record_audit_event(
        "SEED_EXECUTED",
        user,
        "workspace",
        f"Synchronized {teams_written} enterprise teams, {decisions_written} decisions, and {nodes_written} ripple tasks",
        category="governance",
    )
    return {
        "seeded": True,
        "teamsCreated": teams_written,
        "decisionsCreated": decisions_written,
        "nodesCreated": nodes_written,
    }
