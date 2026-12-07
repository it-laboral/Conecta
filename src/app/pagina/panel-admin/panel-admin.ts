import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { AlertaService } from '../../services/alerta.service';
import { Skills } from './skills/skills';
import { PostulanteProfile } from '../perfiles/postulante-profile/postulante-profile';
import { EmpresaProfile } from '../perfiles/empresa-profile/empresa-profile';
import { PostulacionesComponent } from '../postulaciones/postulaciones';
import { ReportesAdminComponent } from './reportes/reportes';
import { 
  AdminService, 
  EmpresaAdmin, 
  OfertaAdmin,
  PostulanteAdmin,
  MetricasAdmin, 
  RespuestaApi, 
  AdministradorAdmin
} from '../../services/admin';

export type PestanaAdmin = 'empresas' | 'ofertas' | 'postulantes' | 'postulaciones' | 'reportes' | 'skills' | 'administradores';

@Component({
  selector: 'app-panel-admin',
  standalone: true,
  imports: [CommonModule, Skills, PostulanteProfile, EmpresaProfile, PostulacionesComponent, ReportesAdminComponent],
  templateUrl: './panel-admin.html',
  styleUrl: './panel-admin.scss'
})
export class PanelAdmin implements OnInit {
  private adminService = inject(AdminService);
  private cdr = inject(ChangeDetectorRef);
  private router = inject(Router);
  private alertaService = inject(AlertaService);
  public authService = inject(AuthService);

  // Control de Vistas
  mostrarSkills: boolean = false;
  pestanaActiva: PestanaAdmin = 'empresas';

  // Control de Cargas Únicas
  cargadoEmpresas: boolean = false;
  cargadoOfertas: boolean = false;
  cargadoPostulantes: boolean = false;

  // Estado Global y Métricas
  cargando: boolean = false;
  metricas: MetricasAdmin = { 
    totalOfertas: 0, 
    totalEmpresas: 0,
    totalPostulantes: 0, 
    totalPostulaciones: 0 
  };
  
  // 🟢 ALERTAS Y PENDIENTES
  pendientesEmpresas: number = 0;
  pendientesPostulantes: number = 0;
  totalPendientes: number = 0;

  // Arreglos de Datos
  empresas: EmpresaAdmin[] = [];
  ofertas: OfertaAdmin[] = [];
  postulantes: PostulanteAdmin[] = [];

  // 1. Estado de filtros en memoria
  filtroEmpresaTexto: string = '';
  filtroEmpresaEstado: string = 'todas';

  filtroOfertaTexto: string = '';
  filtroOfertaEstado: string = 'todas';

  filtroPostulanteTexto: string = '';
  filtroPostulanteEstado: string = 'todas';

  // Modales Empresas
  empresaSeleccionada: EmpresaAdmin | null = null;
  mostrarModal: boolean = false;
  empresaPerfilId: number | null = null;

  // Modales Postulantes
  postulanteSeleccionado: PostulanteAdmin | null = null;
  mostrarModalPostulante: boolean = false;
  
  // Control administradores
  cargadoAdministradores: boolean = false;
  administradores: AdministradorAdmin[] = [];
  filtroAdminTexto: string = '';

  nuevoAdminNombre: string = '';
  nuevoAdminEmail: string = '';
  nuevoAdminPassword: string = '';
  creandoAdmin: boolean = false;
  verPasswordAdmin: boolean = false;

  ngOnInit(): void {
    // 🟢 Usamos setTimeout para posponer la actualización de métricas al siguiente tick del event loop
  setTimeout(() => {
    this.cargarDatos();
  }, 0);
}

  toggleSkills(): void {
    this.mostrarSkills = !this.mostrarSkills;
  }

  irASkills(): void {
    this.mostrarSkills = true;
    this.cdr.detectChanges();

    setTimeout(() => {
      const seccion = document.getElementById('seccion-skills');
      if (seccion) {
        seccion.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 50);
  }

  // Cambiar de pestaña
  cambiarPestana(nuevaPestana: PestanaAdmin): void {
    this.mostrarSkills = false;
    this.pestanaActiva = nuevaPestana;
    
    if (nuevaPestana === 'empresas' && !this.cargadoEmpresas) {
      this.cargarEmpresas();
    } else if (nuevaPestana === 'ofertas' && !this.cargadoOfertas) {
      this.cargarOfertas();
    } else if (nuevaPestana === 'postulantes' && !this.cargadoPostulantes) {
      this.cargarPostulantes();
    } else if (nuevaPestana === 'administradores' && !this.cargadoAdministradores) {
      this.cargarAdministradores();
    }
}
  cargarDatos(): void {
    this.cargarMetricas();
    this.cargarPendientes(); // 👈 Carga el número de alertas rojas al iniciar
    this.cargarEmpresas();
  }

  // 🟢 Consultar alertas de usuarios pendientes
  cargarPendientes(): void {
    this.adminService.getPendientesCount().subscribe({
      next: (res) => {
        if (res && res.success) {
          this.pendientesEmpresas = res.totalEmpresas || 0;
          this.pendientesPostulantes = res.totalPostulantes || 0;
          this.totalPendientes = res.totalPendientes || 0;
         // Fuerza la actualización correcta sin romper el ciclo
        this.cdr.markForCheck();
        }
      },
      error: (err) => console.error('Error al consultar solicitudes pendientes:', err)
    });
  }

  // Métricas Generales
  cargarMetricas(): void {
    this.adminService.getMetricas().subscribe({
      next: (metricas: MetricasAdmin) => {
        if (metricas) {
          this.metricas = metricas;
        }
      },
      error: (err) => console.error('Error al cargar métricas:', err)
    });
  }

  // Carga de Empresas
  cargarEmpresas(): void {
    this.cargando = true;
    this.adminService.getEmpresas().subscribe({
      next: (empresas: EmpresaAdmin[]) => {
        this.empresas = empresas || [];
        this.cargadoEmpresas = true;
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al cargar empresas:', err);
        this.cargadoEmpresas = true;
        this.cargando = false;
      }
    });
  }

  // Carga de Ofertas
  cargarOfertas(): void {
    this.cargando = true;
    this.adminService.getOfertas().subscribe({
      next: (ofertas: OfertaAdmin[]) => {
        this.ofertas = ofertas || [];
        this.cargadoOfertas = true;
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al cargar ofertas en el admin:', err);
        this.cargadoOfertas = true;
        this.cargando = false;
      }
    });
  }

  // Carga de Postulantes
  cargarPostulantes(): void {
    this.cargando = true;
    this.adminService.getPostulantes().subscribe({
      next: (postulantes: PostulanteAdmin[]) => {
        this.postulantes = postulantes || [];
        this.cargadoPostulantes = true;
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al cargar postulantes en el admin:', err);
        this.cargadoPostulantes = true;
        this.cargando = false;
      }
    });
  }

// Moderación de Ofertas
  async bajaOfertaAdmin(idOferta: number): Promise<void> {
    const confirmado = await this.alertaService.confirmar(`¿Está seguro de que desea eliminar la oferta #${idOferta} de manera permanente?`);
    if (!confirmado) return;

    this.adminService.eliminarOferta(idOferta).subscribe({
      next: async (res: any) => {
        if (res?.success || res?.OK) {
          this.ofertas = this.ofertas.filter(o => o.id_oferta !== idOferta);
          this.cdr.detectChanges();
          await this.alertaService.mostrar(`Oferta #${idOferta} eliminada con éxito.`);
        } else {
          await this.alertaService.mostrar(res?.error || res?.mensaje || 'No se pudo eliminar la oferta.');
        }
      },
      error: async (err) => {
        console.error('Error al eliminar oferta:', err);
        await this.alertaService.mostrar(err.error?.error || 'Ocurrió un error al intentar eliminar la oferta.');
      }
    });
  }

  // Helpers de Fechas
  formatearFecha(fechaRaw: string | Date | null | undefined): string {
    if (!fechaRaw) return 'Sin fecha';
    const fecha = new Date(fechaRaw);
    if (isNaN(fecha.getTime())) return 'Sin fecha';

    return fecha.toLocaleDateString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }

  obtenerEstadoYConteo(oferta: any) {
    const estadoBD = String(oferta?.estado || '').trim().toLowerCase();
    const cerradaManual = estadoBD === 'cerrada' || estadoBD === 'finalizada';

    if (cerradaManual) {
      return {
        estadoText: 'Cerrada',
        dias: 0,
        finalizada: true,
        cerradaManual: true,
        motivoCierre: oferta?.motivo_cierre || null
      };
    }

    const fechaPub = oferta?.fecha_publicacion;
    const diasDuracion = Number(oferta?.dias_duracion ?? 10);

    if (!fechaPub) {
      return { estadoText: 'Sin Fecha', dias: 0, finalizada: true, cerradaManual: false, motivoCierre: null };
    }

    const inicio = new Date(fechaPub);
    if (isNaN(inicio.getTime())) {
      return { estadoText: 'Sin Fecha', dias: 0, finalizada: true, cerradaManual: false, motivoCierre: null };
    }

    const fin = new Date(inicio);
    fin.setDate(inicio.getDate() + diasDuracion);

    const hoy = new Date();
    const diferenciaMs = fin.getTime() - hoy.getTime();
    const diasRestantes = Math.ceil(diferenciaMs / (1000 * 60 * 60 * 24));

    if (diasRestantes <= 0) {
      return { estadoText: 'Finalizada', dias: 0, finalizada: true, cerradaManual: false, motivoCierre: null };
    }

    return {
      estadoText: 'Vigente',
      dias: diasRestantes,
      finalizada: false,
      cerradaManual: false,
      motivoCierre: null
    };
  }
  formatearMotivoCierre(motivo: string | null | undefined): string {
    const mapa: Record<string, string> = {
      cubierta_itb: 'Motivo: Cubierta por ITB Conecta',
      cubierta_externa: 'Motivo: Cubierta externamente',
      cancelada: 'Motivo: Búsqueda cancelada'
    };
    return motivo ? (mapa[motivo] || `Motivo: ${motivo}`) : 'Cerrada manualmente por la empresa';
  }

  // ==========================================
  // 2. BÚSQUEDA Y FILTROS EN MEMORIA
  // ==========================================

  private textoCoincide(busqueda: string, ...campos: unknown[]): boolean {
    const q = busqueda.trim().replace(/\s+/g, ' ').toLowerCase();
    if (!q) return true;
    return campos.some((c) => String(c ?? '').toLowerCase().includes(q));
  }

  get empresasFiltradas(): EmpresaAdmin[] {
    return this.empresas.filter((emp) => {
      const estadoOk =
        this.filtroEmpresaEstado === 'todas' || (emp.estado || 'Pendiente') === this.filtroEmpresaEstado;
      return (
        estadoOk &&
        this.textoCoincide(this.filtroEmpresaTexto, emp.id_empresa, emp.razonSocial, emp.cuit, emp.email)
      );
    });
  }

  get ofertasFiltradas(): OfertaAdmin[] {
    return this.ofertas.filter((oferta) => {
      const info = this.obtenerEstadoYConteo(oferta);
      const estadoOk =
        this.filtroOfertaEstado === 'todas' ||
        (this.filtroOfertaEstado === 'activas' && !info.finalizada) ||
        (this.filtroOfertaEstado === 'finalizadas' && info.finalizada);
      return (
        estadoOk &&
        this.textoCoincide(this.filtroOfertaTexto, oferta.id_oferta, oferta.titulo, oferta.razonSocial, oferta.modalidad)
      );
    });
  }

  get postulantesFiltrados(): PostulanteAdmin[] {
    return this.postulantes.filter((post) => {
      const estadoOk =
        this.filtroPostulanteEstado === 'todas' || (post.estado || 'Pendiente') === this.filtroPostulanteEstado;
      const nombreCompleto = `${post.nombres || post.nombre || ''} ${post.apellidos || post.apellido || ''}`;
      return (
        estadoOk &&
        this.textoCoincide(
          this.filtroPostulanteTexto,
          post.id_postulante ?? post.id,
          nombreCompleto,
          post.dni,
          post.legajo,
          post.carrera,
          post.email
        )
      );
    });
  }

  async cambiarEstado(idEmpresa: number, estadoActual: string): Promise<void> {
    const estadoLimpio = (estadoActual || '').trim().toLowerCase();
    const nuevoEstado = estadoLimpio === 'activo' ? 'Inactivo' : 'Activo';

    if (nuevoEstado === 'Inactivo') {
      const confirmado = await this.alertaService.confirmar(
        '¿Querés pasar esta empresa a estado Inactivo?'
      );
      if (!confirmado) return;
    }

    this.adminService.cambiarEstadoEmpresa(idEmpresa, nuevoEstado).subscribe({
      next: async (res: RespuestaApi) => {
        if (res.success) {
          const emp = this.empresas.find(e => e.id_empresa === idEmpresa);
          if (emp) emp.estado = nuevoEstado;

          if (this.empresaSeleccionada && this.empresaSeleccionada.id_empresa === idEmpresa) {
            this.empresaSeleccionada.estado = nuevoEstado;
          }

          this.cargarPendientes(); // 👈 Actualiza el badge
          this.cdr.detectChanges();
        } else {
          await this.alertaService.mostrar(
            res.mensaje || 'No se pudo cambiar el estado de la empresa.'
          );
        }
      },
      error: async (err) => {
        console.error('Error al cambiar estado:', err);
        await this.alertaService.mostrar('Ocurrió un error al comunicarse con el servidor.');
      }
    });
  }

  aprobarEmpresa(idEmpresa: number): void {
    this.adminService.cambiarEstadoEmpresa(idEmpresa, 'Activo').subscribe({
      next: (res: RespuestaApi) => {
        if (res.success) {
          const emp = this.empresas.find(e => e.id_empresa === idEmpresa);
          if (emp) emp.estado = 'Activo';
          this.cargarPendientes(); // 👈 Descuenta de la alerta roja
          this.cdr.detectChanges();
          this.alertaService.mostrar('Empresa activada y notificada por correo.');
        } else {
          this.alertaService.mostrar(
            res.mensaje || 'No se pudo aprobar la empresa.'
          );
        }
      },
      error: (err) => {
        console.error('Error al aprobar empresa:', err);
        this.cdr.detectChanges();
        this.alertaService.mostrar('Ocurrió un error al comunicarse con el servidor.');
      }
    });
  }

  verDetalle(empresa: EmpresaAdmin): void {
    this.empresaSeleccionada = empresa;
    this.mostrarModal = true;
  }

  cerrarModal(): void {
    this.mostrarModal = false;
    this.empresaSeleccionada = null;
  }

  abrirPerfilEmpresa(idEmpresa: number): void {
    this.empresaPerfilId = idEmpresa;
  }

  cerrarModalPerfil(): void {
    this.empresaPerfilId = null;
  }

  // ==========================================
  // GESTIÓN DE ESTADOS: POSTULANTES
  // ==========================================

  async cambiarEstadoPostulante(idPostulante: number, estadoActual: string): Promise<void> {
    const estadoLimpio = (estadoActual || '').trim().toLowerCase();
    const nuevoEstado = estadoLimpio === 'activo' ? 'Inactivo' : 'Activo';

    if (nuevoEstado === 'Inactivo') {
      const confirmado = await this.alertaService.confirmar(
        '¿Querés pasar este postulante a estado Inactivo?'
      );
      if (!confirmado) return;
    }

    this.adminService.cambiarEstadoPostulante(idPostulante, nuevoEstado).subscribe({
      next: async (res: RespuestaApi) => {
        if (res.success) {
          const post = this.postulantes.find(p => (p.id_postulante || p.id) === idPostulante);
          if (post) post.estado = nuevoEstado;

          if (this.postulanteSeleccionado && (this.postulanteSeleccionado.id_postulante || this.postulanteSeleccionado.id) === idPostulante) {
            this.postulanteSeleccionado.estado = nuevoEstado;
          }

          this.cargarPendientes();
          this.cdr.detectChanges();
        } else {
          await this.alertaService.mostrar(
            res.mensaje || 'No se pudo cambiar el estado del postulante.'
          );
        }
      },
      error: async (err) => {
        console.error('Error al cambiar estado del postulante:', err);
        await this.alertaService.mostrar('Ocurrió un error al comunicarse con el servidor.');
      }
    });
  }

  aprobarPostulante(idPostulante: number): void {
    const post = this.postulantes.find(p => (p.id_postulante || p.id) === idPostulante);
   
    this.adminService.cambiarEstadoPostulante(idPostulante, 'Activo').subscribe({
      next: (res: RespuestaApi) => {
        if (res.success) {
          if (post) post.estado = 'Activo';
          this.cargarPendientes(); // 👈 Descuenta de la alerta roja
          this.cdr.detectChanges();
          this.alertaService.mostrar('Postulante activado y notificado por correo.');
        } else {
          this.alertaService.mostrar(
            res.mensaje || 'No se pudo aprobar el postulante.'
          );
        }
      },
      error: (err) => {
        console.error('Error al aprobar postulante:', err);
        this.cdr.detectChanges();
        this.alertaService.mostrar('Ocurrió un error al comunicarse con el servidor.');
      }
    });
  }

  verDetallePostulante(postulante: PostulanteAdmin): void {
    this.postulanteSeleccionado = postulante;
    this.mostrarModalPostulante = true;
  }

  cerrarModalPostulante(): void {
    this.mostrarModalPostulante = false;
    this.postulanteSeleccionado = null;
  }

 // ==========================================
  // GESTIÓN DE ADMINISTRADORES
  // ==========================================
  private obtenerAdminActualId(): number | null {
    const usuario = this.authService.getUsuarioActual();
    if (usuario?.id !== undefined && usuario?.id !== null) {
      return Number(usuario.id);
    }

    const token = this.authService.getToken();
    if (!token) return null;

    try {
      const payloadBase64 = token.split('.')[1];
      if (!payloadBase64) return null;
      const payload = JSON.parse(atob(payloadBase64));
      return payload?.id !== undefined && payload?.id !== null ? Number(payload.id) : null;
    } catch {
      return null;
    }
  }

  esAdminActual(admin: AdministradorAdmin): boolean {
    const idActual = this.obtenerAdminActualId();
    return idActual !== null && Number(admin.id) === idActual;
  }
 
  private readonly passwordAdminRegex =
    /^(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]).{8,}$/;

    get requisitosPasswordAdmin() {
    const pass = this.nuevoAdminPassword || '';
    return {
      longitud: pass.length >= 8,
      mayuscula: /[A-Z]/.test(pass),
      numero: /\d/.test(pass),
      especial: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(pass)
    };
  }

  get passwordAdminValida(): boolean {
    const r = this.requisitosPasswordAdmin;
    return r.longitud && r.mayuscula && r.numero && r.especial;
  }

  cargarAdministradores(): void {
    this.cargando = true;
    this.adminService.getAdministradores().subscribe({
      next: (admins: AdministradorAdmin[]) => {
        this.administradores = admins || [];
        this.cargadoAdministradores = true;
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al cargar administradores:', err);
        this.cargadoAdministradores = true;
        this.cargando = false;
        this.cdr.detectChanges();
      }
    });
  }

  crearAdministrador(): void {
    const nombre = this.nuevoAdminNombre.trim();
    const email = this.nuevoAdminEmail.trim().toLowerCase();
    const password = this.nuevoAdminPassword;

    if (!nombre || !email || !password) {
      this.alertaService.mostrar('Completá nombre, email y contraseña.');
      return;
    }

    if (!this.passwordAdminRegex.test(password)) {
      this.alertaService.mostrar(
        'La contraseña debe tener al menos 8 caracteres, una mayúscula, un número y un carácter especial.'
      );
      return;
    }

    this.creandoAdmin = true;
    this.adminService.crearAdministrador({ nombre, email, password }).subscribe({
      next: async (res: RespuestaApi) => {
        this.creandoAdmin = false;
        if (res.success) {
          this.nuevoAdminNombre = '';
          this.nuevoAdminEmail = '';
          this.nuevoAdminPassword = '';
          await this.alertaService.mostrar('Administrador creado correctamente.');
          this.cargarAdministradores();
        } else {
          await this.alertaService.mostrar(
            res.mensaje || res['message'] || 'No se pudo crear el administrador.'
          );
        }
        this.cdr.detectChanges();
      },
      error: async (err) => {
        this.creandoAdmin = false;
        console.error('Error al crear administrador:', err);
        await this.alertaService.mostrar(
          err.error?.message || 'Error al crear el administrador.'
        );
        this.cdr.detectChanges();
      }
    });
  }

  async cambiarEstadoAdmin(admin: AdministradorAdmin): Promise<void> {
    const nuevoEstado: 'Activo' | 'Inactivo' = admin.estado === 'Activo' ? 'Inactivo' : 'Activo';

    if (nuevoEstado === 'Inactivo'&& this.esAdminActual(admin)) {
      await this.alertaService.mostrar('No podés desactivar tu propio usuario administrador.');
      return;
    }
    if (nuevoEstado === 'Inactivo') {
      const confirmado = await this.alertaService.confirmar(
        `¿Seguro que querés pasar a ${admin.nombre} a estado Inactivo? No podrá ingresar al sistema.`
      );
      if (!confirmado) {
        return;
      }
    }

    this.adminService.cambiarEstadoAdministrador(admin.id, nuevoEstado).subscribe({
      next: async (res: RespuestaApi) => {
        if (res.success) {
          admin.estado = nuevoEstado;
          await this.alertaService.mostrar(`Estado actualizado a ${nuevoEstado}.`);
        } else {
          await this.alertaService.mostrar(
            res.mensaje || res['message'] || 'No se pudo cambiar el estado.'
          );
        }
        this.cdr.detectChanges();
      },
      error: async (err) => {
        console.error('Error al cambiar estado de admin:', err);
        await this.alertaService.mostrar(
          err.error?.message || 'Error al cambiar el estado.'
        );
        this.cdr.detectChanges();
      }
    });
  }

  get administradoresFiltrados(): AdministradorAdmin[] {
    return this.administradores.filter((admin) =>
      this.textoCoincide(this.filtroAdminTexto, admin.id, admin.nombre, admin.email, admin.estado)
    );
  }
  
  // Cierre de Sesión Centralizado
  cerrarSesion(): void {
    localStorage.clear();
    this.authService.logout();
    this.router.navigate(['/sesion']);
  }
  
  // KeyValuePipe Helpers
  normalizarClave(clave: string | number | symbol): string {
    return clave.toString();
  }

  esCampoVisible(clave: string | number | symbol): boolean {
    const valor = this.normalizarClave(clave).toLowerCase();
    const camposOcultos = ['password', 'contrasena', 'clave', 'pass', 'token'];
    return !camposOcultos.includes(valor);
  }

  formatearClave(clave: string | number | symbol): string {
    return this.normalizarClave(clave).replace(/_/g, ' ').toUpperCase();
  }
}