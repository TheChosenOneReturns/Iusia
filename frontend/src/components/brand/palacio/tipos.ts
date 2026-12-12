/** Una fase de la obra: lo que se graba entre `inicio` y `inicio + duracion` segundos, en el orden en que se dibujó. */
export interface FaseObra {
  id: string
  inicio: number
  duracion: number
  /** Línea de trazado: se dibuja fuerte y queda tenue. */
  guia: boolean
  /** Cada línea de la fase, aunque sea fina, se dibuja sola y con su luz (la gloria del frontón). */
  luz?: boolean
  /** El color de la fase en las láminas del sitio (oro, jade, sello o lacre); sin él, la tinta del grabado. */
  tinta?: string
  /** `largo`: lo que mide la ruta en unidades del lienzo, para la estela de la luz que la dibuja. */
  trazos: { ancho: number; largo: number; d: string }[]
}

export interface Obra {
  ancho: number
  alto: number
  fases: FaseObra[]
}
