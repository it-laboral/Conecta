import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { FormBuilder, FormGroup, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute } from '@angular/router';
import { OfertaService, MotivoCierre } from '../../services/oferta_service';
import { PostulacionesService, Postulacion } from '../../services/postulaciones.service';
import { AuthService } from '../../services/auth.service';
import { AlertaService } from '../../services/alerta.service';

export interface Skill {
  skill_id: number;
  nombre: string;
}

export interface CategoriaSkill {
  categoria_id: number;
  nombre: string;
  skills: Skill[];
}

@Component({
  selector: 'app-ofertas',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, CommonModule],
  templateUrl: './ofertas.html',
  styleUrl: './ofertas.scss',
})
export class Ofertas implements OnInit {
  rolUsuario: string = '';
  idUsuario: string | null = '';
  nombreUsuario: string | null = '';

  // 🆕 Bandera para alternar entre Cartelera General (false) y Mis Publicaciones (true)
  verMisOfertas: boolean = false;

  mostrarFormulario: boolean = false;
  modoEdicion: boolean = false;
  idOfertaEnEdicion: number | null = null;
  ofertaForm!: FormGroup;
  ofertaPendienteSkills: any = null;

  categoriasConSkills: CategoriaSkill[] = [];
  skillsSeleccionadasIds: number[] = [];

  ofertasDeBaseDeDatos: any[] = [];
  ofertasFiltradas: any[] = [];
  ofertaSeleccionada: any = null;

  postulacionesRealizadas: Set<number> = new Set();

  // 🆕 Estado para modal de cierre y selección de postulantes
  mostrarModalCierre: boolean = false;
  ofertaParaCerrar: any = null;
  motivoCierreSeleccionado: MotivoCierre | '' = '';
  postulantesOferta: Postulacion[] = [];
  postulantesElegidosIds: number[] = [];
  cargandoPostulantesCierre: boolean = false;
  guardandoCierre: boolean = false;

  searchQuery: string = '';
  filtroModalidad: string = 'todos';
  filtroEstado: 'todas' | 'abiertas' | 'cerradas' = 'abiertas';

  constructor(
    private fb: FormBuilder,
    private ofertaService: OfertaService,
    private postulacionesService: PostulacionesService,
    private authService: AuthService,
    private alertaService: AlertaService,
    private cdr: ChangeDetectorRef,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit(): void {
    const usuarioLogueado = this.authService.getUsuarioActual();

    const rolRaw = this.authService.getTipoUsuario() || usuarioLogueado?.rol || 'visitante';
    this.rolUsuario = String(rolRaw).toLowerCase();

    this.idUsuario = usuarioLogueado
      ? String(usuarioLogueado.id_empresa || usuarioLogueado.id_postulante || usuarioLogueado.id)
      : null;
    this.nombreUsuario = usuarioLogueado ? usuarioLogueado.nombre : 'Usuario';

    this.inicializarFormulario();

    this.route.queryParams.subscribe(params => {
      this.verMisOfertas = (params['vista'] === 'mis-ofertas');
      this.filtroEstado = this.verMisOfertas ? 'todas' : 'abiertas';
      this.cargarOfertasDesdeBackend();
    });

    if (usuarioLogueado) {
      this.cargarHabilidadesYCategorias();

      if (this.rolUsuario === 'postulante') {
        this.cargarMisPostulaciones();
      }
    }
  }

  inicializarFormulario(): void {
    this.ofertaForm = this.fb.group({
      titulo: ['', [Validators.required, Validators.minLength(5)]],
      modalidad: ['Híbrido', Validators.required],
      experiencia: ['Junior', Validators.required],
      descripcion: ['', [Validators.required, Validators.minLength(20)]],
      tipoDuracion: ['10', Validators.required],
      diasPersonalizados: [null]
    });
  }

  resetearFormulario(): void {
    this.modoEdicion = false;
    this.idOfertaEnEdicion = null;
    this.skillsSeleccionadasIds = [];
    this.ofertaForm.reset({
      modalidad: 'Híbrido',
      experiencia: 'Junior',
      tipoDuracion: '10'
    });
  }

  get skillsSeleccionadasObjetos(): Skill[] {
    const seleccionadas: Skill[] = [];
    for (const cat of this.categoriasConSkills) {
      for (const skill of cat.skills) {
        if (this.skillsSeleccionadasIds.includes(skill.skill_id)) {
          seleccionadas.push(skill);
        }
      }
    }
    return seleccionadas;
  }

  // 🆕 Ofertas de la empresa cuyo plazo expiró pero siguen sin cerrarse
  get ofertasVencidasSinCerrar(): any[] {
    return this.ofertasDeBaseDeDatos.filter(o =>
      o.estado !== 'Cerrada' &&
      o.estado !== 'Finalizada' &&
      !this.esOfertaAbierta(o)
    );
  }

  cargarMisPostulaciones(): void {
    if (!this.idUsuario) return;
    this.postulacionesService.getByPostulante(Number(this.idUsuario)).subscribe({
      next: (postulaciones) => {
        this.postulacionesRealizadas = new Set(postulaciones.map(p => Number(p.id_oferta)));
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Error al obtener postulaciones:', err)
    });
  }

  cargarOfertasDesdeBackend(): void {
    let peticion$ = this.ofertaService.getOfertasVigentes();

    if (this.verMisOfertas && this.rolUsuario === 'empresa' && this.idUsuario) {
      peticion$ = this.ofertaService.getOfertasPorEmpresa(Number(this.idUsuario));
    }

    peticion$.subscribe({
      next: (data: any[]) => {
        this.ofertasDeBaseDeDatos = (data || []).map(o => {
          const fechaDetectada =
            o.fecha_publicacion ||
            o.fechaPublicacion ||
            o.created_at ||
            o.createdAt ||
            o.fecha_creacion ||
            o.fecha;

          return {
            ...o,
            id_oferta: o.id_oferta || o.id,
            dias_duracion: o.dias_duracion || o.diasDuracion || 10,
            fecha_publicacion: fechaDetectada
          };
        });

        this.filtrarOfertasLocal();
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Error al cargar ofertas:', err)
    });
  }

  alternarVistaEmpresa(soloMias: boolean): void {
    this.verMisOfertas = soloMias;
    this.filtroEstado = soloMias ? 'todas' : 'abiertas';
    this.cargarOfertasDesdeBackend();
  }

  cargarHabilidadesYCategorias(): void {
    this.ofertaService.getCategoriasConSkills().subscribe({
      next: (data) => {
        this.categoriasConSkills = data || [];

        if (this.ofertaPendienteSkills) {
          this.mapearSkillsDesdeOferta(this.ofertaPendienteSkills);
          this.ofertaPendienteSkills = null;
        }
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Error al cargar habilidades:', err)
    });
  }

  mapearSkillsDesdeOferta(oferta: any): void {
    if (!oferta) {
      this.skillsSeleccionadasIds = [];
      return;
    }

    const rawSkills = oferta.skills || oferta.skill || [];
    if (Array.isArray(rawSkills) && rawSkills.length > 0) {
      this.skillsSeleccionadasIds = rawSkills.map((s: any) =>
        typeof s === 'object' ? s.skill_id : s
      );
      return;
    }

    if (Array.isArray(oferta.skills_nombres) && oferta.skills_nombres.length > 0) {
      const nombresSet = new Set(
        oferta.skills_nombres.map((n: string) => n.trim().toLowerCase())
      );
      const idsEncontrados: number[] = [];

      for (const cat of this.categoriasConSkills || []) {
        for (const sk of cat.skills || []) {
          if (nombresSet.has(sk.nombre.trim().toLowerCase())) {
            idsEncontrados.push(sk.skill_id);
          }
        }
      }

      this.skillsSeleccionadasIds = idsEncontrados;
      return;
    }

    this.skillsSeleccionadasIds = [];
  }

  onTipoDuracionChange(): void {
    const tipo = this.ofertaForm.get('tipoDuracion')?.value;
    const controlDias = this.ofertaForm.get('diasPersonalizados');
    if (tipo === 'personalizado') {
      controlDias?.setValidators([Validators.required, Validators.min(1), Validators.max(90)]);
    } else {
      controlDias?.clearValidators();
      controlDias?.setValue(null);
    }
    controlDias?.updateValueAndValidity();
  }

  alternarHabilidad(skill_Id: number): void {
    const index = this.skillsSeleccionadasIds.indexOf(skill_Id);
    if (index > -1) {
      this.skillsSeleccionadasIds.splice(index, 1);
    } else {
      this.skillsSeleccionadasIds.push(skill_Id);
    }
  }

  seleccionarOferta(oferta: any): void {
    if (!oferta) return;
    this.ofertaSeleccionada = {
      ...oferta,
      id_oferta: oferta.id_oferta || oferta.id,
      dias_duracion: oferta.dias_duracion || oferta.diasDuracion || 10,
      skills_nombres: oferta.skills_nombres || []
    };
  }

  private seleccionarPrimeraDisponible(lista: any[]): void {
    if (lista.length > 0) {
      this.seleccionarOferta(lista[0]);
    } else {
      this.ofertaSeleccionada = null;
    }
  }

  esCampoInvalido(campo: string): boolean {
    const control = this.ofertaForm.get(campo);
    return !!(control && control.invalid && (control.dirty || control.touched));
  }

  toggleVista(verForm: boolean, editarOferta: any = null): void {
    this.mostrarFormulario = verForm;

    if (verForm) {
      if (editarOferta) {
        this.modoEdicion = true;
        this.idOfertaEnEdicion = editarOferta.id_oferta;

        const duracion = String(editarOferta.dias_duracion || '10');
        const esEstandar = duracion === '10' || duracion === '30';

        this.ofertaForm.patchValue({
          titulo: editarOferta.titulo,
          modalidad: editarOferta.modalidad,
          experiencia: editarOferta.experiencia,
          descripcion: editarOferta.descripcion,
          tipoDuracion: esEstandar ? duracion : 'personalizado',
          diasPersonalizados: esEstandar ? null : Number(duracion)
        });
        this.onTipoDuracionChange();

        if (this.categoriasConSkills.length > 0) {
          this.mapearSkillsDesdeOferta(editarOferta);
        } else {
          this.ofertaPendienteSkills = editarOferta;
          this.cargarHabilidadesYCategorias();
        }
      } else {
        this.ofertaPendienteSkills = null;
        this.resetearFormulario();
      }
    } else {
      this.ofertaPendienteSkills = null;
      this.resetearFormulario();
    }
  }
  
  duplicarOferta(oferta: any): void {
    if (!oferta) return;
    this.toggleVista(true, oferta);
    this.modoEdicion = false;
    this.idOfertaEnEdicion = null;
  }

  verPostulados(idOferta: number): void {
    if (!idOferta) return;
    this.router.navigate(['/postulaciones'], { queryParams: { oferta: idOferta } });
  }

  esOfertaAbierta(oferta: any): boolean {
    if (!oferta) return false;

    const estadoNormalizado = String(oferta.estado || '').trim().toLowerCase();
  if (estadoNormalizado === 'cerrada' || estadoNormalizado === 'finalizada') {
    return false;
  }

    if (oferta.fecha_publicacion && oferta.dias_duracion) {
      const fechaLimpia = String(oferta.fecha_publicacion).trim().split('T')[0].replace(/\//g, '-');
      const partes = fechaLimpia.split('-');

      if (partes.length >= 3) {
        const anio = Number(partes[0]);
        const mes = Number(partes[1]) - 1;
        const dia = Number(partes[2]);

        const fechaInicio = new Date(anio, mes, dia);
        if (!isNaN(fechaInicio.getTime())) {
          const fechaVencimiento = new Date(fechaInicio);
          fechaVencimiento.setDate(fechaVencimiento.getDate() + Number(oferta.dias_duracion));
          fechaVencimiento.setHours(23, 59, 59, 999);

          if (new Date() > fechaVencimiento) {
            return false;
          }
        }
      }
    }

    return estadoNormalizado === 'abierta' || estadoNormalizado === '';
  }

  esOfertaVencida(oferta: any): boolean {
  if (!oferta) return false;
  return (
    oferta.estado !== 'Cerrada' &&
    oferta.estado !== 'Finalizada' &&
    !this.esOfertaAbierta(oferta)
  );
}

verOfertaVencida(oferta: any): void {
  if (!oferta) return;
  this.filtroEstado = 'todas';
  this.filtrarOfertasLocal();
  this.seleccionarOferta(oferta);
  this.cdr.detectChanges();
}

  obtenerFechaVencimiento(oferta: any): Date | null {
    if (!oferta || !oferta.fecha_publicacion || !oferta.dias_duracion) return null;

    const fechaLimpia = String(oferta.fecha_publicacion).trim().split('T')[0].replace(/\//g, '-');
    const partes = fechaLimpia.split('-');

    if (partes.length < 3) return null;

    const anio = Number(partes[0]);
    const mes = Number(partes[1]) - 1;
    const dia = Number(partes[2]);

    const fechaInicio = new Date(anio, mes, dia);
    if (isNaN(fechaInicio.getTime())) return null;

    const fechaVencimiento = new Date(fechaInicio);
    fechaVencimiento.setDate(fechaVencimiento.getDate() + Number(oferta.dias_duracion));

    return fechaVencimiento;
  }

  filtrarOfertasLocal(): void {
    this.ofertasFiltradas = this.ofertasDeBaseDeDatos.filter(o => {
      const coincideBusqueda =
        o.titulo.toLowerCase().includes(this.searchQuery.toLowerCase()) ||
        (o.razonSocial && o.razonSocial.toLowerCase().includes(this.searchQuery.toLowerCase())) ||
        (o.skills_nombres && o.skills_nombres.some((s: string) => s.toLowerCase().includes(this.searchQuery.toLowerCase())));

      const coincideModalidad = this.filtroModalidad === 'todos' || o.modalidad === this.filtroModalidad;

      const abierta = this.esOfertaAbierta(o);

      let coincideEstado = true;
      if (this.filtroEstado === 'abiertas') coincideEstado = abierta;
      if (this.filtroEstado === 'cerradas') coincideEstado = !abierta;

      return coincideBusqueda && coincideModalidad && coincideEstado;
    });

    this.sincronizarSeleccionDerecha();
  }

  cambiarFiltroEstado(estado: 'todas' | 'abiertas' | 'cerradas'): void {
    this.filtroEstado = estado;
    this.filtrarOfertasLocal();
  }

  cambiarFiltroModalidad(modalidad: string): void {
    this.filtroModalidad = modalidad;
    this.filtrarOfertasLocal();
  }

  private sincronizarSeleccionDerecha(): void {
    const ofertaActualizada = this.ofertasFiltradas.find(
        o => o.id_oferta === this.ofertaSeleccionada?.id_oferta
    );

    if (ofertaActualizada) {
        this.seleccionarOferta(ofertaActualizada);
    } else {
        this.seleccionarPrimeraDisponible(this.ofertasFiltradas);
    }
}

  async guardarOferta(): Promise<void> {
    if (this.ofertaForm.invalid || this.skillsSeleccionadasIds.length === 0) {
      this.ofertaForm.markAllAsTouched();
      await this.alertaService.mostrar('Por favor completa los campos obligatorios y selecciona al menos una habilidad.');
      return;
    }

    const fValue = this.ofertaForm.value;
    const diasFinales = fValue.tipoDuracion === 'personalizado'
      ? Number(fValue.diasPersonalizados)
      : Number(fValue.tipoDuracion);

    const payload = {
      id_empresa: Number(this.idUsuario || 0),
      titulo: fValue.titulo,
      descripcion: fValue.descripcion,
      modalidad: fValue.modalidad,
      experiencia: fValue.experiencia,
      dias_duracion: diasFinales,
      skill: [...this.skillsSeleccionadasIds]
    };

    const peticion$ = (this.modoEdicion && this.idOfertaEnEdicion)
      ? this.ofertaService.actualizarOferta(this.idOfertaEnEdicion, payload)
      : this.ofertaService.publicarOferta(payload);

    peticion$.subscribe({
      next: async () => {
        await this.alertaService.mostrar(this.modoEdicion ? 'Oferta actualizada con éxito.' : 'Oferta publicada con éxito.');
        this.resetearFormulario();
        this.toggleVista(false);
        this.verMisOfertas = true;
        this.filtroEstado = 'todas';
        this.cargarOfertasDesdeBackend();
      },
      error: async (err) => {
        console.error('Error al guardar la oferta:', err);
        if (err.status === 403) {
          await this.alertaService.mostrar('Acceso denegado (403): Tu usuario no cuenta con el rol "Empresa" o la sesión expiró.');
        } else {
          await this.alertaService.mostrar(err.error?.error || err.error?.mensaje || 'Error al procesar la solicitud en el servidor.');
        }
      }
    });
  }

  async ampliarDuracion(ofertaId: number): Promise<void> {
    const diasStr = prompt('¿Cuántos días desea agregar al plazo de vigencia?', '10');
    const dias = Number(diasStr);

    if (dias && dias > 0) {
      this.ofertaService.ampliarPlazo(ofertaId, dias).subscribe({
        next: async () => {
          this.cargarOfertasDesdeBackend();
          await this.alertaService.mostrar(`Plazo ampliado exitosamente en ${dias} días.`);
        },
        error: async (err) => {
          console.error('Error al ampliar plazo:', err);
          await this.alertaService.mostrar(err.error?.error || 'No se pudo ampliar el plazo de la oferta.');
        }
      });
    }
  }

  // 🔄 Si está 'Cerrada', reabre; si está abierta/vencida, abre el modal para registrar motivo y postulantes
  async cambiarEstadoOferta(ofertaId: number, estadoActual: string): Promise<void> {
    if (String(estadoActual || '').trim().toLowerCase() === 'cerrada') {
      const confirmado = await this.alertaService.confirmar('¿Estás seguro de que querés reabrir esta oferta laboral?');
      if (!confirmado) return;

      this.ofertaService.cambiarEstado(ofertaId, 'Abierta').subscribe({
        next: async () => {
          await this.alertaService.mostrar('Oferta reabierta con éxito.');
          this.cargarOfertasDesdeBackend();
        },
        error: async (err) => {
          console.error('Error al reabrir la oferta:', err);
          await this.alertaService.mostrar(err.error?.error || 'No se pudo reabrir la oferta.');
        }
      });
      return;
    }

    const ofertaObj = this.ofertasDeBaseDeDatos.find(o => o.id_oferta === ofertaId) || { id_oferta: ofertaId };
    this.abrirModalCierre(ofertaObj);
  }

  abrirModalCierre(oferta: any): void {
    this.ofertaParaCerrar = oferta;
    this.motivoCierreSeleccionado = '';
    this.postulantesOferta = [];
    this.postulantesElegidosIds = [];
    this.mostrarModalCierre = true;

    const idOferta = oferta?.id_oferta;
    if (idOferta) {
      this.cargandoPostulantesCierre = true;
      this.postulacionesService.getByOferta(Number(idOferta)).subscribe({
        next: (lista) => {
          this.postulantesOferta = lista || [];
          this.postulantesElegidosIds = this.postulantesOferta
            .filter(p => p.estado === 'Seleccionado' && p.id_postulacion != null)
            .map(p => Number(p.id_postulacion));
          this.cargandoPostulantesCierre = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          console.error('Error al cargar postulantes para cierre:', err);
          this.cargandoPostulantesCierre = false;
          this.cdr.detectChanges();
        }
      });
    }
  }

  cerrarModalCierre(): void {
    this.mostrarModalCierre = false;
    this.ofertaParaCerrar = null;
    this.motivoCierreSeleccionado = '';
    this.postulantesOferta = [];
    this.postulantesElegidosIds = [];
    this.guardandoCierre = false;
  }

  alternarPostulanteElegido(idPostulacion?: number): void {
    if (!idPostulacion) return;
    const idx = this.postulantesElegidosIds.indexOf(idPostulacion);
    if (idx > -1) {
      this.postulantesElegidosIds.splice(idx, 1);
    } else {
      this.postulantesElegidosIds.push(idPostulacion);
    }
  }

  estaPostulanteElegido(idPostulacion?: number): boolean {
    if (!idPostulacion) return false;
    return this.postulantesElegidosIds.includes(idPostulacion);
  }

  async confirmarCierreOferta(): Promise<void> {
    if (!this.ofertaParaCerrar?.id_oferta) return;

    if (!this.motivoCierreSeleccionado) {
      await this.alertaService.mostrar('Seleccioná qué ocurrió al cerrar la oferta.');
      return;
    }

    if (this.motivoCierreSeleccionado === 'cubierta_itb' && this.postulantesElegidosIds.length === 0) {
      await this.alertaService.mostrar('Marcá al menos un postulante seleccionado de ITB Conecta.');
      return;
    }

    this.guardandoCierre = true;
    const idOferta = Number(this.ofertaParaCerrar.id_oferta);
    const motivo = this.motivoCierreSeleccionado;
    const elegidos = motivo === 'cubierta_itb' ? [...this.postulantesElegidosIds] : [];

    this.ofertaService.cerrarOferta(idOferta, motivo, elegidos).subscribe({
      next: async () => {
        this.cerrarModalCierre();
        await this.alertaService.mostrar('Oferta cerrada con éxito.');
        this.cargarOfertasDesdeBackend();
      },
      error: async (err) => {
        this.guardandoCierre = false;
        console.error('Error al cerrar oferta:', err);
        await this.alertaService.mostrar(err.error?.error || 'No se pudo cerrar la oferta.');
        this.cdr.detectChanges();
      }
    });
  }

  async guardarPostulacion(ofertaId: number): Promise<void> {
    if (!this.idUsuario) {
      await this.alertaService.mostrar('Debes iniciar sesión para postularte a una oferta laboral.');
      this.router.navigate(['/sesion']);
      return;
    }

    if (this.postulacionesRealizadas.has(ofertaId)) {
      await this.alertaService.mostrar('Ya te has postulado a esta oferta laboral.');
      return;
    }

    this.postulacionesService.crearPostulacion(ofertaId).subscribe({
      next: async () => {
        await this.alertaService.mostrar('¡Postulación enviada con éxito!');
        this.postulacionesRealizadas.add(ofertaId);
        this.postulacionesRealizadas = new Set(this.postulacionesRealizadas);
        this.cdr.detectChanges();
      },
      error: async (err) => await this.alertaService.mostrar(err.error?.mensaje || 'Error al procesar la postulación.')
    });
  }

  estaPostulado(ofertaId: number): boolean {
    return this.postulacionesRealizadas.has(ofertaId);
  }

  async bajaOfertaAdmin(ofertaId: number): Promise<void> {
    const confirmado = await this.alertaService.confirmar('¿Está seguro de que desea eliminar esta oferta de manera permanente?');
    if (!confirmado) return;

    this.ofertaService.eliminarOferta(ofertaId).subscribe({
      next: async () => {
        this.ofertasDeBaseDeDatos = this.ofertasDeBaseDeDatos.filter(o => o.id_oferta !== ofertaId);
        this.filtrarOfertasLocal();
        await this.alertaService.mostrar(`Oferta N° ${ofertaId} eliminada.`);
      },
      error: (err) => console.error('Error al eliminar oferta:', err)
    });
  }
}