export type EffectKind =
  | 'stat'
  | 'mult'
  | 'allElement'
  | 'enemyDef'
  | 'vuln'
  | 'elementVuln'
  | 'overloadDmg'

export type Condition = 'self' | 'break' | 'onHit' | 'onDodge' | 'onHeal' | 'utility'

export interface Effect {
  kind: EffectKind
  stat?: string
  skill?: string
  element?: string
  value: number
  condition: Condition
  stacks: number
  triggered: boolean
  requiredElements?: string[]
  source?: string
  text?: string
}

export interface AttrMap {
  [stat: string]: number
}

export interface Rune {
  slot: number
  itemId: string
  name: string
  attrs: AttrMap
}

export interface Rank {
  rank: number
  levelLimit: number
  attrs: AttrMap
  runes: Rune[]
}

export interface Grade {
  grade: number
  name: string
  desc: string
  attrs: AttrMap
  effects: Effect[]
}

export interface Skill {
  title: string
  text: string
  type: 'active' | 'passive'
}

export interface Passive {
  title: string
  text: string
  effects: Effect[]
}

export interface RotationComponent {
  category: string
  share: number
  basis: 'ATK' | 'DEF' | 'HP'
  elements: [string, number][]
  overloadMarks?: number
}

export interface Rotation {
  nominal: number
  components: RotationComponent[]
  marks: number
}

export interface ComboConditional {
  /** Minimum number of the listed marks that must be held. */
  marks: number
  elements: string[]
  kind: 'elementBonus' | 'multiplier'
  element?: string
  value: number
  label: string
}

export interface ComboMarkPart {
  element: string
  count: number
}

export interface ComboMarkDamage extends ComboMarkPart {
  damage: number
  /** 40% per mark, before the element/strength/crit factors. */
  multiplier: number
  elementFactor: number
  elementBonus: number
}

export interface CharacterCombo {
  id: string
  name: string
  category: string
  basis: 'ATK' | 'DEF' | 'HP'
  /** One entry per skill level (index 0 = Lv1). */
  multipliers: number[]
  /** Actual element split of this combo, normalized to 1. */
  elements: [string, number][]
  markCost: number
  markMax: number
  markGain: number
  /** Alternative consumption plans; each plan lists the marks of one cast. */
  markPlans?: ComboMarkPart[][]
  /** Whether consuming the marks also deals overload damage. */
  markDealsDamage?: boolean
  conditionals?: ComboConditional[]
  note?: string
}

export interface Character {
  id: string
  name: string
  rarity: number
  profession: string
  professionId: string
  mainElement: string
  subElement: string | null
  subtitle: string
  signatureSoulId?: string | null
  fourStarSignatureSoulId?: string | null
  base: AttrMap[]
  ranks: Rank[]
  grades: Grade[]
  skills: Skill[]
  combos?: CharacterCombo[]
  passives: Passive[]
  rotation: Rotation
}

export interface SoulGrade {
  grade: number
  level: number
  name: string
  desc: string
  attrs: AttrMap
  effects: Effect[]
  conditional?: boolean
}

export interface SoulRank {
  rank: number
  levelLimit: number
  bonus: AttrMap
}

export interface Soul {
  id: string
  name: string
  rarity: number
  profession: string
  professionId: string
  maxLevel: number
  attrs: Record<string, number[]>
  ranks: SoulRank[]
  grades: SoulGrade[]
  text: string
}

export interface EquipmentMain {
  stat: string
  value: number
  name: string
}

export interface EquipmentEntry {
  id: string
  star: number
  level: number
  name: string
  desc: string
  attrs: AttrMap
  effects: Effect[]
}

export interface EntryLevel {
  level: number
  name: string
  desc: string
  attrs: AttrMap
  effects: Effect[]
}

export interface EntryTable {
  id: string
  name: string
  maxLevel: number
  hasLv10Passive: boolean
  levels: EntryLevel[]
}

export interface Equipment {
  id: string
  name: string
  slot: number
  slotName: string
  rarity: number
  main: EquipmentMain[]
  entries: EquipmentEntry[]
  setId: string | null
  setName: string | null
  desc: string
}

export interface SetEffect {
  pieces: number
  desc: string
  effects: Effect[]
}

export interface EquipmentSet {
  id: string
  name: string
  effects: SetEffect[]
}

export interface Dataset {
  meta: {
    schema?: string
    version: string
    source: string
    sourceVersion?: string
    fetchedAt?: string
    notes?: string[]
  }
  stats: Record<string, string>
  characters: Character[]
  souls: Soul[]
  equipment: Equipment[]
  entryTables: EntryTable[]
  sets: EquipmentSet[]
}

export interface SlotItem {
  slot: number
  slotName: string
  item: Equipment
}

export interface DamageComponentResult {
  category: string
  share: number
  ratio: number
  basis: 'ATK' | 'DEF' | 'HP'
  damage: number
  defFactor: number
  elementFactor: number
  generalFactor: number
  strengthFactor: number
  critFactor: number
  critRate: number
  critMult: number
}

export interface DamageResult {
  total: number
  components: DamageComponentResult[]
  stats: FinalStats
  setBonuses: { setId: string; name: string; pieces: number }[]
}

export interface ComboFactors {
  basis: 'ATK' | 'DEF' | 'HP'
  basisValue: number
  multiplier: number
  ratio: number
  defenseFactor: number
  elementFactor: number
  generalFactor: number
  strengthFactor: number
  critFactor: number
  critRate: number
  critMult: number
}

export interface ComboElementDamage {
  element: string
  share: number
  multiplier: number
  damage: number
  elementFactor: number
  elementBonus: number
}

export interface ComboBuffView {
  label: string
  value: string
  source: string
  scope: 'base' | 'full'
}

export interface ActiveBuff {
  label: string
  value: string
  source: string
  stat?: string
  skill?: string
  element?: string
  kind: EffectKind | 'main'
}

export interface ComboDamageResult {
  id: string
  name: string
  category: string
  multiplier: number
  fullMultiplier: number
  baseDamage: number
  fullDamage: number
  markDamage: number
  markCost: number
  markMax: number
  markGain: number
  markPlans: ComboMarkPart[][]
  markPlan: ComboMarkPart[]
  markBreakdown: ComboMarkDamage[]
  note: string
  elements: ComboElementDamage[]
  fullElements: ComboElementDamage[]
  factors: ComboFactors
  fullFactors: ComboFactors
  conditionals: string[]
  buffs: ComboBuffView[]
}

export interface FinalStats {
  atk: number
  def: number
  hp: number
  critRate: number
  critDmg: number
  overload: number
  overloadCrit: number
  pen: number
  flatPen: number
  damageBonus: number
  elements: Record<string, number>
  allElement: number
  overloadDmg: number
  enemyDefReduction: number
  vulnerability: number
}

export interface CandidateEntry {
  id: string
  name: string
  level: number
  maxLevel: number
  hasLv10Passive: boolean
}

export interface Candidate {
  score: number
  items: SlotItem[]
  entries: CandidateEntry[]
  stats: FinalStats
  /** Every equipped set, including those below the 2-piece threshold. */
  equippedSets: { setId: string; name: string; pieces: number }[]
  /** Equipped sets that actually activate at least the 2-piece effect. */
  setBonuses: { setId: string; name: string; pieces: number }[]
  components: DamageComponentResult[]
  combos: ComboDamageResult[]
  skillLevel: number
  signature: string
}

export type OptimizeMode = 'max' | 'stable'

export interface OptimizeRequest {
  characterId: string
  grade: number
  soulId: string | null
  soulStar?: number
  level: number
  rankLimit?: number
  mode: OptimizeMode
  seq?: number
}

export interface OptimizeResponse {
  candidates: Candidate[]
  top: Candidate[]
  combos: number
  elapsedMs: number
}
