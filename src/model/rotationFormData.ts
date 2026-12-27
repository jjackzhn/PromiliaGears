/**
 * Machine-readable 24-character skill-form audit for rotation planning.
 *
 * The catalog records what each form is, whether the rotation currently
 * models it, and what evidence/gap remains. It is descriptive data: adding a
 * record does not by itself add a new executable form to the timeline.
 */
import actionData from '../../public/data/actiondata.json'

export type RotationFormStatus = 'modeled' | 'modeled_approx' | 'not_modeled' | 'manual_only'

export interface RotationFormRecord {
  id: string
  name: string
  category: string
  status: RotationFormStatus
  comboId: string | null
  multipliersLv12: number | null
  hitCount: number | null
  triggerInput: string
  precondition: string | null
  derivedFrom: string | null
  controlCandidates: string[]
  controlConfidence: string
  gap: string | null
}

export interface RotationFormAuditSummary {
  characters: number
  forms: number
  counts: Record<string, number>
  unusedCombos: string[]
}

export const ROTATION_FORM_AUDIT_SUMMARY =
  actionData.formAuditSummary as unknown as RotationFormAuditSummary

export const ROTATION_FORM_AUDIT =
  actionData.formAudit as unknown as Record<string, RotationFormRecord[]>
