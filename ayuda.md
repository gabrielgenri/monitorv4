# MonitorV4 PWA · Lector RSS & Crawler Inteligente (La Rioja, Argentina)

Aplicación Web Progresiva (**PWA**) instalable en Android, iOS y escritorio, impulsada por **GitHub Pages** y **GitHub Actions (Node 24)** para el monitoreo automatizado de **53 fuentes** de la Provincia de La Rioja, Argentina (20 medios de comunicación, 20 entidades e instituciones gubernamentales, 6 universidades y 7 centros de investigación).

## Estructura del Repositorio

```text
.
├── .github/
│   └── workflows/
│       └── monitor-v4-larioja.yml   # Pipeline CI/CD Node 24 (3x al día + manual)
├── assets/
│   ├── icon-192.svg                 # Icono vectorial PWA 192x192
│   └── icon-512.svg                 # Icono vectorial PWA 512x512
├── data/
│   ├── monitor_v4_fuentes.json      # Catálogo de 53 fuentes + 6 taxonomías + reglas
│   └── monitor_v4_noticias.json     # Notas consolidadas, síntesis cross-canal y adjuntos
├── scripts/
│   └── monitor_v4_recolector.py     # Recolector híbrido RSS/Atom + Crawl HTML limpio
├── index.html                       # Interfaz PWA minimalista estilo RSS
├── manifest.webmanifest             # Manifiesto de instalación PWA
├── sw.js                            # Service Worker (App Shell + lectura offline)
├── requirements.txt                 # Dependencias Python
└── README.md
```

## Despliegue en GitHub (Paso a Paso)

1. **Sube los archivos** a la rama `main` de tu repositorio respetando la estructura de carpetas.
2. **Habilita permisos de escritura en Actions:**
   - Ve a **Settings → Actions → General → Workflow permissions**.
   - Selecciona **Read and write permissions** y guarda.
3. **Activa GitHub Pages:**
   - Ve a **Settings → Pages**.
   - En **Source**, elige **Deploy from a branch**, selecciona la rama `main` y la carpeta `/ (root)`, y guarda.
4. **Ejecuta la primera recolección en vivo:**
   - Entra en **Actions → MonitorV4 PWA Crawl y RSS La Rioja (Node 24 / 3x al dia)** y pulsa **Run workflow**.
   - El cron programado (`0 11,16,22 * * *` UTC) correrá automáticamente a las **08:00, 13:00 y 19:00** (hora de La Rioja, UTC-3).
5. **Instala la PWA:**
   - Abre la URL de GitHub Pages en Chrome, Edge o Safari móvil y pulsa **+ Instalar App** (o *Agregar a pantalla de inicio*) para usarla como aplicación nativa con soporte offline.