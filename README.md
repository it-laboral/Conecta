# Conecta

# ITB Conecta

ITB Conecta es una plataforma web que vincula a postulantes (estudiantes del ITB) con empresas que publican ofertas laborales. Cuenta con un frontend en Angular, una API REST en Node.js/Express y una base de datos MySQL/MariaDB llamada `conecta`. Las cuentas de postulantes y empresas quedan en estado pendiente hasta que un administrador las habilita.


## Tecnologías utilizadas

**Frontend** (`package.json` de la raíz)

- Angular 21 (componentes standalone, rutas con guards por rol e interceptor de autenticación)
- TypeScript y SCSS
- RxJS
- Chart.js (gráficos del panel de reportes)
- jsPDF y html2canvas (generación del PDF del currículum)
- Font Awesome
- Prettier (configuración en `.prettierrc`)

**Backend** (`backend/package.json`)

- Node.js con Express 5
- `mysql2` (pool de conexiones a MySQL/MariaDB)
- `jsonwebtoken` (autenticación con JWT) y `bcrypt` (hash de contraseñas)
- `multer` (carga de fotos, logos y CV)
- `nodemailer` (envío de correos mediante Gmail)
- `dotenv` y `cors`

**Base de datos**

- MySQL/MariaDB. El archivo `conecta.sql` es un volcado de phpMyAdmin generado con MariaDB 10.4.32.

**Pruebas**

- Vitest (pruebas unitarias de Angular, `ng test`)
- Playwright (pruebas end-to-end, carpeta `e2e/`)
- k6 (pruebas de carga, carpeta `test-k6/`)

## Estructura del repositorio

```text
Conecta/
├── backend/                      # API REST (Node.js + Express)
│   ├── db.js                     # Pool de conexión a MySQL (usa variables de entorno)
│   ├── server.js                 # Punto de entrada: login, registros y montaje de rutas
│   ├── middlewares/
│   │   ├── auth.middleware.js    # Verificación del token JWT
│   │   └── upload.middleware.js  # Configuración de multer (fotos, logos y CV)
│   ├── routes/
│   │   ├── admin.js
│   │   ├── auth.routes.js        # Recuperación y restablecimiento de contraseña
│   │   ├── contacto.routes.js
│   │   ├── ofertas.routes.js
│   │   ├── perfilEmpresa.routes.js
│   │   ├── perfilPostulante.routes.js
│   │   └── postulaciones.routes.js
│   ├── package.json
│   └── .env                      # Local, ignorado por Git (ver "Variables de entorno")
├── src/                          # Frontend Angular
│   ├── app/
│   │   ├── componentes/          # header y footer
│   │   ├── constants/            # carreras
│   │   ├── guards/               # auth, admin, empresa y postulante
│   │   ├── interceptors/         # auth.interceptor.ts
│   │   ├── pagina/               # buscador, contacto, ofertas, panel-admin (reportes y skills),
│   │   │                         # perfiles (curriculum, empresa, postulante, sidebar),
│   │   │                         # postulaciones, principal, recuperar, registrar, sesion
│   │   ├── services/             # Servicios que consumen la API
│   │   └── app.routes.ts
│   └── styles/
├── public/                       # Logos, imágenes y banderas
├── e2e/                          # Pruebas Playwright
├── test-k6/                      # Scripts de carga k6
├── conecta.sql                   # Volcado de la base de datos
├── InstructivoTerminal.txt       # Instructivo de conexión frontend, backend y BD
├── Test.txt                      # Instructivo de pruebas
├── playwright.config.ts
├── angular.json
├── package.json
└── start.bat                     # Script de arranque para Windows
```

## Requisitos previos

- **Node.js y npm.** El repositorio declara `npm@11.11.1` en `packageManager`. Se recomienda usar una versión de Node.js compatible con Angular 21.
- **MySQL o MariaDB** en ejecución local. El `InstructivoTerminal.txt` usa XAMPP (Apache y MySQL) y el puerto 3306 como ejemplo.
- Una herramienta para importar el archivo SQL (phpMyAdmin, línea de comandos de MySQL u otra).
- **Opcional, solo para pruebas:** navegadores de Playwright (`npx playwright install`) y [k6](https://k6.io/) instalado en el sistema operativo.

## Instalación y ejecución local

### 1. Clonar el repositorio e instalar dependencias

```bash
# Frontend (desde la raíz del proyecto)
npm install

# Backend
cd backend
npm install
```

### 2. Preparar la base de datos y las variables de entorno

Conexion fronted, backend y BD

1)Abrir terminal en la carpeta del proyecto Conecta e ingresar: cd backend. 
(una vez dentro, escribir: node server.js)
..\..\backend>node server.js
(Aparecerá algo como: )
◇ injected env (5) from .env // tip: ⌘ override existing { override: true }
◇ injected env (0) from .env // tip: ⌘ suppress logs { quiet: true }
Servidor corriendo en http://localhost:3000

(luego ir al navegador y escribir)(para asegurarse que este corriendo)
http://localhost:3000/test-db
el mensaje que saldrá algo así: {"mensaje":"Conexión exitosa.","resultado":2}
dejar la terminal abierta y corriendo.
2)Tener abierto el xampp:Apache y MySQL
3)y el localhost4200 del proyecto en otra terminal

# Revisar en carpeta backend en archivo db.js el puerto y 
cambiar el que usen si es el 3306 dejarlo si no guardar. 

Opcion2:

El archivo `start.bat' compila para levantar las 2 consolas y puertos con comando:  `.\start`.
Esto ejecuta `ng serve`. Luego abre `http://localhost:4200/`.
Para comprobar la conexión con la base de datos, abre en el navegador `http://localhost:3000/test-db`. Si todo está bien, responde con un mensaje de conexión exitosa. 


| Comando | Descripción |
| --- | --- |
| `npm start` | Servidor de desarrollo (`ng serve`) |
| `npm run build` | Compilación (`ng build`), con salida en `dist/` |
| `npm run watch` | Compilación continua en modo desarrollo |
| `npm test` | Pruebas unitarias (`ng test`) |

## Variables de entorno

El backend lee su configuración desde un archivo `backend/.env`. Ese archivo está excluido del control de versiones (`.gitignore` raíz y `backend/.gitignore`), así que cada persona debe crear el suyo. **No subas credenciales reales al repositorio.**

Variables que usa el código del backend:

```env
# Servidor
PORT=3000

# Base de datos
DB_HOST=<host de MySQL>
DB_USER=<usuario de MySQL>
DB_PASSWORD=<contraseña de MySQL>
DB_NAME=conecta
DB_PORT=<puerto de MySQL, por ejemplo 3306>

# Autenticación (JWT)
JWT_SECRET=<clave secreta propia>
JWT_EXPIRES_IN=<duración del token, por ejemplo 1h>

# Correo (Gmail vía nodemailer)
EMAIL_USER=<cuenta de correo emisora>
EMAIL_PASS=<contraseña de aplicación del correo>
DISABLE_EMAIL=<true para simular el envío> si no false
```

Notas:

- `PORT` es opcional: si no se define, el backend usa 3000.
- `DISABLE_EMAIL=true` evita enviar correos reales en la recuperación de contraseña (`auth.routes.js`) y en el formulario de contacto (`contacto.routes.js`). Los avisos de activación de cuentas se envían desde `backend/routes/admin.js`, que no consulta esta variable.
- Según `InstructivoTerminal.txt`, si tu MySQL no usa el puerto 3306, ajustá `DB_PORT` y reiniciá el backend.

## Base de datos

El repositorio incluye `conecta.sql`, con la estructura de las tablas. El archivo no incluye `CREATE DATABASE`, por lo que la base debe crearse antes de importar.

1. Iniciá MySQL/MariaDB (por ejemplo, desde XAMPP).
2. Creá una base de datos llamada `conecta`.

   ```sql
   CREATE DATABASE conecta CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
   ```

3. Importá el archivo `conecta.sql` en esa base. Dos opciones:
   - Desde phpMyAdmin: seleccioná la base `conecta`, pestaña **Importar** y elegí `conecta.sql`.
   - Desde la línea de comandos: `mysql -u <usuario> -p conecta < conecta.sql`
4. Verificá que `DB_NAME=conecta` esté en `backend/.env`.

Tablas definidas en el archivo: `administrador`, `categoria_skill`, `empresa`, `ofertas`, `oferta_skill`, `perfil_empresa`, `perfil_postulante`, `postulacion`, `postulante`, `postulante_skill` y `skill`.

## Puertos locales

| Servicio | URL local |
| --- | --- |
| Frontend (Angular) | `http://localhost:4200` |
| Backend (Express) | `http://localhost:3000` |
| Base de datos MySQL | Según `DB_PORT` (el instructivo menciona 3306) |

Las URLs de la API están escritas en el código del frontend como `http://localhost:3000` (por ejemplo, en `src/app/services/`), por lo que el backend debe correr en ese puerto para que la aplicación funcione.

## Funcionalidades por rol

Según el código del frontend (`src/app`) y del backend (`backend/routes`):

### Acceso general (sin sesión)

- Página principal con ofertas destacadas.
- Cartelera de ofertas vigentes (`/ofertas`).
- Registro como postulante o como empresa.
- Inicio de sesión.
- Formulario de contacto (`/contacto`).
- Solicitud y restablecimiento de contraseña (`/solicitar-recupero` y `/restablecer-password`).

Tanto postulantes como empresas se registran en estado *Pendiente*. El inicio de sesión se rechaza mientras la cuenta esté pendiente, inactiva o rechazada.

### Postulante

- Edición del perfil (ubicación, perfil profesional, stack técnico y habilidades, redes y portafolio).
- Carga de foto de perfil y de un archivo de CV.
- Armado del currículum en la aplicación, con secciones de datos personales, perfil profesional, formación académica, experiencia laboral, habilidades, idiomas, cursos y certificaciones, y proyectos. Incluye vista previa y descarga en PDF.
- Postulación a ofertas vigentes y consulta de sus postulaciones.
- Cancelación de sus postulaciones.
- Buscador de empresas.

### Empresa

- Edición del perfil de empresa y carga de logo.
- Publicación, edición y eliminación de ofertas, con modalidad, experiencia, duración y habilidades requeridas.
- Ampliación de la vigencia de una oferta.
- Listado de sus ofertas (`/mis-ofertas`) y de los candidatos de cada oferta.
- Cambio del estado de una postulación entre *Pendiente*, *En Revision*, *Aceptado*, *Rechazado*, *Seleccionado*.
- Buscador de postulantes.

### Administrador (`/panel-admin`)

- Métricas generales y conteo de cuentas pendientes.
- Listado de postulantes, empresas, ofertas y postulaciones.
- Cambio del estado de postulantes y empresas (el backend envía un correo de aviso al activar una cuenta).
- Eliminación de ofertas y de postulaciones.
- Alta, edición y baja de skills y categorías de skills.
- Reportes y estadísticas con gráficos (Chart.js). Tres reportes pueden descargarse en formato CSV: postulantes por skills, empresas por stack y ofertas laborales.

## Pruebas y validaciones existentes

Este repositorio contiene los siguientes archivos de prueba. No se documentan resultados de ejecución.

### Pruebas unitarias (Vitest)

```bash
npm test
```

Existen especificaciones básicas en `src/app/app.spec.ts` y en las carpetas `registrar-home` y `registrar-postulante`.

### Pruebas end-to-end (Playwright)

Carpeta `e2e/`. Según `Test.txt`, requieren frontend, backend y base de datos en ejecución. Si hace falta, instalá los navegadores con `npx playwright install`.

| Archivo | Cubre |
| --- | --- |
| `autenticacion.spec.ts` | Inicio de sesión de postulante y de empresa |
| `registro.spec.ts` | Registro de postulante y de empresa |
| `empresa.spec.ts` | Edición del perfil de empresa |
| `postulante.spec.ts` | Edición del perfil y carga del CV del postulante |
| `crear-oferta.spec.ts` | Publicación de una oferta por una empresa |

Ejemplos de ejecución (indicados en `Test.txt`):

```bash
npx playwright test empresa.spec.ts --headed   # con navegador visible
npx playwright test empresa.spec.ts --debug    # con panel de depuración
npx playwright test empresa.spec.ts --ui       # modo interactivo
```

`playwright.config.ts` usa `http://localhost:4200` como `baseURL`, el proyecto `chromium`, un timeout de 30 s, `headless: false` y video activado.

### Pruebas de carga (k6)

Carpeta `test-k6/`: `stress-postulante.js`, `stress-empresa.js` y `stress-combined.js`.

```bash
k6 run test-k6/stress-postulante.js
k6 run test-k6/stress-empresa.js
k6 run test-k6/stress-combined.js
```

- Las pruebas end-to-end y de carga dependen de datos y cuentas existentes en la base local.
- El envío de correos usa Gmail mediante `nodemailer` y requiere configurar `EMAIL_USER` y `EMAIL_PASS`. `DISABLE_EMAIL` no afecta a los correos de activación de cuentas.
- Los archivos subidos se guardan en `backend/uploads/` (fotos, logos y CV), que está excluido de Git.

## Uso de Git y contribución

- `.gitignore` excluye `node_modules`, `dist`, `.angular/cache`, resultados de Playwright y los archivos `.env` (raíz y `backend/`). `backend/.gitignore` excluye además `uploads/` y los `*.log`.
- `.editorconfig` y `.prettierrc` definen el estilo de código (por ejemplo, `printWidth: 100` y comillas simples).
