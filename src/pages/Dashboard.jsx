import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router";
import { QRCodeSVG } from "qrcode.react";
import { Html5Qrcode } from "html5-qrcode";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/";
const FORMATOS_PERMITIDOS = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
const MAX_MB = 5;

const CATEGORIAS_ESCOLARES = [
  "Libros y Guías",
  "Papelería y Cuadernos",
  "Mochilas y Loncheras",
  "Electrónica y Calculadoras",
  "Uniformes y Calzado",
  "Laboratorio y Taller",
  "Arte y Dibujo Técnico",
  "Otros Artículos Escolares",
];

const ESPECIALIDADES_CBTIS = [
  "Programación",
  "Mecatrónica",
  "Electromecánica",
  "Plásticos",
  "Mantenimiento de Equipo de Cómputo",
];

async function graphqlRequest(query, variables = {}) {
  const token = localStorage.getItem("agora_token");
  const headers = { "Content-Type": "application/json" };
  if (token && token !== "undefined" && token !== "null") {
    headers["Authorization"] = `Bearer ${token}`;
  }

  try {
    const res = await fetch(API_URL, {
      method: "POST",
      headers,
      body: JSON.stringify({ query, variables }),
    });
    const json = await res.json();
    if (json.errors) {
      return { data: null, error: json.errors[0]?.message || "Error en servidor GraphQL" };
    }
    return { data: json.data, error: null };
  } catch (err) {
    return { data: null, error: err.message || "Sin conexión con el servidor" };
  }
}

function convertirArchivoABase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX_WIDTH = 600;
        const scale = img.width > MAX_WIDTH ? MAX_WIDTH / img.width : 1;
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;

        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const compressedBase64 = canvas.toDataURL("image/jpeg", 0.72);
        resolve(compressedBase64);
      };
      img.onerror = reject;
      img.src = event.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function formatearFechaLegible(fechaStr) {
  if (!fechaStr) return "Fecha reciente";
  const fecha = new Date(isNaN(fechaStr) ? fechaStr : Number(fechaStr));
  if (isNaN(fecha.getTime())) return "Fecha reciente";
  return fecha.toLocaleString("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatearHoraCorta(fechaStr) {
  if (!fechaStr) return "";
  const fecha = new Date(isNaN(fechaStr) ? fechaStr : Number(fechaStr));
  if (isNaN(fecha.getTime())) return "";
  return fecha.toLocaleTimeString("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

// --- COMPONENTE LECTOR QR CON CÁMARA ---
function LectorQRCamara({ onScanSuccess, onClose }) {
  const [errorCamara, setErrorCamara] = useState("");
  const scannerRef = useRef(null);

  useEffect(() => {
    const html5QrCode = new Html5Qrcode("qr-reader-container");
    scannerRef.current = html5QrCode;

    html5QrCode
      .start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          html5QrCode
            .stop()
            .then(() => {
              onScanSuccess(decodedText);
            })
            .catch(() => {
              onScanSuccess(decodedText);
            });
        },
        () => {}
      )
      .catch((err) => {
        setErrorCamara(
          `No se pudo abrir la cámara (${err?.message || "permiso denegado"}). Puedes escribir el PIN de 4 dígitos manualmente.`
        );
      });

    return () => {
      if (scannerRef.current && scannerRef.current.isScanning) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  return (
    <div
      style={{
        backgroundColor: "rgba(0,0,0,0.65)",
        border: "1px solid var(--accent-green)",
        borderRadius: "12px",
        padding: "0.85rem",
        marginTop: "0.75rem",
        textAlign: "center",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
        <span style={{ fontSize: "0.84rem", fontWeight: 700, color: "var(--accent-green)" }}>
          📷 Apunta la cámara al QR del comprador
        </span>
        <button
          type="button"
          onClick={onClose}
          className="btn-delete-task"
          style={{ padding: "0.25rem 0.55rem", fontSize: "0.76rem" }}
        >
          Cerrar cámara
        </button>
      </div>
      <div id="qr-reader-container" style={{ width: "100%", maxWidth: "300px", margin: "0 auto" }} />
      {errorCamara && (
        <p className="error-text" style={{ marginTop: "0.5rem" }}>
          {errorCamara}
        </p>
      )}
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const chatEndRef = useRef(null);

  const [seccionActiva, setSeccionActiva] = useState("catalogo");
  const [backendConectado, setBackendConectado] = useState(false);
  const [cargandoDatos, setCargandoDatos] = useState(true);

  const usuarioGuardado = JSON.parse(localStorage.getItem("agora_usuario") || "null");
  const [usuarioData, setUsuarioData] = useState(usuarioGuardado);
  const [usuariosCampus, setUsuariosCampus] = useState([]);

  const esAdmin =
    (usuarioData?.role || "").toUpperCase() === "ADMIN" ||
    (usuarioData?.rol || "").toLowerCase() === "administrador" ||
    (usuarioData?.rol || "").toLowerCase() === "admin";

  // --- ESPECIALIDAD GUARDADA POR USUARIO ---
  const claveStorageEspecialidad = `agora_especialidad_${(
    usuarioData?.correo ||
    usuarioData?.matricula ||
    "default"
  )
    .trim()
    .toLowerCase()}`;

  const [especialidadUsuario, setEspecialidadUsuario] = useState(() => {
    const guardada = localStorage.getItem(claveStorageEspecialidad);
    return guardada && ESPECIALIDADES_CBTIS.includes(guardada)
      ? guardada
      : "Programación";
  });

  const [mensajePerfilGuardado, setMensajePerfilGuardado] = useState("");

  const handleCambiarEspecialidad = (nuevaEspecialidad) => {
    setEspecialidadUsuario(nuevaEspecialidad);
    localStorage.setItem(claveStorageEspecialidad, nuevaEspecialidad);
    setMensajePerfilGuardado("Especialidad actualizada correctamente.");
    setTimeout(() => setMensajePerfilGuardado(""), 2500);
  };

  const usuario = {
    id: usuarioData?.id || "",
    nombre: usuarioData
      ? `${usuarioData.nombre} ${usuarioData.apellido || ""}`.trim()
      : "Usuario CBTIS 122",
    correo: usuarioData?.correo || "",
    matricula: usuarioData?.matricula || "CBTIS122",
    telefono: usuarioData?.telefono || "",
    plantel: "CBTIS No. 122 · Chihuahua",
    especialidad: especialidadUsuario,
    rol: esAdmin ? "Administrador" : usuarioData?.rol || "Estudiante",
  };

  const inicialesAvatar =
    usuario.nombre
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((parte) => parte[0].toUpperCase())
      .join("") || "U";

  // --- CATÁLOGO Y DETALLE DE PUBLICACIÓN ---
  const [productos, setProductos] = useState([]);
  const [busqueda, setBusqueda] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("Todos");
  const [filtroCategoria, setFiltroCategoria] = useState("Todas");
  const [nuevoTitulo, setNuevoTitulo] = useState("");
  const [nuevaDescripcion, setNuevaDescripcion] = useState("");
  const [nuevaCategoria, setNuevaCategoria] = useState("");
  const [nuevoTipo, setNuevoTipo] = useState("Donación");
  const [precioVenta, setPrecioVenta] = useState("");
  const [archivoImagen, setArchivoImagen] = useState(null);
  const [previewImagen, setPreviewImagen] = useState("");
  const [errorProducto, setErrorProducto] = useState("");
  const [mensajeExitoProducto, setMensajeExitoProducto] = useState("");
  const [publicando, setPublicando] = useState(false);

  // Modal de detalle y verificación QR/PIN
  const [productoSeleccionado, setProductoSeleccionado] = useState(null);
  const [mensajeDirectoModal, setMensajeDirectoModal] = useState("");
  const [feedbackModal, setFeedbackModal] = useState("");
  const [procesandoModal, setProcesandoModal] = useState(false);
  const [codigoEntregaInput, setCodigoEntregaInput] = useState("");
  const [camaraActivaModal, setCamaraActivaModal] = useState(false);

  // --- ACTIVIDAD Y TAREAS (PERSISTENTES POR USUARIO) ---
  const claveStorageTareas = `agora_tareas_${(
    usuarioData?.correo ||
    usuarioData?.matricula ||
    "default"
  )
    .trim()
    .toLowerCase()}`;

  const [tareas, setTareas] = useState(() => {
    try {
      const guardadas = localStorage.getItem(claveStorageTareas);
      return guardadas ? JSON.parse(guardadas) : [];
    } catch {
      return [];
    }
  });
  const [nuevaTarea, setNuevaTarea] = useState("");
  const [errorTarea, setErrorTarea] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(claveStorageTareas, JSON.stringify(tareas));
    } catch {
      // Ignorar si el almacenamiento está lleno
    }
  }, [tareas, claveStorageTareas]);

  // --- ESCÁNER QR EN PESTAÑA QR ---
  const [camaraActivaTabQR, setCamaraActivaTabQR] = useState(false);
  const [resultadoEscaneoTabQR, setResultadoEscaneoTabQR] = useState("");

  // --- CALIFICACIONES ---
  const [usuarioCalificado, setUsuarioCalificado] = useState("");
  const [idTransaccionCal, setIdTransaccionCal] = useState("");
  const [puntuacion, setPuntuacion] = useState(5);
  const [comentarioCal, setComentarioCal] = useState("");
  const [calificaciones, setCalificaciones] = useState([]);

  // --- MENSAJERÍA TIPO CHAT ---
  const [mensajes, setMensajes] = useState([]);
  const [contactoChatActivo, setContactoChatActivo] = useState("");
  const [asuntoChatActivo, setAsuntoChatActivo] = useState("GENERAL");
  const [textoMensajeChat, setTextoMensajeChat] = useState("");
  const [mostrarNuevoChat, setMostrarNuevoChat] = useState(false);
  const [nuevoContactoMatricula, setNuevoContactoMatricula] = useState("");
  const [nuevoContactoAsunto, setNuevoContactoAsunto] = useState("");
  const [filtroMonitoreoAdmin, setFiltroMonitoreoAdmin] = useState("");

  function obtenerNombreUsuario(identificador) {
    if (!identificador) return "Estudiante";
    const idNorm = identificador.trim().toLowerCase();

    const userEncontrado = usuariosCampus.find(
      (u) =>
        (u.matricula && u.matricula.trim().toLowerCase() === idNorm) ||
        (u.correo && u.correo.trim().toLowerCase() === idNorm) ||
        (u.nombre && `${u.nombre} ${u.apellido || ""}`.trim().toLowerCase() === idNorm)
    );

    if (userEncontrado) {
      return `${userEncontrado.nombre} ${userEncontrado.apellido || ""}`.trim();
    }

    const prodAutor = productos.find(
      (p) =>
        (p.autorMatricula && p.autorMatricula.trim().toLowerCase() === idNorm) ||
        (p.autorCorreo && p.autorCorreo.trim().toLowerCase() === idNorm)
    );
    if (prodAutor?.autorNombre) {
      return prodAutor.autorNombre;
    }

    const prodComprador = productos.find(
      (p) => p.apartadoPor && p.apartadoPor.trim().toLowerCase() === idNorm
    );
    if (prodComprador?.apartadoPorNombre) {
      return prodComprador.apartadoPorNombre;
    }

    return identificador;
  }

  // Detectar si el vendedor actual tiene entregas pendientes sin confirmar QR/PIN
  const entregasPendientesVendedor = productos.filter(
    (p) =>
      (p.estado || "").trim().toLowerCase() === "apartado" &&
      (p.autorMatricula === usuario.matricula ||
        (usuario.correo && p.autorCorreo === usuario.correo) ||
        (usuario.id && p.autorId === usuario.id))
  );
  const bloqueadoPorEntregaPendiente = entregasPendientesVendedor.length > 0;

  // ÚNICAMENTE los artículos que YO aparté como comprador (nunca los que otros apartaron de mí)
  const misApartadosComprador = productos.filter((p) => {
    const est = (p.estado || "").trim().toLowerCase();
    if (est !== "apartado") return false;
    const apartadoPorNorm = (p.apartadoPor || "").trim().toLowerCase();
    const misIds = [usuario.matricula, usuario.correo]
      .filter(Boolean)
      .map((v) => v.trim().toLowerCase());
    return Boolean(apartadoPorNorm && misIds.includes(apartadoPorNorm));
  });

  async function cargarDatosReales(silencioso = false) {
    if (!silencioso) setCargandoDatos(true);

    const syncRes = await graphqlRequest(`
      query {
        usuarios {
          id
          nombre
          apellido
          correo
          matricula
          role
          rol
        }
      }
    `);

    if (Array.isArray(syncRes.data?.usuarios)) {
      setUsuariosCampus(syncRes.data.usuarios);
      if (usuarioGuardado) {
        const encontrado = syncRes.data.usuarios.find(
          (u) =>
            (usuarioGuardado.correo &&
              u.correo.toLowerCase() === usuarioGuardado.correo.toLowerCase()) ||
            (usuarioGuardado.matricula && u.matricula === usuarioGuardado.matricula)
        );
        if (encontrado) {
          setUsuarioData((prev) => {
            const actualizado = {
              ...(prev || {}),
              id: encontrado.id,
              role: encontrado.role,
              rol: encontrado.rol,
            };
            localStorage.setItem("agora_usuario", JSON.stringify(actualizado));
            return actualizado;
          });
        }
      }
    }

    const { data, error } = await graphqlRequest(`
      query {
        productos {
          id
          titulo
          descripcion
          categoria
          tipo
          autor
          autorId
          autorNombre
          autorMatricula
          autorCorreo
          autorTelefono
          estado
          apartadoPor
          apartadoPorNombre
          pinEntrega
          qrPayloadEntrega
          imagenUrl
          fecha_publicacion
        }
        mensajes {
          id
          id_remitente
          id_destinatario
          id_publicacion
          contenido
          fecha_envio
        }
        calificaciones {
          id
          id_usuario_calificado
          id_usuario_calificador
          id_transaccion
          puntuacion
          comentario
        }
      }
    `);

    if (!silencioso) setCargandoDatos(false);
    if (data && !error) {
      setBackendConectado(true);
      if (Array.isArray(data.productos)) {
        setProductos(data.productos);
        setProductoSeleccionado((prevSel) => {
          if (!prevSel) return null;
          return data.productos.find((p) => p.id === prevSel.id) || prevSel;
        });
      }
      if (Array.isArray(data.mensajes)) setMensajes(data.mensajes);
      if (Array.isArray(data.calificaciones)) setCalificaciones(data.calificaciones);
    } else {
      setBackendConectado(false);
    }
  }

  useEffect(() => {
    cargarDatosReales();
  }, []);

  useEffect(() => {
    if (seccionActiva !== "mensajes") return;
    const intervalo = setInterval(() => {
      cargarDatosReales(true);
    }, 5000);
    return () => clearInterval(intervalo);
  }, [seccionActiva]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [mensajes, contactoChatActivo, seccionActiva]);

  const handleLogout = () => {
    localStorage.removeItem("agora_token");
    localStorage.removeItem("agora_usuario");
    navigate("/login");
  };

  const handleSeleccionarImagen = async (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      setArchivoImagen(null);
      setPreviewImagen("");
      return;
    }

    if (!FORMATOS_PERMITIDOS.includes(file.type)) {
      e.target.value = "";
      setArchivoImagen(null);
      setPreviewImagen("");
      setErrorProducto(
        "Formato no permitido. Solo se aceptan imágenes JPG, JPEG, PNG o WEBP."
      );
      return;
    }

    const tamanoMB = file.size / (1024 * 1024);
    if (tamanoMB > MAX_MB) {
      e.target.value = "";
      setArchivoImagen(null);
      setPreviewImagen("");
      setErrorProducto(
        `La imagen supera el límite de ${MAX_MB} MB (${tamanoMB.toFixed(2)} MB).`
      );
      return;
    }

    try {
      const base64Comprimido = await convertirArchivoABase64(file);
      setErrorProducto("");
      setArchivoImagen(file);
      setPreviewImagen(base64Comprimido);
    } catch {
      setErrorProducto("No se pudo procesar la imagen seleccionada.");
    }
  };

  const handlePublicarProducto = async (e) => {
    e.preventDefault();
    setMensajeExitoProducto("");

    if (bloqueadoPorEntregaPendiente) {
      setErrorProducto(
        "Tienes entregas apartadas sin confirmar QR/PIN. Confirma la entrega antes de publicar otro artículo."
      );
      return;
    }

    if (!nuevoTitulo.trim()) {
      setErrorProducto("Escribe el nombre del artículo que deseas publicar.");
      return;
    }

    if (!nuevaCategoria) {
      setErrorProducto("Selecciona una categoría para tu artículo.");
      return;
    }

    let etiquetaModalidad = nuevoTipo;
    if (nuevoTipo === "Venta") {
      const monto = Number(precioVenta);
      if (!precioVenta || isNaN(monto) || monto <= 0) {
        setErrorProducto("Escribe un precio válido mayor a $0 para la venta.");
        return;
      }
      etiquetaModalidad = `Venta · $${monto}`;
    }

    setPublicando(true);
    setErrorProducto("");

    const variables = {
      titulo: nuevoTitulo.trim(),
      descripcion: nuevaDescripcion.trim(),
      categoria: nuevaCategoria,
      tipo: etiquetaModalidad,
      autor: `${usuario.nombre} (${usuario.matricula})`,
      autorId: usuario.id,
      autorNombre: usuario.nombre,
      autorMatricula: usuario.matricula,
      autorCorreo: usuario.correo,
      autorTelefono: usuario.telefono,
      imagenUrl: previewImagen || "",
    };

    const { data, error } = await graphqlRequest(
      `
      mutation(
        $titulo: String!
        $descripcion: String
        $categoria: String!
        $tipo: String!
        $autor: String!
        $autorId: String
        $autorNombre: String
        $autorMatricula: String
        $autorCorreo: String
        $autorTelefono: String
        $imagenUrl: String
      ) {
        crearProducto(
          titulo: $titulo
          descripcion: $descripcion
          categoria: $categoria
          tipo: $tipo
          autor: $autor
          autorId: $autorId
          autorNombre: $autorNombre
          autorMatricula: $autorMatricula
          autorCorreo: $autorCorreo
          autorTelefono: $autorTelefono
          imagenUrl: $imagenUrl
        ) {
          id
          titulo
          descripcion
          categoria
          tipo
          autor
          autorId
          autorNombre
          autorMatricula
          autorCorreo
          autorTelefono
          estado
          apartadoPor
          apartadoPorNombre
          pinEntrega
          qrPayloadEntrega
          imagenUrl
          fecha_publicacion
        }
      }
      `,
      variables
    );

    setPublicando(false);

    if (error || !data?.crearProducto) {
      setErrorProducto(
        `No se pudo guardar en MongoDB: ${error || "Verifica que el servidor backend esté encendido."}`
      );
      return;
    }

    setProductos((prev) => [data.crearProducto, ...prev]);
    setNuevoTitulo("");
    setNuevaDescripcion("");
    setNuevaCategoria("");
    setPrecioVenta("");
    setArchivoImagen(null);
    setPreviewImagen("");
    setMensajeExitoProducto("Artículo guardado correctamente en MongoDB. Ya es visible para todos los alumnos.");
  };

  // --- ELIMINAR PUBLICACIÓN (SOLO ADMINISTRADOR) ---
  const handleEliminarProductoAdmin = async (producto, e) => {
    if (e) e.stopPropagation();
    if (!esAdmin) return;

    const token = localStorage.getItem("agora_token");
    if (!token || token === "undefined" || token === "null") {
      alert(
        "Tu sesión no tiene un token activo. Haz clic en 'Perfil -> Cerrar sesión' y vuelve a entrar con tu cuenta Admin."
      );
      return;
    }

    const confirmado = window.confirm(
      `¿Seguro que deseas eliminar la publicación "${producto.titulo}" de la base de datos?`
    );
    if (!confirmado) return;

    setProcesandoModal(true);
    const { data, error } = await graphqlRequest(
      `
      mutation($productoId: ID!) {
        eliminarProducto(productoId: $productoId)
      }
      `,
      { productoId: producto.id }
    );
    setProcesandoModal(false);

    if (error || !data?.eliminarProducto) {
      alert(
        `No se pudo eliminar: ${error || "Error de permisos"}. Si reiniciaste el servidor, cierra sesión y vuelve a entrar.`
      );
      return;
    }

    setProductos((prev) => prev.filter((p) => p.id !== producto.id));
    if (productoSeleccionado?.id === producto.id) {
      setProductoSeleccionado(null);
    }
  };

  // --- APARTAR ARTÍCULO (GENERA QR Y PIN DE ENTREGA AL INSTANTE) ---
  const handleApartarProducto = async (producto) => {
    setProcesandoModal(true);
    setFeedbackModal("");

    const { data, error } = await graphqlRequest(
      `
      mutation($productoId: ID!, $matriculaUsuario: String!, $nombreUsuario: String!) {
        apartarProducto(
          productoId: $productoId
          matriculaUsuario: $matriculaUsuario
          nombreUsuario: $nombreUsuario
        ) {
          id
          estado
          apartadoPor
          apartadoPorNombre
          pinEntrega
          qrPayloadEntrega
        }
      }
      `,
      {
        productoId: producto.id,
        matriculaUsuario: usuario.matricula,
        nombreUsuario: usuario.nombre,
      }
    );

    setProcesandoModal(false);

    if (error || !data?.apartarProducto) {
      setFeedbackModal(error || "No se pudo apartar el artículo.");
      return;
    }

    const actualizado = { ...producto, ...data.apartarProducto };
    setProductoSeleccionado(actualizado);
    setProductos((prev) => prev.map((p) => (p.id === producto.id ? actualizado : p)));
    setFeedbackModal(
      `¡Artículo apartado! Tu PIN de entrega es ${data.apartarProducto.pinEntrega}. Muestra este QR o PIN al vendedor cuando te lo entregue.`
    );

    const destinatarioVendedor = producto.autorMatricula || producto.autor;
    if (destinatarioVendedor && destinatarioVendedor !== usuario.matricula) {
      const asunto = `${producto.titulo} (#${producto.id.slice(-5)})`;
      const { data: msgData } = await graphqlRequest(
        `
        mutation($id_remitente: String!, $id_destinatario: String!, $id_publicacion: String, $contenido: String!) {
          enviarMensaje(
            id_remitente: $id_remitente
            id_destinatario: $id_destinatario
            id_publicacion: $id_publicacion
            contenido: $contenido
          ) {
            id
            id_remitente
            id_destinatario
            id_publicacion
            contenido
            fecha_envio
          }
        }
        `,
        {
          id_remitente: usuario.matricula,
          id_destinatario: destinatarioVendedor,
          id_publicacion: asunto,
          contenido: `Hola, acabo de apartar tu artículo "${producto.titulo}". Tengo mi QR y PIN listo para cuando nos veamos en el plantel.`,
        }
      );
      if (msgData?.enviarMensaje) {
        setMensajes((prev) => [...prev, msgData.enviarMensaje]);
      }
    }
  };

  // --- CONFIRMAR ENTREGA CON QR O PIN (VENDEDOR) ---
  const handleConfirmarEntregaQR = async (productoId, codigoAValidar) => {
    const codigo = (codigoAValidar || codigoEntregaInput).trim();
    if (!codigo) {
      setFeedbackModal("Escanea el QR del comprador o escribe el PIN de 4 dígitos.");
      return;
    }

    setProcesandoModal(true);
    setFeedbackModal("");

    const { data, error } = await graphqlRequest(
      `
      mutation($productoId: ID!, $codigoIngresado: String!) {
        confirmarEntregaQR(productoId: $productoId, codigoIngresado: $codigoIngresado) {
          id
          estado
          apartadoPor
          apartadoPorNombre
          pinEntrega
          qrPayloadEntrega
        }
      }
      `,
      {
        productoId,
        codigoIngresado: codigo,
      }
    );

    setProcesandoModal(false);

    if (error || !data?.confirmarEntregaQR) {
      setFeedbackModal(error || "Código QR o PIN inválido.");
      return;
    }

    setProductos((prev) =>
      prev.map((p) => (p.id === productoId ? { ...p, ...data.confirmarEntregaQR } : p))
    );
    if (productoSeleccionado?.id === productoId) {
      setProductoSeleccionado((prev) => ({ ...prev, ...data.confirmarEntregaQR }));
    }
    setCodigoEntregaInput("");
    setCamaraActivaModal(false);
    setFeedbackModal("✅ ¡Entrega confirmada con éxito! Tu cuenta ya está desbloqueada para seguir publicando.");
    cargarDatosReales(true);
  };

  const handleCambiarEstadoProducto = async (producto, nuevoEstado) => {
    setProcesandoModal(true);
    setFeedbackModal("");

    const { data, error } = await graphqlRequest(
      `
      mutation($productoId: ID!, $estado: String!) {
        cambiarEstadoProducto(productoId: $productoId, estado: $estado) {
          id
          estado
          apartadoPor
          apartadoPorNombre
          pinEntrega
          qrPayloadEntrega
        }
      }
      `,
      {
        productoId: producto.id,
        estado: nuevoEstado,
      }
    );

    setProcesandoModal(false);

    if (error || !data?.cambiarEstadoProducto) {
      setFeedbackModal(error || "No se pudo actualizar el estado.");
      return;
    }

    const actualizado = { ...producto, ...data.cambiarEstadoProducto };
    setProductoSeleccionado(actualizado);
    setProductos((prev) => prev.map((p) => (p.id === producto.id ? actualizado : p)));
    setFeedbackModal(`Estado actualizado a: ${nuevoEstado}`);
  };

  const handleEnviarMensajeDesdeModal = async (e) => {
    e.preventDefault();
    if (!mensajeDirectoModal.trim() || !productoSeleccionado) return;

    setProcesandoModal(true);
    setFeedbackModal("");

    const destinatarioVendedor =
      productoSeleccionado.autorMatricula || productoSeleccionado.autor;
    const asunto = `${productoSeleccionado.titulo} (#${productoSeleccionado.id.slice(-5)})`;

    const { data, error } = await graphqlRequest(
      `
      mutation($id_remitente: String!, $id_destinatario: String!, $id_publicacion: String, $contenido: String!) {
        enviarMensaje(
          id_remitente: $id_remitente
          id_destinatario: $id_destinatario
          id_publicacion: $id_publicacion
          contenido: $contenido
        ) {
          id
          id_remitente
          id_destinatario
          id_publicacion
          contenido
          fecha_envio
        }
      }
      `,
      {
        id_remitente: usuario.matricula || usuario.correo,
        id_destinatario: destinatarioVendedor,
        id_publicacion: asunto,
        contenido: mensajeDirectoModal.trim(),
      }
    );

    setProcesandoModal(false);

    if (error || !data?.enviarMensaje) {
      setFeedbackModal(`Error al enviar el mensaje: ${error || ""}`);
      return;
    }

    setMensajes((prev) => [...prev, data.enviarMensaje]);
    setMensajeDirectoModal("");
    setProductoSeleccionado(null);
    setContactoChatActivo(destinatarioVendedor);
    setAsuntoChatActivo(asunto);
    setSeccionActiva("mensajes");
  };

  const productosFiltrados = productos.filter((p) => {
    const estadoNorm = (p.estado || "Disponible").trim().toLowerCase();
    const coincideTexto =
      p.titulo.toLowerCase().includes(busqueda.toLowerCase()) ||
      p.categoria.toLowerCase().includes(busqueda.toLowerCase()) ||
      (p.autor || "").toLowerCase().includes(busqueda.toLowerCase());
    const coincideEstado =
      filtroEstado === "Todos" || estadoNorm === filtroEstado.toLowerCase();
    const coincideCategoria =
      filtroCategoria === "Todas" ||
      (p.categoria || "").toLowerCase() === filtroCategoria.toLowerCase();
    return coincideTexto && coincideEstado && coincideCategoria;
  });

  // --- LÓGICA DEL CHAT AGRUPADO POR CONVERSACIÓN ---
  const misIdentificadores = [usuario.matricula, usuario.correo, usuario.nombre].filter(Boolean);

  const misMensajes = mensajes.filter(
    (m) =>
      misIdentificadores.includes(m.id_remitente) ||
      misIdentificadores.includes(m.id_destinatario)
  );

  const conversacionesMap = new Map();
  misMensajes.forEach((m) => {
    const soyRemitente = misIdentificadores.includes(m.id_remitente);
    const otroUsuario = soyRemitente ? m.id_destinatario : m.id_remitente;
    if (!otroUsuario) return;

    const nombreOtro = obtenerNombreUsuario(otroUsuario);
    const existente = conversacionesMap.get(otroUsuario);
    if (!existente) {
      conversacionesMap.set(otroUsuario, {
        contacto: otroUsuario,
        nombreContacto: nombreOtro,
        ultimoMensaje: m.contenido,
        fecha: m.fecha_envio,
        publicacion: m.id_publicacion || "GENERAL",
        total: 1,
      });
    } else {
      existente.nombreContacto = nombreOtro;
      existente.ultimoMensaje = m.contenido;
      existente.fecha = m.fecha_envio;
      if (m.id_publicacion && m.id_publicacion !== "GENERAL") {
        existente.publicacion = m.id_publicacion;
      }
      existente.total += 1;
    }
  });

  const listaConversaciones = Array.from(conversacionesMap.values()).reverse();
  const chatSeleccionado =
    contactoChatActivo || (listaConversaciones.length > 0 ? listaConversaciones[0].contacto : "");
  const nombreChatSeleccionado = chatSeleccionado
    ? obtenerNombreUsuario(chatSeleccionado)
    : "";

  const mensajesDelChatActivo = misMensajes.filter((m) => {
    const soyRemitente = misIdentificadores.includes(m.id_remitente);
    const otroUsuario = soyRemitente ? m.id_destinatario : m.id_remitente;
    return otroUsuario === chatSeleccionado;
  });

  const handleEnviarMensajeEnChat = async (e) => {
    e.preventDefault();
    if (!textoMensajeChat.trim() || !chatSeleccionado) return;

    const textoAEnviar = textoMensajeChat.trim();
    const remitenteActual = usuario.matricula || usuario.correo || usuario.nombre;
    setTextoMensajeChat("");

    const convActual = conversacionesMap.get(chatSeleccionado);
    const publicacionContexto =
      asuntoChatActivo !== "GENERAL"
        ? asuntoChatActivo
        : convActual?.publicacion || "GENERAL";

    const { data, error } = await graphqlRequest(
      `
      mutation($id_remitente: String!, $id_destinatario: String!, $id_publicacion: String, $contenido: String!) {
        enviarMensaje(
          id_remitente: $id_remitente
          id_destinatario: $id_destinatario
          id_publicacion: $id_publicacion
          contenido: $contenido
        ) {
          id
          id_remitente
          id_destinatario
          id_publicacion
          contenido
          fecha_envio
        }
      }
      `,
      {
        id_remitente: remitenteActual,
        id_destinatario: chatSeleccionado,
        id_publicacion: publicacionContexto,
        contenido: textoAEnviar,
      }
    );

    if (error || !data?.enviarMensaje) {
      alert(`No se pudo enviar el mensaje: ${error || "Error de conexión"}`);
      setTextoMensajeChat(textoAEnviar);
      return;
    }

    setMensajes((prev) => [...prev, data.enviarMensaje]);
    setContactoChatActivo(chatSeleccionado);
  };

  const handleIniciarNuevoChat = (e) => {
    e.preventDefault();
    if (!nuevoContactoMatricula.trim()) return;
    setContactoChatActivo(nuevoContactoMatricula.trim());
    setAsuntoChatActivo(nuevoContactoAsunto.trim() || "GENERAL");
    setNuevoContactoMatricula("");
    setNuevoContactoAsunto("");
    setMostrarNuevoChat(false);
  };

  const mensajesAdminFiltrados = [...mensajes]
    .reverse()
    .filter((m) => {
      const q = filtroMonitoreoAdmin.toLowerCase();
      const nombreRem = obtenerNombreUsuario(m.id_remitente).toLowerCase();
      const nombreDest = obtenerNombreUsuario(m.id_destinatario).toLowerCase();
      return (
        nombreRem.includes(q) ||
        nombreDest.includes(q) ||
        m.id_remitente.toLowerCase().includes(q) ||
        m.id_destinatario.toLowerCase().includes(q) ||
        m.contenido.toLowerCase().includes(q) ||
        (m.id_publicacion || "").toLowerCase().includes(q)
      );
    });

  const handleAgregarTarea = (e) => {
    e.preventDefault();
    if (!nuevaTarea.trim()) {
      setErrorTarea("La tarea o registro no puede estar vacío.");
      return;
    }
    setTareas([
      {
        id: Date.now(),
        texto: nuevaTarea.trim(),
        fecha: new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" }),
      },
      ...tareas,
    ]);
    setNuevaTarea("");
    setErrorTarea("");
  };

  const handleEliminarTarea = (id) => {
    setTareas(tareas.filter((t) => t.id !== id));
  };

  const handleCrearCalificacion = async (e) => {
    e.preventDefault();
    if (!usuarioCalificado.trim()) return;

    const { data } = await graphqlRequest(
      `
      mutation($id_usuario_calificado: String!, $id_usuario_calificador: String!, $id_transaccion: String!, $puntuacion: Int!, $comentario: String) {
        crearCalificacion(
          id_usuario_calificado: $id_usuario_calificado
          id_usuario_calificador: $id_usuario_calificador
          id_transaccion: $id_transaccion
          puntuacion: $puntuacion
          comentario: $comentario
        ) {
          id
          id_usuario_calificado
          id_usuario_calificador
          id_transaccion
          puntuacion
          comentario
        }
      }
      `,
      {
        id_usuario_calificado: usuarioCalificado.trim(),
        id_usuario_calificador: usuario.matricula,
        id_transaccion: idTransaccionCal.trim() || `TX-${Date.now().toString().slice(-5)}`,
        puntuacion: Number(puntuacion),
        comentario: comentarioCal.trim(),
      }
    );

    if (data?.crearCalificacion) {
      setCalificaciones([data.crearCalificacion, ...calificaciones]);
      setUsuarioCalificado("");
      setIdTransaccionCal("");
      setComentarioCal("");
    }
  };

  const promedioCalificacion = calificaciones.length
    ? (
        calificaciones.reduce((acc, item) => acc + Number(item.puntuacion || 0), 0) /
        calificaciones.length
      ).toFixed(1)
    : "0.0";

  const titulos = {
    catalogo: "Mercado Escolar · Artículos del Campus",
    actividad: "Panel de Control · Mi Actividad y Pendientes",
    qr: "Mis Códigos QR de Entrega · Artículos Apartados",
    calificaciones: `Puntuación y Calificaciones · Promedio ${promedioCalificacion} ★`,
    mensajes: "Mensajes Directos · Chat del Campus",
    admin_monitoreo: "Panel Administrador · Monitoreo de Mensajes",
    perfil: "Perfil de Usuario · Datos Generales",
  };

  const badgeEstadoStyle = (estado) => {
    const est = (estado || "Disponible").trim().toLowerCase();
    if (est === "apartado") {
      return { backgroundColor: "#f59e0b", color: "#111827", fontWeight: 700 };
    }
    if (est === "entregado") {
      return { backgroundColor: "#6b7280", color: "#ffffff", fontWeight: 700 };
    }
    return { backgroundColor: "#10b981", color: "#062c22", fontWeight: 700 };
  };

  const badgeAdminStyle = {
    backgroundColor: "#fbbf24",
    color: "#111827",
    fontSize: "0.65rem",
    fontWeight: 800,
    padding: "2px 6px",
    borderRadius: "6px",
    letterSpacing: "0.04em",
    textTransform: "uppercase",
    display: "inline-block",
    verticalAlign: "middle",
  };

  const estadoModalNormalizado = (productoSeleccionado?.estado || "Disponible")
    .trim()
    .toLowerCase();

  const soyCompradorModal =
    productoSeleccionado &&
    [usuario.matricula, usuario.correo]
      .filter(Boolean)
      .map((v) => v.trim().toLowerCase())
      .includes((productoSeleccionado.apartadoPor || "").trim().toLowerCase());

  const soyVendedorOAdminModal =
    productoSeleccionado &&
    (productoSeleccionado.autorMatricula === usuario.matricula ||
      (usuario.correo && productoSeleccionado.autorCorreo === usuario.correo) ||
      esAdmin);

  return (
    <div className="dashboard-layout">
      <aside className="sidebar">
        <div>
          <div className="sidebar-brand">
            <img src="/agoralogo.jpeg" alt="Logo ÁGORA" className="logo-img-sm" />
          </div>

          <ul className="sidebar-menu">
            <li>
              <a
                href="#catalogo"
                className={seccionActiva === "catalogo" ? "active" : ""}
                onClick={(e) => {
                  e.preventDefault();
                  setSeccionActiva("catalogo");
                }}
              >
                Explorar Campus
              </a>
            </li>
            <li>
              <a
                href="#actividad"
                className={seccionActiva === "actividad" ? "active" : ""}
                onClick={(e) => {
                  e.preventDefault();
                  setSeccionActiva("actividad");
                }}
              >
                Mi Actividad y Tareas
              </a>
            </li>
            <li>
              <a
                href="#qr"
                className={seccionActiva === "qr" ? "active" : ""}
                onClick={(e) => {
                  e.preventDefault();
                  setSeccionActiva("qr");
                }}
              >
                Evidencias QR ({misApartadosComprador.length})
              </a>
            </li>
            <li>
              <a
                href="#calificaciones"
                className={seccionActiva === "calificaciones" ? "active" : ""}
                onClick={(e) => {
                  e.preventDefault();
                  setSeccionActiva("calificaciones");
                }}
              >
                Calificaciones ({promedioCalificacion}★)
              </a>
            </li>
            <li>
              <a
                href="#mensajes"
                className={seccionActiva === "mensajes" ? "active" : ""}
                onClick={(e) => {
                  e.preventDefault();
                  setSeccionActiva("mensajes");
                }}
              >
                Mensajería ({listaConversaciones.length})
              </a>
            </li>

            {esAdmin && (
              <li>
                <a
                  href="#admin_monitoreo"
                  className={seccionActiva === "admin_monitoreo" ? "active" : ""}
                  onClick={(e) => {
                    e.preventDefault();
                    setSeccionActiva("admin_monitoreo");
                  }}
                  style={{ color: "#fbbf24", fontWeight: 700 }}
                >
                  🛡️ Monitoreo Admin ({mensajes.length})
                </a>
              </li>
            )}

            <li className="perfil-menu-item">
              <div className="perfil-menu-trigger">
                <a
                  href="#perfil"
                  className={seccionActiva === "perfil" ? "active" : ""}
                  onClick={(e) => {
                    e.preventDefault();
                    setSeccionActiva("perfil");
                  }}
                >
                  Perfil
                </a>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn-logout perfil-hover-logout"
                >
                  Cerrar sesión
                </button>
              </div>
            </li>
          </ul>
        </div>

        <div className="sidebar-footer-box">
          <div className="sidebar-user-mini">
            <p
              className="sidebar-user-name"
              style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}
            >
              <span>{usuario.nombre}</span>
              {esAdmin && <span style={badgeAdminStyle}>ADMIN</span>}
            </p>
            <p className="sidebar-user-mail">
              {backendConectado ? "MongoDB: Conectado" : "Sin conexión a BD"}
            </p>
          </div>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-topbar">
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
            <h2>{titulos[seccionActiva]}</h2>
            {esAdmin && <span style={badgeAdminStyle}>ADMIN</span>}
          </div>
          <div className="kpi-group">
            <span className="kpi-pill">Artículos: {productos.length}</span>
            <span className="kpi-pill">
              Disponibles:{" "}
              {
                productos.filter(
                  (p) => (p.estado || "Disponible").trim().toLowerCase() === "disponible"
                ).length
              }
            </span>
            <span className="kpi-pill">Mis QR: {misApartadosComprador.length}</span>
          </div>
        </header>

        {/* ===================== SECCIÓN CATÁLOGO ===================== */}
        {seccionActiva === "catalogo" && (
          <div>
            {bloqueadoPorEntregaPendiente && (
              <div
                className="panel-box"
                style={{
                  border: "1px solid #f59e0b",
                  backgroundColor: "rgba(245, 158, 11, 0.14)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "1rem",
                    flexWrap: "wrap",
                  }}
                >
                  <div>
                    <h4 style={{ color: "#fbbf24", marginBottom: "0.25rem" }}>
                      🔒 Publicaciones pausadas · Tienes {entregasPendientesVendedor.length} entrega(s) pendiente(s) de confirmar
                    </h4>
                    <p style={{ fontSize: "0.86rem", margin: 0 }}>
                      Para evitar estafas y pérdidas de tiempo, debes escanear el código QR o ingresar el PIN de 4 dígitos de{" "}
                      <strong>
                        {entregasPendientesVendedor[0].apartadoPorNombre ||
                          entregasPendientesVendedor[0].apartadoPor}
                      </strong>{" "}
                      al entregar <strong>"{entregasPendientesVendedor[0].titulo}"</strong> antes de volver a publicar.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProductoSeleccionado(entregasPendientesVendedor[0]);
                      setFeedbackModal("");
                      setCodigoEntregaInput("");
                      setCamaraActivaModal(false);
                    }}
                    className="btn-submit btn-inline"
                    style={{ backgroundColor: "#f59e0b", color: "#111827", fontWeight: 700 }}
                  >
                    📷 Validar QR / PIN ahora
                  </button>
                </div>
              </div>
            )}

            <div className="panel-box">
              <div className="panel-header-row">
                <h3>Publicar un útil escolar</h3>
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                  <select
                    value={filtroCategoria}
                    onChange={(e) => setFiltroCategoria(e.target.value)}
                    className="search-bar select-compact"
                  >
                    <option value="Todas">Todas las categorías</option>
                    {CATEGORIAS_ESCOLARES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <select
                    value={filtroEstado}
                    onChange={(e) => setFiltroEstado(e.target.value)}
                    className="search-bar select-compact"
                  >
                    <option value="Todos">Todos los estados</option>
                    <option value="Disponible">Disponibles</option>
                    <option value="Apartado">Apartados</option>
                    <option value="Entregado">Entregados</option>
                  </select>
                  <input
                    type="text"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    placeholder="Buscar por nombre, categoría o alumno..."
                    className="search-bar"
                  />
                  <button
                    type="button"
                    onClick={() => cargarDatosReales()}
                    className="btn-submit btn-inline"
                    style={{ padding: "0.45rem 0.8rem", fontSize: "0.82rem" }}
                  >
                    ↻ Actualizar
                  </button>
                </div>
              </div>

              <div
                style={{
                  backgroundColor: "rgba(44, 194, 147, 0.1)",
                  border: "1px solid var(--border-dark)",
                  borderRadius: "10px",
                  padding: "0.65rem 0.9rem",
                  marginBottom: "0.9rem",
                  fontSize: "0.84rem",
                  color: "var(--text-muted)",
                }}
              >
                <strong style={{ color: "var(--accent-green)" }}>
                  Aviso de restricciones para subir imágenes y artículos:
                </strong>{" "}
                Solo se permiten imágenes JPG, JPEG, PNG o WEBP de hasta{" "}
                <strong>{MAX_MB} MB</strong>. Si un alumno aparta tu artículo, deberás confirmar la entrega con su QR o PIN para seguir publicando.
              </div>

              <form
                onSubmit={handlePublicarProducto}
                className="form-inline-row"
                style={{
                  flexWrap: "wrap",
                  opacity: bloqueadoPorEntregaPendiente ? 0.5 : 1,
                  pointerEvents: bloqueadoPorEntregaPendiente ? "none" : "auto",
                }}
              >
                <input
                  type="text"
                  disabled={bloqueadoPorEntregaPendiente}
                  value={nuevoTitulo}
                  onChange={(e) => setNuevoTitulo(e.target.value)}
                  placeholder="Nombre del artículo escolar..."
                  className="search-bar form-grow"
                />
                <input
                  type="text"
                  disabled={bloqueadoPorEntregaPendiente}
                  value={nuevaDescripcion}
                  onChange={(e) => setNuevaDescripcion(e.target.value)}
                  placeholder="Descripción breve (estado, materia, detalles)..."
                  className="search-bar form-grow"
                />
                <select
                  disabled={bloqueadoPorEntregaPendiente}
                  value={nuevaCategoria}
                  onChange={(e) => setNuevaCategoria(e.target.value)}
                  className="search-bar select-compact"
                  style={{ color: nuevaCategoria ? "inherit" : "var(--text-muted)" }}
                >
                  <option value="" disabled>
                    Categoría
                  </option>
                  {CATEGORIAS_ESCOLARES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <select
                  disabled={bloqueadoPorEntregaPendiente}
                  value={nuevoTipo}
                  onChange={(e) => {
                    setNuevoTipo(e.target.value);
                    if (e.target.value !== "Venta") setPrecioVenta("");
                  }}
                  className="search-bar select-compact"
                >
                  <option value="Donación">Donación</option>
                  <option value="Trueque">Trueque</option>
                  <option value="Venta">Venta</option>
                </select>

                {nuevoTipo === "Venta" && (
                  <input
                    type="number"
                    min="1"
                    step="any"
                    disabled={bloqueadoPorEntregaPendiente}
                    value={precioVenta}
                    onChange={(e) => setPrecioVenta(e.target.value)}
                    placeholder="Precio $"
                    className="search-bar"
                    style={{ width: "115px" }}
                  />
                )}

                <input
                  type="file"
                  disabled={bloqueadoPorEntregaPendiente}
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  onChange={handleSeleccionarImagen}
                  className="search-bar"
                  style={{ width: "auto", padding: "0.45rem 0.75rem" }}
                />
                <button
                  type="submit"
                  disabled={publicando || bloqueadoPorEntregaPendiente}
                  className="btn-submit btn-inline"
                >
                  {publicando ? "Guardando..." : "Publicar"}
                </button>
              </form>

              {previewImagen && (
                <div style={{ marginTop: "0.8rem", display: "flex", alignItems: "center", gap: "0.8rem" }}>
                  <img
                    src={previewImagen}
                    alt="Vista previa del artículo"
                    style={{
                      width: "68px",
                      height: "68px",
                      objectFit: "cover",
                      borderRadius: "10px",
                      border: "1px solid var(--border-dark)",
                    }}
                  />
                  <span className="product-meta">
                    {archivoImagen?.name} · Optimizada para MongoDB
                  </span>
                </div>
              )}

              {errorProducto && <p className="error-text">{errorProducto}</p>}
              {mensajeExitoProducto && (
                <p style={{ color: "var(--accent-green)", fontSize: "0.86rem", marginTop: "0.6rem" }}>
                  {mensajeExitoProducto}
                </p>
              )}
            </div>

            {cargandoDatos ? (
              <div className="panel-box" style={{ textAlign: "center" }}>
                <p className="product-meta">Cargando artículos desde MongoDB...</p>
              </div>
            ) : productosFiltrados.length === 0 ? (
              <div className="panel-box" style={{ textAlign: "center" }}>
                <p className="product-meta">
                  No se encontraron artículos en el catálogo con esos filtros.
                </p>
              </div>
            ) : (
              <div className="catalog-grid">
                {productosFiltrados.map((item) => {
                  const estadoActual = item.estado || "Disponible";
                  return (
                    <div
                      key={item.id}
                      className="product-card"
                      onClick={() => {
                        setProductoSeleccionado(item);
                        setFeedbackModal("");
                        setMensajeDirectoModal("");
                        setCodigoEntregaInput("");
                        setCamaraActivaModal(false);
                      }}
                      style={{ cursor: "pointer", transition: "transform 0.15s ease" }}
                    >
                      <div
                        className="product-img-placeholder"
                        style={{ padding: 0, overflow: "hidden", position: "relative" }}
                      >
                        <span
                          className="product-tag"
                          style={{
                            position: "absolute",
                            top: "8px",
                            right: "8px",
                            zIndex: 2,
                            ...badgeEstadoStyle(estadoActual),
                          }}
                        >
                          {estadoActual}
                        </span>
                        {item.imagenUrl ? (
                          <img
                            src={item.imagenUrl}
                            alt={item.titulo}
                            style={{ width: "100%", height: "100%", objectFit: "cover" }}
                            onError={(e) => {
                              e.currentTarget.style.display = "none";
                              e.currentTarget.parentElement.textContent = item.categoria;
                            }}
                          />
                        ) : (
                          item.categoria
                        )}
                      </div>
                      <div className="product-info">
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: "0.4rem",
                            flexWrap: "wrap",
                          }}
                        >
                          <div style={{ display: "flex", gap: "0.35rem", alignItems: "center", flexWrap: "wrap" }}>
                            <span className="product-tag">{item.tipo}</span>
                            <span className="product-tag">{item.categoria}</span>
                            <span
                              className="product-tag"
                              style={badgeEstadoStyle(estadoActual)}
                            >
                              {estadoActual}
                            </span>
                          </div>
                          <span style={{ fontSize: "0.74rem", color: "var(--text-muted)" }}>
                            {formatearFechaLegible(item.fecha_publicacion)}
                          </span>
                        </div>
                        <h4 style={{ marginTop: "0.4rem" }}>{item.titulo}</h4>
                        <p className="product-meta">
                          Publicado por: {item.autorNombre || item.autor}
                          {estadoActual.trim().toLowerCase() === "apartado" && item.apartadoPorNombre && (
                            <span style={{ display: "block", color: "#fbbf24", fontWeight: 600, marginTop: "0.15rem" }}>
                              📌 Apartado por: {item.apartadoPorNombre}
                            </span>
                          )}
                        </p>
                        <div style={{ display: "flex", gap: "0.4rem", marginTop: "0.65rem" }}>
                          <button
                            type="button"
                            className="btn-submit"
                            style={{ padding: "0.45rem", fontSize: "0.82rem", flex: 1 }}
                          >
                            Ver detalles
                          </button>
                          {esAdmin && (
                            <button
                              type="button"
                              onClick={(e) => handleEliminarProductoAdmin(item, e)}
                              className="btn-delete-task"
                              title="Eliminar publicación (Administrador)"
                              style={{ padding: "0.45rem 0.65rem", fontSize: "0.82rem" }}
                            >
                              🗑️
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ===================== MODAL DETALLE + QR DINÁMICO DE ENTREGA ===================== */}
        {productoSeleccionado && (
          <div
            onClick={() => {
              setCamaraActivaModal(false);
              setProductoSeleccionado(null);
            }}
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(0, 0, 0, 0.78)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 9999,
              padding: "1rem",
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="panel-box"
              style={{
                maxWidth: "680px",
                width: "100%",
                maxHeight: "90vh",
                overflowY: "auto",
                position: "relative",
                border: "1px solid var(--border-dark)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "0.8rem",
                }}
              >
                <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                  <span className="product-tag">{productoSeleccionado.tipo}</span>
                  <span className="product-tag">{productoSeleccionado.categoria}</span>
                  <span
                    className="product-tag"
                    style={badgeEstadoStyle(productoSeleccionado.estado || "Disponible")}
                  >
                    {productoSeleccionado.estado || "Disponible"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCamaraActivaModal(false);
                    setProductoSeleccionado(null);
                  }}
                  className="btn-delete-task"
                >
                  Cerrar ✕
                </button>
              </div>

              {productoSeleccionado.imagenUrl && (
                <div style={{ marginBottom: "1rem", borderRadius: "12px", overflow: "hidden", maxHeight: "240px" }}>
                  <img
                    src={productoSeleccionado.imagenUrl}
                    alt={productoSeleccionado.titulo}
                    style={{ width: "100%", height: "240px", objectFit: "cover" }}
                  />
                </div>
              )}

              <h2 style={{ marginBottom: "0.3rem" }}>{productoSeleccionado.titulo}</h2>
              <p className="product-meta" style={{ marginBottom: "0.8rem" }}>
                📅 Publicado el:{" "}
                <strong>{formatearFechaLegible(productoSeleccionado.fecha_publicacion)}</strong>
              </p>

              {productoSeleccionado.descripcion && (
                <p style={{ marginBottom: "1rem", lineHeight: 1.5 }}>
                  {productoSeleccionado.descripcion}
                </p>
              )}

              {/* === ZONA DE ENTREGA CONFIRMADA CON QR / PIN === */}
              {estadoModalNormalizado === "apartado" && (
                <div
                  style={{
                    backgroundColor: "rgba(245, 158, 11, 0.12)",
                    border: "1px solid #f59e0b",
                    borderRadius: "12px",
                    padding: "1rem",
                    marginBottom: "1rem",
                  }}
                >
                  <h4 style={{ color: "#fbbf24", marginBottom: "0.5rem" }}>
                    🔐 Verificación de Entrega con QR / PIN
                  </h4>

                  {/* 1. VISTA DEL COMPRADOR QUE APARTÓ (MUESTRA SU QR Y PIN) */}
                  {soyCompradorModal && (
                    <div
                      style={{
                        textAlign: "center",
                        marginBottom: soyVendedorOAdminModal ? "1rem" : "0",
                        paddingBottom: soyVendedorOAdminModal ? "1rem" : "0",
                        borderBottom: soyVendedorOAdminModal
                          ? "1px dashed rgba(245, 158, 11, 0.45)"
                          : "none",
                      }}
                    >
                      <p style={{ fontSize: "0.86rem", marginBottom: "0.75rem" }}>
                        <strong>Vista Comprador:</strong> Muestra este código QR o dicta tu PIN de 4 dígitos al vendedor cuando recibas el artículo en persona:
                      </p>
                      <div
                        style={{
                          background: "#ffffff",
                          padding: "0.8rem",
                          borderRadius: "12px",
                          display: "inline-block",
                        }}
                      >
                        <QRCodeSVG
                          value={
                            productoSeleccionado.qrPayloadEntrega ||
                            `AGORA-ENTREGA | PIN: ${productoSeleccionado.pinEntrega} | ID: ${productoSeleccionado.id}`
                          }
                          size={140}
                        />
                      </div>
                      <div style={{ marginTop: "0.6rem" }}>
                        <span
                          style={{
                            backgroundColor: "#111827",
                            color: "#fbbf24",
                            border: "1px solid #fbbf24",
                            padding: "0.35rem 0.9rem",
                            borderRadius: "8px",
                            fontSize: "1.1rem",
                            fontWeight: 800,
                            letterSpacing: "0.18em",
                          }}
                        >
                          PIN: {productoSeleccionado.pinEntrega || "----"}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* 2. VISTA DEL VENDEDOR O ADMIN (ESCANEA QR O INGRESA PIN PARA CONFIRMAR Y DESBLOQUEAR) */}
                  {soyVendedorOAdminModal && (
                    <div>
                      <p style={{ fontSize: "0.85rem", marginBottom: "0.65rem" }}>
                        <strong>Vista Vendedor:</strong> Apartado por{" "}
                        <strong>
                          {productoSeleccionado.apartadoPorNombre || productoSeleccionado.apartadoPor}
                        </strong>
                        . Escanea su QR o escribe el PIN de 4 dígitos para confirmar la entrega y desbloquear tus publicaciones:
                      </p>
                      <div className="form-inline-row" style={{ flexWrap: "wrap" }}>
                        <input
                          type="text"
                          value={codigoEntregaInput}
                          onChange={(e) => setCodigoEntregaInput(e.target.value)}
                          placeholder="PIN de 4 dígitos..."
                          className="search-bar form-grow"
                        />
                        <button
                          type="button"
                          disabled={procesandoModal}
                          onClick={() => handleConfirmarEntregaQR(productoSeleccionado.id)}
                          className="btn-submit btn-inline"
                        >
                          ✅ Confirmar entrega
                        </button>
                        <button
                          type="button"
                          onClick={() => setCamaraActivaModal(!camaraActivaModal)}
                          className="btn-submit btn-inline"
                          style={{ backgroundColor: "#2563eb" }}
                        >
                          📷 {camaraActivaModal ? "Ocultar cámara" : "Escanear QR"}
                        </button>
                      </div>

                      {camaraActivaModal && (
                        <LectorQRCamara
                          onClose={() => setCamaraActivaModal(false)}
                          onScanSuccess={(textoLeido) => {
                            setCodigoEntregaInput(textoLeido);
                            handleConfirmarEntregaQR(productoSeleccionado.id, textoLeido);
                          }}
                        />
                      )}
                    </div>
                  )}

                  {/* 3. SI ES UN TERCERO QUE NO ES NI COMPRADOR NI VENDEDOR */}
                  {!soyCompradorModal && !soyVendedorOAdminModal && (
                    <p style={{ fontSize: "0.85rem", margin: 0 }}>
                      Este artículo ya está apartado por otro estudiante y en proceso de entrega verificada por QR.
                    </p>
                  )}
                </div>
              )}

              <div
                style={{
                  backgroundColor: "rgba(255,255,255,0.03)",
                  border: "1px solid var(--border-dark)",
                  borderRadius: "10px",
                  padding: "0.85rem",
                  marginBottom: "1rem",
                }}
              >
                <h4 style={{ marginBottom: "0.5rem", color: "var(--accent-green)" }}>
                  Datos del estudiante que publicó
                </h4>
                <p style={{ fontSize: "0.9rem", margin: "0.2rem 0" }}>
                  <strong>Nombre:</strong>{" "}
                  {productoSeleccionado.autorNombre || productoSeleccionado.autor}
                </p>
                {productoSeleccionado.autorMatricula && (
                  <p style={{ fontSize: "0.9rem", margin: "0.2rem 0" }}>
                    <strong>Matrícula:</strong> {productoSeleccionado.autorMatricula}
                  </p>
                )}
                {productoSeleccionado.autorCorreo && (
                  <p style={{ fontSize: "0.9rem", margin: "0.2rem 0" }}>
                    <strong>Correo escolar:</strong> {productoSeleccionado.autorCorreo}
                  </p>
                )}
                {productoSeleccionado.autorTelefono && (
                  <p style={{ fontSize: "0.9rem", margin: "0.2rem 0" }}>
                    <strong>Teléfono / Contacto:</strong> {productoSeleccionado.autorTelefono}
                  </p>
                )}
              </div>

              <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", marginBottom: "1.1rem" }}>
                {!["apartado", "entregado"].includes(estadoModalNormalizado) && (
                  <button
                    type="button"
                    disabled={procesandoModal}
                    onClick={() => handleApartarProducto(productoSeleccionado)}
                    className="btn-submit btn-inline"
                    style={{ backgroundColor: "#f59e0b", color: "#111827", fontWeight: 700 }}
                  >
                    {procesandoModal ? "Procesando..." : "📌 Apartar y generar QR de entrega"}
                  </button>
                )}

                {estadoModalNormalizado === "apartado" &&
                  (soyVendedorOAdminModal || soyCompradorModal) && (
                    <button
                      type="button"
                      disabled={procesandoModal}
                      onClick={() =>
                        handleCambiarEstadoProducto(productoSeleccionado, "Disponible")
                      }
                      className="btn-submit btn-inline"
                      style={{ backgroundColor: "#4b5563" }}
                    >
                      Cancelar apartado (volver a Disponible)
                    </button>
                  )}

                {esAdmin && (
                  <button
                    type="button"
                    disabled={procesandoModal}
                    onClick={(e) => handleEliminarProductoAdmin(productoSeleccionado, e)}
                    className="btn-delete-task"
                    style={{ marginLeft: "auto" }}
                  >
                    🗑️ Eliminar publicación (Admin)
                  </button>
                )}
              </div>

              <div
                style={{
                  borderTop: "1px solid var(--border-dark)",
                  paddingTop: "0.9rem",
                }}
              >
                <div
                  style={{
                    backgroundColor: "rgba(59, 130, 246, 0.14)",
                    border: "1px solid rgba(59, 130, 246, 0.45)",
                    borderRadius: "8px",
                    padding: "0.6rem 0.8rem",
                    marginBottom: "0.75rem",
                    fontSize: "0.82rem",
                    color: "#93c5fd",
                  }}
                >
                  🛡️ <strong>Aviso de seguridad:</strong> Los mensajes enviados en esta plataforma son
                  monitoreados por los administradores escolares para garantizar intercambios seguros.
                </div>

                {productoSeleccionado.autorMatricula === usuario.matricula ? (
                  <p className="product-meta">
                    Esta publicación es tuya. Revisa tus mensajes recibidos en la sección{" "}
                    <strong>Mensajería</strong>.
                  </p>
                ) : (
                  <form onSubmit={handleEnviarMensajeDesdeModal} className="form-inline-row">
                    <input
                      type="text"
                      required
                      value={mensajeDirectoModal}
                      onChange={(e) => setMensajeDirectoModal(e.target.value)}
                      placeholder={`Escribe un mensaje para ${productoSeleccionado.autorNombre || "el vendedor"}...`}
                      className="search-bar form-grow"
                    />
                    <button type="submit" disabled={procesandoModal} className="btn-submit btn-inline">
                      Enviar al chat
                    </button>
                  </form>
                )}

                {feedbackModal && (
                  <p style={{ color: "var(--accent-green)", fontSize: "0.86rem", marginTop: "0.6rem" }}>
                    {feedbackModal}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ===================== SECCIÓN MENSAJERÍA TIPO CHAT ===================== */}
        {seccionActiva === "mensajes" && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "290px 1fr",
              gap: "1rem",
              height: "calc(100vh - 155px)",
              minHeight: "500px",
            }}
          >
            <div
              className="panel-box"
              style={{
                display: "flex",
                flexDirection: "column",
                padding: "0.85rem",
                marginBottom: 0,
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "0.75rem",
                }}
              >
                <h3 style={{ margin: 0, fontSize: "1rem" }}>Chats</h3>
                <div style={{ display: "flex", gap: "0.35rem" }}>
                  <button
                    type="button"
                    onClick={() => cargarDatosReales(true)}
                    className="btn-submit btn-inline"
                    style={{ padding: "0.3rem 0.55rem", fontSize: "0.78rem" }}
                    title="Actualizar mensajes"
                  >
                    ↻
                  </button>
                  <button
                    type="button"
                    onClick={() => setMostrarNuevoChat(!mostrarNuevoChat)}
                    className="btn-submit btn-inline"
                    style={{ padding: "0.3rem 0.65rem", fontSize: "0.78rem" }}
                  >
                    + Nuevo
                  </button>
                </div>
              </div>

              {mostrarNuevoChat && (
                <form
                  onSubmit={handleIniciarNuevoChat}
                  style={{
                    backgroundColor: "rgba(255,255,255,0.03)",
                    border: "1px solid var(--border-dark)",
                    borderRadius: "8px",
                    padding: "0.6rem",
                    marginBottom: "0.75rem",
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.45rem",
                  }}
                >
                  {usuariosCampus.length > 0 && (
                    <select
                      value={nuevoContactoMatricula}
                      onChange={(e) => setNuevoContactoMatricula(e.target.value)}
                      className="search-bar"
                      style={{ width: "100%", fontSize: "0.82rem", padding: "0.45rem" }}
                    >
                      <option value="">Selecciona un estudiante...</option>
                      {usuariosCampus
                        .filter((u) => u.matricula !== usuario.matricula)
                        .map((u) => (
                          <option key={u.id} value={u.matricula || u.correo}>
                            {`${u.nombre} ${u.apellido || ""}`.trim()} ({u.matricula})
                          </option>
                        ))}
                    </select>
                  )}
                  <input
                    type="text"
                    required
                    value={nuevoContactoMatricula}
                    onChange={(e) => setNuevoContactoMatricula(e.target.value)}
                    placeholder="O escribe número de control..."
                    className="search-bar"
                    style={{ width: "100%", fontSize: "0.82rem", padding: "0.45rem" }}
                  />
                  <input
                    type="text"
                    value={nuevoContactoAsunto}
                    onChange={(e) => setNuevoContactoAsunto(e.target.value)}
                    placeholder="Artículo (opcional)..."
                    className="search-bar"
                    style={{ width: "100%", fontSize: "0.82rem", padding: "0.45rem" }}
                  />
                  <button
                    type="submit"
                    className="btn-submit"
                    style={{ padding: "0.4rem", fontSize: "0.8rem" }}
                  >
                    Abrir conversación
                  </button>
                </form>
              )}

              <div
                style={{
                  flex: 1,
                  overflowY: "auto",
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.45rem",
                }}
              >
                {listaConversaciones.length === 0 && !chatSeleccionado ? (
                  <p className="product-meta" style={{ textAlign: "center", marginTop: "2rem" }}>
                    No tienes chats activos. Entra a un artículo del catálogo para escribirle al dueño o pulsa{" "}
                    <strong>+ Nuevo</strong>.
                  </p>
                ) : (
                  <>
                    {chatSeleccionado && !conversacionesMap.has(chatSeleccionado) && (
                      <div
                        style={{
                          padding: "0.7rem",
                          borderRadius: "10px",
                          backgroundColor: "rgba(44, 194, 147, 0.16)",
                          border: "1px solid var(--accent-green)",
                          cursor: "pointer",
                        }}
                      >
                        <div style={{ fontWeight: 700, fontSize: "0.9rem" }}>
                          {nombreChatSeleccionado}
                        </div>
                        <div style={{ fontSize: "0.76rem", color: "var(--accent-green)" }}>
                          Nueva conversación
                        </div>
                      </div>
                    )}

                    {listaConversaciones.map((conv) => {
                      const activo = conv.contacto === chatSeleccionado;
                      return (
                        <div
                          key={conv.contacto}
                          onClick={() => {
                            setContactoChatActivo(conv.contacto);
                            setAsuntoChatActivo(conv.publicacion);
                          }}
                          style={{
                            padding: "0.7rem",
                            borderRadius: "10px",
                            backgroundColor: activo
                              ? "rgba(44, 194, 147, 0.16)"
                              : "rgba(255,255,255,0.02)",
                            border: activo
                              ? "1px solid var(--accent-green)"
                              : "1px solid var(--border-dark)",
                            cursor: "pointer",
                            transition: "background 0.15s ease",
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.3rem" }}>
                            <span style={{ fontWeight: 700, fontSize: "0.88rem" }}>
                              {conv.nombreContacto}
                            </span>
                            <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>
                              {formatearHoraCorta(conv.fecha)}
                            </span>
                          </div>
                          {conv.nombreContacto !== conv.contacto && (
                            <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>
                              No. Control: {conv.contacto}
                            </div>
                          )}
                          {conv.publicacion && conv.publicacion !== "GENERAL" && (
                            <div
                              style={{
                                fontSize: "0.72rem",
                                color: "var(--accent-green)",
                                marginTop: "0.15rem",
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                              }}
                            >
                              📦 {conv.publicacion}
                            </div>
                          )}
                          <div
                            style={{
                              fontSize: "0.8rem",
                              color: "var(--text-muted)",
                              marginTop: "0.25rem",
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {conv.ultimoMensaje}
                          </div>
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            </div>

            <div
              className="panel-box"
              style={{
                display: "flex",
                flexDirection: "column",
                padding: 0,
                marginBottom: 0,
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  padding: "0.85rem 1rem",
                  borderBottom: "1px solid var(--border-dark)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  backgroundColor: "rgba(255,255,255,0.02)",
                }}
              >
                <div>
                  <h3 style={{ margin: 0, fontSize: "1rem" }}>
                    {chatSeleccionado
                      ? `Chat con ${nombreChatSeleccionado}`
                      : "Selecciona un chat"}
                  </h3>
                  {chatSeleccionado && (
                    <span style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>
                      {nombreChatSeleccionado !== chatSeleccionado
                        ? `No. Control: ${chatSeleccionado} · `
                        : ""}
                      Referencia:{" "}
                      {conversacionesMap.get(chatSeleccionado)?.publicacion || asuntoChatActivo}
                    </span>
                  )}
                </div>
              </div>

              <div
                style={{
                  backgroundColor: "rgba(59, 130, 246, 0.14)",
                  borderBottom: "1px solid rgba(59, 130, 246, 0.35)",
                  padding: "0.55rem 1rem",
                  fontSize: "0.8rem",
                  color: "#93c5fd",
                  textAlign: "center",
                }}
              >
                🛡️ <strong>Los mensajes son monitoreados</strong> por los administradores del plantel para tu seguridad.
              </div>

              <div
                style={{
                  flex: 1,
                  padding: "1rem",
                  overflowY: "auto",
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.65rem",
                }}
              >
                {!chatSeleccionado ? (
                  <div style={{ margin: "auto", textAlign: "center", color: "var(--text-muted)" }}>
                    <p>Selecciona una conversación de la izquierda o inicia un chat nuevo.</p>
                  </div>
                ) : mensajesDelChatActivo.length === 0 ? (
                  <div style={{ margin: "auto", textAlign: "center", color: "var(--text-muted)" }}>
                    <p>
                      Inicia la conversación con <strong>{nombreChatSeleccionado}</strong> escribiendo abajo.
                    </p>
                  </div>
                ) : (
                  mensajesDelChatActivo.map((m) => {
                    const esMio = misIdentificadores.includes(m.id_remitente);
                    return (
                      <div
                        key={m.id}
                        style={{
                          alignSelf: esMio ? "flex-end" : "flex-start",
                          maxWidth: "72%",
                          backgroundColor: esMio
                            ? "rgba(44, 194, 147, 0.22)"
                            : "rgba(255, 255, 255, 0.07)",
                          border: esMio
                            ? "1px solid rgba(44, 194, 147, 0.5)"
                            : "1px solid var(--border-dark)",
                          borderRadius: esMio
                            ? "14px 14px 2px 14px"
                            : "14px 14px 14px 2px",
                          padding: "0.6rem 0.85rem",
                        }}
                      >
                        <div style={{ fontSize: "0.9rem", lineHeight: 1.4, wordBreak: "break-word" }}>
                          {m.contenido}
                        </div>
                        <div
                          style={{
                            fontSize: "0.68rem",
                            color: "var(--text-muted)",
                            textAlign: "right",
                            marginTop: "0.25rem",
                          }}
                        >
                          {formatearFechaLegible(m.fecha_envio)}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              {chatSeleccionado && (
                <form
                  onSubmit={handleEnviarMensajeEnChat}
                  style={{
                    padding: "0.75rem 1rem",
                    borderTop: "1px solid var(--border-dark)",
                    display: "flex",
                    gap: "0.6rem",
                    backgroundColor: "rgba(255,255,255,0.02)",
                  }}
                >
                  <input
                    type="text"
                    value={textoMensajeChat}
                    onChange={(e) => setTextoMensajeChat(e.target.value)}
                    placeholder={`Escribe un mensaje a ${nombreChatSeleccionado}...`}
                    className="search-bar form-grow"
                    style={{ margin: 0 }}
                  />
                  <button
                    type="submit"
                    disabled={!textoMensajeChat.trim()}
                    className="btn-submit btn-inline"
                  >
                    Enviar ➤
                  </button>
                </form>
              )}
            </div>
          </div>
        )}

        {/* ===================== SECCIÓN ACTIVIDAD ===================== */}
        {seccionActiva === "actividad" && (
          <div>
            <div className="panel-box">
              <h3>Registrar Nueva Actividad o Pendiente</h3>
              <form onSubmit={handleAgregarTarea} className="form-inline-row">
                <input
                  type="text"
                  value={nuevaTarea}
                  onChange={(e) => setNuevaTarea(e.target.value)}
                  placeholder="Escribe un pendiente o registro..."
                  className="search-bar form-grow"
                />
                <button type="submit" className="btn-submit btn-inline">
                  Agregar
                </button>
              </form>
              {errorTarea && <p className="error-text">{errorTarea}</p>}
            </div>

            {tareas.length === 0 ? (
              <div className="panel-box" style={{ textAlign: "center" }}>
                <p className="product-meta">No tienes actividades registradas todavía.</p>
              </div>
            ) : (
              <div className="task-list">
                {tareas.map((tarea) => (
                  <div key={tarea.id} className="product-card task-row">
                    <div>
                      <span className="task-title">{tarea.texto}</span>
                      <span className="task-date">{tarea.fecha}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleEliminarTarea(tarea.id)}
                      className="btn-delete-task"
                    >
                      Eliminar
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ===================== SECCIÓN QR (SOLO LO QUE YO APARTÉ + ESCÁNER) ===================== */}
        {seccionActiva === "qr" && (
          <div>
            <div className="panel-box" style={{ border: "1px solid #f59e0b" }}>
              <h3 style={{ color: "#fbbf24", marginBottom: "0.35rem" }}>
                🎟️ Mis Códigos QR de Entrega (Artículos que yo aparté)
              </h3>
              <p className="product-meta" style={{ marginBottom: "0.9rem" }}>
                Aquí aparecen únicamente los artículos que tú apartaste. Muestra este código QR o dicta tu PIN de 4 dígitos al vendedor cuando te lo entregue en persona.
              </p>

              {misApartadosComprador.length === 0 ? (
                <div
                  style={{
                    textAlign: "center",
                    padding: "1.5rem 1rem",
                    border: "1px dashed var(--border-dark)",
                    borderRadius: "10px",
                  }}
                >
                  <p className="product-meta" style={{ margin: 0 }}>
                    No tienes artículos apartados pendientes por recoger en este momento.
                  </p>
                </div>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))",
                    gap: "0.9rem",
                  }}
                >
                  {misApartadosComprador.map((art) => (
                    <div
                      key={art.id}
                      style={{
                        border: "1px solid var(--border-dark)",
                        borderRadius: "12px",
                        padding: "1rem",
                        textAlign: "center",
                        backgroundColor: "rgba(255,255,255,0.03)",
                      }}
                    >
                      <span className="product-tag" style={{ marginBottom: "0.4rem", display: "inline-block" }}>
                        {art.tipo}
                      </span>
                      <h4 style={{ margin: "0.35rem 0 0.25rem" }}>{art.titulo}</h4>
                      <p className="product-meta" style={{ fontSize: "0.8rem", marginBottom: "0.75rem" }}>
                        Publicó: {art.autorNombre || art.autor}
                      </p>
                      <div
                        style={{
                          background: "#ffffff",
                          padding: "0.7rem",
                          borderRadius: "10px",
                          display: "inline-block",
                        }}
                      >
                        <QRCodeSVG
                          value={
                            art.qrPayloadEntrega ||
                            `AGORA-ENTREGA | PIN: ${art.pinEntrega} | ID: ${art.id}`
                          }
                          size={145}
                        />
                      </div>
                      <div style={{ marginTop: "0.65rem" }}>
                        <span
                          style={{
                            backgroundColor: "#111827",
                            color: "#fbbf24",
                            border: "1px solid #fbbf24",
                            padding: "0.3rem 0.85rem",
                            borderRadius: "8px",
                            fontWeight: 800,
                            fontSize: "1rem",
                            letterSpacing: "0.14em",
                            display: "inline-block",
                          }}
                        >
                          PIN: {art.pinEntrega || "----"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="panel-box">
              <div className="panel-header-row">
                <h3>📷 Escáner para Validar Entregas (Cuando alguien apartó tu artículo)</h3>
                <button
                  type="button"
                  onClick={() => {
                    setCamaraActivaTabQR(!camaraActivaTabQR);
                    setResultadoEscaneoTabQR("");
                  }}
                  className="btn-submit btn-inline"
                >
                  {camaraActivaTabQR ? "Cerrar escáner" : "Abrir cámara para leer QR"}
                </button>
              </div>
              <p className="product-meta">
                Cuando entregues un artículo que publicaste, pídele al comprador que te muestre su QR en persona y escanéalo aquí para confirmar la entrega.
              </p>

              {camaraActivaTabQR && (
                <LectorQRCamara
                  onClose={() => setCamaraActivaTabQR(false)}
                  onScanSuccess={(textoLeido) => {
                    setCamaraActivaTabQR(false);
                    setResultadoEscaneoTabQR(textoLeido);
                    const matchId = textoLeido.match(/ID:\s*([a-f0-9]{24})/i);
                    if (matchId) {
                      handleConfirmarEntregaQR(matchId[1], textoLeido);
                    }
                  }}
                />
              )}

              {resultadoEscaneoTabQR && (
                <div
                  style={{
                    marginTop: "0.75rem",
                    padding: "0.7rem",
                    borderRadius: "8px",
                    backgroundColor: "rgba(16, 185, 129, 0.14)",
                    border: "1px solid #10b981",
                    fontSize: "0.85rem",
                  }}
                >
                  <strong>QR Leído:</strong> {resultadoEscaneoTabQR}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ===================== SECCIÓN CALIFICACIONES ===================== */}
        {seccionActiva === "calificaciones" && (
          <div>
            <div className="panel-box">
              <h3>Calificar Intercambio o Entrega (1 a 5)</h3>
              <form onSubmit={handleCrearCalificacion} className="form-inline-row">
                <input
                  type="text"
                  required
                  value={usuarioCalificado}
                  onChange={(e) => setUsuarioCalificado(e.target.value)}
                  placeholder="Matrícula o ID del usuario"
                  className="search-bar"
                />
                <input
                  type="text"
                  value={idTransaccionCal}
                  onChange={(e) => setIdTransaccionCal(e.target.value)}
                  placeholder="ID de transacción"
                  className="search-bar"
                />
                <select
                  value={puntuacion}
                  onChange={(e) => setPuntuacion(e.target.value)}
                  className="search-bar select-compact"
                >
                  <option value={5}>5 ★ Excelente</option>
                  <option value={4}>4 ★ Muy bueno</option>
                  <option value={3}>3 ★ Bueno</option>
                  <option value={2}>2 ★ Regular</option>
                  <option value={1}>1 ★ Malo</option>
                </select>
                <input
                  type="text"
                  value={comentarioCal}
                  onChange={(e) => setComentarioCal(e.target.value)}
                  placeholder="Comentario del intercambio..."
                  className="search-bar form-grow"
                />
                <button type="submit" className="btn-submit btn-inline">
                  Guardar Calificación
                </button>
              </form>
            </div>

            {calificaciones.length === 0 ? (
              <div className="panel-box" style={{ textAlign: "center" }}>
                <p className="product-meta">Aún no hay calificaciones registradas en la base de datos.</p>
              </div>
            ) : (
              <div className="task-list">
                {calificaciones.map((cal) => (
                  <div key={cal.id} className="product-card task-row">
                    <div>
                      <span className="task-title">
                        {obtenerNombreUsuario(cal.id_usuario_calificado)} · {cal.puntuacion} / 5 ★
                      </span>
                      <span className="task-date">{cal.comentario}</span>
                    </div>
                    <span className="product-tag">{cal.id_transaccion}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ===================== PANEL DE MONITOREO ADMIN ===================== */}
        {seccionActiva === "admin_monitoreo" && esAdmin && (
          <div>
            <div className="panel-box">
              <div className="panel-header-row">
                <h3>🛡️ Auditoría y Monitoreo de Mensajes (Vista Administrador)</h3>
                <input
                  type="text"
                  value={filtroMonitoreoAdmin}
                  onChange={(e) => setFiltroMonitoreoAdmin(e.target.value)}
                  placeholder="Filtrar por nombre, matrícula, artículo o palabra..."
                  className="search-bar"
                />
              </div>
              <p className="product-meta">
                Aquí puedes supervisar todas las conversaciones realizadas entre los alumnos en el Mercado Escolar.
              </p>
            </div>

            {mensajesAdminFiltrados.length === 0 ? (
              <div className="panel-box" style={{ textAlign: "center" }}>
                <p className="product-meta">No hay mensajes registrados para auditar.</p>
              </div>
            ) : (
              <div className="task-list">
                {mensajesAdminFiltrados.map((m) => (
                  <div key={m.id} className="product-card task-row">
                    <div>
                      <span className="task-title">
                        De: <strong>{obtenerNombreUsuario(m.id_remitente)}</strong> ({m.id_remitente}) → Para:{" "}
                        <strong>{obtenerNombreUsuario(m.id_destinatario)}</strong> ({m.id_destinatario}){" "}
                        <small style={{ color: "var(--text-muted)", fontWeight: 400 }}>
                          · {formatearFechaLegible(m.fecha_envio)}
                        </small>
                      </span>
                      <span className="task-date" style={{ color: "#f3f4f6" }}>
                        "{m.contenido}"
                      </span>
                    </div>
                    <span className="product-tag">{m.id_publicacion}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ===================== SECCIÓN PERFIL ===================== */}
        {seccionActiva === "perfil" && (
          <div className="panel-box profile-card">
            <div className="profile-header">
              <div className="profile-avatar">{inicialesAvatar}</div>
              <div>
                <h3 style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <span>{usuario.nombre}</span>
                  {esAdmin && <span style={badgeAdminStyle}>ADMIN</span>}
                </h3>
                <p className="profile-subtitle">
                  {usuario.rol} · {usuario.especialidad} · Promedio: {promedioCalificacion} ★
                </p>
              </div>
            </div>

            <div className="profile-grid">
              <div className="profile-item">
                <span className="profile-label">Correo Institucional</span>
                <span className="profile-value">{usuario.correo || "No especificado"}</span>
              </div>
              <div className="profile-item">
                <span className="profile-label">Matrícula / ID</span>
                <span className="profile-value">{usuario.matricula}</span>
              </div>
              <div className="profile-item">
                <span className="profile-label">Teléfono</span>
                <span className="profile-value">{usuario.telefono || "No especificado"}</span>
              </div>
              <div className="profile-item">
                <span className="profile-label">Plantel</span>
                <span className="profile-value">{usuario.plantel}</span>
              </div>
              <div className="profile-item">
                <span className="profile-label">Área / Especialidad</span>
                <select
                  value={especialidadUsuario}
                  onChange={(e) => handleCambiarEspecialidad(e.target.value)}
                  className="search-bar"
                  style={{ marginTop: "0.35rem", width: "100%" }}
                >
                  {ESPECIALIDADES_CBTIS.map((esp) => (
                    <option key={esp} value={esp}>
                      {esp}
                    </option>
                  ))}
                </select>
                {mensajePerfilGuardado && (
                  <span
                    style={{
                      display: "block",
                      fontSize: "0.78rem",
                      color: "var(--accent-green)",
                      marginTop: "0.3rem",
                    }}
                  >
                    ✓ {mensajePerfilGuardado}
                  </span>
                )}
              </div>
            </div>

            <div className="profile-actions">
              <button
                type="button"
                onClick={handleLogout}
                className="btn-logout btn-logout-inline"
              >
                Cerrar sesión
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}