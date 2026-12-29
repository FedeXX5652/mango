import { useState } from "react"

// Toque largo en movil: 500 ms sin soltar llama a `onLargo`. Se cancela si el
// dedo se mueve (scroll) o se suelta antes. Devuelve los manejadores del puntero.
export function useToqueLargo(onLargo: () => void) {
  const [timer, setTimer] = useState<number | null>(null)
  function cancelar() {
    if (timer !== null) {
      clearTimeout(timer)
      setTimer(null)
    }
  }
  return {
    iniciar: () => setTimer(window.setTimeout(onLargo, 500)),
    cancelar,
  }
}
