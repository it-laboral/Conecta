import { Component, OnInit, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators, FormsModule } from '@angular/forms';
import { AdminService, CategoriaAdmin, SkillAdmin } from '../../../services/admin';
import { AlertaService } from '../../../services/alerta.service';

@Component({
  selector: 'app-skills',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule],
  templateUrl: './skills.html',
  styleUrl: './skills.scss'
})
export class Skills implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly adminService = inject(AdminService);
  private readonly alertaService = inject(AlertaService);
  private readonly cdr = inject(ChangeDetectorRef);

  categorias: CategoriaAdmin[] = [];
  skills: SkillAdmin[] = [];
  skillsFiltradas: SkillAdmin[] = [];

  categoriaSeleccionadaId: number | 'todas' = 'todas';
  textoBusqueda: string = '';

  modalAbierto = false;
  modoEdicion = false;
  idSkillEnEdicion: number | null = null;
  cargando = false;

  // 1. Variables del modal de categorías
  modalCategoriaAbierto = false;
  modoEdicionCategoria = false;
  idCategoriaEnEdicion: number | null = null;
  nombreCategoriaInput = '';

  skillForm: FormGroup = this.fb.group({
    nombre: ['', [Validators.required, Validators.minLength(2)]],
    categoria_id: ['', [Validators.required]]
  });

  ngOnInit(): void {
    this.cargarCategorias();
    this.cargarSkills();
  }

  // ==========================================
  // NORMALIZACIÓN Y CONTROL DE DUPLICADOS
  // ==========================================
  private normalizarTexto(valor: string): string {
    return valor.trim().replace(/\s+/g, ' ');
  }

  private existeSkillDuplicada(nombre: string, excluirId?: number | null): boolean {
    const clave = this.normalizarTexto(nombre).toLowerCase();
    return this.skills.some(
      (s) => this.normalizarTexto(s.nombre).toLowerCase() === clave && s.id !== excluirId
    );
  }

  private existeCategoriaDuplicada(nombre: string, excluirId?: number | null): boolean {
    const clave = this.normalizarTexto(nombre).toLowerCase();
    return this.categorias.some(
      (c) => this.normalizarTexto(c.nombre).toLowerCase() === clave && Number(c.id) !== Number(excluirId)
    );
  }

  // ==========================================
  // LÓGICA DE CATEGORÍAS
  // ==========================================
  cargarCategorias(): void {
    this.adminService.getCategoriasSkills().subscribe({
      next: (data) => {
        this.categorias = [...data];
        this.aplicarFiltros();
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al cargar categorías', err);
        this.cdr.detectChanges();
      }
    });
  }

  obtenerNombreCategoria(categoriaId: number): string {
    if (!categoriaId || this.categorias.length === 0) return 'Sin categoría';
    const cat = this.categorias.find(c => Number(c.id) === Number(categoriaId));
    return cat ? cat.nombre : 'Sin categoría';
  }

  // 2. Abre el modal en modo crear (sin prompt)
  agregarNuevaCategoria(): void {
    this.modoEdicionCategoria = false;
    this.idCategoriaEnEdicion = null;
    this.nombreCategoriaInput = '';
    this.modalCategoriaAbierto = true;
  }

  // 3. Abre el modal en modo editar (sin prompt)
  async editarCategoriaActual(): Promise<void> {
    if (this.categoriaSeleccionadaId === 'todas') {
      await this.alertaService.mostrar('Seleccioná una categoría específica para editar.');
      return;
    }

    const catActual = this.categorias.find(c => Number(c.id) === Number(this.categoriaSeleccionadaId));
    if (!catActual) return;

    this.modoEdicionCategoria = true;
    this.idCategoriaEnEdicion = Number(catActual.id);
    this.nombreCategoriaInput = catActual.nombre;
    this.modalCategoriaAbierto = true;
  }

  cerrarModalCategoria(): void {
    this.modalCategoriaAbierto = false;
    this.modoEdicionCategoria = false;
    this.idCategoriaEnEdicion = null;
    this.nombreCategoriaInput = '';
  }

  async guardarCategoria(): Promise<void> {
    const nombreLimpio = this.normalizarTexto(this.nombreCategoriaInput);
    if (nombreLimpio.length < 2) {
      await this.alertaService.mostrar('Ingresá un nombre de al menos 2 caracteres.');
      return;
    }

    if (
      this.existeCategoriaDuplicada(
        nombreLimpio,
        this.modoEdicionCategoria ? this.idCategoriaEnEdicion : null
      )
    ) {
      await this.alertaService.mostrar(`La categoría "${nombreLimpio}" ya existe.`);
      return;
    }

    if (this.modoEdicionCategoria && this.idCategoriaEnEdicion) {
      const actual = this.categorias.find(c => Number(c.id) === this.idCategoriaEnEdicion);
      if (actual && nombreLimpio === actual.nombre) {
        this.cerrarModalCategoria();
        return;
      }

      this.adminService.actualizarCategoria(this.idCategoriaEnEdicion, nombreLimpio).subscribe({
        next: () => {
          this.cargarCategorias();
          this.cerrarModalCategoria();
          this.alertaService.mostrar('Categoría actualizada correctamente.');
        },
        error: (err) => {
          console.error('Error al actualizar categoría:', err);
          this.alertaService.mostrar('No se pudo actualizar la categoría.');
        }
      });
    } else {
      this.adminService.crearCategoria(nombreLimpio).subscribe({
        next: () => {
          this.cargarCategorias();
          this.cerrarModalCategoria();
          this.alertaService.mostrar('Categoría creada correctamente.');
        },
        error: (err) => {
          console.error('Error al crear categoría:', err);
          this.alertaService.mostrar('No se pudo crear la categoría.');
        }
      });
    }
  }

  async eliminarCategoriaActual(): Promise<void> {
    if (this.categoriaSeleccionadaId === 'todas') {
      await this.alertaService.mostrar('Seleccioná una categoría específica para eliminar.');
      return;
    }

    const confirmado = await this.alertaService.confirmar('¿Estás seguro de eliminar esta categoría? Se desvinculará de sus habilidades.');

    if (!confirmado) return;

    this.adminService.eliminarCategoria(Number(this.categoriaSeleccionadaId)).subscribe({
      next: () => {
        this.categoriaSeleccionadaId = 'todas';
        this.cargarCategorias();
        this.cargarSkills();
        this.alertaService.mostrar('Categoría eliminada correctamente');
      },
      error: (err) => {
        console.error('Error al eliminar categoría:', err);
        this.alertaService.mostrar('Ocurrió un error al intentar eliminar la categoría.');
      }
    });
  }

  // ==========================================
  // LÓGICA DE SKILLS
  // ==========================================
  cargarSkills(): void {
    this.cargando = true;
    this.cdr.detectChanges();

    this.adminService.getSkills().subscribe({
      next: (data) => {
        this.skills = [...data];
        this.aplicarFiltros();
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al cargar skills', err);
        this.cargando = false;
        this.cdr.detectChanges();
      }
    });
  }

  aplicarFiltros(): void {
    this.skillsFiltradas = this.skills.filter((s) => {
      const coincideCategoria =
        this.categoriaSeleccionadaId === 'todas' ||
        s.categoria_id === Number(this.categoriaSeleccionadaId);

      const coincideTexto = this.normalizarTexto(s.nombre)
        .toLowerCase()
        .includes(this.normalizarTexto(this.textoBusqueda).toLowerCase());

      return coincideCategoria && coincideTexto;
    });
  }

  onBuscarTexto(event: Event): void {
    this.textoBusqueda = (event.target as HTMLInputElement).value;
    this.aplicarFiltros();
  }

  onSeleccionarCategoria(event: Event): void {
    const valor = (event.target as HTMLSelectElement).value;
    this.categoriaSeleccionadaId = valor === 'todas' ? 'todas' : Number(valor);
    this.aplicarFiltros();
  }

  abrirModalCrear(): void {
    this.modoEdicion = false;
    this.idSkillEnEdicion = null;
    this.skillForm.reset();
    this.modalAbierto = true;
  }

  prepararEdicion(skill: SkillAdmin): void {
    this.modoEdicion = true;
    this.idSkillEnEdicion = skill.id;
    this.skillForm.patchValue({
      nombre: skill.nombre,
      categoria_id: skill.categoria_id
    });
    this.modalAbierto = true;
  }

  cerrarModal(): void {
    this.modalAbierto = false;
    this.modoEdicion = false;
    this.idSkillEnEdicion = null;
    this.skillForm.reset();
  }

  async guardarSkill(): Promise<void> {
    if (this.skillForm.invalid) {
      this.skillForm.markAllAsTouched();
      return;
    }

    const nombreLimpio = this.normalizarTexto(this.skillForm.value.nombre ?? '');
    if (nombreLimpio.length < 2) {
      await this.alertaService.mostrar('Ingresá un nombre de al menos 2 caracteres.');
      return;
    }

    if (this.existeSkillDuplicada(nombreLimpio, this.modoEdicion ? this.idSkillEnEdicion : null)) {
      await this.alertaService.mostrar(`La habilidad "${nombreLimpio}" ya existe en el catálogo.`);
      return;
    }

    const payload = {
      nombre: nombreLimpio,
      categoria_id: Number(this.skillForm.value.categoria_id)
    };

    if (this.modoEdicion && this.idSkillEnEdicion) {
      this.adminService.actualizarSkill(this.idSkillEnEdicion, payload).subscribe({
        next: () => {
          this.cargarSkills();
          this.cerrarModal();
          this.alertaService.mostrar('Habilidad actualizada correctamente.');
        },
        error: (err) => {
          console.error('Error al actualizar skill:', err);
          this.alertaService.mostrar('No se pudo actualizar la habilidad.');
        }
      });
    } else {
      this.adminService.crearSkill(payload).subscribe({
        next: () => {
          this.cargarSkills();
          this.cerrarModal();
          this.alertaService.mostrar('Habilidad creada correctamente.');
        },
        error: (err) => {
          console.error('Error al crear skill:', err);
          this.alertaService.mostrar('No se pudo crear la habilidad.');
        }
      });
    }
  }

  async eliminarSkill(id: number): Promise<void> {
    const confirmado = await this.alertaService.confirmar('¿Estás seguro de eliminar esta habilidad?');

    if (!confirmado) return;

    this.adminService.eliminarSkill(id).subscribe({
      next: () => {
        this.cargarSkills();
        this.alertaService.mostrar('Habilidad eliminada correctamente');
      },
      error: (err) => {
        console.error('Error al eliminar skill:', err);
        this.alertaService.mostrar('Ocurrió un error al intentar eliminar la habilidad.');
      }
    });
  }
}