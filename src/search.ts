import { countryName } from './places.ts'
import type { Application } from './types.ts'

// Buscar un nombre de `names` trae también todo el grupo. Un término de `related` se busca solo a sí mismo.
const GROUPS: { names: string[]; related: string[] }[] = [
  { names: ['qa', 'quality assurance', 'testing', 'tester', 'test', 'pruebas'], related: ['calidad', 'quality', 'sdet', 'selenium', 'cypress', 'playwright', 'appium', 'istqb'] },
  { names: ['bi', 'business intelligence', 'inteligencia de negocios'], related: ['power bi', 'powerbi', 'tableau', 'looker', 'qlik', 'qlikview', 'dax', 'metabase'] },
  { names: ['data', 'datos'], related: ['bi', 'business intelligence', 'power bi', 'powerbi', 'sql', 'etl', 'analytics', 'tableau', 'looker'] },
  { names: ['frontend', 'front end', 'front'], related: ['react', 'angular', 'vue', 'svelte', 'nextjs', 'maquetador'] },
  { names: ['backend', 'back end', 'back'], related: ['node', 'nodejs', 'java', 'spring', 'django', 'laravel', 'golang', 'net'] },
  { names: ['fullstack', 'full stack'], related: [] },
  { names: ['dev', 'developer', 'desarrollador', 'desarrolladora', 'programador', 'programadora'], related: ['desarrollo', 'development', 'software engineer', 'frontend', 'front end', 'backend', 'back end', 'fullstack', 'full stack'] },
  { names: ['mobile', 'movil'], related: ['android', 'ios', 'flutter', 'react native', 'kotlin', 'swift'] },
  { names: ['devops', 'sre', 'cloud', 'infraestructura'], related: ['aws', 'azure', 'gcp', 'kubernetes', 'docker', 'terraform', 'site reliability', 'infrastructure'] },
  { names: ['ia', 'ai', 'inteligencia artificial', 'artificial intelligence', 'ml', 'machine learning'], related: ['llm', 'deep learning', 'nlp', 'data scientist'] },
  { names: ['ux', 'ui', 'diseno', 'disenador', 'disenadora', 'design', 'designer'], related: ['figma', 'product design'] },
  { names: ['soporte', 'support', 'help desk', 'helpdesk'], related: ['mesa de ayuda', 'service desk', 'soporte tecnico', 'technical support'] },
  { names: ['seguridad', 'security', 'ciberseguridad', 'cybersecurity'], related: ['pentester', 'soc', 'infosec'] },
  { names: ['pm', 'project manager', 'product manager'], related: ['product owner', 'scrum master', 'jefe de proyecto', 'lider de proyecto'] },
  { names: ['rrhh', 'hr', 'recursos humanos', 'human resources'], related: ['recruiter', 'talent', 'reclutador', 'reclutadora', 'people'] },
]

/** Minúsculas sin acentos ni signos, con un espacio en cada punta para poder buscar palabras enteras. */
const normalize = (s: string) =>
  ` ${s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}+#]+/gu, ' ').trim()} `

// Los términos cortos (QA, BI) tienen que ser la palabra completa; los largos aceptan terminaciones ("tester" y "testers").
const hasTerm = (text: string, term: string) => text.includes(term.length <= 3 ? ` ${term} ` : ` ${term}`)
// Lo que no está en ningún grupo: hasta 3 letras, comienzo de palabra; más largo, en cualquier parte.
const hasWord = (text: string, word: string) => text.includes(word.length <= 3 ? ` ${word}` : word)

export function parseQuery(query: string) {
  let rest = normalize(query)
  const terms: string[][] = []
  const names = GROUPS.flatMap((g) => g.names.map((name) => ({ name, all: [...g.names, ...g.related] })))
    .sort((a, b) => b.name.length - a.name.length)
  for (const { name, all } of names) {
    if (!rest.includes(` ${name} `)) continue
    rest = rest.replace(` ${name} `, ' ')
    terms.push([name, ...all.filter((t) => t !== name)])
  }
  return { terms, words: rest.split(' ').filter(Boolean) }
}

/** Devuelve un filtro: cada palabra buscada (o algo relacionado con ella) tiene que aparecer. */
export function matcher(query: string) {
  const { terms, words } = parseQuery(query)
  return (a: Application) => {
    const text = normalize([a.role, a.company, a.city, a.country && countryName(a.country), a.source, a.notes].filter(Boolean).join(' | '))
    return terms.every((group) => group.some((t) => hasTerm(text, t))) && words.every((w) => hasWord(text, w))
  }
}
