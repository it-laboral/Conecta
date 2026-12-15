const { Router } = require('express');
const router = Router();
const db = require('../db');
const multer = require('multer');
const fs = require('fs');
const { uploadFotoPerfil, uploadCV } = require('../middlewares/upload.middleware');

// 🔒 Middlewares de seguridad
const { verificarToken, esDuenioDelPerfil } = require('../middlewares/auth.middleware');
// ====================================================================
// 0. GET: OBTENER TODOS LOS POSTULANTES (PARA EL BUSCADOR DE EMPRESAS)
// (Acceso: Usuarios autenticados)
// ====================================================================

router.get('/', verificarToken, async (req, res) => {
  try {

    const [postulantes] = await db.query(
      `SELECT 
         p.id_postulante, 
         p.nombres, 
         p.apellidos, 
         p.email, 
         p.carrera,
         pf.foto, 
         pf.ciudad, 
         pf.pais, 
         pf.descripcion, 
         pf.especialidad, 
         pf.estado_academico,
         pf.otras_habilidades
       FROM postulante p
       LEFT JOIN perfil_postulante pf ON p.id_postulante = pf.id_postulante
       ORDER BY p.apellidos, p.nombres ASC`
    );

    res.json({ 
      success: true, 
      postulantes: postulantes 
    });
  } catch (error) {
    console.error('Error al obtener la lista de postulantes:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Error interno del servidor al obtener la lista de postulantes' 
    });
  }
});
// ====================================================================
// 1. GET: OBTENER PERFIL COMPLETO DEL POSTULANTE
// (Acceso: Usuarios autenticados -> Alumnos, Empresas, Admins)
// ====================================================================
router.get('/perfil/:id_postulante', verificarToken, async (req, res) => {
  const { id_postulante } = req.params;

  try {
    const [postulante] = await db.query(
      `SELECT p.nombres, p.apellidos, p.email, p.carrera,
              pf.foto, pf.ciudad, pf.pais, pf.descripcion AS sobre_mi, pf.especialidad, 
              pf.estado_academico, pf.cv_url, pf.cv_nombre, pf.otras_habilidades,
              pf.github, pf.linkedin, pf.portfolio
       FROM postulante p
       LEFT JOIN perfil_postulante pf ON p.id_postulante = pf.id_postulante
       WHERE p.id_postulante = ?`,
      [id_postulante]
    );

    if (!postulante || postulante.length === 0) {
      return res.status(404).json({ success: false, message: 'Postulante no encontrado' });
    }

    const datos = postulante[0];

    const [skills] = await db.query(
      `SELECT s.skill_id, s.categoria_id, s.nombre 
       FROM postulante_skill ps
       INNER JOIN skill s ON ps.skill_id = s.skill_id
       WHERE ps.id_postulante = ?`,
      [id_postulante]
    );

    const perfilCompleto = {
      nombres: datos.nombres || '',
      apellidos: datos.apellidos || '',
      email: datos.email || '',
      carrera: datos.carrera || '',
      foto: datos.foto || '',
      ciudad: datos.ciudad || '',
      pais: datos.pais || '',
      sobre_mi: datos.sobre_mi || '',
      especialidad: datos.especialidad || '',
      estado_academico: datos.estado_academico || 'Estudiante Avanzado',
      cv_url: datos.cv_url || '',
      cv_nombre: datos.cv_nombre || '',
      otras_habilidades: datos.otras_habilidades || '',
      skills: skills || [],
      redes: {
        github: datos.github || '',
        linkedin: datos.linkedin || '',
        portfolio: datos.portfolio || ''
      }
    };

    res.json({ success: true, data: perfilCompleto });
  } catch (error) {
    console.error('Error al obtener perfil del postulante:', error);
    res.status(500).json({ success: false, message: 'Error interno del servidor' });
  }
});

// ====================================================================
// 2. GET: CATÁLOGO DE SKILLS
// (Acceso: Usuarios autenticados)
// ====================================================================
router.get('/skills/catalogo', verificarToken, async (req, res) => {
  try {
    const [categorias] = await db.query(
      `SELECT categoria_id, Nombre AS nombre_categoria FROM categoria_skill ORDER BY categoria_id ASC`
    );

    const [skills] = await db.query(
      `SELECT skill_id, categoria_id, nombre FROM skill ORDER BY nombre ASC`
    );

    const catalogo = categorias.map(cat => ({
      categoria_id: cat.categoria_id,
      nombre_categoria: cat.nombre_categoria,
      skills: skills.filter(s => s.categoria_id === cat.categoria_id)
    }));

    res.json({ success: true, data: catalogo });
  } catch (error) {
    console.error('Error al cargar catálogo de skills:', error);
    res.status(500).json({ success: false, message: 'Error al obtener catálogo de habilidades' });
  }
});

// ====================================================================
// 3. PUT: ACTUALIZAR DATOS DEL PERFIL
// (Acceso: Solo el dueño del perfil o Admin)
// ====================================================================
router.put('/perfil/:id_postulante', verificarToken, esDuenioDelPerfil, async (req, res) => {
  const { id_postulante } = req.params;
  const {
    ciudad, pais, sobre_mi, especialidad, estado_academico,
    otras_habilidades, redes, skills
  } = req.body;

  try {
    await db.query(
      `INSERT INTO perfil_postulante 
        (id_postulante, ciudad, pais, descripcion, especialidad, estado_academico, otras_habilidades, github, linkedin, portfolio)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        ciudad = VALUES(ciudad),
        pais = VALUES(pais),
        descripcion = VALUES(descripcion),
        especialidad = VALUES(especialidad),
        estado_academico = VALUES(estado_academico),
        otras_habilidades = VALUES(otras_habilidades),
        github = VALUES(github),
        linkedin = VALUES(linkedin),
        portfolio = VALUES(portfolio)`,
      [
        id_postulante,
        ciudad || null,
        pais || null,
        sobre_mi || null,
        especialidad || null,
        estado_academico || null,
        otras_habilidades || null,
        redes?.github || null,
        redes?.linkedin || null,
        redes?.portfolio || null
      ]
    );

    if (Array.isArray(skills)) {
      await db.query(`DELETE FROM postulante_skill WHERE id_postulante = ?`, [id_postulante]);

      if (skills.length > 0) {
        const skillValues = skills.map(skill => [id_postulante, skill.skill_id]);
        await db.query(`INSERT INTO postulante_skill (id_postulante, skill_id) VALUES ?`, [skillValues]);
      }
    }

    res.json({ success: true, message: 'Perfil actualizado correctamente' });
  } catch (error) {
    console.error('Error al actualizar perfil del postulante:', error);
    res.status(500).json({ success: false, message: 'Error al guardar los cambios' });
  }
});

// ====================================================================
// 4. POST: SUBIR Y GUARDAR FOTO DE PERFIL
// (Acceso: Solo el dueño del perfil o Admin)
// ====================================================================
router.post('/perfil/:id_postulante/foto', verificarToken, esDuenioDelPerfil, (req, res) => {
  uploadFotoPerfil.single('foto')(req, res, async (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          success: false,
          message: 'La foto es demasiado grande (máximo 2MB).'
        });
      }
      return res.status(400).json({ success: false, message: err.message });
    }

    if (err) {
      return res.status(400).json({ success: false, message: err.message });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No se subió ninguna imagen o el formato no es válido.'
      });
    }

    const { id_postulante } = req.params;
    const fotoUrl = `/uploads/fotoperf/${req.file.filename}`;

    try {
      await db.query(
        `INSERT INTO perfil_postulante (id_postulante, foto)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE foto = VALUES(foto)`,
        [id_postulante, fotoUrl]
      );

      return res.json({
        success: true,
        message: 'Foto de perfil actualizada correctamente',
        fotoUrl: fotoUrl
      });
    } catch (error) {
      console.error('Error al guardar foto en la BD:', error);
      return res.status(500).json({
        success: false,
        message: 'Error interno al actualizar la base de datos.'
      });
    }
  });
});

// ====================================================================
// 5. POST: SUBIR CV DEL POSTULANTE
// (Acceso: Solo el dueño del perfil o Admin)
// ====================================================================
// ====================================================================
// 5. POST: SUBIR CV Y GUARDAR DATOS EDITABLES
// ====================================================================
router.post('/perfil/:id_postulante/cv', verificarToken, (req, res) => {

  const { id_postulante } = req.params;

  if (
    req.usuario.tipoUsuario !== 'postulante' ||
    String(req.usuario.id_postulante) !== String(id_postulante)
  ) {
    return res.status(403).json({
      success: false,
      message: 'No tenés permisos para modificar este currículum.'
    });
  }

  uploadCV.single('cv')(req, res, async (err) => {

    const eliminarArchivoNuevo = async () => {
      if (req.file?.path) {
        await fs.promises.unlink(req.file.path).catch(() => {});
      }
    };

    if (err) {
      await eliminarArchivoNuevo();

      let mensaje = err.message;

      if (err.code === 'LIMIT_FILE_SIZE') {
        mensaje = 'El CV es demasiado grande. Máximo 5 MB.';
      }

      if (err.code === 'LIMIT_FIELD_VALUE') {
        mensaje = 'Los datos del CV superan los 5 MB permitidos.';
      }

      return res.status(400).json({
        success: false,
        message: mensaje
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No se recibió ningún archivo PDF.'
      });
    }

    let cvDatos;

    try {
      cvDatos = JSON.parse(req.body.cv_datos);

      if (
        !cvDatos ||
        typeof cvDatos !== 'object' ||
        Array.isArray(cvDatos)
      ) {
        throw new Error('Datos inválidos');
      }

    } catch (error) {
      await eliminarArchivoNuevo();

      return res.status(400).json({
        success: false,
        message: 'Los datos editables del CV no son válidos.'
      });
    }

    const cvUrl = `/uploads/cv/${req.file.filename}`;
    const cvNombre = req.file.originalname;

    try {
      await db.query(
        `INSERT INTO perfil_postulante
          (id_postulante, cv_url, cv_nombre, cv_datos)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
          cv_url = VALUES(cv_url),
          cv_nombre = VALUES(cv_nombre),
          cv_datos = VALUES(cv_datos)`,
        [
          id_postulante,
          cvUrl,
          cvNombre,
          JSON.stringify(cvDatos)
        ]
      );

      return res.json({
        success: true,
        message: 'Currículum guardado correctamente.',
        cv_url: cvUrl,
        cv_nombre: cvNombre
      });

    } catch (error) {
      await eliminarArchivoNuevo();

      console.error('Error al guardar CV en la BD:', error);

      return res.status(500).json({
        success: false,
        message: 'No se pudo guardar el currículum.'
      });
    }
  });
});
// ====================================================================
// 6. GET: RECUPERAR DATOS EDITABLES DEL CV
// (Acceso: Solo el postulante dueño del perfil)
// ====================================================================
router.get('/perfil/:id_postulante/cv-datos', verificarToken, async (req, res) => {

  const { id_postulante } = req.params;

  if (
    req.usuario.tipoUsuario !== 'postulante' ||
    String(req.usuario.id_postulante) !== String(id_postulante)
  ) {
    return res.status(403).json({
      success: false,
      message: 'No tenés permisos para acceder a este currículum.'
    });
  }

  try {
    const [rows] = await db.query(
      `SELECT cv_datos, cv_url, cv_nombre
       FROM perfil_postulante
       WHERE id_postulante = ?`,
      [id_postulante]
    );

    const datos = rows[0];

    return res.json({
      success: true,
      data: datos?.cv_datos ?? null,
      cv_url: datos?.cv_url ?? null,
      cv_nombre: datos?.cv_nombre ?? null
    });

  } catch (error) {
    console.error('Error al recuperar datos del CV:', error);

    return res.status(500).json({
      success: false,
      message: 'Error al recuperar los datos del currículum.'
    });
  }
});
module.exports = router;