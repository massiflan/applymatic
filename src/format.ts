const parse = (iso: string) => new Date(`${iso}T12:00:00`)
export const shortDate = (iso: string) => new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' }).format(parse(iso))
export const longDate = (iso: string) => new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', year: 'numeric' }).format(parse(iso))
