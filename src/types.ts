export type Status = 'saved' | 'applied' | 'screening' | 'interview' | 'offer' | 'rejected' | 'withdrawn'
export type WorkMode = 'remote' | 'hybrid' | 'onsite'

export interface HistoryEntry {
  date: string
  status: Status
  note?: string
}

export interface Application {
  id: string
  company: string
  role: string
  url?: string | null
  country?: string | null
  city?: string | null
  timezone?: string | null
  workMode?: WorkMode | null
  status: Status
  appliedAt?: string | null
  salary?: string | null
  source?: string | null
  contact?: string | null
  coverLetter?: string | null
  coverLetterFile?: string | null
  notes?: string | null
  nextStep?: string | null
  nextStepDate?: string | null
  history: HistoryEntry[]
  createdAt?: string
}

export type Draft = Partial<Omit<Application, 'id' | 'history' | 'coverLetterFile' | 'createdAt'>> & {
  event?: { date?: string; note?: string }
}

export const STATUS_LABEL: Record<Status, string> = {
  saved: 'Guardada',
  applied: 'Postulada',
  screening: 'En revisión',
  interview: 'Entrevista',
  offer: 'Oferta',
  rejected: 'Rechazada',
  withdrawn: 'Retirada',
}
export const STATUSES = Object.keys(STATUS_LABEL) as Status[]
export const MODE_LABEL: Record<WorkMode, string> = { remote: 'Remoto', hybrid: 'Híbrido', onsite: 'Presencial' }
