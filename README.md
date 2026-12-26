# Applymatic

Tus postulaciones laborales en un mapa del mundo que se enciende a medida que te postulás.

- Contadores: total, hoy, esta semana, en proceso, porcentaje de respuesta y países.
- Mapa de puntos: cuantas más postulaciones tiene un país, más brilla. Tiene las fronteras marcadas y zoom por región. Tocá un país para filtrar.
- Buscador: entiende términos relacionados. "QA" también trae testing y "BI" también trae Power BI. Los grupos están en `src/search.ts`.
- Cada postulación guarda el link de la oferta, empresa, puesto, lugar, modalidad, zona horaria (UTC), sueldo, contacto, notas y la carta de presentación (texto o archivo).
- Seguimiento manual: cambiá el estado desde la lista, o abrí la postulación para agregar fecha, nota y próximos pasos.
- Sin cuentas propias ni base de datos: tus postulaciones se guardan en un repo privado tuyo.

## Usarla

Al abrir la página ves una demo con datos ficticios. Para usarla con los tuyos, tocá **Usar con mis datos** y seguí los pasos:

1. Creá un repo **privado** en GitHub, por ejemplo `applymatic-data`.
2. Creá una [clave de acceso](https://github.com/settings/personal-access-tokens/new?name=Applymatic&expires_in=365&contents=write) que solo tenga permiso "Contents: Read and write" sobre ese repo.
3. Pegá la clave en la página. Repetilo en cada dispositivo.

La página se comunica directo con GitHub: ni la clave ni los datos pasan por otro servidor. La clave queda guardada en el navegador, así que no la conectes en dispositivos ajenos. Podés anularla cuando quieras desde GitHub.

## Con un agente de IA

Dale acceso a tu repo de datos. Al conectarlo por primera vez, la página agrega ahí un `AGENTS.md` con las instrucciones para el agente. Lo que cargue aparece en la página en menos de un minuto.

## Tener tu propia copia

Hacé un fork e importalo en [Vercel](https://vercel.com/new). No hay que configurar nada: `vercel.json` ya trae lo necesario. También podés compilarla con `npm run build` y subir `dist/` a cualquier hosting de sitios estáticos.

## Usarla sin GitHub

Con [Node.js](https://nodejs.org) 22.18 o superior, los datos quedan en la carpeta `data/` de tu computadora:

```sh
npm install
npm start
```

Abrí http://localhost:4180. Con `npm run start:lan` también la abrís desde el celular en la misma red wifi, pero cualquiera en esa red puede ver y cambiar tus datos. Git ignora `data/`; hacé una copia de seguridad de vez en cuando.

## Desarrollo

```sh
npm run dev           # recarga automática
npm test              # pruebas
npm run generate:map  # regenera src/map-dots.json
```

Los límites de los países salen de [Natural Earth](https://www.naturalearthdata.com), mediante `world-atlas`.

Las banderas usan la fuente [Twemoji Country Flags](https://github.com/talkjs/country-flag-emoji-polyfill), con gráficos de [Twemoji](https://github.com/jdecked/twemoji) (CC BY 4.0), porque Windows no las dibuja.
