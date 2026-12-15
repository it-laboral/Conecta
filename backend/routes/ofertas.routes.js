const express = require('express');
const router = express.Router();
const db = require('../db');

// 🔒 Importar middlewares de seguridad desde tu auth.middleware
const { verificarToken, esEmpresa } = require('../middlewares/auth.middleware');

// =========================================================================
// 1. GET: Obtener todas las categorías con sus habilidades
// (Acceso: Autenticado)
// =========================================================================
router.get('/categorias-skills', verificarToken, async (req, res) => {
    try {
        const [filas] = await db.query(`
            SELECT 
                cs.categoria_id AS categoria_id,
                cs.nombre AS categoria_nombre,
                s.skill_id AS skill_id,
                s.nombre AS skill_nombre
            FROM categoria_skill cs
            INNER JOIN skill s ON cs.categoria_id = s.categoria_id
            ORDER BY cs.nombre ASC, s.nombre ASC
        `);

        const mapaCategorias = new Map();

        for (let row of filas) {
            if (!mapaCategorias.has(row.categoria_id)) {
                mapaCategorias.set(row.categoria_id, {
                    categoria_id: row.categoria_id,
                    nombre: row.categoria_nombre,
                    skills: []
                });
            }

            if (row.skill_id) {
                mapaCategorias.get(row.categoria_id).skills.push({
                    skill_id: row.skill_id,
                    nombre: row.skill_nombre
                });
            }
        }

        res.json(Array.from(mapaCategorias.values()));
    } catch (error) {
        console.error('Error al obtener categorías y skills:', error);
        res.status(500).json({ error: 'Error al consultar habilidades en la base de datos' });
    }
});

/// =========================================================================
// 2. GET: Obtener ofertas vigentes unificadas
// (Acceso: Público / Autenticado)
// =========================================================================
router.get('/vigentes', async (req, res) => {
    try {
        const [ofertas] = await db.query(`
            SELECT 
                o.id_oferta, 
                o.titulo, 
                o.descripcion, 
                o.modalidad, 
                o.experiencia, 
                o.dias_duracion, 
                o.fecha_publicacion,
                o.estado,
                DATE_ADD(o.fecha_publicacion, INTERVAL o.dias_duracion DAY) AS fecha_vencimiento,
                o.id_empresa, 
                e.razonSocial AS razonSocial,
                GROUP_CONCAT(s.nombre SEPARATOR ',') AS skills_nombres_str
            FROM ofertas o
            JOIN empresa e ON o.id_empresa = e.id_empresa
            LEFT JOIN oferta_skill os ON o.id_oferta = os.id_oferta
            LEFT JOIN skill s ON os.skill_id = s.skill_id
            WHERE o.estado = 'Abierta' 
              AND DATE_ADD(o.fecha_publicacion, INTERVAL o.dias_duracion DAY) >= CURDATE()
            GROUP BY o.id_oferta
            ORDER BY o.id_oferta DESC
        `);

        const resultado = ofertas.map(oferta => ({
            ...oferta,
            skills_nombres: oferta.skills_nombres_str ? oferta.skills_nombres_str.split(',') : []
        }));

        res.json(resultado);
    } catch (error) {
        console.error('Error al obtener ofertas:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

// =========================================================================
// 3. POST: Crear una nueva oferta laboral
// (Acceso: Solo rol 'empresa' o 'admin')
// =========================================================================
router.post('/crear', verificarToken, async (req, res) => {
    
    // ✅ Leemos 'rol' o en su defecto 'tipo' si 'rol' viene vacío
    const rolUsuario = (req.usuario?.rol || req.usuario?.tipo || '').toString().toLowerCase();

    // 🔒 Verificar rol
    if (rolUsuario !== 'empresa' && rolUsuario !== 'admin') {
        return res.status(403).json({ OK: false, error: 'Solo las empresas pueden publicar ofertas.' });
    }

    // 🔒 Extraemos el id_empresa contemplando distintas propiedades del token
    const id_empresa = req.usuario?.id_empresa || req.body?.id_empresa || req.usuario?.id;
    const { titulo, descripcion, modalidad, experiencia, dias_duracion, skill, skills } = req.body;

    if (!id_empresa) {
        return res.status(400).json({ OK: false, error: 'No se identificó la empresa emisora.' });
    }

    try {
        const fecha_publicacion = new Date();

        // 1. Insertar oferta principal
        const [resultado] = await db.query(`
            INSERT INTO ofertas (id_empresa, titulo, descripcion, modalidad, experiencia, fecha_publicacion, dias_duracion) 
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `, [id_empresa, titulo, descripcion, modalidad, experiencia, fecha_publicacion, dias_duracion]);

        const nuevoIdOferta = resultado.insertId;

        // 2. Insertar las habilidades requeridas en lote
        const listaSkills = skill || skills;
        if (Array.isArray(listaSkills) && listaSkills.length > 0) {
            const skillValues = listaSkills.map(skillId => [nuevoIdOferta, skillId]);
            await db.query(`INSERT INTO oferta_skill (id_oferta, skill_id) VALUES ?`, [skillValues]);
        }

        res.status(201).json({ 
            OK: true, 
            message: 'Oferta y habilidades registradas con éxito.',
            id_oferta: nuevoIdOferta 
        });
    } catch (error) {
        console.error('Error al crear oferta:', error);
        res.status(500).json({ OK: false, error: 'Error al guardar la oferta en la base de datos' });
    }
});

// =========================================================================
// 4. PUT: Actualizar una oferta existente por ID
// (Acceso: Solo rol 'empresa' o 'admin')
// =========================================================================
router.put('/:id', verificarToken, async (req, res) => {
    const id_oferta = req.params.id;

    // 🔒 Verificar rol
    const rolUsuario = (req.usuario?.rol || req.usuario?.tipo || '').toString().toLowerCase();
    if (rolUsuario !== 'empresa' && rolUsuario !== 'admin') {
        return res.status(403).json({ OK: false, error: 'Solo las empresas pueden modificar ofertas.' });
    }

    const { titulo, descripcion, modalidad, experiencia, dias_duracion, tipoDuracion, skill, skills, estado } = req.body;
    const duracionFinal = dias_duracion || tipoDuracion;
    const estadoFinal = ['Abierta', 'Cerrada'].includes(estado) ? estado : 'Abierta';

    try {
        // 1. Actualizar la tabla principal 'ofertas'
        const [resultado] = await db.query(`
            UPDATE ofertas 
            SET titulo = ?, descripcion = ?, modalidad = ?, experiencia = ?, dias_duracion = ?, estado = ?, fecha_publicacion = NOW(), motivo_cierre = NULL
            WHERE id_oferta = ?
`, [titulo, descripcion, modalidad, experiencia, duracionFinal, estadoFinal, id_oferta]);
        if (resultado.affectedRows === 0) {
            return res.status(404).json({ OK: false, error: 'Oferta no encontrada.' });
        }

        // 2. Actualizar las habilidades (oferta_skill)
        const listaSkills = skill || skills;
        if (Array.isArray(listaSkills)) {
            // Reemplazamos las habilidades previas por las nuevas
            await db.query(`DELETE FROM oferta_skill WHERE id_oferta = ?`, [id_oferta]);

            if (listaSkills.length > 0) {
                const skillValues = listaSkills.map(skillId => [id_oferta, skillId]);
                await db.query(`INSERT INTO oferta_skill (id_oferta, skill_id) VALUES ?`, [skillValues]);
            }
        }

        res.json({ 
            OK: true, 
            message: 'Oferta actualizada con éxito.',
            id_oferta: id_oferta 
        });

    } catch (error) {
        console.error('Error al actualizar oferta:', error);
        res.status(500).json({ OK: false, error: 'Error al actualizar la oferta en la base de datos' });
    }
});
// =========================================================================
// 5. GET: Obtener TODAS las ofertas de una empresa (Vigentes, Vencidas, Cerradas)
// (Acceso: Autenticado - Empresa / Admin)
// =========================================================================
router.get('/empresa/:idEmpresa', verificarToken, async (req, res) => {
    const { idEmpresa } = req.params;

    try {
        const [ofertas] = await db.query(`
            SELECT 
                o.id_oferta, 
                o.titulo, 
                o.descripcion, 
                o.modalidad, 
                o.experiencia, 
                o.dias_duracion, 
                o.fecha_publicacion,
                o.estado,
                DATE_ADD(o.fecha_publicacion, INTERVAL o.dias_duracion DAY) AS fecha_vencimiento,
                (DATE_ADD(o.fecha_publicacion, INTERVAL o.dias_duracion DAY) >= CURDATE()) AS esta_vigente,
                o.id_empresa, 
                e.razonSocial AS razonSocial,
                GROUP_CONCAT(s.nombre SEPARATOR ',') AS skills_nombres_str
            FROM ofertas o
            JOIN empresa e ON o.id_empresa = e.id_empresa
            LEFT JOIN oferta_skill os ON o.id_oferta = os.id_oferta
            LEFT JOIN skill s ON os.skill_id = s.skill_id
            WHERE o.id_empresa = ?
            GROUP BY o.id_oferta
            ORDER BY o.id_oferta DESC
        `, [idEmpresa]);

        const resultado = ofertas.map(oferta => ({
            ...oferta,
            skills_nombres: oferta.skills_nombres_str ? oferta.skills_nombres_str.split(',') : []
        }));

        res.json(resultado);
    } catch (error) {
        console.error('Error al obtener ofertas de la empresa:', error);
        res.status(500).json({ OK: false, error: 'Error al consultar las ofertas de la empresa.' });
    }
});

// =========================================================================
// 6. PATCH: Ampliar los días de duración de una oferta
// (Acceso: Solo rol 'empresa' o 'admin')
// =========================================================================
router.patch('/:id/ampliar', verificarToken, async (req, res) => {
    const id_oferta = req.params.id;
    const { dias } = req.body;

    const rolUsuario = (req.usuario?.rol || req.usuario?.tipo || '').toString().toLowerCase();
    if (rolUsuario !== 'empresa' && rolUsuario !== 'admin') {
        return res.status(403).json({ OK: false, error: 'Solo las empresas pueden ampliar plazos.' });
    }

    if (!dias || isNaN(dias) || dias <= 0) {
        return res.status(400).json({ OK: false, error: 'Ingrese una cantidad válida de días a sumar.' });
    }

    try {
        const [resultado] = await db.query(`
            UPDATE ofertas 
            SET dias_duracion = dias_duracion + ? 
            WHERE id_oferta = ?
        `, [parseInt(dias, 10), id_oferta]);

        if (resultado.affectedRows === 0) {
            return res.status(404).json({ OK: false, error: 'Oferta no encontrada.' });
        }

        res.json({ 
            OK: true, 
            message: `Se ampliaron ${dias} días a la vigencia de la oferta exitosamente.` 
        });
    } catch (error) {
        console.error('Error al ampliar días de la oferta:', error);
        res.status(500).json({ OK: false, error: 'Error al actualizar los días de duración.' });
    }
});
// =========================================================================
// 7. PATCH: Cambiar el estado de una oferta (Abierta / Cerrada) por la empresa
// =========================================================================
router.patch('/:id/estado', verificarToken, async (req, res) => {
    const id_oferta = req.params.id;
    const { estado, motivo_cierre, postulantes_elegidos } = req.body;

    const rolUsuario = (req.usuario?.rol || req.usuario?.tipo || '').toString().toLowerCase();
    if (rolUsuario !== 'empresa' && rolUsuario !== 'admin') {
        return res.status(403).json({ OK: false, error: 'Acceso denegado.' });
    }

    if (!['Abierta', 'Cerrada'].includes(estado)) {
        return res.status(400).json({ OK: false, error: 'Estado no válido. Debe ser "Abierta" o "Cerrada".' });
    }

    const motivosValidos = ['cubierta_itb', 'cubierta_externa', 'cancelada'];
    if (estado === 'Cerrada' && motivo_cierre && !motivosValidos.includes(motivo_cierre)) {
        return res.status(400).json({ OK: false, error: 'Motivo de cierre no válido.' });
    }

    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();

        if (estado === 'Cerrada') {
            const motivoFinal = motivo_cierre || null;
            const [resultado] = await conn.query(
                `UPDATE ofertas SET estado = ?, motivo_cierre = ? WHERE id_oferta = ?`,
                ['Cerrada', motivoFinal, id_oferta]
            );

            if (resultado.affectedRows === 0) {
                await conn.rollback();
                return res.status(404).json({ OK: false, error: 'Oferta no encontrada.' });
            }

            if (motivoFinal === 'cubierta_itb' && Array.isArray(postulantes_elegidos) && postulantes_elegidos.length > 0) {
                const idsElegidos = postulantes_elegidos
                    .map(id => Number(id))
                    .filter(id => Number.isInteger(id) && id > 0);

                if (idsElegidos.length > 0) {
                    await conn.query(
                        `UPDATE postulacion
                         SET estado = 'Seleccionado'
                         WHERE id_oferta = ? AND id_postulacion IN (?)`,
                        [id_oferta, idsElegidos]
                    );
                }
            }
        } else {
            // Reapertura: pasa a 'Abierta', reinicia fecha_publicacion, limpia motivo_cierre
            // y devuelve a 'Aceptado' cualquier postulante que hubiera quedado en 'Seleccionado'
            const [resultado] = await conn.query(
                `UPDATE ofertas SET estado = 'Abierta', motivo_cierre = NULL, fecha_publicacion = NOW() WHERE id_oferta = ?`,
                [id_oferta]
            );

            if (resultado.affectedRows === 0) {
                await conn.rollback();
                return res.status(404).json({ OK: false, error: 'Oferta no encontrada.' });
            }

            await conn.query(
                `UPDATE postulacion
                 SET estado = 'Aceptado'
                 WHERE id_oferta = ? AND estado = 'Seleccionado'`,
                [id_oferta]
            );
        }

        await conn.commit();
        res.json({
            OK: true,
            message: `Oferta actualizada a estado: ${estado} exitosamente.`
        });
    } catch (error) {
        await conn.rollback();
        console.error('Error al actualizar estado de la oferta:', error);
        res.status(500).json({ OK: false, error: 'Error interno al actualizar el estado.' });
    } finally {
        conn.release();
    }
});

// =========================================================================
// 8. DELETE: Eliminar una oferta por ID
// (Acceso: Solo rol 'empresa' o 'admin')
// =========================================================================
router.delete('/:id', verificarToken, async (req, res) => {
    const id_oferta = req.params.id;

    const rolUsuario = (req.usuario?.rol || req.usuario?.tipo || '').toString().toLowerCase();
    if (rolUsuario !== 'empresa' && rolUsuario !== 'admin') {
        return res.status(403).json({ OK: false, error: 'Solo las empresas pueden eliminar ofertas.' });
    }

    try {
        // Eliminar dependencias primero si no hay ON DELETE CASCADE en MySQL
        await db.query(`DELETE FROM oferta_skill WHERE id_oferta = ?`, [id_oferta]);

        const [resultado] = await db.query(`DELETE FROM ofertas WHERE id_oferta = ?`, [id_oferta]);

        if (resultado.affectedRows === 0) {
            return res.status(404).json({ OK: false, error: 'Oferta no encontrada.' });
        }

        res.json({ OK: true, message: 'Oferta eliminada correctamente.' });
    } catch (error) {
        console.error('Error al eliminar oferta:', error);
        res.status(500).json({ OK: false, error: 'Error interno al eliminar la oferta.' });
    }
});


module.exports = router;