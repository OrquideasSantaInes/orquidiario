// =============================================================
// Orquidario · inventario de orquídeas
// App web sin servidor propio: Supabase guarda datos y fotos,
// GBIF aporta la información de especies.
// =============================================================
(() => {
  'use strict';

  const CFG = window.CONFIG || {};
  const GBIF = 'https://api.gbif.org/v1';
  const ORCHIDACEAE = 7689; // clave de la familia en GBIF

  const TIPOS_PLANTA = { especie: 'Especie', hibrido: 'Híbrido', sin_identificar: 'Sin identificar' };
  const TIPOS_MOV = {
    ingreso: 'Ingreso', venta: 'Venta', muerte: 'Muerte o pérdida', regalo: 'Regalo o intercambio',
    ajuste: 'Ajuste de conteo', floracion: 'Floración', nota: 'Nota'
  };
  const SALIDAS = ['venta', 'muerte', 'regalo'];
  const ETAPAS = ['Frasco in vitro', 'Plántula', 'Juvenil', 'Adulta', 'Adulta en floración'];
  const ORIGENES = [
    'Propagación propia (semilla o in vitro)', 'División', 'Keiki',
    'Compra a otro vivero', 'Donación o intercambio', 'Otro'
  ];

  let sb = null;
  let sesion = null;
  let lista = [];
  let listaCargada = false;
  const filtros = { texto: '', genero: '', agotadas: false };
  let canal = null;
  let lector = null;
  let movPlanta = null;

  // ---------- utilidades ----------
  const $ = (sel, raiz = document) => raiz.querySelector(sel);
  const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];
  const contenido = () => $('#contenido');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const normal = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  let moneda;
  try {
    moneda = new Intl.NumberFormat('es-CO', { style: 'currency', currency: CFG.MONEDA || 'COP', maximumFractionDigits: 0 });
  } catch {
    moneda = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });
  }
  const dinero = (n) => (n === null || n === undefined || n === '' ? '' : moneda.format(Number(n)));

  let paises = null;
  try { paises = new Intl.DisplayNames(['es'], { type: 'region' }); } catch { /* navegador antiguo */ }

  function hoy() {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  }
  function fecha(f) {
    if (!f) return '';
    const [a, m, d] = String(f).slice(0, 10).split('-');
    return `${d}/${m}/${a}`;
  }
  function edad(f) {
    if (!f) return '';
    const [a, m, d] = f.split('-').map(Number);
    const inicio = new Date(a, m - 1, d);
    const ahora = new Date();
    let meses = (ahora.getFullYear() - inicio.getFullYear()) * 12 + (ahora.getMonth() - inicio.getMonth());
    if (ahora.getDate() < inicio.getDate()) meses -= 1;
    if (meses < 1) return 'menos de un mes';
    if (meses < 24) return meses === 1 ? '1 mes' : `${meses} meses`;
    const anos = Math.floor(meses / 12);
    const resto = meses % 12;
    return `${anos} años${resto ? ` y ${resto} ${resto === 1 ? 'mes' : 'meses'}` : ''}`;
  }
  function aviso(texto, ms = 3200) {
    const caja = $('#aviso');
    caja.textContent = texto;
    caja.hidden = false;
    clearTimeout(aviso.t);
    aviso.t = setTimeout(() => { caja.hidden = true; }, ms);
  }
  function mensajeError(e) {
    const m = e?.message || String(e);
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Sin conexión. Revisa el internet e intenta de nuevo.';
    if (/JWT|token/i.test(m)) return 'La sesión venció. Sal y vuelve a entrar.';
    return m;
  }
  function fotoUrl(path) {
    if (!path) return '';
    return sb.storage.from('fotos').getPublicUrl(path).data.publicUrl;
  }
  function generoDe(nombre) {
    const primera = String(nombre || '').trim().replace(/^[×x]\s*/i, '').split(/\s+/)[0] || '';
    const limpia = primera.replace(/\.$/, '');
    return limpia ? limpia.charAt(0).toUpperCase() + limpia.slice(1).toLowerCase() : '';
  }
  function fichaDe(genero) {
    const g = generoDe(genero);
    const fichas = window.FICHAS || {};
    const alias = window.ALIAS_GENEROS || {};
    if (fichas[g]) return { genero: g, ficha: fichas[g], compartida: false };
    const base = alias[g] || alias[g.charAt(0).toUpperCase() + g.slice(1)];
    if (base && fichas[base]) return { genero: base, ficha: fichas[base], compartida: true };
    return null;
  }
  function enlaceLote(codigo) {
    return `${location.origin}${location.pathname}#/p/${encodeURIComponent(codigo)}`;
  }
  function textoQr(codigo) {
    return CFG.QR_CON_ENLACE === false ? codigo : enlaceLote(codigo);
  }
  function qrSvg(texto) {
    const qr = window.qrcode(0, 'M');
    qr.addData(texto);
    qr.make();
    return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }
  function idAleatorio() {
    if (window.crypto?.randomUUID) return crypto.randomUUID();
    return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
  function nombreCientifico(s) {
    // GBIF entrega "Cattleya trianaei reginae"; lo mostramos con su categoría
    const partes = (s.canonicalName || '').split(' ');
    const marca = { VARIETY: 'var.', SUBSPECIES: 'subsp.', FORM: 'f.' }[s.rank];
    if (marca && partes.length === 3) return `${partes[0]} ${partes[1]} ${marca} ${partes[2]}`;
    return s.canonicalName || s.scientificName;
  }
  function autoria(s) {
    // Lo que va después del último epíteto, por ejemplo "Linden & Rchb.f."
    const ultimo = (s.canonicalName || '').split(' ').pop();
    const sci = s.scientificName || '';
    const i = ultimo ? sci.lastIndexOf(ultimo) : -1;
    return i >= 0 ? sci.slice(i + ultimo.length).trim() : '';
  }
  async function traerTodo(consulta) {
    const paso = 1000;
    let desde = 0;
    let todo = [];
    for (;;) {
      const { data, error } = await consulta().range(desde, desde + paso - 1);
      if (error) throw error;
      todo = todo.concat(data);
      if (data.length < paso) break;
      desde += paso;
    }
    return todo;
  }
  async function gbif(ruta) {
    const r = await fetch(GBIF + ruta);
    if (!r.ok) throw new Error(`GBIF respondió ${r.status}`);
    return r.json();
  }

  // ---------- datos ----------
  async function cargarInventario() {
    lista = await traerTodo(() => sb.from('inventario').select('*').order('codigo'));
    listaCargada = true;
  }

  async function comprimirFoto(archivo, max = 1280, calidad = 0.8) {
    const url = URL.createObjectURL(archivo);
    try {
      const img = await new Promise((ok, mal) => {
        const i = new Image();
        i.onload = () => ok(i);
        i.onerror = () => mal(new Error('No se pudo leer la imagen. Prueba con una foto JPG o PNG.'));
        i.src = url;
      });
      const escala = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const lienzo = document.createElement('canvas');
      lienzo.width = Math.round(img.naturalWidth * escala);
      lienzo.height = Math.round(img.naturalHeight * escala);
      lienzo.getContext('2d').drawImage(img, 0, 0, lienzo.width, lienzo.height);
      const blob = await new Promise((ok) => lienzo.toBlob(ok, 'image/jpeg', calidad));
      if (!blob) throw new Error('No se pudo procesar la foto.');
      return blob;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function subirFoto(archivo) {
    const blob = await comprimirFoto(archivo);
    const ruta = `${new Date().getFullYear()}/${idAleatorio()}.jpg`;
    const { error } = await sb.storage.from('fotos').upload(ruta, blob, {
      contentType: 'image/jpeg', cacheControl: '31536000', upsert: false
    });
    if (error) throw error;
    return ruta;
  }

  // ---------- sesión ----------
  async function iniciar() {
    const nombre = CFG.NOMBRE_VIVERO || 'Orquidario';
    $('#titulo-vivero').textContent = nombre;
    document.title = nombre;

    if (!CFG.SUPABASE_URL || /PEGA-AQUI/.test(CFG.SUPABASE_URL + CFG.SUPABASE_KEY)) {
      $('#vista-login').hidden = false;
      $('#form-login').innerHTML = `<h1>Falta configurar</h1>
        <p>Abre el archivo <b>config.js</b> y pega la dirección del proyecto y la llave
        publishable de Supabase. Luego vuelve a subir el archivo.</p>`;
      return;
    }
    if (!window.supabase) {
      $('#vista-login').hidden = false;
      $('#login-error').textContent = 'No se pudieron cargar las librerías. Revisa la conexión a internet.';
      $('#login-error').hidden = false;
      return;
    }

    sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY);
    const { data } = await sb.auth.getSession();
    sesion = data.session;
    sb.auth.onAuthStateChange((_evento, nueva) => {
      const habia = !!sesion;
      sesion = nueva;
      if (habia !== !!nueva) setTimeout(mostrarSegunSesion, 0);
    });

    window.addEventListener('hashchange', enrutar);
    $('#form-login').addEventListener('submit', entrar);
    $('#boton-salir').addEventListener('click', () => sb.auth.signOut());
    prepararDialogo();
    mostrarSegunSesion();
  }

  async function entrar(e) {
    e.preventDefault();
    const f = e.target;
    const boton = f.querySelector('button');
    const err = $('#login-error');
    err.hidden = true;
    boton.disabled = true;
    const { error } = await sb.auth.signInWithPassword({
      email: f.correo.value.trim(), password: f.clave.value
    });
    boton.disabled = false;
    if (error) {
      err.textContent = /invalid/i.test(error.message) ? 'Correo o contraseña incorrectos.' : mensajeError(error);
      err.hidden = false;
    }
  }

  async function mostrarSegunSesion() {
    const dentro = !!sesion;
    $('#vista-login').hidden = dentro;
    $('#vista-app').hidden = !dentro;
    $('#menu').hidden = !dentro;
    $('#usuario').hidden = !dentro;
    if (dentro) {
      $('#usuario-correo').textContent = sesion.user?.email || '';
      conectarTiempoReal();
      if (!location.hash) location.hash = '#/inventario';
      enrutar();
    } else {
      await detenerLector();
      if (canal) { sb.removeChannel(canal); canal = null; }
      lista = [];
      listaCargada = false;
      $('#form-login').reset();
    }
  }

  function conectarTiempoReal() {
    if (canal) return;
    let espera;
    const refrescar = () => {
      clearTimeout(espera);
      espera = setTimeout(async () => {
        try {
          await cargarInventario();
          const { ruta, arg } = leerRuta();
          if (ruta === 'inventario') pintarLista();
          else if (ruta === 'p' && !$('#dialogo-mov').open) vistaDetalle(arg, true);
        } catch { /* se reintenta en el próximo cambio */ }
      }, 400);
    };
    canal = sb.channel('orquidario')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'plantas' }, refrescar)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'movimientos' }, refrescar)
      .subscribe();
  }

  // ---------- rutas ----------
  function leerRuta() {
    const h = location.hash.replace(/^#\/?/, '');
    const [ruta, ...resto] = h.split('/');
    return { ruta: ruta || 'inventario', arg: decodeURIComponent(resto.join('/')) };
  }

  async function enrutar() {
    if (!sesion) return;
    await detenerLector();
    const { ruta, arg } = leerRuta();
    const menu = { p: 'inventario', editar: 'inventario', etiquetas: 'exportar' }[ruta] || ruta;
    $$('#menu a').forEach((a) => a.classList.toggle('activo', a.dataset.ruta === menu));
    window.scrollTo(0, 0);
    try {
      switch (ruta) {
        case 'inventario': return await vistaInventario();
        case 'nuevo': return await vistaFormulario(null);
        case 'editar': return await vistaFormulario(arg);
        case 'p': return await vistaDetalle(arg);
        case 'escanear': return vistaEscanear();
        case 'exportar': return vistaExportar();
        case 'etiquetas': return await vistaEtiquetas(arg);
        default: location.hash = '#/inventario';
      }
    } catch (e) {
      contenido().innerHTML = `<p class="error">${esc(mensajeError(e))}</p>`;
    }
  }

  // ---------- inventario ----------
  async function vistaInventario() {
    contenido().innerHTML = `
      <div class="resumen" id="resumen"></div>
      <div class="filtros">
        <input type="search" id="f-texto" placeholder="Buscar nombre, código o ubicación" value="${esc(filtros.texto)}">
        <select id="f-genero"><option value="">Todos los géneros</option></select>
        <label class="check"><input type="checkbox" id="f-agotadas" ${filtros.agotadas ? 'checked' : ''}>
          Mostrar también lotes sin plantas (vendidos o perdidos)</label>
      </div>
      <div class="lista" id="lista"><p class="vacio">Cargando…</p></div>`;
    $('#f-texto').addEventListener('input', (e) => { filtros.texto = e.target.value; pintarLista(); });
    $('#f-genero').addEventListener('change', (e) => { filtros.genero = e.target.value; pintarLista(); });
    $('#f-agotadas').addEventListener('change', (e) => { filtros.agotadas = e.target.checked; pintarLista(); });
    if (!listaCargada) await cargarInventario();
    pintarLista();
  }

  function pintarLista() {
    const caja = $('#lista');
    if (!caja) return;
    const activos = lista.filter((p) => p.existencias > 0);
    const plantas = activos.reduce((s, p) => s + p.existencias, 0);
    const generos = new Set(activos.map((p) => p.genero).filter(Boolean));
    $('#resumen').innerHTML = `
      <div class="cifra"><b>${plantas}</b><span>plantas vivas</span></div>
      <div class="cifra"><b>${activos.length}</b><span>lotes activos</span></div>
      <div class="cifra"><b>${generos.size}</b><span>géneros</span></div>`;

    const sel = $('#f-genero');
    const todos = [...new Set(lista.map((p) => p.genero).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    sel.innerHTML = '<option value="">Todos los géneros</option>' +
      todos.map((g) => `<option ${g === filtros.genero ? 'selected' : ''}>${esc(g)}</option>`).join('');

    const t = normal(filtros.texto);
    const visibles = lista.filter((p) =>
      (filtros.agotadas || p.existencias > 0) &&
      (!filtros.genero || p.genero === filtros.genero) &&
      (!t || normal([p.codigo, p.nombre, p.genero, p.ubicacion, p.parentales, p.notas].join(' ')).includes(t)));

    if (!lista.length) {
      caja.innerHTML = `<div class="vacio"><p>Todavía no hay orquídeas registradas.</p>
        <a class="boton" href="#/nuevo">Registrar la primera</a></div>`;
      return;
    }
    if (!visibles.length) {
      caja.innerHTML = '<p class="vacio">Ningún lote coincide con la búsqueda.</p>';
      return;
    }
    caja.innerHTML = visibles.map((p) => `
      <a class="item ${p.existencias > 0 ? '' : 'agotado'}" href="#/p/${encodeURIComponent(p.codigo)}">
        ${p.foto_path
          ? `<img class="miniatura" src="${esc(fotoUrl(p.foto_path))}" alt="" loading="lazy">`
          : '<div class="miniatura">🌸</div>'}
        <div>
          <div class="nombre">${esc(p.nombre)}</div>
          <div class="meta"><span class="codigo">${esc(p.codigo)}</span>
            ${p.tipo !== 'especie' ? `<span class="chip">${TIPOS_PLANTA[p.tipo]}</span>` : ''}
            ${esc(p.ubicacion || '')}</div>
          <div class="meta">${esc(p.etapa || '')}${p.etapa && p.fecha_siembra ? ' · ' : ''}${p.fecha_siembra ? `sembrada hace ${edad(p.fecha_siembra)}` : ''}</div>
        </div>
        <div class="cantidad"><b>${p.existencias}</b><span>${p.existencias === 1 ? 'planta' : 'plantas'}</span></div>
      </a>`).join('');
  }

  // ---------- formulario ----------
  async function vistaFormulario(codigo) {
    if (!listaCargada) await cargarInventario();
    let p = null;
    if (codigo) {
      const { data, error } = await sb.from('inventario').select('*').eq('codigo', codigo).maybeSingle();
      if (error) throw error;
      if (!data) { contenido().innerHTML = `<p class="vacio">No existe el código ${esc(codigo)}.</p>`; return; }
      p = data;
    }
    const v = (campo, defecto = '') => esc(p ? (p[campo] ?? '') : defecto);
    const ubicaciones = [...new Set(lista.map((x) => x.ubicacion).filter(Boolean))];
    const opciones = (valores, actual) => '<option value="">Sin indicar</option>' +
      valores.map((x) => `<option ${x === actual ? 'selected' : ''}>${esc(x)}</option>`).join('');
    const tipo = p?.tipo || 'especie';

    contenido().innerHTML = `
      <h1>${p ? `Editar ${esc(p.codigo)}` : 'Registrar orquídea'}</h1>
      <form id="form-planta" class="form tarjeta" autocomplete="off">
        <div class="tipos" role="radiogroup">
          ${Object.entries(TIPOS_PLANTA).map(([k, t]) => `
            <label><input type="radio" name="tipo" value="${k}" ${k === tipo ? 'checked' : ''}> ${t}</label>`).join('')}
        </div>

        <label>Nombre
          <div class="buscador">
            <input name="nombre" id="campo-nombre" required value="${v('nombre')}">
            <div class="sugerencias" id="sugerencias" hidden></div>
          </div>
          <small id="ayuda-nombre"></small>
        </label>
        <input type="hidden" name="gbif_key" value="${v('gbif_key')}">

        <div class="fila">
          <label>Género
            <input name="genero" value="${v('genero')}" placeholder="Se llena solo">
          </label>
          <label id="campo-parentales">Parentales
            <input name="parentales" value="${v('parentales')}" placeholder="Madre × Padre">
          </label>
        </div>

        <div class="fila">
          ${p ? '' : `<label>Cantidad de plantas
            <input type="number" name="cantidad" min="1" step="1" value="1" required>
            <small>Si son varias plantas iguales, regístralas como un solo lote.</small>
          </label>`}
          <label>Etapa
            <select name="etapa">${opciones(ETAPAS, p?.etapa)}</select>
          </label>
        </div>

        <div class="fila">
          <label>Fecha de siembra
            <input type="date" name="fecha_siembra" value="${v('fecha_siembra')}" max="${hoy()}">
            <small>Siembra, división o salida del frasco.</small>
          </label>
          <label>Fecha de ingreso al vivero
            <input type="date" name="fecha_ingreso" value="${v('fecha_ingreso', hoy())}" required>
          </label>
        </div>

        <div class="fila">
          <label>Origen
            <select name="origen">${opciones(ORIGENES, p?.origen)}</select>
          </label>
          <label>Ubicación en el vivero
            <input name="ubicacion" list="lista-ubicaciones" value="${v('ubicacion')}" placeholder="Ej. Mesa 3, invernadero">
            <datalist id="lista-ubicaciones">${ubicaciones.map((u) => `<option value="${esc(u)}">`).join('')}</datalist>
          </label>
        </div>

        <div class="fila">
          <label>Precio de venta por planta
            <input type="number" name="precio_venta" min="0" step="any" value="${v('precio_venta')}">
          </label>
          <label>Costo por planta
            <input type="number" name="precio_costo" min="0" step="any" value="${v('precio_costo')}">
          </label>
        </div>

        <label>Foto de referencia
          <input type="file" name="foto" accept="image/*" id="campo-foto">
          <small>Se reduce automáticamente antes de subirla para ahorrar espacio.</small>
        </label>
        <img id="vista-foto" class="vista-previa" alt="" ${p?.foto_path ? `src="${esc(fotoUrl(p.foto_path))}"` : 'hidden'}>

        <label>Notas
          <textarea name="notas" rows="3">${v('notas')}</textarea>
        </label>

        <p class="error" id="form-error" hidden></p>
        <div class="acciones">
          <a class="boton secundario" href="${p ? `#/p/${encodeURIComponent(p.codigo)}` : '#/inventario'}">Cancelar</a>
          <button class="boton" type="submit">${p ? 'Guardar cambios' : 'Registrar'}</button>
        </div>
      </form>`;

    const f = $('#form-planta');
    prepararBuscador(f);
    const ajustarTipo = () => {
      const t = f.tipo.value;
      $('#campo-parentales').hidden = t !== 'hibrido';
      f.nombre.placeholder = {
        especie: 'Escribe y elige de la lista, ej. Cattleya trianae',
        hibrido: 'Ej. Rlc. Memoria Anna Balmores',
        sin_identificar: 'Ej. Maxillaria sp. o una descripción'
      }[t];
      $('#ayuda-nombre').textContent = {
        especie: 'Busca en la base mundial de especies GBIF mientras escribes.',
        hibrido: 'Nombre del grex o cruce. Puedes anotar los parentales.',
        sin_identificar: 'Puedes completar el nombre más adelante.'
      }[t];
      if (t !== 'especie') { f.gbif_key.value = ''; $('#sugerencias').hidden = true; }
    };
    f.querySelectorAll('input[name=tipo]').forEach((r) => r.addEventListener('change', ajustarTipo));
    ajustarTipo();

    $('#campo-foto').addEventListener('change', (e) => {
      const archivo = e.target.files[0];
      const img = $('#vista-foto');
      if (archivo) { img.src = URL.createObjectURL(archivo); img.hidden = false; }
    });

    f.addEventListener('submit', (e) => guardarPlanta(e, p));
  }

  function prepararBuscador(f) {
    const campo = f.nombre;
    const caja = $('#sugerencias');
    let espera;
    let consulta = 0;

    campo.addEventListener('input', () => {
      f.gbif_key.value = '';
      if (!f.genero.dataset.editado) f.genero.value = generoDe(campo.value);
      clearTimeout(espera);
      const q = campo.value.trim();
      if (f.tipo.value !== 'especie' || q.length < 3) { caja.hidden = true; return; }
      espera = setTimeout(async () => {
        const n = ++consulta;
        try {
          const datos = await gbif(`/species/suggest?q=${encodeURIComponent(q)}&highertaxonKey=${ORCHIDACEAE}&limit=12`);
          if (n !== consulta) return;
          const utiles = datos.filter((s) => ['SPECIES', 'VARIETY', 'SUBSPECIES', 'FORM'].includes(s.rank)).slice(0, 8);
          if (!utiles.length) {
            caja.innerHTML = '<button type="button" disabled><small>Sin coincidencias en GBIF. Puedes dejar el nombre escrito.</small></button>';
          } else {
            caja.innerHTML = utiles.map((s, i) => `
              <button type="button" data-i="${i}">
                <i>${esc(nombreCientifico(s))}</i>
                <small>${esc(autoria(s))}
                ${s.status && s.status !== 'ACCEPTED' ? ' · sinónimo' : ''}</small>
              </button>`).join('');
            caja.querySelectorAll('button[data-i]').forEach((b) => b.addEventListener('click', () => elegir(utiles[b.dataset.i])));
          }
          caja.hidden = false;
        } catch {
          caja.hidden = true;
        }
      }, 300);
    });
    f.genero.addEventListener('input', () => { f.genero.dataset.editado = '1'; });
    campo.addEventListener('blur', () => setTimeout(() => { caja.hidden = true; }, 200));

    async function elegir(s) {
      caja.hidden = true;
      let especie = s;
      if (s.status && s.status !== 'ACCEPTED') {
        try {
          const d = await gbif(`/species/${s.key}`);
          if (d.acceptedKey && d.acceptedKey !== d.key) {
            especie = await gbif(`/species/${d.acceptedKey}`);
            aviso(`${nombreCientifico(s)} es sinónimo. Se usará el nombre aceptado ${nombreCientifico(especie)}.`, 6000);
          }
        } catch { /* se queda con el nombre elegido */ }
      }
      campo.value = nombreCientifico(especie);
      f.gbif_key.value = especie.key || especie.usageKey || '';
      f.genero.value = especie.genus || generoDe(campo.value);
      delete f.genero.dataset.editado;
      $('#ayuda-nombre').textContent = 'Vinculada a GBIF ✓';
    }
  }

  async function guardarPlanta(e, previa) {
    e.preventDefault();
    const f = e.target;
    const boton = f.querySelector('button[type=submit]');
    const err = $('#form-error');
    err.hidden = true;
    boton.disabled = true;
    boton.textContent = 'Guardando…';
    const num = (x) => (x === '' || x === undefined ? null : Number(x));
    const texto = (x) => (x?.trim() ? x.trim() : null);

    const datos = {
      tipo: f.tipo.value,
      nombre: f.nombre.value.trim(),
      genero: texto(f.genero.value) || generoDe(f.nombre.value) || null,
      gbif_key: f.tipo.value === 'especie' && f.gbif_key.value ? Number(f.gbif_key.value) : null,
      parentales: f.tipo.value === 'hibrido' ? texto(f.parentales.value) : null,
      etapa: texto(f.etapa.value),
      origen: texto(f.origen.value),
      fecha_siembra: f.fecha_siembra.value || null,
      fecha_ingreso: f.fecha_ingreso.value || hoy(),
      ubicacion: texto(f.ubicacion.value),
      precio_venta: num(f.precio_venta.value),
      precio_costo: num(f.precio_costo.value),
      notas: texto(f.notas.value)
    };

    let fotoNueva = null;
    try {
      const archivo = f.foto.files[0];
      if (archivo) fotoNueva = await subirFoto(archivo);
      if (fotoNueva) datos.foto_path = fotoNueva;

      let guardada;
      if (previa) {
        const { data, error } = await sb.from('plantas').update(datos).eq('id', previa.id).select().single();
        if (error) throw error;
        guardada = data;
        if (fotoNueva && previa.foto_path) await sb.storage.from('fotos').remove([previa.foto_path]);
      } else {
        const cantidad = parseInt(f.cantidad.value, 10);
        if (!(cantidad > 0)) throw new Error('La cantidad debe ser 1 o más.');
        const { data, error } = await sb.from('plantas').insert(datos).select().single();
        if (error) throw error;
        guardada = data;
        const mov = await sb.from('movimientos').insert({
          planta_id: data.id, tipo: 'ingreso', cantidad, fecha: datos.fecha_ingreso,
          valor_unitario: datos.precio_costo, notas: 'Registro inicial'
        });
        if (mov.error) {
          aviso('El lote se creó pero no se pudo guardar la cantidad. Regístrala como ingreso.', 7000);
        }
      }
      await cargarInventario();
      if (!previa) aviso(`Registrada con el código ${guardada.codigo}`, 5000);
      location.hash = `#/p/${encodeURIComponent(guardada.codigo)}`;
    } catch (ex) {
      if (fotoNueva) sb.storage.from('fotos').remove([fotoNueva]);
      err.textContent = mensajeError(ex);
      err.hidden = false;
      boton.disabled = false;
      boton.textContent = previa ? 'Guardar cambios' : 'Registrar';
    }
  }

  // ---------- detalle ----------
  async function vistaDetalle(codigo, silencioso = false) {
    if (!silencioso) contenido().innerHTML = '<p class="vacio">Cargando…</p>';
    const { data: p, error } = await sb.from('inventario').select('*').eq('codigo', codigo).maybeSingle();
    if (error) throw error;
    if (leerRuta().arg !== codigo) return;
    if (!p) {
      contenido().innerHTML = `<div class="vacio"><p>No hay ningún lote con el código <span class="codigo">${esc(codigo)}</span>.</p>
        <a class="boton" href="#/inventario">Ver inventario</a></div>`;
      return;
    }
    const { data: movs, error: e2 } = await sb.from('movimientos').select('*')
      .eq('planta_id', p.id).order('fecha', { ascending: false }).order('creado_en', { ascending: false });
    if (e2) throw e2;

    const vendidas = movs.filter((m) => m.tipo === 'venta');
    const totalVendidas = vendidas.reduce((s, m) => s + m.cantidad, 0);
    const ingresos = vendidas.reduce((s, m) => s + (m.valor_unitario || 0) * m.cantidad, 0);
    const muertas = movs.filter((m) => m.tipo === 'muerte').reduce((s, m) => s + m.cantidad, 0);
    const ficha = fichaDe(p.genero || p.nombre);
    const fila = (t, val) => (val ? `<dt>${t}</dt><dd>${val}</dd>` : '');

    contenido().innerHTML = `
      <div class="cabecera">
        ${p.foto_path
          ? `<a href="${esc(fotoUrl(p.foto_path))}" target="_blank" rel="noopener"><img class="foto-grande" src="${esc(fotoUrl(p.foto_path))}" alt="Foto de ${esc(p.nombre)}"></a>`
          : '<div class="foto-grande">🌸</div>'}
        <div>
          <span class="codigo">${esc(p.codigo)}</span>
          ${p.tipo !== 'especie' ? `<span class="chip">${TIPOS_PLANTA[p.tipo]}</span>` : ''}
          <h1 class="titulo-planta">${esc(p.nombre)}</h1>
          <div class="existencias-grande">${p.existencias} <span class="suave" style="font-size:1rem;font-weight:400">${p.existencias === 1 ? 'planta en existencia' : 'plantas en existencia'}</span></div>
          <div class="acciones izquierda" style="margin-top:10px">
            <button class="boton pequeno" data-mov="venta" ${p.existencias ? '' : 'disabled'}>Vender</button>
            <button class="boton pequeno peligro" data-mov="muerte" ${p.existencias ? '' : 'disabled'}>Registrar pérdida</button>
            <button class="boton pequeno secundario" data-mov="floracion">Floración</button>
            <button class="boton pequeno secundario" data-mov="ingreso">Otro movimiento</button>
          </div>
        </div>
      </div>

      <dl class="datos">
        ${fila('Género', esc(p.genero))}
        ${fila('Parentales', esc(p.parentales))}
        ${fila('Etapa', esc(p.etapa))}
        ${fila('Origen', esc(p.origen))}
        ${fila('Siembra', p.fecha_siembra ? `${fecha(p.fecha_siembra)} (hace ${edad(p.fecha_siembra)})` : '')}
        ${fila('Ingreso', fecha(p.fecha_ingreso))}
        ${fila('Ubicación', esc(p.ubicacion))}
        ${fila('Precio de venta', dinero(p.precio_venta))}
        ${fila('Costo', dinero(p.precio_costo))}
        ${fila('Última floración', fecha(p.ultima_floracion))}
        ${fila('Vendidas', totalVendidas ? `${totalVendidas}${ingresos ? ` por ${dinero(ingresos)}` : ''}` : '')}
        ${fila('Pérdidas', muertas ? String(muertas) : '')}
        ${fila('Notas', esc(p.notas).replace(/\n/g, '<br>'))}
      </dl>

      <div class="qr-detalle">
        ${qrSvg(textoQr(p.codigo))}
        <div class="acciones izquierda">
          <a class="boton pequeno secundario" href="#/etiquetas/${encodeURIComponent(p.codigo)}">Imprimir etiqueta</a>
          <a class="boton pequeno secundario" href="#/editar/${encodeURIComponent(p.codigo)}">Editar datos</a>
          <button class="boton pequeno peligro" id="boton-eliminar">Eliminar lote</button>
        </div>
      </div>

      <h2>Cuidados</h2>
      ${ficha ? `<div class="ficha">
          <b>Ficha general de ${esc(ficha.genero)}</b>${ficha.compartida ? ` <span class="suave">(aplica al grupo)</span>` : ''}
          <dl class="datos">
            ${fila('Luz', esc(ficha.ficha.luz))}
            ${fila('Temperatura', esc(ficha.ficha.temperatura))}
            ${fila('Riego', esc(ficha.ficha.riego))}
            ${fila('Humedad', esc(ficha.ficha.humedad))}
            ${fila('Sustrato', esc(ficha.ficha.sustrato))}
            ${fila('Notas', esc(ficha.ficha.notas))}
          </dl></div>`
        : '<p class="suave">No hay ficha para este género todavía. Se puede agregar en el archivo fichas.js.</p>'}

      <h2>Información de la especie</h2>
      <div class="info-gbif" id="info-gbif">Consultando GBIF…</div>

      <h2>Historial</h2>
      <ul class="historial">
        ${movs.length ? movs.map((m) => `
          <li>
            <span class="tipo ${m.tipo}">${TIPOS_MOV[m.tipo]}</span>
            ${m.cantidad ? ` · ${m.tipo === 'ajuste' && m.cantidad > 0 ? '+' : ''}${m.cantidad} ${Math.abs(m.cantidad) === 1 ? 'planta' : 'plantas'}` : ''}
            <span class="suave"> · ${fecha(m.fecha)}</span>
            ${m.tipo === 'venta' && m.valor_unitario ? `<div>${dinero(m.valor_unitario)} c/u · total ${dinero(m.valor_unitario * m.cantidad)}</div>` : ''}
            ${m.cliente ? `<div class="suave">${esc(m.cliente)}</div>` : ''}
            ${m.notas ? `<div>${esc(m.notas)}</div>` : ''}
          </li>`).join('') : '<li class="suave">Sin movimientos.</li>'}
      </ul>`;

    $$('[data-mov]').forEach((b) => b.addEventListener('click', () => abrirMovimiento(p, b.dataset.mov)));
    $('#boton-eliminar').addEventListener('click', () => eliminarLote(p));
    infoEspecie(p, $('#info-gbif'));
  }

  async function infoEspecie(p, caja) {
    const buscar = (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;
    if (p.tipo === 'hibrido') {
      caja.innerHTML = `Los híbridos no están en GBIF. Consulta el registro oficial de la Royal Horticultural Society.
        <div class="acciones izquierda" style="margin-top:8px">
          <a class="boton pequeno secundario" target="_blank" rel="noopener" href="${buscar(`RHS orchid register ${p.nombre}`)}">Buscar en el registro RHS</a>
          <a class="boton pequeno secundario" target="_blank" rel="noopener" href="${buscar(`${p.nombre} orchid`)}">Buscar en la web</a>
        </div>`;
      return;
    }
    try {
      let key = p.gbif_key;
      if (!key) {
        const m = await gbif(`/species/match?name=${encodeURIComponent(p.nombre)}&family=Orchidaceae`);
        if (m.usageKey && m.family === 'Orchidaceae' && ['SPECIES', 'VARIETY', 'SUBSPECIES', 'FORM'].includes(m.rank)) key = m.usageKey;
      }
      if (!key) {
        caja.innerHTML = `No se encontró en GBIF con ese nombre.
          <a target="_blank" rel="noopener" href="${buscar(`${p.nombre} orchid`)}">Buscar en la web</a>`;
        return;
      }
      const [esp, vern, occ] = await Promise.all([
        gbif(`/species/${key}`),
        gbif(`/species/${key}/vernacularNames?limit=100`).catch(() => ({ results: [] })),
        gbif(`/occurrence/search?taxonKey=${key}&limit=0&facet=country&facetLimit=12`).catch(() => null)
      ]);
      const comunes = [...new Set((vern.results || [])
        .filter((n) => ['spa', 'es'].includes(n.language))
        .map((n) => n.vernacularName))].slice(0, 6);
      const conteos = occ?.facets?.[0]?.counts || [];
      const listaPaises = conteos.map((c) => `${esc(paises?.of(c.name) || c.name)} (${c.count})`).join(', ');
      const sinonimo = esp.taxonomicStatus && esp.taxonomicStatus !== 'ACCEPTED' && esp.accepted;
      caja.innerHTML = `
        <dl class="datos">
          <dt>Nombre</dt><dd><i>${esc(esp.canonicalName || p.nombre)}</i> ${esc(esp.authorship || '')}</dd>
          ${sinonimo ? `<dt>Nombre aceptado</dt><dd><i>${esc(esp.accepted)}</i></dd>` : ''}
          ${comunes.length ? `<dt>Nombres comunes</dt><dd>${esc(comunes.join(', '))}</dd>` : ''}
          ${esp.publishedIn ? `<dt>Publicada en</dt><dd>${esc(esp.publishedIn)}</dd>` : ''}
          ${listaPaises ? `<dt>Países con más registros</dt><dd>${listaPaises}<br><small class="suave">Incluye ejemplares cultivados; sirve como guía de su origen, no como prueba.</small></dd>` : ''}
          ${occ?.count ? `<dt>Registros en GBIF</dt><dd>${occ.count.toLocaleString('es-CO')}</dd>` : ''}
        </dl>
        <div class="acciones izquierda">
          <a class="boton pequeno secundario" target="_blank" rel="noopener" href="https://www.gbif.org/species/${key}">Ver en GBIF</a>
          <a class="boton pequeno secundario" target="_blank" rel="noopener" href="${buscar(`site:orchidspecies.com ${esp.canonicalName || p.nombre}`)}">Fichas y fotos</a>
        </div>`;
    } catch {
      caja.textContent = 'No se pudo consultar GBIF en este momento (revisa la conexión).';
    }
  }

  async function eliminarLote(p) {
    const ok = confirm(`¿Eliminar ${p.codigo} (${p.nombre}) y todo su historial?\n\n` +
      'Si las plantas se vendieron o murieron, es mejor registrar ese movimiento para no perder el historial.');
    if (!ok) return;
    const { error } = await sb.from('plantas').delete().eq('id', p.id);
    if (error) { aviso(mensajeError(error)); return; }
    if (p.foto_path) await sb.storage.from('fotos').remove([p.foto_path]);
    await cargarInventario();
    aviso(`${p.codigo} eliminado`);
    location.hash = '#/inventario';
  }

  // ---------- movimientos ----------
  function prepararDialogo() {
    const dlg = $('#dialogo-mov');
    const f = $('#form-mov');
    $('#mov-tipo').addEventListener('change', ajustarCamposMov);
    $('#mov-cancelar').addEventListener('click', () => dlg.close());
    f.addEventListener('submit', guardarMovimiento);
  }

  function abrirMovimiento(p, tipo) {
    movPlanta = p;
    const f = $('#form-mov');
    f.reset();
    $('#mov-error').hidden = true;
    $('#mov-titulo').textContent = `${p.codigo} · ${p.nombre}`;
    f.tipo.value = tipo;
    f.fecha.value = hoy();
    f.fecha.max = hoy();
    ajustarCamposMov();
    $('#dialogo-mov').showModal();
  }

  function ajustarCamposMov() {
    const f = $('#form-mov');
    const t = f.tipo.value;
    const p = movPlanta;
    $('#mov-cantidad-campo').hidden = ['floracion', 'nota'].includes(t);
    $('#mov-valor-campo').hidden = t !== 'venta';
    $('#mov-cliente-campo').hidden = !['venta', 'regalo'].includes(t);
    const cant = $('#mov-cantidad');
    if (t === 'ajuste') {
      cant.removeAttribute('min');
      cant.value = '';
      $('#mov-ayuda').textContent = `Hay ${p.existencias}. Escribe +2 para sumar o -2 para restar.`;
    } else {
      cant.min = 1;
      if (!cant.value) cant.value = 1;
      $('#mov-ayuda').textContent = SALIDAS.includes(t) ? `Hay ${p.existencias} en este lote.` : '';
    }
    if (t === 'venta' && p.precio_venta && !f.valor_unitario.value) f.valor_unitario.value = p.precio_venta;
  }

  async function guardarMovimiento(e) {
    e.preventDefault();
    const f = e.target;
    const p = movPlanta;
    const t = f.tipo.value;
    const err = $('#mov-error');
    err.hidden = true;
    let cantidad = ['floracion', 'nota'].includes(t) ? 0 : parseInt(f.cantidad.value, 10);

    const fallo = (msg) => { err.textContent = msg; err.hidden = false; };
    if (t === 'ajuste' && (!cantidad || Number.isNaN(cantidad))) return fallo('Escribe cuánto sumar o restar, por ejemplo -1.');
    if (t !== 'ajuste' && !['floracion', 'nota'].includes(t) && !(cantidad > 0)) return fallo('La cantidad debe ser 1 o más.');
    if (SALIDAS.includes(t) && cantidad > p.existencias) return fallo(`Solo hay ${p.existencias} en este lote.`);
    if (t === 'ajuste' && p.existencias + cantidad < 0) return fallo(`No puede quedar en negativo; hay ${p.existencias}.`);
    if (t === 'nota' && !f.notas.value.trim()) return fallo('Escribe la nota.');

    const boton = $('#mov-guardar');
    boton.disabled = true;
    const { error } = await sb.from('movimientos').insert({
      planta_id: p.id,
      tipo: t,
      cantidad,
      fecha: f.fecha.value || hoy(),
      valor_unitario: t === 'venta' && f.valor_unitario.value !== '' ? Number(f.valor_unitario.value) : null,
      cliente: ['venta', 'regalo'].includes(t) ? (f.cliente.value.trim() || null) : null,
      notas: f.notas.value.trim() || null
    });
    boton.disabled = false;
    if (error) return fallo(mensajeError(error));
    $('#dialogo-mov').close();
    aviso(`${TIPOS_MOV[t]} registrada en ${p.codigo}`);
    await cargarInventario();
    vistaDetalle(p.codigo, true);
  }

  // ---------- escáner ----------
  function extraerCodigo(texto) {
    const t = String(texto).trim();
    const enlace = t.match(/#\/p\/([^/?#\s]+)/);
    if (enlace) return decodeURIComponent(enlace[1]);
    const codigo = t.match(/[A-Za-z]{2,6}-\d{3,}/);
    if (codigo) return codigo[0].toUpperCase();
    if (/^\d+$/.test(t)) return `ORQ-${t.padStart(4, '0')}`;
    return t.toUpperCase();
  }

  async function detenerLector() {
    if (!lector) return;
    const l = lector;
    lector = null;
    try {
      if (l.isScanning) await l.stop();
      l.clear();
    } catch { /* ya estaba detenido */ }
  }

  function vistaEscanear() {
    contenido().innerHTML = `
      <h1>Escanear etiqueta</h1>
      <div id="lector"></div>
      <p class="suave" id="estado-lector">Abriendo la cámara…</p>
      <form id="form-codigo" class="form tarjeta">
        <label>O escribe el código
          <input name="codigo" placeholder="ORQ-0001 o solo el número" autocapitalize="characters" inputmode="text">
        </label>
        <button class="boton" type="submit">Buscar</button>
      </form>`;
    $('#form-codigo').addEventListener('submit', (e) => {
      e.preventDefault();
      const c = extraerCodigo(e.target.codigo.value);
      if (c) location.hash = `#/p/${encodeURIComponent(c)}`;
    });
    if (!window.Html5Qrcode) {
      $('#estado-lector').textContent = 'No se cargó el lector de QR. Usa el campo de abajo.';
      return;
    }
    const l = new window.Html5Qrcode('lector', { verbose: false });
    lector = l;
    l.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 230, height: 230 } },
      (texto) => {
        const c = extraerCodigo(texto);
        if (!c) return;
        detenerLector().then(() => { location.hash = `#/p/${encodeURIComponent(c)}`; });
      }, () => {})
      .then(() => { const s = $('#estado-lector'); if (s) s.textContent = 'Apunta la cámara al código QR de la etiqueta.'; })
      .catch(() => {
        const s = $('#estado-lector');
        if (s) s.textContent = 'No se pudo abrir la cámara. Revisa que el navegador tenga permiso de usarla, o escribe el código.';
      });
  }

  // ---------- exportar ----------
  function vistaExportar() {
    contenido().innerHTML = `
      <h1>Exportar y etiquetas</h1>
      <div class="tarjeta form">
        <p>El archivo sale con los datos de este momento. Trae tres hojas: el inventario actual
        (solo lotes con plantas), todos los lotes y el historial de movimientos.</p>
        <div class="acciones izquierda">
          <button class="boton" id="exp-xlsx">Descargar Excel</button>
          <button class="boton secundario" id="exp-csv">Descargar CSV del inventario</button>
        </div>
        <p class="suave">Descarga el Excel cada semana y guárdalo aparte. Es tu copia de seguridad.</p>
      </div>
      <h2>Etiquetas</h2>
      <div class="tarjeta">
        <p>Genera etiquetas con código QR para imprimir y poner en cada matera.</p>
        <a class="boton secundario" href="#/etiquetas">Preparar etiquetas</a>
      </div>`;
    $('#exp-xlsx').addEventListener('click', (e) => exportar('xlsx', e.target));
    $('#exp-csv').addEventListener('click', (e) => exportar('csv', e.target));
  }

  function filaLote(p) {
    return {
      'Código': p.codigo,
      'Nombre': p.nombre,
      'Tipo': TIPOS_PLANTA[p.tipo] || p.tipo,
      'Género': p.genero || '',
      'Parentales': p.parentales || '',
      'Existencias': p.existencias,
      'Etapa': p.etapa || '',
      'Origen': p.origen || '',
      'Fecha de siembra': p.fecha_siembra || '',
      'Fecha de ingreso': p.fecha_ingreso || '',
      'Ubicación': p.ubicacion || '',
      'Precio de venta': p.precio_venta ?? '',
      'Costo': p.precio_costo ?? '',
      'Última floración': p.ultima_floracion || '',
      'Notas': p.notas || '',
      'Foto': fotoUrl(p.foto_path),
      'GBIF': p.gbif_key ? `https://www.gbif.org/species/${p.gbif_key}` : ''
    };
  }

  async function exportar(formato, boton) {
    boton.disabled = true;
    const texto = boton.textContent;
    boton.textContent = 'Preparando…';
    try {
      await cargarInventario();
      const nombre = `inventario-orquideas-${hoy()}`;
      const actuales = lista.filter((p) => p.existencias > 0).map(filaLote);
      if (formato === 'csv') {
        descargarCsv(actuales, `${nombre}.csv`);
      } else {
        const movs = await traerTodo(() => sb.from('movimientos')
          .select('fecha, tipo, cantidad, valor_unitario, cliente, notas, creado_en, plantas(codigo, nombre)')
          .order('fecha').order('creado_en'));
        const filasMov = movs.map((m) => ({
          'Fecha': m.fecha,
          'Código': m.plantas?.codigo || '',
          'Nombre': m.plantas?.nombre || '',
          'Movimiento': TIPOS_MOV[m.tipo] || m.tipo,
          'Cantidad': m.cantidad,
          'Precio unitario': m.valor_unitario ?? '',
          'Total': m.valor_unitario ? m.valor_unitario * m.cantidad : '',
          'Cliente o destino': m.cliente || '',
          'Notas': m.notas || ''
        }));
        const libro = XLSX.utils.book_new();
        const hoja = (filas, titulo) => {
          const h = XLSX.utils.json_to_sheet(filas.length ? filas : [{ 'Sin datos': '' }]);
          const cols = Object.keys(filas[0] || { x: '' });
          h['!cols'] = cols.map((c) => ({ wch: Math.min(40, Math.max(10, c.length + 2)) }));
          XLSX.utils.book_append_sheet(libro, h, titulo);
        };
        hoja(actuales, 'Inventario actual');
        hoja(lista.map(filaLote), 'Todos los lotes');
        hoja(filasMov, 'Movimientos');
        XLSX.writeFile(libro, `${nombre}.xlsx`);
      }
      aviso('Archivo descargado');
    } catch (e) {
      aviso(mensajeError(e), 6000);
    } finally {
      boton.disabled = false;
      boton.textContent = texto;
    }
  }

  function descargarCsv(filas, nombre) {
    const cols = Object.keys(filas[0] || filaLote({ codigo: '', nombre: '', tipo: '', existencias: '' }));
    const celda = (v) => {
      const s = String(v ?? '');
      return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [cols.join(';'), ...filas.map((f) => cols.map((c) => celda(f[c])).join(';'))].join('\r\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ---------- etiquetas ----------
  async function vistaEtiquetas(codigo) {
    await cargarInventario();
    const ordenados = [...lista].sort((a, b) => (b.existencias > 0) - (a.existencias > 0) || a.codigo.localeCompare(b.codigo));
    contenido().innerHTML = `
      <div class="no-imprimir form">
        <h1>Etiquetas con QR</h1>
        <p class="suave">Marca los lotes, revisa la vista previa e imprime. Cada etiqueta mide 5 × 2,5 cm.
        Funciona bien en papel adhesivo o en cartulina plastificada.</p>
        <div class="acciones izquierda">
          <button class="boton pequeno secundario" id="et-todos" type="button">Marcar los que tienen plantas</button>
          <button class="boton pequeno secundario" id="et-ninguno" type="button">Desmarcar todo</button>
        </div>
        <label class="check" style="display:flex;gap:8px;font-weight:400">
          <input type="checkbox" id="et-por-planta" style="width:auto"> Una etiqueta por cada planta del lote
        </label>
        <div class="selector-etiquetas">
          ${ordenados.map((p) => `
            <label><input type="checkbox" value="${esc(p.codigo)}" ${p.codigo === codigo ? 'checked' : ''}>
              <span class="codigo">${esc(p.codigo)}</span> <i>${esc(p.nombre)}</i>
              <span class="suave">(${p.existencias})</span></label>`).join('') || '<p class="suave">No hay lotes.</p>'}
        </div>
        <div class="acciones">
          <button class="boton" id="et-imprimir" type="button">Imprimir</button>
        </div>
        <p class="suave" id="et-cuenta"></p>
      </div>
      <div class="hoja-etiquetas" id="hoja"></div>`;

    const marcas = () => $$('.selector-etiquetas input');
    const pintar = () => {
      const porPlanta = $('#et-por-planta').checked;
      const elegidos = marcas().filter((c) => c.checked).map((c) => lista.find((p) => p.codigo === c.value)).filter(Boolean);
      let etiquetas = [];
      elegidos.forEach((p) => {
        const n = porPlanta ? Math.max(1, p.existencias) : 1;
        for (let i = 0; i < n; i += 1) etiquetas.push(p);
      });
      const limite = 300;
      const recortado = etiquetas.length > limite;
      etiquetas = etiquetas.slice(0, limite);
      $('#et-cuenta').textContent = etiquetas.length
        ? `${etiquetas.length} etiquetas${recortado ? ` (máximo ${limite} por vez)` : ''}` : 'Marca al menos un lote.';
      const cache = {};
      $('#hoja').innerHTML = etiquetas.map((p) => {
        cache[p.codigo] = cache[p.codigo] || qrSvg(textoQr(p.codigo));
        const f = p.fecha_siembra ? `Siembra ${fecha(p.fecha_siembra)}` : `Ingreso ${fecha(p.fecha_ingreso)}`;
        return `<div class="etiqueta">${cache[p.codigo]}
          <div><div class="et-codigo">${esc(p.codigo)}</div>
          <div class="et-nombre">${esc(p.nombre)}</div>
          <div class="et-fecha">${f}</div></div></div>`;
      }).join('');
    };
    marcas().forEach((c) => c.addEventListener('change', pintar));
    $('#et-por-planta').addEventListener('change', pintar);
    $('#et-todos').addEventListener('click', () => {
      marcas().forEach((c) => { c.checked = (lista.find((p) => p.codigo === c.value)?.existencias || 0) > 0; });
      pintar();
    });
    $('#et-ninguno').addEventListener('click', () => { marcas().forEach((c) => { c.checked = false; }); pintar(); });
    $('#et-imprimir').addEventListener('click', () => window.print());
    pintar();
  }

  iniciar().catch((e) => {
    document.body.insertAdjacentHTML('beforeend', `<p class="error" style="padding:16px">${esc(mensajeError(e))}</p>`);
  });
})();
