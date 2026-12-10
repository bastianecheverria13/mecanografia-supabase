# ⌨️ Duelo de Teclas

**Toda la sala compite escribiendo la misma frase al mismo tiempo. El más rápido gana.**

Hecho en Supabase Builder Day · Santiago · 10 de diciembre de 2026.

## Cómo se juega
1. En la pantalla grande: **Crear sala**. Aparece un QR y un código de 4 letras.
2. Cada persona escanea el QR con su celular y escribe su nombre.
3. El anfitrión pulsa **Empezar ronda**: cuenta regresiva 3, 2, 1 y todos ven la misma frase (dichos chilenos).
4. Las barras de progreso de cada jugador avanzan en vivo en la pantalla grande.
5. Al terminar: podio con palabras por minuto (ppm) y tiempo, y confeti.

## Extras
- 👻 **Fantasma del Récord:** cada carrera queda grabada en Postgres (jsonb). Cuando la frase vuelve a salir, el mejor intento corre como un fantasma en la pantalla grande y la sala compite contra él. Quien lo supera ve la cinemática de "¡Nuevo récord!" y se convierte en el nuevo fantasma.
- 💀 **Modo eliminación:** el último de cada ronda queda fuera hasta que queda un campeón 👑.
- 🎉 **Reacciones del público:** los eliminados y quienes esperan mandan emojis que flotan en la pantalla grande.
- 🏎️ Corredores emoji, ppm en vivo, sonidos, tabla del torneo, frase personalizada, precisión y botón para compartir.
- 🏆 **Récords del evento** en la portada.

## Cómo usa Supabase
- **Auth (anónimo):** cada jugador entra sin registrarse y recibe un usuario anónimo.
- **Database (Postgres + RLS):** tablas `rooms`, `players` y `results`. Solo el anfitrión controla su sala, cada jugador solo escribe su propio resultado, y solo se aceptan resultados mientras la ronda está en juego.
- **RLS de eliminación:** un jugador eliminado no puede registrar resultados (se valida en la base de datos, no en el cliente).
- **Realtime:**
  - *Postgres Changes* para jugadores que se unen, inicio de rondas y resultados.
  - *Broadcast* para el progreso de cada tecla y las reacciones del público (rápido, sin escribir en la base de datos).

Esquema completo en [`supabase/schema.sql`](supabase/schema.sql).

## Stack
HTML + CSS + JavaScript sin build, `@supabase/supabase-js`, desplegado en Vercel.
