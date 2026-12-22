# Applymatic

Tus postulaciones laborales en un mapa del mundo que se enciende a medida que te postulás.

- Contadores: total, hoy, esta semana, en proceso, porcentaje de respuesta y países.
- Mapa de puntos: cuantas más postulaciones tiene un país, más brilla. Tocalo para filtrar.
- Cada postulación guarda el link de la oferta, empresa, puesto, lugar, modalidad, zona horaria (UTC), sueldo, contacto, notas y la carta de presentación (texto o archivo).
- Seguimiento manual: cambios de estado con fecha y nota, y próximos pasos.
- Sin login ni base de datos: todo queda en `data/`, en tu computadora.

## Usarla

Necesitás [Node.js](https://nodejs.org) 22.18 o superior.

```sh
npm install
npm start
```

Abrí http://localhost:4180.

### Desde el celular

```sh
npm run start:lan
```

La terminal muestra la dirección para abrir en el celular, conectado a la misma red wifi. Como no hay login, cualquiera en esa red puede ver y cambiar tus datos: usalo solo en una red de confianza.

## Con un agente de IA

Abrí esta carpeta con tu agente (Claude Code u otro) y pedile, por ejemplo: "registrá esta postulación: <link>". Las instrucciones para el agente están en [AGENTS.md](AGENTS.md). Si la página está abierta, los cambios aparecen solos en unos segundos.

## Tus datos

| Archivo | Contenido |
|---|---|
| `data/applications.json` | Todas las postulaciones |
| `data/cover-letters/` | Cartas adjuntas |

Git ignora la carpeta `data/`, así que no se sube a GitHub. Hacé una copia de seguridad de vez en cuando.

## Publicarla

El sitio publicado es una copia **en modo lectura**: muestra los datos que había al compilarlo.

```sh
npm run build:public
```

Subí la carpeta `dist/` a cualquier hosting de sitios estáticos.

**Atención:** `build:public` incluye todas tus postulaciones, con notas, contactos, sueldos y cartas. Cualquiera que tenga la dirección puede verlas. `npm run build` compila la página sin tus datos.

## Desarrollo

```sh
npm run dev           # recarga automática
npm test              # pruebas
npm run generate:map  # regenera src/map-dots.json
```

Los límites de los países salen de [Natural Earth](https://www.naturalearthdata.com), mediante `world-atlas`.
