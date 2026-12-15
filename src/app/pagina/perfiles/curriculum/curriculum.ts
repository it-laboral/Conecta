import { Component, inject, OnInit, ViewChild, ElementRef, ChangeDetectorRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { PostulanteService } from '../../../services/postulante.service';
import { PerfilPostulante, SkillDTO } from '../../../services/perfil';
import { AlertaService } from '../../../services/alerta.service';
@Component({
  selector: 'app-curriculum',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './curriculum.html',
  styleUrl: './curriculum.scss',
})
export class Curriculum implements OnInit {
  private postulanteService = inject(PostulanteService);
  private cdr = inject(ChangeDetectorRef);
  private alertaService = inject(AlertaService);

  // Referencia directa al contenedor del CV en la plantilla HTML (#cvPreview)
  @ViewChild('cvPreview') cvPreviewRef!: ElementRef<HTMLElement>;

  esDuenio: boolean = true;
  mostrandoVistaPrevia = false;
  idPostulante: number | null = null;
  cargandoCV = true;
  errorCargaCV = false;

  // ESTADO INICIAL
  perfil: PerfilPostulante = {
    nombres: '',
    apellidos: '',
    email: '',
    telefono: '',
    carrera: '',
    foto: '',
    ciudad: '',
    pais: '',
    sobre_mi: '',
    especialidad: '',
    estado_academico: '',
    cv_url: '',
    cv_nombre: '',
    skills: [],
    otras_habilidades: [],
    redes: { github: '', linkedin: '', portfolio: '' },
    estudios: [],
    experiencias: [],
    cursos: [],
    idiomas: [],
    proyectos: []
  };

  // ESTADOS DE EDICIÓN
  editandoFormacion = false;
  indiceFormacionEditando: number | null = null;
  nuevaFormacion = { titulo: '', institucion: '', fechaInicio: '', fechaFin: '' };

  editandoExperiencia = false;
  nuevaExperiencia = { empresa: '', puesto: '', desde: '', hasta: '', descripcion: '' };
  indiceExperienciaEditando: number | null = null;
 editandoSkill = false;
 indiceSkillEditando: number | null = null;
 nuevaSkill = '';

  editandoIdioma = false;
 indiceIdiomaEditando: number | null = null;
 nuevoIdioma = { idioma: '', nivel: '' };

  editandoCurso = false;
  indiceCursoEditando: number | null = null;
  nuevoCurso = { nombre: '', institucion: '', fecha: '', descripcion: '' };

  editandoProyecto = false;
  indiceProyectoEditando: number | null = null;
  nuevoProyecto = { nombre: '', descripcion: '', tecnologias: '', enlace: '' };

  ngOnInit(): void {
  this.idPostulante = this.obtenerIdSesion();

  if (this.idPostulante) {
    this.cargarPerfilServidor(this.idPostulante);
  } else {
    this.cargandoCV = false;
    this.errorCargaCV = true;

    alert('No se pudo identificar tu sesión.');
  }
}
private cargarPerfilServidor(idPostulante: number): void {

  this.cargandoCV = true;
  this.errorCargaCV = false;

  this.postulanteService.obtenerDatosCV(idPostulante).subscribe({

    next: (res) => {
      try {
        if (!res?.success) {
          throw new Error('Respuesta inválida del servidor.');
        }

        const datos = typeof res.data === 'string'
          ? JSON.parse(res.data)
          : res.data;

        if (datos !== null) {

          if (!datos || typeof datos !== 'object' || Array.isArray(datos)) {
            throw new Error('Formato de CV inválido.');
          }

          this.perfil = {
            ...this.perfil,
            ...datos,

            redes: {
              ...this.perfil.redes,
              ...datos.redes
            },

            skills: datos.skills ?? [],
            otras_habilidades: datos.otras_habilidades ?? [],
            estudios: datos.estudios ?? [],
            experiencias: datos.experiencias ?? [],
            cursos: datos.cursos ?? [],
            idiomas: datos.idiomas ?? [],
            proyectos: datos.proyectos ?? []
          };
        }

        this.perfil.cv_url = res.cv_url || '';
        this.perfil.cv_nombre = res.cv_nombre || '';

        if (datos === null && res.cv_url) {
          alert(
            'Tenés un PDF guardado anteriormente, pero deberás completar el formulario una vez más.'
          );
        }

      } catch (error) {
        this.errorCargaCV = true;
        console.error('Error al interpretar el CV:', error);
        alert('No se pudieron recuperar los datos del CV.');

      } finally {
        this.cargandoCV = false;
        this.cdr.detectChanges();
      }
    },

    error: (error) => {
      this.cargandoCV = false;
      this.errorCargaCV = true;

      console.error('Error al recuperar el CV:', error);
      alert('No se pudo cargar el currículum. Volvé a ingresar para reintentar.');

      this.cdr.detectChanges();
    }
  });
}
  private obtenerIdSesion(): number | null {
    const usuarioStorage = localStorage.getItem('usuario') || localStorage.getItem('user');

    if (usuarioStorage) {
      try {
        const parsed = JSON.parse(usuarioStorage);
        if (parsed && parsed.id) {
          return Number(parsed.id);
        }
      } catch (e) {
        console.error('Error al parsear el usuario del localStorage:', e);
      }
    }

    const idDirecto = localStorage.getItem('id');
    if (idDirecto && !isNaN(Number(idDirecto))) {
      return Number(idDirecto);
    }

    return null;
  }

  // FOTO DE PERFIL
  alSeleccionarFoto(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const archivo = input.files[0];
    const reader = new FileReader();
    reader.onload = () => {
      this.perfil.foto = reader.result as string;
    };
    reader.readAsDataURL(archivo);
  }

  quitarFoto(): void {
    this.perfil.foto = '';
  }

  // VISTA PREVIA
  abrirVistaPrevia(): void {
    this.mostrandoVistaPrevia = true;
  }

  cerrarVistaPrevia(): void {
    this.mostrandoVistaPrevia = false;
  }

  // FORMACIÓN ACADÉMICA
 agregarFormacion(): void {
  if (!this.esDuenio) return;

  this.cancelarFormacion();
  this.editandoFormacion = true;
}

editarFormacion(indice: number): void {
  if (!this.esDuenio) return;

  const estudio = this.perfil.estudios[indice];

  if (!estudio) return;

  const fechas = (estudio.estado || '').split(' - ');

  this.nuevaFormacion = {
    titulo: estudio.titulo,
    institucion: estudio.institucion,
    fechaInicio: fechas[0] || '',
    fechaFin: fechas[1] === 'Actualidad'
      ? ''
      : fechas.slice(1).join(' - ')
  };

  this.indiceFormacionEditando = indice;
  this.editandoFormacion = true;
}

guardarFormacion(): void {
  if (!this.esDuenio) return;

  if (!this.nuevaFormacion.titulo.trim() ||
      !this.nuevaFormacion.institucion.trim()) {
    alert('Completá el título y la institución.');
    return;
  }

  const estado = this.nuevaFormacion.fechaFin.trim()
    ? `${this.nuevaFormacion.fechaInicio} - ${this.nuevaFormacion.fechaFin}`
    : `${this.nuevaFormacion.fechaInicio} - Actualidad`;

  if (!this.perfil.estudios) {
    this.perfil.estudios = [];
  }

  const estudio = {
    titulo: this.nuevaFormacion.titulo.trim(),
    institucion: this.nuevaFormacion.institucion.trim(),
    estado: estado
  };

  if (this.indiceFormacionEditando !== null) {
    this.perfil.estudios[this.indiceFormacionEditando] = estudio;
  } else {
    this.perfil.estudios.push(estudio);
  }

  this.cancelarFormacion();
}

async eliminarFormacion(indice: number): Promise<void> {
  if (!this.esDuenio) return;

  const confirmado = await this.alertaService.confirmar(
    '¿Estás seguro de que querés eliminar esta formación académica?'
  );

  if (confirmado) {
    this.perfil.estudios.splice(indice, 1);
    this.cdr.detectChanges();
  }
}

cancelarFormacion(): void {
  this.nuevaFormacion = {
    titulo: '',
    institucion: '',
    fechaInicio: '',
    fechaFin: ''
  };

  this.indiceFormacionEditando = null;
  this.editandoFormacion = false;
}

  // EXPERIENCIA LABORAL
  agregarExperiencia(): void {
  if (!this.esDuenio) return;

  this.cancelarExperiencia();
  this.editandoExperiencia = true;
}

editarExperiencia(indice: number): void {
  if (!this.esDuenio) return;

  const experiencia = this.perfil.experiencias[indice];
  if (!experiencia) return;

  this.nuevaExperiencia = {
    empresa: experiencia.empresa,
    puesto: experiencia.puesto,
    desde: experiencia.desde,
    hasta: experiencia.hasta,
    descripcion: experiencia.descripcion
  };

  this.indiceExperienciaEditando = indice;
  this.editandoExperiencia = true;
}

guardarExperiencia(): void {
  if (!this.esDuenio) return;

  if (!this.nuevaExperiencia.empresa.trim() ||
      !this.nuevaExperiencia.puesto.trim()) {
    this.alertaService.mostrar('Completá la empresa y el puesto.');
    return;
  }

  if (!this.perfil.experiencias) {
    this.perfil.experiencias = [];
  }

  const experiencia = {
    empresa: this.nuevaExperiencia.empresa.trim(),
    puesto: this.nuevaExperiencia.puesto.trim(),
    desde: this.nuevaExperiencia.desde.trim(),
    hasta: this.nuevaExperiencia.hasta.trim(),
    descripcion: this.nuevaExperiencia.descripcion.trim()
  };

  if (this.indiceExperienciaEditando !== null) {
    this.perfil.experiencias[this.indiceExperienciaEditando] = experiencia;
  } else {
    this.perfil.experiencias.push(experiencia);
  }

  this.cancelarExperiencia();
}

async eliminarExperiencia(indice: number): Promise<void> {
  if (!this.esDuenio) return;

  const confirmado = await this.alertaService.confirmar(
    '¿Estás seguro de que querés eliminar esta experiencia laboral?'
  );

  if (confirmado) {
    this.perfil.experiencias.splice(indice, 1);
    this.cdr.detectChanges();
  }
}

cancelarExperiencia(): void {
  this.nuevaExperiencia = {
    empresa: '',
    puesto: '',
    desde: '',
    hasta: '',
    descripcion: ''
  };

  this.indiceExperienciaEditando = null;
  this.editandoExperiencia = false;
}


  // HABILIDADES
agregarSkill(): void {
  if (!this.esDuenio) return;

  this.cancelarSkill();
  this.editandoSkill = true;
}

editarSkill(indice: number): void {
  if (!this.esDuenio) return;

  const skill = this.perfil.skills[indice];
  if (!skill) return;

  this.nuevaSkill = skill.nombre;
  this.indiceSkillEditando = indice;
  this.editandoSkill = true;
}

guardarSkill(): void {
  if (!this.esDuenio) return;

  const nombreSkill = this.nuevaSkill.trim();

  if (!nombreSkill) {
    this.alertaService.mostrar('Escribí una habilidad.');
    return;
  }

  if (!this.perfil.skills) {
    this.perfil.skills = [];
  }

  if (this.indiceSkillEditando !== null) {
    this.perfil.skills[this.indiceSkillEditando] = {
      ...this.perfil.skills[this.indiceSkillEditando],
      nombre: nombreSkill
    };
  } else {
    const nuevoSkill: SkillDTO = {
      skill_id: Date.now(),
      categoria_id: 0,
      nombre: nombreSkill
    };

    this.perfil.skills.push(nuevoSkill);
  }

  this.cancelarSkill();
}

async eliminarSkill(indice: number): Promise<void> {
  if (!this.esDuenio) return;

  const confirmado = await this.alertaService.confirmar(
    '¿Estás seguro de que querés eliminar esta habilidad?'
  );

  if (confirmado) {
    this.perfil.skills.splice(indice, 1);
    this.cdr.detectChanges();
  }
}

cancelarSkill(): void {
  this.nuevaSkill = '';
  this.indiceSkillEditando = null;
  this.editandoSkill = false;
}

  // IDIOMAS
agregarIdioma(): void {
  if (!this.esDuenio) return;

  this.cancelarIdioma();
  this.editandoIdioma = true;
}

editarIdioma(indice: number): void {
  if (!this.esDuenio) return;

  const idioma = this.perfil.idiomas[indice];
  if (!idioma) return;

  this.nuevoIdioma = {
    idioma: idioma.idioma,
    nivel: idioma.nivel
  };

  this.indiceIdiomaEditando = indice;
  this.editandoIdioma = true;
}

guardarIdioma(): void {
  if (!this.esDuenio) return;

  if (!this.nuevoIdioma.idioma.trim() ||
      !this.nuevoIdioma.nivel.trim()) {
    this.alertaService.mostrar(
      'Completá el idioma y el nivel.'
    );
    return;
  }

  if (!this.perfil.idiomas) {
    this.perfil.idiomas = [];
  }

  const idioma = {
    idioma: this.nuevoIdioma.idioma.trim(),
    nivel: this.nuevoIdioma.nivel.trim()
  };

  if (this.indiceIdiomaEditando !== null) {
    this.perfil.idiomas[this.indiceIdiomaEditando] = idioma;
  } else {
    this.perfil.idiomas.push(idioma);
  }

  this.cancelarIdioma();
}

async eliminarIdioma(indice: number): Promise<void> {
  if (!this.esDuenio) return;

  const confirmado = await this.alertaService.confirmar(
    '¿Estás seguro de que querés eliminar este idioma?'
  );

  if (confirmado) {
    this.perfil.idiomas.splice(indice, 1);
    this.cdr.detectChanges();
  }
}

cancelarIdioma(): void {
  this.nuevoIdioma = {
    idioma: '',
    nivel: ''
  };

  this.indiceIdiomaEditando = null;
  this.editandoIdioma = false;
}

  // CURSOS Y CERTIFICACIONES
agregarCurso(): void {
  if (!this.esDuenio) return;

  this.cancelarCurso();
  this.editandoCurso = true;
}

editarCurso(indice: number): void {
  if (!this.esDuenio) return;

  const curso = this.perfil.cursos[indice];
  if (!curso) return;

  this.nuevoCurso = {
    nombre: curso.nombre,
    institucion: curso.institucion,
    fecha: curso.fecha,
    descripcion: curso.descripcion
  };

  this.indiceCursoEditando = indice;
  this.editandoCurso = true;
}

guardarCurso(): void {
  if (!this.esDuenio) return;

  if (!this.nuevoCurso.nombre.trim() ||
      !this.nuevoCurso.institucion.trim()) {
    this.alertaService.mostrar(
      'Completá el nombre del curso y la institución.'
    );
    return;
  }

  if (!this.perfil.cursos) {
    this.perfil.cursos = [];
  }

  const curso = {
    nombre: this.nuevoCurso.nombre.trim(),
    institucion: this.nuevoCurso.institucion.trim(),
    fecha: this.nuevoCurso.fecha.trim(),
    descripcion: this.nuevoCurso.descripcion.trim()
  };

  if (this.indiceCursoEditando !== null) {
    this.perfil.cursos[this.indiceCursoEditando] = curso;
  } else {
    this.perfil.cursos.push(curso);
  }

  this.cancelarCurso();
}

async eliminarCurso(indice: number): Promise<void> {
  if (!this.esDuenio) return;

  const confirmado = await this.alertaService.confirmar(
    '¿Estás seguro de que querés eliminar este curso o certificación?'
  );

  if (confirmado) {
    this.perfil.cursos.splice(indice, 1);
    this.cdr.detectChanges();
  }
}

cancelarCurso(): void {
  this.nuevoCurso = {
    nombre: '',
    institucion: '',
    fecha: '',
    descripcion: ''
  };

  this.indiceCursoEditando = null;
  this.editandoCurso = false;
}


  // PROYECTOS
agregarProyecto(): void {
  if (!this.esDuenio) return;

  this.cancelarProyecto();
  this.editandoProyecto = true;
}

editarProyecto(indice: number): void {
  if (!this.esDuenio) return;

  const proyecto = this.perfil.proyectos[indice];
  if (!proyecto) return;

  this.nuevoProyecto = {
    nombre: proyecto.nombre,
    descripcion: proyecto.descripcion,
    tecnologias: proyecto.tecnologias,
    enlace: proyecto.enlace
  };

  this.indiceProyectoEditando = indice;
  this.editandoProyecto = true;
}

guardarProyecto(): void {
  if (!this.esDuenio) return;

  if (!this.nuevoProyecto.nombre.trim() ||
      !this.nuevoProyecto.descripcion.trim()) {
    this.alertaService.mostrar(
      'Completá el nombre y la descripción del proyecto.'
    );
    return;
  }

  if (!this.perfil.proyectos) {
    this.perfil.proyectos = [];
  }

  const proyecto = {
    nombre: this.nuevoProyecto.nombre.trim(),
    descripcion: this.nuevoProyecto.descripcion.trim(),
    tecnologias: this.nuevoProyecto.tecnologias.trim(),
    enlace: this.nuevoProyecto.enlace.trim()
  };

  if (this.indiceProyectoEditando !== null) {
    this.perfil.proyectos[this.indiceProyectoEditando] = proyecto;
  } else {
    this.perfil.proyectos.push(proyecto);
  }

  this.cancelarProyecto();
}

async eliminarProyecto(indice: number): Promise<void> {
  if (!this.esDuenio) return;

  const confirmado = await this.alertaService.confirmar(
    '¿Estás seguro de que querés eliminar este proyecto?'
  );

  if (confirmado) {
    this.perfil.proyectos.splice(indice, 1);
    this.cdr.detectChanges();
  }
}

cancelarProyecto(): void {
  this.nuevoProyecto = {
    nombre: '',
    descripcion: '',
    tecnologias: '',
    enlace: ''
  };

  this.indiceProyectoEditando = null;
  this.editandoProyecto = false;
}
  // GENERACIÓN Y SUBIDA DE PDF CON MÁRGENES REALES EN TODAS LAS HOJAS
private async procesarPDF(descargarEnPC: boolean = true): Promise<void> {
    if (this.esDuenio && this.cargandoCV) {
    alert('Esperá a que termine de cargar el currículum.');
    return;
  }

  if (this.esDuenio && this.errorCargaCV) {
    alert('No se puede guardar el CV porque ocurrió un error al recuperar los datos.');
    return;
  }

  if (this.esDuenio && (
    !this.perfil.nombres.trim() ||
    !this.perfil.apellidos.trim()
  )) {
    alert('Completá tu nombre y apellido antes de guardar el CV.');
    return;
  }
  if (this.perfil?.cv_url && !this.esDuenio) {
    if (descargarEnPC) {
      const link = document.createElement('a');
      link.href = `http://localhost:3000${this.perfil.cv_url}`;
      link.download = this.perfil.cv_nombre || 'Curriculum.pdf';
      link.target = '_blank';
      link.click();
    }
    return;
  }

  // 1. Asegura que la vista previa esté montada en el DOM
  if (!this.mostrandoVistaPrevia) {
    this.abrirVistaPrevia();
    this.cdr.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 400));
  }

  const elemento = (this.cvPreviewRef?.nativeElement || document.querySelector('.cv-preview')) as HTMLElement;

  if (!elemento) {
    alert('No se pudo preparar la vista del CV.');
    return;
  }

  try {
    // 2. Captura en canvas
    const canvas = await html2canvas(elemento, {
      scale: 2, // Calidad HD
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      windowWidth: 800
    });


    // 3. Configuración A4 y márgenes
    const pdf = new jsPDF('p', 'mm', 'a4');

    const marginTop = 12;
    const marginLeft = 12;
    const printableWidth = 186;
    const printableHeight = 270;

    const mmPorPixel = printableWidth / canvas.width;
    const maxAltoPagina = Math.floor(printableHeight / mmPorPixel);

    // Buscar espacios blancos para evitar cortar textos
    const ctxOrigen = canvas.getContext('2d');

    if (!ctxOrigen || maxAltoPagina < 1) {
      throw new Error('No se pudo preparar la paginación del CV.');
    }

    const pixeles = ctxOrigen.getImageData(
      0, 0, canvas.width, canvas.height
    ).data;

    const filaBlanca = (y: number): boolean => {
      for (let x = 0; x < canvas.width; x++) {
        const i = (y * canvas.width + x) * 4;

        if (
          pixeles[i + 3] > 0 &&
          (pixeles[i] < 245 ||
           pixeles[i + 1] < 245 ||
           pixeles[i + 2] < 245)
        ) {
          return false;
        }
      }

      return true;
    };

    // Eliminar espacio blanco innecesario al final
    let ultimo = canvas.height;

    while (ultimo > 1 && filaBlanca(ultimo - 1)) {
      ultimo--;
    }

    // 4. Generar una imagen independiente por página
    let inicio = 0;
    let pagina = 0;

    while (inicio < ultimo) {
      let fin = Math.min(inicio + maxAltoPagina, ultimo);

      if (fin < ultimo) {
        const limite = Math.max(
          inicio + 1,
          fin - Math.floor(maxAltoPagina * 0.30)
        );

        // Buscar espacios entre secciones o líneas
        for (const espacio of [
          Math.ceil(3 / mmPorPixel),
          Math.ceil(0.7 / mmPorPixel)
        ]) {
          let consecutivas = 0;
          let encontrado = false;

          for (let y = fin - 1; y >= limite; y--) {
            consecutivas = filaBlanca(y)
              ? consecutivas + 1
              : 0;

            if (consecutivas >= espacio) {
              fin = y + Math.floor(consecutivas / 2);
              encontrado = true;
              break;
            }
          }

          if (encontrado) break;
        }
      }

      const alto = fin - inicio;

      const canvasPagina = document.createElement('canvas');
      canvasPagina.width = canvas.width;
      canvasPagina.height = alto;

      const ctx = canvasPagina.getContext('2d');

      if (!ctx) {
        throw new Error('No se pudo generar la página del CV.');
      }

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, alto);

      ctx.drawImage(
        canvas,
        0, inicio, canvas.width, alto,
        0, 0, canvas.width, alto
      );

      if (pagina > 0) {
        pdf.addPage();
      }

      pdf.addImage(
        canvasPagina.toDataURL('image/jpeg', 0.98),
        'JPEG',
        marginLeft,
        marginTop,
        printableWidth,
        alto * mmPorPixel
      );

      inicio = fin;
      pagina++;
    }

    const nombreArchivo = `CV-${this.perfil?.nombres || 'Postulante'}-${this.perfil?.apellidos || ''}.pdf`;

    if (descargarEnPC) {
      pdf.save(nombreArchivo);
    }
    // 5. Subida al servidor
    if (!this.idPostulante) {
      this.idPostulante = this.obtenerIdSesion();
    }

    if (this.esDuenio && this.idPostulante) {
      const pdfBlob = pdf.output('blob');
      const archivoPDF = new File([pdfBlob], nombreArchivo, { type: 'application/pdf' });

const { cv_url, cv_nombre, ...cvDatos } = this.perfil;

this.postulanteService.subirCV(
  this.idPostulante,
  archivoPDF,
  cvDatos
).subscribe({
  next: (res: any) => {
          if (res?.cv_url) this.perfil.cv_url = res.cv_url;
          if (res?.cv_nombre) this.perfil.cv_nombre = res.cv_nombre;
          alert('¡CV guardado exitosamente en la plataforma!');
        },
        error: (err) => {
          console.error('Error en la petición de subir CV:', err);
          alert('Ocurrió un error al intentar guardar el CV en el servidor.');
        }
      });
    } else {
      alert('Atención: No se detectó tu sesión (ID de postulante). El PDF se generó pero no se guardó en la base de datos.');
    }
  } catch (error) {
    console.error('Error al procesar el PDF:', error);
    alert('No se pudo procesar el PDF.');
  }
}

  async guardarCV(): Promise<void> {
    await this.procesarPDF(false);
  }

  async descargarCV(): Promise<void> {
    await this.procesarPDF(true);
  }

  verCV(): void {
    if (!this.perfil?.cv_url) {
      alert('Aún no hay ningún CV guardado en el servidor.');
      return;
    }

    const backendUrl = 'http://localhost:3000';
    const urlCompleta = this.perfil.cv_url.startsWith('http')
      ? this.perfil.cv_url
      : `${backendUrl}${this.perfil.cv_url}`;

    window.open(urlCompleta, '_blank');
  }
}