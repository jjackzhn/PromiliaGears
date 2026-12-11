#!/usr/bin/env python3
"""Build the compact PromiliaGears dataset from promilia.wiki content dumps.

The raw dumps are produced by tools/fetch_data.py into _research/raw and are not
committed.  This script is intentionally deterministic: it resolves every stat
and every text effect into a small, typed JSON document consumed by the web app.

Run from the repository root:
    python tools/build_dataset.py
"""
from __future__ import annotations

import gzip
import json
import re
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "_research" / "raw"
OUT = ROOT / "public" / "data" / "dataset.json"
REPORT = ROOT / "_research" / "build_report.txt"

# ---------------------------------------------------------------------------
# Canonical attribute ids (from the client attribute table)
# ---------------------------------------------------------------------------
ELEMENTS = {
    "火": 52, "风": 53, "地": 54, "木": 55, "冰": 56,
    "水": 57, "雷": 58, "光": 59, "暗": 60, "无": 51,
}
ELEMENT_NAMES = {v: k for k, v in ELEMENTS.items()}
# Raw loadout values for these stats are basis points (1500 = 15%).  Text
# effects are stored in display units (15 = 15%), so comparisons need this set.
RATIO_STATS = {
    "7", "8", "21", "23", "29", "105", "118",
    "51", "52", "53", "54", "55", "56", "57", "58", "59", "60",
    "125", "127", "129", "131", "133", "231",
    "1001", "1003", "1005", "1229",
}
ATTR_NAMES = {
    "1": "攻击", "3": "防御", "5": "生命", "6": "能量上限",
    "7": "暴击率", "8": "暴击伤害", "21": "伤害增幅", "22": "伤害减免",
    "23": "治疗加成", "24": "受到治疗加成", "29": "防御穿透",
    "51": "无属性伤害增幅", "52": "火属性伤害增幅", "53": "风属性伤害增幅",
    "54": "地属性伤害增幅", "55": "木属性伤害增幅", "56": "冰属性伤害增幅",
    "57": "水属性伤害增幅", "58": "雷属性伤害增幅", "59": "光属性伤害增幅",
    "60": "暗属性伤害增幅", "105": "能量回复增幅", "107": "物理防御固定穿透",
    "118": "星鸣技冷却缩减", "125": "普攻伤害增幅", "127": "重击伤害增幅",
    "129": "星鸣技伤害增幅", "131": "下落攻击伤害增幅", "133": "星决技伤害增幅",
    "229": "超限强度", "230": "破韧值", "231": "超限会心率",
    "1001": "攻击%", "1003": "防御%", "1005": "生命%", "1229": "超限强度%",
    "2001": "攻击", "2003": "防御", "2005": "生命", "2229": "超限强度",
}

# Stats that actually participate in the damage model.  Everything else is
# stored for display but ignored by the scorer.
DAMAGE_STATS = {
    "1", "3", "5", "7", "8", "21", "23", "29",
    "51", "52", "53", "54", "55", "56", "57", "58", "59", "60",
    "105", "118", "125", "127", "129", "133",
    "229", "230", "231",
    "1001", "1003", "1005", "1229",
    "2001", "2003", "2005", "2229",
}

# ---------------------------------------------------------------------------
# Text -> effect parser
# ---------------------------------------------------------------------------

# A text effect is stored as
#   {"kind":"stat","stat":"7","value":8.0,"scope":"self","stacks":1,
#    "condition":"self","text":"..."}
# stat values are in the client units: percent stats are percentage points,
# flat stats are points.  `kind` is "stat" | "mult" | "enemyDef" | "vuln".

STAT_PATTERNS: list[tuple[str, str]] = [
    (r"攻击力(?:提高|提升)([\d.]+)%", "1001"),
    (r"攻击力(?:提高|提升)([\d.]+)点", "2001"),
    (r"防御力(?:提高|提升)([\d.]+)%", "1003"),
    (r"防御力(?:提高|提升)([\d.]+)点", "2003"),
    (r"生命值(?:上限)?(?:提高|提升)([\d.]+)%", "1005"),
    (r"生命值(?:上限)?(?:提高|提升)([\d.]+)点", "2005"),
    (r"暴击率(?:提高|提升)([\d.]+)%", "7"),
    (r"暴击伤害(?:提高|提升)([\d.]+)%", "8"),
    (r"超限强度(?:提高|提升)([\d.]+)%", "1229"),
    (r"超限强度(?:固定加成)?(?:提高|提升)([\d.]+)点", "2229"),
    (r"超限会心率(?:提高|提升)([\d.]+)%", "231"),
    (r"防御穿透(?:提高|提升)([\d.]+)%", "29"),
    (r"防御穿透(?:提高|提升)([\d.]+)点", "107"),
    (r"能量回复增幅(?:提高|提升)([\d.]+)%", "105"),
    (r"星鸣技冷却(?:时间)?(?:减少|缩减)([\d.]+)%", "118"),
    (r"治疗加成(?:提高|提升)([\d.]+)%", "23"),
    (r"破韧值(?:提高|提升)([\d.]+)点", "230"),
]

CATEGORY_STATS = {
    "普攻": ["125"],
    "重击": ["127"],
    "星鸣技": ["129"],
    "星决技": ["133"],
    "跃击": ["131"],
    "星携技": ["21"],
}

MULT_PATTERNS: list[tuple[str, str]] = [
    (r"星鸣技(?:的)?伤害倍率(?:提高|提升)([\d.]+)%", "星鸣技"),
    (r"星决技(?:的)?伤害倍率(?:提高|提升)([\d.]+)%", "星决技"),
    (r"(?:强化)?重击(?:的)?伤害倍率(?:提高|提升)([\d.]+)%", "重击"),
    (r"普攻(?:的)?伤害倍率(?:提高|提升)([\d.]+)%", "普攻"),
    (r"星携技(?:的)?伤害倍率(?:提高|提升)([\d.]+)%", "星携技"),
]

CLAUSE_SPLIT = re.compile(r"[。；\n]")


def classify_condition(text: str) -> str:
    """Coarse availability class used by the scorer.

    self       : self-controlled / always-on while fighting (included by default)
    break      : requires stance break (excluded: the solver targets a non-broken dummy)
    onHit      : requires being hit (excluded by default)
    onDodge    : requires perfect dodge (excluded by default)
    onHeal     : requires receiving healing (excluded by default)
    utility    : healing / shielding / energy only (no damage)
    """
    if any(k in text for k in ("架势", "破韧", "韧性", "被破坏", "趁胜追击")):
        return "break"
    if any(k in text for k in ("受到伤害时", "被命中", "受到攻击", "被敌方攻击")):
        return "onHit"
    if any(k in text for k in ("闪避", "完美招架")):
        return "onDodge"
    if any(k in text for k in ("治疗后", "受到治疗", "受治疗")):
        return "onHeal"
    if any(k in text for k in ("治疗", "护盾", "生命值恢复", "恢复生命", "星决蓄能", "能量")):
        # Only classify as utility if no offensive stat is present; otherwise the
        # clause is a real offensive buff attached to a utility trigger.
        offensive = re.search(
            r"(攻击力|防御力|生命值|暴击|超限|伤害|穿透|增伤)",
            text.replace("受到伤害", ""),
        )
        if not offensive:
            return "utility"
    return "self"


def stack_count(text: str) -> int:
    values = [int(m) for m in re.findall(r"(\d+)\s*层", text)]
    return max(values) if values else 1


def _parse_clause(clause: str, source: str) -> list[dict]:
    effects: list[dict] = []
    condition = classify_condition(clause)
    stacks = stack_count(clause)
    # "时间" must not be read as a trigger; only temporal 时/后 markers count.
    triggered = bool(
        re.search(r"(时(?!间)|后|入场|获得|触发|消耗|施放|命中|切换|持续|每层|存在)", clause)
    )

    # Some buffs only activate after the wearer deals (or consumes) a specific
    # element.  Keep the requirement so a fire character does not inherit a
    # dark-triggered soul buff.
    required_elements = []
    for m in re.finditer(r"造成([火风地木冰水雷光暗])属性伤害", clause):
        required_elements.append(m.group(1))
    for m in re.finditer(r"消耗([火风地木冰水雷光暗])印记", clause):
        required_elements.append(m.group(1))
    # "水印记或木印记" only captures the first in the loop above; collect the
    # whole disjunction as well.
    for m in re.finditer(r"消耗((?:[火风地木冰水雷光暗]印记(?:或|、)?)+)", clause):
        required_elements.extend(re.findall(r"([火风地木冰水雷光暗])印记", m.group(1)))
    required_elements = sorted(set(required_elements))

    def add(effect: dict) -> None:
        effect.setdefault("source", source)
        effect.setdefault("condition", condition)
        effect.setdefault("stacks", stacks)
        effect.setdefault("triggered", triggered)
        effect.setdefault("text", clause)
        if required_elements:
            effect.setdefault("requiredElements", required_elements)
        effects.append(effect)

    damage_specific = False

    # --- damage multipliers ------------------------------------------------
    for pat, skill in MULT_PATTERNS:
        for m in re.finditer(pat, clause):
            add({"kind": "mult", "skill": skill, "value": float(m.group(1))})
            damage_specific = True

    # --- overload / crit / element / category damage ----------------------
    for m in re.finditer(r"超限伤害(?:提高|提升)([\d.]+)%", clause):
        add({"kind": "overloadDmg", "value": float(m.group(1))})
        damage_specific = True
    for m in re.finditer(r"暴击伤害(?:提高|提升)([\d.]+)%", clause):
        add({"kind": "stat", "stat": "8", "value": float(m.group(1))})
        damage_specific = True
    for m in re.finditer(r"暴击率(?:提高|提升)([\d.]+)%", clause):
        add({"kind": "stat", "stat": "7", "value": float(m.group(1))})
        damage_specific = True
    for m in re.finditer(r"全属性伤害(?:增幅)?(?:提高|提升)([\d.]+)%", clause):
        add({"kind": "allElement", "value": float(m.group(1))})
        damage_specific = True
    for em, eid in ELEMENTS.items():
        for pat in (
            rf"{em}属性(?:伤害)?(?:增幅)?(?:提高|提升)([\d.]+)%",
            rf"([\d.]+)%的?{em}属性伤害增幅",
        ):
            for m in re.finditer(pat, clause):
                add({"kind": "stat", "stat": str(eid), "value": float(m.group(1))})
                damage_specific = True
    # "普攻与重击伤害提高" / "星鸣技与星决技伤害提高" / single category
    for m in re.finditer(r"([普攻重击星鸣技星决技星携技]+)(?:与|和)([普攻重击星鸣技星决技星携技]+)伤害(?:提高|提升)([\d.]+)%", clause):
        for cat in (m.group(1), m.group(2)):
            for stat in CATEGORY_STATS.get(cat, ["21"]):
                add({"kind": "stat", "stat": stat, "value": float(m.group(3))})
        damage_specific = True
    for cat, stats in CATEGORY_STATS.items():
        for m in re.finditer(rf"{cat}伤害(?:提高|提升)([\d.]+)%", clause):
            for stat in stats:
                add({"kind": "stat", "stat": stat, "value": float(m.group(1))})
            damage_specific = True

    # Generic damage only when no specialised damage keyword matched.
    if not damage_specific:
        for m in re.finditer(r"(?:造成的)?伤害(?:提高|提升)([\d.]+)%", clause):
            add({"kind": "stat", "stat": "21", "value": float(m.group(1))})

    # --- plain stats -------------------------------------------------------
    for pat, stat in STAT_PATTERNS:
        for m in re.finditer(pat, clause):
            add({"kind": "stat", "stat": stat, "value": float(m.group(1))})

    # --- enemy-side effects ------------------------------------------------
    # Only enemy-side defense shred belongs here; "自身防御力降低" is a self
    # drawback already carried by the structured attrs (e.g. 殊死).
    for m in re.finditer(r"(?:使)?敌方(?:的)?防御力降低([\d.]+)%", clause):
        add({"kind": "enemyDef", "value": float(m.group(1))})
    for m in re.finditer(r"(?:使)?敌方受到(?:的)?伤害(?:提高|提升)([\d.]+)%", clause):
        add({"kind": "vuln", "value": float(m.group(1))})
    for m in re.finditer(r"受到的([火风地木冰水雷光暗])属性伤害(?:提高|提升)([\d.]+)%", clause):
        add({"kind": "elementVuln", "element": m.group(1), "value": float(m.group(2))})

    return effects


def _attr_display(stat: str, raw: float) -> float:
    return raw / 100 if stat in RATIO_STATS else raw


def parse_text_effects(text: str, source: str, attrs: dict | None = None) -> list[dict]:
    """Parse a description clause by clause so each clause keeps its own condition.

    When the record already carries structured ``attributes`` (equipment entries,
    character grades, soul grades), stat-only effects that merely restate those
    attributes are removed.  Conditional/triggered effects stay in the list.
    """
    clauses = [c.strip() for c in CLAUSE_SPLIT.split(text) if c.strip()]
    effects: list[dict] = []
    for clause in clauses:
        effects.extend(_parse_clause(clause, source))

    if attrs:
        filtered = []
        for effect in effects:
            if (
                effect["kind"] == "stat"
                and effect["condition"] == "self"
                and not effect["triggered"]
            ):
                stat = effect.get("stat")
                candidates = [stat]
                if stat in ("2001", "2003", "2005"):
                    candidates.append(stat[-1])
                elif stat in ("1", "3", "5"):
                    candidates.append("200" + stat)
                raw = next((attrs[key] for key in candidates if key in attrs), None)
                if raw is not None:
                    expected = _attr_display(stat, raw)
                    tolerance = max(0.2, abs(expected) * 0.02)
                    if abs(expected - effect["value"]) <= tolerance:
                        continue
            filtered.append(effect)
        effects = filtered

    seen = set()
    unique = []
    for e in effects:
        key = (
            e["kind"],
            e.get("stat"),
            e.get("skill"),
            e.get("element"),
            e["value"],
            e.get("condition"),
            tuple(e.get("requiredElements") or ()),
        )
        if key in seen:
            continue
        seen.add(key)
        unique.append(e)
    return unique


# ---------------------------------------------------------------------------
# Rotation profiles (share of a nominal 3000% ATK rotation)
# ---------------------------------------------------------------------------
# `shares` sum to 1.  `marks` is the number of elemental marks consumed per
# rotation (each consumed mark deals one 40%-ATK overload hit).
ROTATIONS = {
    "101003": ({"普攻": .31, "重击": .18, "星鸣技": .09, "星决技": .31, "星携技": .11}, 2),
    "101007": ({"普攻": .23, "重击": .14, "星鸣技": .10, "星决技": .46, "星携技": .07}, 1),
    "101008": ({"普攻": .09, "重击": .40, "星鸣技": .10, "星决技": .34, "星携技": .07}, 0),
    "101010": ({"普攻": .19, "重击": .11, "星鸣技": .16, "星决技": .42, "星携技": .12}, 4),
    "101014": ({"普攻": .20, "重击": .10, "星鸣技": .20, "星决技": .38, "星携技": .12}, 1),
    "102001": ({"普攻": .24, "重击": .06, "星鸣技": .20, "星决技": .40, "星携技": .10}, 2),
    "103002": ({"普攻": .36, "重击": .00, "星鸣技": .07, "星决技": .48, "星携技": .09}, 2),
    "107001": ({"普攻": .18, "重击": .17, "星鸣技": .30, "星决技": .27, "星携技": .08}, 2),
    "107002": ({"普攻": .24, "重击": .07, "星鸣技": .25, "星决技": .38, "星携技": .06}, 1),
    "107003": ({"普攻": .13, "重击": .16, "星鸣技": .09, "星决技": .56, "星携技": .06}, 2),
    "108001": ({"普攻": .28, "重击": .30, "星鸣技": .12, "星决技": .18, "星携技": .12}, 2),
    "108002": ({"普攻": .15, "重击": .25, "星鸣技": .15, "星决技": .45, "星携技": .00}, 1),
    "108003": ({"普攻": .14, "重击": .18, "星鸣技": .16, "星决技": .47, "星携技": .05}, 2),
    "108005": ({"普攻": .17, "重击": .11, "星鸣技": .25, "星决技": .36, "星携技": .11}, 1),
    "109001": ({"普攻": .31, "重击": .10, "星鸣技": .15, "星决技": .34, "星携技": .10}, 3),
    "109002": ({"普攻": .15, "重击": .12, "星鸣技": .16, "星决技": .48, "星携技": .09}, 1),
    "111001": ({"普攻": .30, "重击": .04, "星鸣技": .10, "星决技": .48, "星携技": .08}, 3),
    "112001": ({"普攻": .17, "重击": .13, "星鸣技": .13, "星决技": .47, "星携技": .10}, 3),
    "112002": ({"普攻": .17, "重击": .27, "星鸣技": .16, "星决技": .33, "星携技": .07}, 1),
    "199001": ({"普攻": .22, "重击": .15, "星鸣技": .16, "星决技": .42, "星携技": .05}, 0),
    "199002": ({"普攻": .22, "重击": .15, "星鸣技": .16, "星决技": .42, "星携技": .05}, 0),
    "199003": ({"普攻": .22, "重击": .13, "星鸣技": .14, "星决技": .46, "星携技": .05}, 3),
    "199008": ({"普攻": .21, "重击": .03, "星鸣技": .28, "星决技": .42, "星携技": .06}, 1),
}
DEFAULT_ROTATION = ({"普攻": .25, "重击": .15, "星鸣技": .20, "星决技": .35, "星携技": .05}, 1)

# DEF-scaling skills: card `basis` for each category.
BASIS_OVERRIDES = {
    "108005": {"星鸣技": "DEF", "星决技": "DEF", "星携技": "DEF"},
}

# Main / sub element split used when scoring element damage bonuses.
ELEMENT_MIX = {
    "101003": [("火", .9), ("木", .1)],
    "101007": [("火", .9), ("地", .1)],
    "101008": [("地", .7), ("光", .3)],
    "101010": [("风", .8), ("光", .2)],
    "101014": [("冰", .6), ("暗", .4)],
    "102001": [("风", 1.0)],
    "103002": [("火", .9), ("雷", .1)],
    "107001": [("风", .8), ("木", .2)],
    "107002": [("木", .8), ("风", .2)],
    "107003": [("水", 1.0)],
    "108001": [("火", .8), ("风", .2)],
    "108002": [("水", .7), ("冰", .3)],
    "108003": [("雷", 1.0)],
    "108005": [("地", .7), ("火", .3)],
    "109001": [("雷", .65), ("风", .35)],
    "109002": [("光", .8), ("水", .2)],
    "111001": [("风", .9), ("雷", .1)],
    "112001": [("雷", 1.0)],
    "112002": [("光", .9), ("地", .1)],
    "199001": [("无", 1.0)],
    "199002": [("无", 1.0)],
    "199003": [("地", 1.0)],
    "199008": [("光", 1.0)],
}

PROFESSION_NAMES = {"0": "全职业通用", "1": "爆发", "2": "破坏", "3": "猛攻", "4": "增幅", "5": "赋予"}


def load(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def gzload(path: Path):
    return json.loads(gzip.decompress(path.read_bytes()))


def parse_element(name: str) -> str | None:
    for e in ELEMENTS:
        if name.startswith(e):
            return e
    return None


def attr_value(attrs: dict, key: str) -> float:
    return float(attrs.get(key, 0) or 0)


def main_stat_id(name: str) -> str:
    """Map an equipment main-stat display name to a canonical attribute id."""
    if name in ("攻击", "攻击力"):
        return "1"
    if name in ("防御", "防御力"):
        return "3"
    if name in ("生命", "生命值"):
        return "5"
    if name in ("暴击率",):
        return "7"
    if name in ("暴击伤害",):
        return "8"
    if name in ("超限强度",):
        return "229"
    if name in ("破韧值",):
        return "230"
    if name in ("超限会心率",):
        return "231"
    if name in ("能量回复增幅%", "能量回复增幅"):
        return "105"
    if name in ("技能冷却减免%", "技能冷却减免"):
        return "118"
    if name in ("生命%",):
        return "1005"
    if name in ("攻击%",):
        return "1001"
    if name in ("防御%",):
        return "1003"
    if name in ("治疗加成%",):
        return "23"
    e = parse_element(name)
    if e:
        return str(ELEMENTS[e])
    return "0"


def _section(text: str, label: str) -> str:
    """Return the body of a 【label】 section, stopping at the next section."""
    match = re.search(rf"【{label}】(.*?)(?=【|$)", text, re.S)
    return match.group(1).strip() if match else ""


def _damage_sentence(body: str) -> str:
    """First sentence that both mentions damage and contains a percentage."""
    for sentence in re.split(r"[。\n]", body):
        if "造成" in sentence and "%" in sentence:
            return sentence
    return ""


def _percent_sum(sentence: str) -> float:
    """Sum the damage percentages in a sentence.

    Normal-attack and star-skill descriptions state the total once per element,
    so 225% fire + 84% earth is a 309% hit.  Requiring the percentage to be
    followed by 攻击力/防御力/生命值 keeps healing, shields and crit-rate
    riders out of the total.
    """
    matched = re.findall(
        r"(\d+(?:\.\d+)?)%(?=(?:攻击力|防御力|生命值))",
        sentence,
    )
    if matched:
        return sum(float(value) for value in matched)
    # Some descriptions omit the stat word ("造成126%冰属性伤害").
    return sum(float(value) for value in re.findall(r"(\d+(?:\.\d+)?)%", sentence))


def _mark_cost(body: str) -> int:
    """Maximum number of marks a cast can consume, if the text says so."""
    total = 0
    for sentence in re.split(r"[。\n]", body):
        if "消耗" not in sentence:
            continue
        # "每消耗1枚" describes the per-mark rider, not an extra mark cost.
        cleaned = re.sub(r"每(?:次)?消耗\d+枚", "", sentence)
        costs = [int(value) for value in re.findall(r"(\d+)枚", cleaned)]
        if not costs:
            continue
        # "2 water or 2 wood" is still at most two marks; two different
        # elements joined by 与 can both be consumed in the same cast.
        total += max(costs) if "或" in sentence else sum(costs)
    return total


def _mark_plans(body: str) -> list[list[dict]]:
    """Parse which marks a cast consumes, preserving element and count.

    A sentence may describe two elements joined by 与/和 (both are consumed)
    or 或// (only one branch is consumed).  Each returned plan is one legal
    consumption choice for a single cast.
    """
    plans: list[list[dict]] = []
    for sentence in re.split(r"[。\n]", body):
        if "消耗" not in sentence or "印记" not in sentence:
            continue
        normalized = re.sub(
            r"(\d+)枚([火风地木冰水雷光暗])/([火风地木冰水雷光暗])印记",
            r"\1枚\2印记或\1枚\3印记",
            sentence,
        )
        sentence_plans: list[list[dict]] = []
        for branch in re.split(r"或", normalized):
            matches = re.findall(r"(\d+)枚([火风地木冰水雷光暗])印记", branch)
            if matches:
                sentence_plans.append([
                    {"element": element, "count": int(count)}
                    for count, element in matches
                ])
        if len(sentence_plans) > 1:
            plans.extend(sentence_plans)
        elif sentence_plans:
            plans.append(sentence_plans[0])

    unique: list[list[dict]] = []
    seen: set[tuple[tuple[str, int], ...]] = set()
    for plan in plans:
        key = tuple((part["element"], part["count"]) for part in plan)
        if key in seen:
            continue
        seen.add(key)
        unique.append(plan)
    return unique


def _mark_plan_total(plan: list[dict]) -> int:
    return sum(part["count"] for part in plan)


def _mark_deals_damage(body: str) -> bool:
    return any(
        "消耗" in sentence and "超限伤害" in sentence
        for sentence in re.split(r"[。\n]", body)
    )


_MARK_ELEMENTS = "火风地木冰水雷光暗"


def _mark_gain_parts(body: str) -> list[dict]:
    """Best single generation path: keep the most marks, split by element."""
    best: list[dict] = []
    best_total = 0
    for sentence in re.split(r"[。；\n]", body):
        if "获得" not in sentence or "印记" not in sentence:
            continue
        gain_tail = sentence[sentence.find("获得") :]
        matches = re.findall(
            rf"(\d+)枚([{_MARK_ELEMENTS}])印记", gain_tail
        )
        if matches:
            merged: dict[str, int] = {}
            order: list[str] = []
            for count, element in matches:
                if element not in merged:
                    order.append(element)
                merged[element] = merged.get(element, 0) + int(count)
            parts = [{"element": element, "count": merged[element]} for element in order]
        else:
            fallback = re.search(r"获得(\d+)枚[^。]*?印记", sentence)
            if not fallback:
                continue
            parts = [{"element": "上次", "count": int(fallback.group(1))}]
        total = sum(part["count"] for part in parts)
        if total > best_total:
            best_total = total
            best = parts
    return best


def _mark_gain(body: str) -> int:
    return sum(part["count"] for part in _mark_gain_parts(body))


def _basis_of(sentence: str) -> str:
    return "DEF" if "%防御力" in sentence else "ATK"


def _heavy_total(body: str) -> float:
    """Heavy attacks often list hit count × per-hit percentage."""
    # A two-stage heavy (e.g. 寒悠悠 4×32% + 6×32%) is described stage by
    # stage, so the counts are meaningful.  A single cast with a conditional
    # extra hit (e.g. 枫糖 1×2% true damage) must not replace the base total.
    if "第一段重击" in body and "第二段重击" in body:
        head = re.split(r"引爆|引发", body)[0]
        hits = re.findall(r"(\d+)次(\d+(?:\.\d+)?)%", head)
        if len(hits) >= 2:
            return sum(int(count) * float(value) for count, value in hits[:2])
    return _percent_sum(_damage_sentence(body))


_CN_DIGITS = {
    "一": 1,
    "二": 2,
    "三": 3,
    "四": 4,
    "五": 5,
    "六": 6,
    "七": 7,
    "八": 8,
    "九": 9,
}


def _cn_number(value: str) -> int | None:
    if value.isdigit():
        return int(value)
    if value == "十":
        return 10
    if "十" in value:
        tens, _, ones = value.partition("十")
        return (_CN_DIGITS.get(tens, 1) if tens else 1) * 10 + (
            _CN_DIGITS.get(ones, 0) if ones else 0
        )
    return _CN_DIGITS.get(value)


def _normal_segments(body: str) -> int | None:
    """Read the maximum normal-attack segment count from its text."""
    match = re.search(r"至多([一二三四五六七八九十]+|\d+)段", body)
    return _cn_number(match.group(1)) if match else None


def _element_shares(sentence: str, fallback: str) -> list[list]:
    """Element split of one damage sentence, normalized to 1."""
    matches = re.findall(
        r"(\d+(?:\.\d+)?)%[^%]{0,20}?([火风地木冰水雷光暗])属性",
        sentence,
    )
    if not matches:
        return [[fallback, 1.0]]
    total = sum(float(value) for value, _ in matches)
    if total <= 0:
        return [[fallback, 1.0]]
    return [[element, round(float(value) / total, 4)] for value, element in matches]


def _mark_conditionals(body: str) -> list[dict]:
    """Find '拥有 N 枚 X 印记时，...伤害提高 N%' riders in a skill section."""
    conditionals = []
    for sentence in re.split(r"[。\n]", body):
        if "拥有" not in sentence or "印记" not in sentence:
            continue
        condition_part, separator, effect_part = sentence.partition("时")
        if not separator:
            continue
        count = re.search(r"拥有(\d+)枚", condition_part)
        elements = re.findall(r"([火风地木冰水雷光暗])印记", condition_part)
        if not count or not elements:
            continue
        marks = int(count.group(1))
        element_match = re.search(
            r"([火风地木冰水雷光暗])属性伤害提高(\d+(?:\.\d+)?)%",
            effect_part,
        )
        if element_match:
            element = element_match.group(1)
            value = float(element_match.group(2))
            conditionals.append({
                "marks": marks,
                "elements": elements,
                "kind": "elementBonus",
                "element": element,
                "value": value,
                "label": f"持有{marks}枚{'/'.join(elements)}印记：{element}属性伤害 +{value:g}%",
            })
            continue
        generic_match = re.search(r"([^，。；]*?)伤害提高(\d+(?:\.\d+)?)%", effect_part)
        if generic_match:
            value = float(generic_match.group(2))
            conditionals.append({
                "marks": marks,
                "elements": elements,
                "kind": "multiplier",
                "value": value,
                "label": f"持有{marks}枚{'/'.join(elements)}印记：{generic_match.group(1)}伤害 +{value:g}%",
            })
    return conditionals


def _pepe_enhanced_heavy(body: str) -> tuple[float, float] | None:
    """佩佩's enhanced heavy: 1838% earth + 1197% light at Lv12."""
    match = re.search(
        r"强化重击[^。]*?造成(\d+(?:\.\d+)?)%攻击力的地属性伤害与(\d+(?:\.\d+)?)%攻击力的光属性伤害",
        body,
    )
    if not match:
        return None
    return float(match.group(1)), float(match.group(2))


def _xiaer_second_heavy(body: str) -> float | None:
    """夏儿's second heavy form (the 735% light spear throw at Lv12)."""
    match = re.search(r"投枪造成(\d+(?:\.\d+)?)%攻击力的光属性伤害", body)
    return float(match.group(1)) if match else None


def _abi_heavy_forms(body: str) -> list[dict]:
    """阿比's heavy attack is explicitly split into three forms in the text."""
    first = body.split("重击第二型")[0]
    base = _percent_sum(_damage_sentence(first))
    second_match = re.search(r"重击第二型[\s\S]{0,120}?造成(\d+(?:\.\d+)?)%", body)
    third_match = re.search(
        r"重击第三型[\s\S]{0,180}?每段造成(\d+(?:\.\d+)?)%/(\d+(?:\.\d+)?)%/(\d+(?:\.\d+)?)%",
        body,
    )
    forms = []
    if base:
        forms.append({"label": "基础", "value": base, "cost": 0})
    if second_match:
        forms.append({"label": "第二型", "value": float(second_match.group(1)), "cost": 0})
    if third_match:
        forms.append({
            "label": "第三型",
            "value": sum(float(third_match.group(i)) for i in (1, 2, 3)),
            "cost": 2,
        })
    return forms


def build_combos(hid: str, hero_detail: dict, main_element: str | None) -> list[dict]:
    """Extract one cast of each skill/combo from the skill text.

    The site's per-action damage groups do not add up to the text total (they
    contain conditional branches, duplicates and per-hit values), so the
    description is the authority here.  The rule is: a combo is one full
    sequence that returns to the initial state.  Enhanced/derived forms are
    separate rows rather than being folded into the base combo.
    """
    skills = hero_detail.get("skills", [])
    combos: list[dict] = []
    basis_override = BASIS_OVERRIDES.get(hid, {})

    def add_combo(
        combo_id: str,
        name: str,
        category: str,
        multipliers: list[float],
        *,
        basis: str = "ATK",
        mark_cost: int = 0,
        mark_gain: int = 0,
        mark_gain_parts: list[dict] | None = None,
        mark_plans: list[list[dict]] | None = None,
        mark_deals_damage: bool = True,
        note: str = "",
        elements: list[list] | None = None,
        conditionals: list[dict] | None = None,
    ) -> None:
        if not any(value > 0 for value in multipliers):
            return
        plans = mark_plans or []
        if plans:
            mark_cost = max(
                _mark_plan_total(plan) for plan in plans
            )
        combos.append({
            "id": combo_id,
            "name": name,
            "category": category,
            "basis": basis,
            "multipliers": [round(value, 4) for value in multipliers],
            "elements": elements or [[main_element or "无", 1.0]],
            "markCost": mark_cost,
            "markMax": mark_cost,
            "markGain": mark_gain,
            "markGainParts": mark_gain_parts or [],
            "markPlans": plans,
            "markDealsDamage": mark_deals_damage,
            "conditionals": conditionals or [],
            "note": note,
        })

    # The first active skill owns 普攻/重击/闪击/跃击 sections.  A second
    # 普攻 entry is the passive copy and is skipped by the id suffix.
    normal_skill = next(
        (sk for sk in skills if sk.get("kind") == "普攻" and str(sk.get("id", "")).endswith("01")),
        None,
    )
    if normal_skill:
        normal_levels: list[float] = []
        heavy_levels: list[float] = []
        enhanced_levels: list[float] = []
        pepe_heavy_levels: list[float] = []
        pepe_heavy_element_levels: list[list[list]] = []
        xiaer_second_levels: list[float] = []
        normal_gain = 0
        for index in range(12):
            description = normal_skill["levels"][index]["description"]
            normal_body = _section(description, "普攻")
            heavy_body = _section(description, "重击")
            normal_sentence = _damage_sentence(normal_body)
            heavy_sentence = _damage_sentence(heavy_body)
            normal_levels.append(_percent_sum(normal_sentence))
            heavy_levels.append(_heavy_total(heavy_body))
            enhanced = re.search(r"强化普攻[^。]*?造成(\d+(?:\.\d+)?)%", normal_body)
            enhanced_levels.append(float(enhanced.group(1)) if enhanced else 0.0)
            normal_gain = max(normal_gain, _mark_gain(normal_body))

            pepe_form = _pepe_enhanced_heavy(heavy_body)
            if pepe_form:
                pepe_heavy_levels.append(sum(pepe_form))
                pepe_heavy_element_levels.append([
                    ["地", pepe_form[0] / sum(pepe_form)],
                    ["光", pepe_form[1] / sum(pepe_form)],
                ])
            else:
                pepe_heavy_levels.append(0.0)
                pepe_heavy_element_levels.append([])

            second = _xiaer_second_heavy(heavy_body)
            xiaer_second_levels.append(second if second is not None else 0.0)

        normal_note = "打完一套回到初始连段状态" if normal_gain == 0 else "普攻命中获得印记"
        if hid == "101010":
            normal_note = "第五段命中获得印记"
        normal_body_last = _section(normal_skill["levels"][-1]["description"], "普攻")
        normal_sentence = _damage_sentence(normal_body_last)
        normal_segments = _normal_segments(normal_body_last)
        normal_gain_parts = _mark_gain_parts(normal_body_last)
        normal_name = f"普攻 · {normal_skill['title']}"
        if normal_segments:
            normal_name += f"（{normal_segments}段）"
        add_combo(
            f"{hid}-normal",
            normal_name,
            "普攻",
            normal_levels,
            mark_gain=normal_gain,
            mark_gain_parts=normal_gain_parts,
            note=normal_note,
            elements=_element_shares(normal_sentence, main_element or "无"),
        )

        if enhanced_levels[0] > 0 and max(enhanced_levels) != max(normal_levels):
            enhanced_body = _section(normal_skill["levels"][-1]["description"], "普攻")
            enhanced_sentence = re.search(r"强化普攻[^。]*?造成(\d+(?:\.\d+)?)%", enhanced_body)
            add_combo(
                f"{hid}-normal-enhanced",
                "强化普攻 · 12连段",
                "普攻",
                enhanced_levels,
                note="消耗1发弹药；长按自动连续施放不计入同一连段",
                elements=_element_shares(
                    enhanced_sentence.group(0) if enhanced_sentence else "",
                    main_element or "无",
                ),
            )

        if hid == "101008" and pepe_heavy_levels[0] > 0:
            heavy_body = _section(normal_skill["levels"][-1]["description"], "重击")
            add_combo(
                f"{hid}-heavy-enhanced",
                "重击 · 强化",
                "重击",
                pepe_heavy_levels,
                elements=pepe_heavy_element_levels[-1],
                conditionals=_mark_conditionals(heavy_body),
                note="长按重击蓄力至闪光后松开派生（需「阴阳聚气」）；持有2枚地/光印记时获得额外地伤",
            )
        elif hid == "109002" and xiaer_second_levels[0] > 0:
            heavy_body = _section(normal_skill["levels"][-1]["description"], "重击")
            add_combo(
                f"{hid}-heavy-second",
                "重击 · 第二型",
                "重击",
                xiaer_second_levels,
                elements=[["光", 1.0]],
                conditionals=_mark_conditionals(heavy_body),
                note="满蓄力突刺派生（需「勇毅」）；持有2枚水/光印记时投枪伤害提高",
            )

        if hid == "107003":
            forms = _abi_heavy_forms(_section(normal_skill["levels"][-1]["description"], "重击"))
            for form in forms:
                form_levels = []
                for index in range(12):
                    form_body = _section(normal_skill["levels"][index]["description"], "重击")
                    per_level = _abi_heavy_forms(form_body)
                    match = next((entry for entry in per_level if entry["label"] == form["label"]), None)
                    form_levels.append(match["value"] if match else form["value"])
                mark_plans = (
                    [
                        [{"element": "水", "count": form["cost"]}],
                        [{"element": "木", "count": form["cost"]}],
                    ]
                    if form["cost"]
                    else []
                )
                if form["label"] == "第二型":
                    form_note = "普攻第二段后重击派生"
                elif form["label"] == "第三型":
                    form_note = "普攻第三/四段后重击派生"
                    if form["cost"]:
                        form_note += "；第三型最后一段消耗2枚水/木印记"
                else:
                    form_note = ""
                add_combo(
                    f"{hid}-heavy-{form['label']}",
                    f"重击 · {form['label']}" if form["label"] != "基础" else "重击 · 基础",
                    "重击",
                    form_levels,
                    mark_cost=form["cost"],
                    mark_plans=mark_plans,
                    mark_deals_damage=bool(form["cost"]),
                    note=form_note,
                )
        elif heavy_levels[0] > 0:
            heavy_sentence = _damage_sentence(
                _section(normal_skill["levels"][-1]["description"], "重击")
            )
            add_combo(
                f"{hid}-heavy",
                "重击 · 基础",
                "重击",
                heavy_levels,
                basis=basis_override.get("重击", "ATK"),
                note="",
                elements=_element_shares(heavy_sentence, main_element or "无"),
            )

    for skill in skills:
        category = skill.get("kind")
        if category not in ("星鸣技", "星决技", "星携技"):
            continue
        multipliers: list[float] = []
        mark_costs: list[int] = []
        mark_gains: list[int] = []
        bases: list[str] = []
        last_sentence = ""
        last_body = ""
        for index in range(12):
            description = skill["levels"][index]["description"]
            body = _section(description, category)
            sentence = _damage_sentence(body)
            multipliers.append(_percent_sum(sentence))
            mark_costs.append(_mark_cost(body))
            mark_gains.append(_mark_gain(body))
            bases.append(_basis_of(sentence))
            last_sentence = sentence
            last_body = body

        plans = _mark_plans(last_body)
        cost = max(
            (_mark_plan_total(plan) for plan in plans),
            default=max(mark_costs),
        )
        gain_parts = _mark_gain_parts(last_body)
        gain = sum(part["count"] for part in gain_parts) if gain_parts else max(mark_gains)
        basis = bases[-1] if bases else "ATK"
        deals = _mark_deals_damage(last_body)
        note = (
            "可消耗印记追加超限伤害"
            if cost and deals
            else "消耗印记提供增益"
            if cost
            else ""
        )
        add_combo(
            f"{hid}-{category}-{skill['id']}",
            f"{category} · {skill['title']}",
            category,
            multipliers,
            basis=basis,
            mark_cost=cost,
            mark_gain=gain,
            mark_gain_parts=gain_parts,
            mark_plans=plans,
            mark_deals_damage=deals,
            note=note,
            elements=_element_shares(last_sentence, main_element or "无"),
            conditionals=_mark_conditionals(last_body),
        )

    category_order = {"普攻": 0, "重击": 1, "星鸣技": 2, "星决技": 3, "星携技": 4}
    heavy_form_order = {"基础": 0, "强化": 1, "第二型": 2, "第三型": 3}

    def combo_order(entry):
        category = entry["category"]
        form = entry["name"].rsplit("·", 1)[-1].strip()
        return (
            category_order.get(category, 9),
            heavy_form_order.get(form, 9) if category == "重击" else 0,
        )

    combos.sort(key=combo_order)
    return combos


def build_character(hid: str, hero_catalog: dict, hero_detail: dict, loadout: dict):
    entry = hero_catalog[hid]
    numeric = hero_detail["numeric"]
    h = loadout["heroes"][hid]

    # Base stats for the five white attributes + overload/break/crit.
    keys = ["1", "3", "5", "7", "8", "229", "230", "231"] + [str(i) for i in range(51, 61)]
    base = []
    for row in h["base"]:
        base.append({k: row.get(k, 0) for k in keys})

    # Ascension ranks + star gifts (all runes of unlocked ranks are included).
    ranks = []
    for r in numeric["ranks"]:
        ranks.append({
            "rank": r["rank"],
            "levelLimit": r["levelLimit"],
            "attrs": {k: v for k, v in (r.get("attributes") or {}).items() if str(k) in ATTR_NAMES},
            "runes": [
                {
                    "slot": ru["slot"],
                    "itemId": ru["itemId"],
                    "name": ru["name"],
                    "attrs": {k: v for k, v in (ru.get("attributes") or {}).items() if str(k) in ATTR_NAMES},
                }
                for ru in (r.get("runes") or [])
            ],
        })

    # 定弦 (grades) with parsed effects.
    grades = []
    for g in h["grades"]:
        desc = g["description"]
        grades.append({
            "grade": g["grade"],
            "name": g["name"],
            "desc": desc,
            "attrs": {k: v for k, v in (g.get("attributes") or {}).items() if str(k) in ATTR_NAMES},
            "effects": parse_text_effects(desc, f"grade:{hid}:{g['grade']}", attrs=g.get("attributes")),
        })

    # Skills.  We keep the max-level text and the action sections for display.
    skills = []
    cooldowns: dict[str, float] = {}
    for idx, sk in enumerate(hero_detail.get("skills", [])):
        lv = sk["levels"][-1]
        skills.append({
            "title": sk["title"],
            "text": lv["description"],
            "type": "passive" if idx >= 4 else "active",
        })
        kind = sk.get("kind")
        cd = lv.get("cooldownSeconds")
        if kind and cd:
            cooldowns[kind] = max(cooldowns.get(kind, 0), float(cd))

    # Passive talents (skills 5/6) are part of the character kit.  Deduplicate
    # the two identical passive copies and resolve their text effects.
    passives = []
    seen_passive = set()
    for sk in hero_detail.get("skills", [])[4:]:
        text = sk["levels"][-1]["description"].strip()
        if not text or text in seen_passive:
            continue
        seen_passive.add(text)
        passives.append({
            "title": sk["title"],
            "text": text,
            "effects": parse_text_effects(text, f"passive:{hid}"),
        })

    # Cosmetic / catalogue metadata.
    subtitle = entry.get("subtitle", "")
    main_el = None
    sub_el = None
    # Subtitle format: "增幅 · 火、木 · 4星" or "增幅 · 风 · 4星".  Match the
    # element token directly; checking startswith() missed every single-element
    # character and displayed them as 无属性.
    m = re.search(
        r"([火风地木冰水雷光暗])(?:、([火风地木冰水雷光暗]))?",
        subtitle,
    )
    if m:
        main_el, sub_el = m.group(1), m.group(2)
    else:
        # Some single-element entries are recorded as "属性" in the subtitle.
        # The catalogue tags still carry the real element token.
        tagged = [element for element in ELEMENTS if element in (entry.get("tags") or [])]
        if tagged:
            main_el = tagged[0]
            sub_el = tagged[1] if len(tagged) > 1 else None

    shares, marks = ROTATIONS.get(hid, DEFAULT_ROTATION)
    components = []
    basis = BASIS_OVERRIDES.get(hid, {})
    for cat, share in shares.items():
        if share <= 0:
            continue
        components.append({
            "category": cat,
            "share": share,
            "basis": basis.get(cat, "ATK"),
            "elements": ELEMENT_MIX.get(hid, [(main_el or "无", 1.0)]),
        })
    if marks:
        components.append({
            "category": "超限",
            "share": 0.0,
            "basis": "ATK",
            "elements": ELEMENT_MIX.get(hid, [(main_el or "无", 1.0)]),
            "overloadMarks": marks,
        })

    rarity = 5 if "5星" in subtitle else 4
    recommended = sorted(
        (h.get("recommendations") or {}).get("souls") or [],
        key=lambda x: x.get("order", 0),
    )
    signature_soul = recommended[0]["id"] if recommended else None
    # The second core recommendation of a 5-star character is their 4-star signature.
    four_star_signature = recommended[1]["id"] if rarity == 5 and len(recommended) > 1 else None

    return {
        "id": hid,
        "name": entry["title"],
        "rarity": rarity,
        "signatureSoulId": signature_soul,
        "fourStarSignatureSoulId": four_star_signature,
        "profession": entry.get("category", ""),
        "professionId": h.get("profession", ""),
        "mainElement": main_el or "无",
        "subElement": sub_el,
        "subtitle": subtitle,
        "base": base,
        "ranks": ranks,
        "grades": grades,
        "skills": skills,
        "cooldowns": cooldowns,
        "combos": build_combos(hid, hero_detail, main_el),
        "passives": passives,
        "rotation": {
            "nominal": 3000,
            "components": components,
            "marks": marks,
        },
    }


def build_soul(sid: str, soul_catalog: dict, loadout: dict, soul_detail: dict | None):
    s = next(x for x in loadout["souls"] if x["id"] == sid)
    entry = soul_catalog[sid]
    # Attribute arrays, keyed by canonical id.
    attrs = {}
    for a in s["attributes"]:
        if str(a["id"]) in ATTR_NAMES:
            attrs[str(a["id"])] = [round(float(v), 4) for v in a["values"]]
    ranks = [{"rank": r["rank"], "levelLimit": r["levelLimit"], "bonus": r.get("bonus") or {}} for r in s["ranks"]]
    grades = []
    for g in s["grades"]:
        recs = loadout["entries"].get(g["id"], [])
        rec = next((x for x in recs if x["level"] == g["level"]), None)
        if not rec:
            continue
        grades.append({
            "grade": g["grade"],
            "level": g["level"],
            "name": rec["name"],
            "desc": rec["description"],
            "attrs": {k: v for k, v in (rec.get("attributes") or {}).items() if str(k) in ATTR_NAMES},
            "effects": parse_text_effects(rec["description"], f"soul:{sid}:{g['grade']}", attrs=rec.get("attributes")),
            "conditional": bool(rec.get("conditional")),
        })
    return {
        "id": sid,
        "name": entry["title"],
        "rarity": 5 if "5星" in (entry.get("tags") or []) else 4,
        "profession": s.get("professionName", ""),
        "professionId": s.get("profession", ""),
        "maxLevel": s.get("maxLevel", 100),
        "attrs": attrs,
        "ranks": ranks,
        "grades": grades,
        "text": (soul_detail or {}).get("body", ""),
    }


# Equipment main stats are second-stage flat values (green numbers): they are added
# after the outside percentage pool, so a +15 legendary HP main gives +3150 flat HP,
# not +31.5% HP.  Percentage mains stay in the 100x pool.
MAIN_STAT_POOL = {"1": "2001", "3": "2003", "5": "2005", "229": "2229"}


def build_entry_tables(loadout: dict, used_ids: set[str]) -> list[dict]:
    """All level records of the 23 equipment affixes, keyed by affix id.

    Equipment stores one final level per affix id (star-up upgrades an affix, it does
    not add a new one).  Levels from different pieces are summed by the solver and
    looked up in these tables, including the Lv10+ extra passives.
    """
    tables = []
    for eid, records in loadout["entries"].items():
        if eid not in used_ids:
            continue
        levels = []
        for rec in sorted(records, key=lambda x: x["level"]):
            attrs = {k: v for k, v in (rec.get("attributes") or {}).items() if str(k) in ATTR_NAMES}
            desc = rec["description"]
            levels.append({
                "level": rec["level"],
                "name": rec.get("name", eid),
                "desc": desc,
                "attrs": attrs,
                "effects": parse_text_effects(desc, f"entry:{eid}:{rec['level']}", attrs=attrs),
            })
        if not levels:
            continue
        # A few affixes add an extra passive sentence at Lv10 (累势/壁立/生息/
        # 超限强度).  Pure numeric growth keeps the same sentence count.
        before = next((x for x in levels if x["level"] == 9), None)
        at_ten = next((x for x in levels if x["level"] == 10), None)
        has_lv10_passive = False
        if before and at_ten:
            before_parts = [part for part in CLAUSE_SPLIT.split(before["desc"]) if part.strip()]
            ten_parts = [part for part in CLAUSE_SPLIT.split(at_ten["desc"]) if part.strip()]
            has_lv10_passive = len(ten_parts) > len(before_parts)
        tables.append({
            "id": eid,
            "name": levels[-1]["name"],
            "maxLevel": levels[-1]["level"],
            "hasLv10Passive": has_lv10_passive,
            "levels": levels,
        })
    return sorted(tables, key=lambda x: int(x["id"]))


def build_equipment(eid: str, detail: dict, loadout: dict):
    n = detail["numeric"]
    load = next(x for x in loadout["equipment"] if x["id"] == eid)
    slot = load["slot"]
    set_info = n.get("set")
    mains = []
    for m in n.get("main", []):
        sid = main_stat_id(m["name"])
        if sid == "0":
            continue
        value = float(m["levels"][-1]["value"])
        # 5-star legendary quality: x2 main-stat multiplier (verified on the wiki).
        value *= 2.0
        mains.append({"stat": MAIN_STAT_POOL.get(sid, sid), "value": value, "name": m["name"]})

    # Star-up records are progression steps of the same affix.  The final item keeps
    # only the highest level per affix id (e.g. 1460111 -> 坚守 Lv6 + 超限强度 Lv4).
    final_entries = {}
    for e in n.get("entries", []):
        rec = None
        for candidate in loadout["entries"].get(e["id"], []):
            if candidate["level"] == e["level"]:
                rec = candidate
                break
        if not rec:
            continue
        current = final_entries.get(e["id"])
        if current is None or e["level"] > current["level"]:
            final_entries[e["id"]] = {
                "id": e["id"],
                "star": e["star"],
                "level": e["level"],
                "name": rec["name"],
                "desc": rec["description"],
                "attrs": {k: v for k, v in (rec.get("attributes") or {}).items() if str(k) in ATTR_NAMES},
                "effects": parse_text_effects(
                    rec["description"], f"equip:{eid}:{e['star']}", attrs=rec.get("attributes")
                ),
            }
    entries = sorted(final_entries.values(), key=lambda x: (-x["level"], x["id"]))

    return {
        "id": eid,
        "name": detail["title"],
        "slot": slot,
        "slotName": detail["category"],
        "rarity": int(load["rarityLabel"][0]),
        "main": mains,
        "entries": entries,
        "setId": set_info["id"] if set_info else None,
        "setName": set_info["name"] if set_info else None,
        "desc": detail.get("summary", ""),
    }


def build_set(sid: str, info: dict):
    effects = []
    for ef in info.get("effects", []):
        effects.append({
            "pieces": ef["pieces"],
            "desc": ef["description"],
            "effects": parse_text_effects(ef["description"], f"set:{sid}:{ef['pieces']}"),
        })
    return {"id": sid, "name": info["name"], "effects": effects}


def main() -> None:
    loadout = gzload(ROOT / "_research" / "hero-loadout.gz")
    hero_catalog = {x["id"]: x for x in gzload(ROOT / "_research" / "catalogs-hero.gz")["items"]}
    soul_catalog = {x["id"]: x for x in gzload(ROOT / "_research" / "catalogs-soulessence.gz")["items"]}
    equip_catalog = {x["id"]: x for x in gzload(ROOT / "_research" / "catalogs-equipment.gz")["items"]}

    characters = []
    for hid in sorted(hero_catalog, key=lambda x: int(x)):
        detail = load(RAW / "hero" / f"{hid}.json")
        characters.append(build_character(hid, hero_catalog, detail, loadout))

    souls = []
    for sid in sorted(soul_catalog, key=lambda x: int(x)):
        entry = soul_catalog[sid]
        if not any(tag in ("4星", "5星") for tag in (entry.get("tags") or [])):
            continue
        detail_path = RAW / "soulessence" / f"{sid}.json"
        detail = load(detail_path) if detail_path.exists() else None
        souls.append(build_soul(sid, soul_catalog, loadout, detail))

    equipment = []
    for eid in sorted(equip_catalog, key=lambda x: int(x)):
        if "5星" not in equip_catalog[eid].get("subtitle", ""):
            continue
        detail = load(RAW / "equipment" / f"{eid}.json")
        equipment.append(build_equipment(eid, detail, loadout))

    sets = {}
    for e in equipment:
        if e["setId"] and e["setId"] not in sets:
            # The set definition lives on every member item.
            detail = load(RAW / "equipment" / f"{e['id']}.json")
            sets[e["setId"]] = build_set(e["setId"], detail["numeric"]["set"])

    used_entry_ids = {entry["id"] for item in equipment for entry in item["entries"]}
    dataset = {
        "meta": {
            "schema": "promilia-gears/1",
            "version": "1.2.4",
            "source": "https://promilia.wiki",
            "sourceVersion": "CN_PC_1.0.0.30_3217420",
            "fetchedAt": "2026-12-06",
            "notes": [
                "角色基础属性、临阶、星赐与装备数据来自 promilia.wiki 的客户端拆包内容。",
                "伤害公式按 NGA《蓝原数据机制导论》v2.16 校正：三阶面板、防御/属性/通用/暴击/超限乘区。",
                "装备主属性固定值（攻击/防御/生命/超限强度）归第二阶固定池，不吃局外百分比。",
                "每件装备只保留每个词条 id 的最终等级；同名词条跨装备等级累加，并按 Lv10+ 质变表结算。",
                "靶标为同等级、防御=500+5×等级、无抗性、无弱点、未破架势的敌人。",
                "装备按 5 星、+15 强化、6 星、传奇品阶计算；灵子 4 星按满星、5 星按 0 星计算。",
                "条件型装备/套装/定弦效果默认按“满层、触发后保持”计入，可在界面切换为“仅常驻”。",
                "技能明细按技能文本的整段总倍率拆分；强化/派生/多形态单独成行，动作分组数据不参与求和。",
                "未计入奇波、好感度、武器技能等级、队伍其他角色与架势破坏。",
            ],
        },
        "stats": {k: v for k, v in ATTR_NAMES.items()},
        "characters": characters,
        "souls": souls,
        "equipment": equipment,
        "entryTables": build_entry_tables(loadout, used_entry_ids),
        "sets": sorted(sets.values(), key=lambda x: int(x["id"])),
    }

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(dataset, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # Diagnostics: list text effects that produced no numeric effect at all.
    lines = []
    lines.append(f"characters={len(characters)} souls={len(souls)} equipment={len(equipment)} sets={len(sets)}")
    lines.append(f"dataset bytes={OUT.stat().st_size}")
    for c in characters:
        for g in c["grades"]:
            if g["desc"].strip() and not g["effects"] and not g["attrs"]:
                lines.append(f"UNPARSED grade {c['id']} {c['name']} g{g['grade']}: {g['desc'][:120]}")
    for s in souls:
        for g in s["grades"]:
            if g["desc"].strip() and not g["effects"] and not g["attrs"]:
                lines.append(f"UNPARSED soul {s['id']} {s['name']} g{g['grade']}: {g['desc'][:120]}")
    for e in equipment:
        for en in e["entries"]:
            if en["desc"].strip() and not en["attrs"] and not en["effects"]:
                lines.append(f"UNPARSED equip {e['id']} {e['name']} {en['name']}: {en['desc'][:120]}")
    for st in sets.values():
        for ef in st["effects"]:
            if ef["desc"].strip() and not ef["effects"]:
                lines.append(f"UNPARSED set {st['id']} {st['name']} {ef['pieces']}pc: {ef['desc'][:120]}")
    REPORT.write_text("\n".join(lines), encoding="utf-8")
    print("\n".join(lines[:40]))
    print(f"... report written to {REPORT}")


if __name__ == "__main__":
    main()
